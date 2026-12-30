import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { HardDrive, AlertTriangle, History, X, Trash2 } from "lucide-react";
import { projectBlob, type Snapshot } from "./cad";
import { drafts, type Draft } from "./drafts";
import type { Tr } from "./catalog";
import "./recovery.css";

// Recovery comparisons must not keep evicted undo snapshots (including CAD) alive.
const identities = new WeakMap<Snapshot, symbol>();
function version(snapshot: Snapshot, title: string) {
  let key = identities.get(snapshot);
  if (!key) {
    key = Symbol();
    identities.set(snapshot, key);
  }
  return { key, title };
}
type Version = ReturnType<typeof version>;
function session(base: Version, recovered = false) {
  return {
    base,
    recovered,
    id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),
  };
}
function same(a: Version, b: Version) {
  return a.key === b.key && a.title === b.title;
}

export function useRecovery(snapshot: Snapshot, title: string, tr: Tr) {
  const current = useMemo(() => version(snapshot, title), [snapshot, title]);
  const [project, setProject] = useState(() => session(current));
  const [exported, markExported] = useState<Version>();
  const [download, setDownload] = useState<{
    version: Version;
    name: string;
  }>();
  const sessionId = useRef(project.id);
  useLayoutEffect(() => {
    sessionId.current = project.id;
    setDownload(undefined);
  }, [project.id, current]);
  const [enabled, enable] = useState(true);
  const [allowCAD, consent] = useState(false);
  const [stored, setStored] = useState<{ version: Version; meta: Draft }>();
  const [failed, setFailed] = useState(false);
  const [retry, attempt] = useState(0);
  const [open, show] = useState(false);
  const [recent, setRecent] = useState<Draft[]>([]);
  const [listError, listFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const flush = useRef<() => void>(() => {});
  const hasCAD = useMemo(
    () => snapshot.parts.some((p) => p.asset || p.housing),
    [snapshot],
  );
  const blocked = hasCAD && !allowCAD;
  const changed = !same(current, project.base);
  const dirty = exported
    ? !same(current, exported)
    : project.recovered || changed;
  // Undo may arrive while a newer version is still committing. Even if the
  // previous saved snapshot matches, queue its replacement in that case.
  const latestWrite = useRef<{ id: string; version: Version } | undefined>(
    undefined,
  );
  const last =
    latestWrite.current?.id === project.id
      ? latestWrite.current.version
      : undefined;
  const saved =
    !!stored && same(current, stored.version) && last === stored.version;
  const needsCopy = changed || !!last || retry > 0;
  const [writing, setWriting] = useState(false);

  // Keep the warning until a file write completes or the user verifies the download.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    let live = true;
    drafts
      .recent()
      .then((items) => {
        if (live) {
          setRecent(items);
          listFailed(false);
        }
      })
      .catch(() => {
        if (live) listFailed(true);
      });
    return () => {
      live = false;
    };
  }, [open, stored, project, retry]);

  // Notify other tabs of deletion without passing any project contents.
  const channel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const bus = new BroadcastChannel("machinesim-drafts");
    channel.current = bus;
    bus.onmessage = ({ data }) => {
      setRecent((items) => items.filter((item) => item.id !== data));
      if (data === project.id) {
        enable(false);
        setStored(undefined);
      }
    };
    return () => {
      channel.current = null;
      bus.close();
    };
  }, [project]);

  // Debounce changes to committed history, not playback frames or UI state.
  // If a newer edit arrives during a write, older callbacks must not mark it saved.
  useLayoutEffect(() => {
    setFailed(false);
    if (!enabled || blocked || !needsCopy || saved) return;
    let live = true,
      started = false;
    async function write() {
      if (started) return;
      started = true;
      latestWrite.current = { id: project.id, version: current };
      setWriting(true);
      try {
        const blob = projectBlob(snapshot, current.title)!;
        const meta = {
          id: project.id,
          updated: Date.now(),
          title: current.title,
          count: snapshot.parts.length,
          size: blob.size,
          cad: hasCAD,
        };
        await drafts.write(meta, blob);
        if (live) setStored({ version: current, meta });
      } catch {
        if (live) setFailed(true);
      } finally {
        if (live) setWriting(false);
      }
    }
    const timer = window.setTimeout(write, 850);
    const hide = () => {
      if (document.hidden) void write();
    };
    flush.current = write;
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", write);
    return () => {
      live = false;
      clearTimeout(timer);
      setWriting(false);
      flush.current = () => {};
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", write);
    };
  }, [
    current,
    snapshot,
    project,
    enabled,
    blocked,
    needsCopy,
    saved,
    retry,
    hasCAD,
  ]);

  function loaded(snapshot: Snapshot, title: string, recovered: boolean) {
    latestWrite.current = undefined;
    setProject(session(version(snapshot, title), recovered));
    markExported(undefined);
    setStored(undefined);
    consent(false);
    enable(true);
    attempt(0);
    show(false);
  }
  const paused = enabled && blocked;
  const warning = failed || listError || paused || !enabled;
  const cadHint = tr(
    "งานนี้มี CAD จึงพักบันทึกอัตโนมัติทั้งโปรเจกต์ บันทึก JSON ก่อนปิด หรืออนุญาตให้เก็บ CAD ในเบราว์เซอร์นี้|CAD pauses autosave for the whole project. Save a JSON file before closing or allow CAD storage in this browser.",
  );
  const status = tr(
    !enabled
      ? "ปิดบันทึกอัตโนมัติ|Autosave off"
      : blocked
        ? "พักบันทึกอัตโนมัติ|Autosave paused"
        : failed || listError
          ? "ตรวจพื้นที่จัดเก็บ|Storage error"
          : saved
            ? "บันทึกในเครื่องแล้ว|Saved locally"
            : needsCopy
              ? "กำลังบันทึก…|Saving…"
              : project.recovered
                ? "กู้คืนแล้ว|Recovered"
                : recent.length
                  ? "งานล่าสุด|Recent drafts"
                  : "อัตโนมัติ|Autosave",
  );
  const label = tr("งานล่าสุดและกู้คืน|Recent & recovery");
  const openManager = () => {
    setNotice("");
    show(true);
  };
  const close = () => {
    if (!pending) show(false);
  };
  const retrySave = () => attempt((n) => n + 1);
  async function remove(item: Draft) {
    if (
      !confirm(
        tr(
          "ลบสำเนานี้จากเบราว์เซอร์อย่างถาวรหรือไม่|Permanently delete this browser copy?",
        ) +
          "\n" +
          item.title,
      )
    )
      return;
    setPending(true);
    try {
      await drafts.remove(item);
      channel.current?.postMessage(item.id);
      setRecent((items) => items.filter((x) => x.id !== item.id));
      if (item.id === project.id) {
        enable(false);
        setStored(undefined);
      }
    } catch {
      setNotice(
        tr(
          "ลบไม่ได้ ลองเปิดรายการใหม่เพื่อตรวจเวอร์ชันล่าสุด|Cannot delete. Reopen the list to check for changes.",
        ),
      );
    } finally {
      setPending(false);
    }
  }
  async function restore(item: Draft, load: (blob: Blob) => Promise<void>) {
    setPending(true);
    setNotice("");
    try {
      const blob = await drafts.read(item.id);
      await load(blob);
    } catch {
      setNotice(
        tr(
          "เปิดสำเนาไม่ได้ งานปัจจุบันยังอยู่|Cannot recover this draft. Your current project is unchanged.",
        ),
      );
    } finally {
      setPending(false);
    }
  }
  return {
    dirty,
    loaded,
    exported: () => {
      if (sessionId.current !== project.id) return;
      setDownload(undefined);
      markExported(current);
    },
    downloadRequested: (name: string) => {
      if (dirty) setDownload({ version: current, name });
    },
    downloadNotice: dirty && download?.version === current && (
      <div
        className="downloadNotice"
        role="region"
        aria-label={tr("ตรวจสอบการดาวน์โหลด|Check download")}
      >
        <div role="status">
          <strong>
            {tr("สั่งดาวน์โหลดแล้ว|Download requested")} · {download.name}.json
          </strong>
          <p>
            {tr(
              "ตรวจว่าไฟล์บันทึกสำเร็จก่อนยืนยัน|Check that the file was saved before confirming.",
            )}
          </p>
        </div>
        <button onClick={() => setDownload(undefined)}>
          {tr("ยังไม่ได้ไฟล์|Not saved")}
        </button>
        <button
          className="active"
          onClick={() => {
            markExported(download.version);
            setDownload(undefined);
          }}
        >
          {tr("ได้รับไฟล์แล้ว|File received")}
        </button>
      </div>
    ),
    mayReplace: () => {
      if (
        dirty &&
        !confirm(
          tr(
            "ยังไม่ได้ยืนยันว่าบันทึก JSON ล่าสุดสำเร็จ เปิดงานอื่นแทนหรือไม่|Saving the latest JSON is unconfirmed. Replace this project?",
          ),
        )
      )
        return false;
      flush.current();
      return true;
    },
    menu: (
      <button onClick={openManager}>
        <History />
        {label}
      </button>
    ),
    badge: (
      <button
        className="draftBadge"
        data-warning={warning}
        onClick={openManager}
        aria-label={paused ? label + " · " + cadHint : label}
        title={
          label +
          " · " +
          (paused ? cadHint : status) +
          (dirty
            ? " · " + tr("ยังไม่ยืนยันการบันทึก JSON|JSON save unconfirmed")
            : "")
        }
      >
        {warning ? <AlertTriangle /> : <HardDrive />}
        <span role="status">{status}</span>
        {dirty && (
          <i aria-label={tr("ยังไม่ยืนยันการบันทึก JSON|JSON save unconfirmed")} />
        )}
      </button>
    ),
    dialog: (load: (blob: Blob) => Promise<void>) =>
      open && (
        <dialog
          className="draftDialog"
          aria-labelledby="draftTitle"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onKeyDown={(e) => e.stopPropagation()}
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
        >
          <div className="draftBar">
            <h2 id="draftTitle">{label}</h2>
            <button
              disabled={pending}
              aria-label={tr("ปิด|Close")}
              onClick={close}
            >
              <X />
            </button>
          </div>
          <div className="draftSettings">
            <label>
              <input
                type="checkbox"
                checked={enabled}
                disabled={pending}
                onChange={(e) => {
                  enable(e.target.checked);
                  if (e.target.checked) retrySave();
                }}
              />
              {tr("บันทึกอัตโนมัติสำหรับงานนี้|Autosave this project")}
            </label>
            {hasCAD && (
              <label>
                <input
                  type="checkbox"
                  disabled={!enabled || pending}
                  checked={allowCAD}
                  onChange={(e) => {
                    consent(e.target.checked);
                    if (e.target.checked) retrySave();
                  }}
                />
                {tr(
                  "อนุญาตให้เก็บ CAD ของงานนี้ในเบราว์เซอร์|Allow local storage of CAD for this project",
                )}
              </label>
            )}
            <p role="status">
              {status} ·{" "}
              {dirty
                ? tr("ยังไม่ยืนยันการบันทึก JSON|JSON save unconfirmed")
                : tr("ไม่มีการแก้ไขค้าง|No pending edits")}
            </p>
            {paused && <p className="cadHint">{cadHint}</p>}
            {(failed || listError) && (
              <div role="alert">
                {tr(
                  "จัดเก็บไม่ได้ โปรดส่งออก JSON และตรวจพื้นที่ว่างหรือสิทธิ์ของเบราว์เซอร์|Storage unavailable. Export JSON and check browser permissions or free space.",
                )}
                <button onClick={retrySave}>{tr("ลองอีกครั้ง|Retry")}</button>
              </div>
            )}
          </div>
          <p>
            {tr(
              "เก็บเฉพาะในเบราว์เซอร์นี้ ผู้ใช้โปรไฟล์เดียวกันเปิดได้ การปิดบันทึกไม่ลบสำเนาเดิม ล้างข้อมูลเว็บไซต์แล้วสำเนาจะหาย ควรส่งออก JSON สำหรับงานสำคัญ|Stored in this browser profile and accessible to anyone using it. Turning off autosave keeps existing copies. Clearing site data removes them. Export important projects as JSON.",
            )}
          </p>
          {notice && <p role="alert">{notice}</p>}
          {!recent.length && !listError && (
            <p>{tr("ยังไม่มีสำเนาในเครื่อง|No local drafts yet")}</p>
          )}
          {recent.map((item) => (
            <div className="draftRow" key={item.id}>
              <div>
                <strong>{item.title || "Untitled"}</strong>
                <small>
                  {new Date(item.updated).toLocaleString()} · {item.count}{" "}
                  {tr("พาร์ท|parts")} · {Math.ceil(item.size / 1024)} KB{" "}
                  {item.cad ? " · CAD" : ""}
                </small>
              </div>
              <button disabled={pending} onClick={() => restore(item, load)}>
                {tr("กู้คืน|Restore")}
              </button>
              <button
                disabled={
                  pending ||
                  (item.id === project.id &&
                    (writing || (!saved && enabled && !blocked && !failed)))
                }
                aria-label={tr("ลบสำเนา|Delete draft") + " " + item.title}
                onClick={() => remove(item)}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </dialog>
      ),
  };
}
