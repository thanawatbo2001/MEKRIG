import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Download,
  FileInput,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { confirmCadExport, downloadJson } from "./cad";
import { RING_LIGHT } from "./visionLogic";
import { lightsOn } from "./lightMount";
import { assemblyLibrary as library, saveAssembly } from "./visionAssembly";
import type { Part } from "./model";
import "./visionAssembly.css";

type Props = {
  parts: Part[];
  camera?: Part;
  close: () => void;
  insert: (file: Blob) => Promise<void>;
  tr: (s: string) => string;
};

export function VisionAssemblyDialog({
  parts,
  camera,
  tr,
  insert,
  close,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [names, setNames] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, notice] = useState("");
  const [name, rename] = useState(camera?.name ?? "");
  const title = name.trim();
  const lights = camera ? lightsOn(parts, camera) : [];
  const cadCount = camera
    ? [camera, ...lights].filter((p) => p.housing).length
    : 0;
  const storageError = tr(
    "ใช้คลังในเบราว์เซอร์ไม่ได้ ลองส่งออกเป็นไฟล์|Browser storage unavailable. Try exporting a file.",
  );
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    library
      .names()
      .then(setNames)
      .catch(() => notice(storageError));
    return () => modal.close();
  }, [storageError]);
  async function run(action: () => Promise<void>, error = storageError) {
    setBusy(true);
    notice("");
    try {
      await action();
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
      if (e instanceof DOMException && e.name === "TimeoutError") {
        notice(
          tr(
            "นำเข้าเกิน 2 นาที งานเดิมยังอยู่|Import timed out after 2 minutes. Project unchanged.",
          ),
        );
        return;
      }
      notice(
        e instanceof DOMException && e.name === "ConstraintError"
          ? tr("มีชื่อนี้แล้ว โปรดเลือกชื่ออื่น|Name in use. Choose another name.")
          : error,
      );
    } finally {
      setBusy(false);
    }
  }
  const load = (file: Blob | Promise<Blob>) =>
    run(async () => {
      await insert(await file);
      close();
    }, tr("แทรกไม่ได้ ตรวจไฟล์พรีเซ็ตและโมเดล CAD|Could not insert. Check the assembly file and CAD."));
  async function exportKit(file: Blob, title: string) {
    const { assets } = JSON.parse(await file.text());
    if (confirmCadExport(assets, tr)) downloadJson(file, title + ".vision");
  }
  const download = tr("ส่งออกชุด|Export assembly");
  const remove = tr("ลบจากคลัง|Delete from library");
  return (
    <dialog
      className="visionKits"
      ref={dialog}
      aria-label={tr("พรีเซ็ตชุดกล้อง|Camera assemblies")}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="kitTitle">
        <Camera />
        <strong>{tr("พรีเซ็ตชุดกล้อง|Camera assemblies")}</strong>
        <button aria-label={tr("ปิด|Close")} disabled={busy} onClick={close}>
          <X size={17} />
        </button>
      </div>
      <fieldset disabled={busy}>
        {camera && lights.length > 0 ? (
          <div className="kitSave">
            <strong>
              {tr("กล้อง 1 ตัว|1 camera")} · {tr("ไฟ|Lights")} {lights.length} ·
              CAD {cadCount}
            </strong>
            {lights.map((l) => (
              <div className="kitPart" key={l.id}>
                <span>
                  {l.name || (l.k === RING_LIGHT ? "Ring" : "Co-axial")}
                </span>
                <b>{l.lightDistance} mm</b>
              </div>
            ))}
            <small>
              {tr(
                "เก็บสเปก ระยะ แสง และไฟล์ CAD ในชุดนี้ ยกเว้นตำแหน่งในฉาก Mate และคำสั่งเคลื่อนที่|Includes specs, offsets, light output and CAD. Excludes scene position, mates and actions.",
              )}
            </small>
            <input
              type="text"
              value={name}
              maxLength={90}
              placeholder={tr("ชื่อชุดกล้อง|Assembly name")}
              aria-label={tr("ชื่อชุดกล้อง|Assembly name")}
              onChange={(e) => rename(e.target.value)}
            />
            <div className="kitActions">
              <button
                className="kitPrimary"
                disabled={!title}
                onClick={() =>
                  run(async () => {
                    await library.add(
                      title,
                      saveAssembly(parts, camera, title),
                    );
                    setNames(await library.names());
                    notice(tr("บันทึกในเบราว์เซอร์แล้ว|Saved in this browser"));
                  })
                }
              >
                <Save />
                {tr("บันทึกชุด|Save assembly")}
              </button>
              <button
                disabled={!title}
                onClick={() =>
                  run(() =>
                    exportKit(saveAssembly(parts, camera, title), title),
                  )
                }
              >
                <Download />
                {download}
              </button>
            </div>
          </div>
        ) : (
          <p>
            {tr(
              "เลือกกล้องที่ติดไฟบนแกนเลนส์เพื่อบันทึกชุดใหม่|Select a camera with mounted lights to save a new assembly.",
            )}
          </p>
        )}
        <h3>{tr("ชุดในเบราว์เซอร์นี้|Saved in this browser")}</h3>
        {names.length === 0 && (
          <small>{tr("ยังไม่มีชุดที่บันทึก|No saved assemblies")}</small>
        )}
        {names.map((n) => (
          <div className="kitRow" key={n}>
            <strong>{n}</strong>
            <button
              className="kitPrimary"
              onClick={() => load(library.read(n))}
            >
              <Plus />
              {tr("แทรกชุด|Insert assembly")}
            </button>
            <button
              title={download}
              aria-label={download + " " + n}
              onClick={() =>
                run(async () => exportKit(await library.read(n), n))
              }
            >
              <Download />
            </button>
            <button
              title={remove}
              aria-label={remove + " " + n}
              onClick={() => {
                if (confirm(remove + " “" + n + "”?"))
                  void run(async () => {
                    await library.remove(n);
                    setNames(await library.names());
                  });
              }}
            >
              <Trash2 />
            </button>
          </div>
        ))}
        <input
          ref={input}
          type="file"
          hidden
          accept=".json"
          aria-label={tr("ไฟล์ชุดกล้อง|Assembly file")}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void load(f);
          }}
        />
        <button className="kitImport" onClick={() => input.current?.click()}>
          <FileInput />
          {tr("แทรกจากไฟล์|Insert from file")} · .vision.json
        </button>
        <small>
          {tr(
            "แทรกเป็นกล้องใหม่เสมอ ไฟล์ที่ส่งออกอาจมีข้อมูล CAD ส่วนตัว|Inserts a new camera. Exports may contain private CAD.",
          )}
        </small>
      </fieldset>
      {(busy || message) && (
        <p role="status">{busy ? tr("กำลังอ่านข้อมูล…|Working…") : message}</p>
      )}
    </dialog>
  );
}
