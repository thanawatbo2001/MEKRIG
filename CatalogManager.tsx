import { ParameterHints } from "./ParameterHints";
import { visibleField, fieldLabel, editSpec } from "./parameters";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileInput,
  Grab,
  LibraryBig,
  PenLine,
  Plus,
  Save,
  Search,
  Upload,
  X,
} from "lucide-react";
import {
  byCategory,
  compatible,
  enums,
  extract,
  fromPart,
  keyOf,
  limits,
  names,
  safeLink,
  schemas,
  unit,
  validate,
  type Identity,
  type Preset,
  type Tr,
} from "./catalog";
import {
  decodeCatalog,
  downloadCatalog,
  encodeJSON,
  mergeCatalog,
  storageKey,
} from "./catalogIO";
import type { Part } from "./model";
import starter from "./starter-catalog.json";
import "./catalog.css";
type Props = {
  tr: Tr;
  selected?: Part;
  name: string;
  initial: "browse" | "save" | "tool";
  icons: React.ElementType[];
  close: () => void;
  use: (v: Preset, add: boolean) => boolean;
};
type Draft = { v: Preset; original?: string; source?: boolean };
const empty = (category: string): Preset => ({
  category,
  brand: "",
  model: "",
  reference: false,
  datasheet: "",
  specs: { ...byCategory.get(category)!.defaults },
});
export function SheetLink({ info, tr }: { info: Identity; tr: Tr }) {
  return safeLink(info.datasheet) ? (
    <a
      className="sheetLink"
      href={info.datasheet}
      target="_blank"
      rel="noopener noreferrer"
    >
      <ExternalLink size={15} />
      {tr("เปิด Datasheet|Open Datasheet")}
    </a>
  ) : null;
}
function CategoryOptions({ tr }: { tr: Tr }) {
  return schemas.map((s) => (
    <option key={s.category} value={s.category}>
      {tr(s.label)}
    </option>
  ));
}
function specName(v: Preset, key: string) {
  return fieldLabel(byCategory.get(v.category)!.k, v.specs, key, names[key]);
}
function valuesFor(v: Preset) {
  return Object.keys(byCategory.get(v.category)!.defaults).filter((key) => {
    if (!visibleField(byCategory.get(v.category)!.k, v.specs, key))
      return false;
    if (v.category !== "cad" || key === "mode") return true;
    return v.specs.mode === 2
      ? ["axis", "stroke", "speed", "acc", "dec"].includes(key)
      : v.specs.mode === 3
        ? ["axis", "angle", "jSpeed"].includes(key)
        : false;
  });
}
function Editor({
  tr,
  draft,
  brands,
  save,
  cancel,
}: {
  tr: Tr;
  draft: Draft;
  brands: string[];
  save: (p: Preset) => void;
  cancel: () => void;
}) {
  const [v, set] = useState(draft.v),
    [text, paste] = useState(""),
    [matches, mark] = useState<string[] | null>(null);
  const update = (changes: Partial<Preset>) => set({ ...v, ...changes });
  const field = (key: string, n: number) =>
    update({ specs: editSpec(v.specs, key, n) });
  const keys = valuesFor(v);
  const fill = () => {
    const results = extract(text, v.category);
    const found = Object.keys(results).filter((k) => keys.includes(k));
    if (results.stations && !results.angle)
      results.angle = editSpec(v.specs, "stations", results.stations).angle;
    update({
      specs: {
        ...v.specs,
        ...Object.fromEntries(
          Object.entries(results).filter(([k]) => keys.includes(k)),
        ),
      },
    });
    mark(found);
  };
  return (
    <form
      className="cmEdit"
      onSubmit={(e) => {
        e.preventDefault();
        save(v);
      }}
    >
      <div className="cmForm">
        <div>
          <h3>{tr("ข้อมูลรุ่น|Model details")}</h3>
          <label>
            {tr("ประเภทอุปกรณ์|Category")}
            <select
              value={v.category}
              disabled={draft.source || !!draft.original}
              onChange={(e) => {
                update({
                  ...empty(e.target.value),
                  brand: v.brand,
                  model: v.model,
                  datasheet: v.datasheet,
                  reference: v.reference,
                });
                mark(null);
              }}
            >
              <CategoryOptions tr={tr} />
            </select>
          </label>
          <div className="cmGrid">
            <label>
              {tr("ยี่ห้อ|Brand")}
              <input
                required
                maxLength={120}
                list="cmBrands"
                value={v.brand}
                onChange={(e) => update({ brand: e.target.value })}
              />
            </label>
            <datalist id="cmBrands">
              {brands.map((b) => (
                <option value={b} key={b} />
              ))}
            </datalist>
            <label>
              {tr("รุ่น|Model")}
              <input
                required
                maxLength={120}
                value={v.model}
                onChange={(e) => update({ model: e.target.value })}
              />
            </label>
          </div>
          <label>
            Datasheet URL
            <input
              type="url"
              placeholder="https://…"
              maxLength={2048}
              value={v.datasheet}
              onChange={(e) => update({ datasheet: e.target.value })}
            />
          </label>
          <div className="cmPaste">
            <h3>
              <FileInput size={17} />
              Quick Paste Spec
            </h3>
            <p>
              {tr(
                "วางข้อความจาก PDF แล้วตรวจค่าก่อนบันทึก|Paste spec text from a PDF and verify before saving",
              )}
            </p>
            <textarea
              aria-label="Quick Paste Spec"
              maxLength={12000}
              placeholder={
                "Bore 32 mm · Stroke 100 mm\nPressure 0.5 MPa · Speed 800 mm/s"
              }
              value={text}
              onChange={(e) => {
                paste(e.target.value);
                mark(null);
              }}
            />
            <div className="cmLine">
              <button type="button" disabled={!text.trim()} onClick={fill}>
                {tr("ดึงค่าใส่ฟอร์ม|Fill from text")}
              </button>
              {matches && (
                <small role="status">
                  {matches.length
                    ? tr("เติมแล้ว |Filled ") +
                      matches.length +
                      tr(" ช่อง| fields")
                    : tr("ไม่พบค่าที่ตรงกับประเภทนี้|No matching values")}
                </small>
              )}
            </div>
          </div>
        </div>
        <div>
          <h3>
            {tr("สเปก|Specifications")} ·{" "}
            {tr(byCategory.get(v.category)!.label)}
          </h3>
          <div className="cmGrid">
            {keys.map((key) => {
              const [min, max] = limits(key);
              const choices = key === "profile" ? ["20", "40"] : enums[key];
              return (
                <label
                  key={key}
                  className={matches?.includes(key) ? "cmMatch" : ""}
                >
                  {tr(specName(v, key))}
                  {unit(key) ? " (" + unit(key) + ")" : ""}
                  {choices ? (
                    <select
                      data-spec={key}
                      value={v.specs[key]}
                      onChange={(e) => field(key, +e.target.value)}
                    >
                      {choices.map((option, i) => (
                        <option key={i} value={key === "profile" ? +option : i}>
                          {tr(option)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      type="number"
                      data-spec={key}
                      min={min}
                      max={max}
                      step={key === "stations" ? 1 : "any"}
                      value={Number.isFinite(v.specs[key]) ? v.specs[key] : ""}
                      onChange={(e) => field(key, e.target.valueAsNumber)}
                    />
                  )}
                </label>
              );
            })}
          </div>
          <ParameterHints
            k={byCategory.get(v.category)!.k}
            d={v.specs}
            feed={v.specs}
            tr={tr}
            resetAngle={(angle) => field("angle", angle)}
          />
          {v.category === "cylinder" && (
            <p>
              {tr(
                "เวลายืดและหด 0 วินาที ใช้ค่าคำนวณอัตโนมัติ|Set times to 0 for automatic calculation",
              )}
            </p>
          )}
          {v.category === "cad" && (
            <p>
              {tr(
                "เก็บเฉพาะรูปแบบการเคลื่อนที่ ใช้กับไฟล์ CAD ที่นำเข้าไว้แล้ว|Stores motion settings for an existing CAD part",
              )}
            </p>
          )}
          <label className="cmCheck">
            <input
              type="checkbox"
              checked={v.reference}
              onChange={(e) => update({ reference: e.target.checked })}
            />
            {tr("ระบุเป็นสเปกตัวอย่าง|Mark as reference preset")}
          </label>
          {v.reference && (
            <p className="cmRef">
              {tr(
                "ตรวจสอบกับ Datasheet ของผู้ผลิตก่อนใช้งาน|Verify with the official datasheet",
              )}
            </p>
          )}
        </div>
      </div>
      <div className="cmActions">
        <button type="button" onClick={cancel}>
          {tr("ยกเลิก|Cancel")}
        </button>
        <button className="cmPrimary" type="submit">
          <Save />
          {tr("บันทึกพรีเซ็ต|Save preset")}
        </button>
      </div>
    </form>
  );
}
function readCatalog(tr: Tr) {
  try {
    const raw = localStorage.getItem(storageKey);
    return {
      raw,
      rows:
        raw === null ? starter.map(validate) : decodeCatalog(raw, false, tr),
      error: "",
    };
  } catch {
    return {
      raw: null,
      rows: [] as Preset[],
      error: tr(
        "เปิดคลังในเครื่องไม่ได้ ข้อมูลเดิมยังไม่ถูกเขียนทับ|Cannot read local catalog. Original data preserved.",
      ),
    };
  }
}
export function CatalogManager({
  tr,
  selected,
  name,
  initial,
  icons,
  close,
  use: apply,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null),
    file = useRef<HTMLInputElement>(null);
  const [{ rows, raw, error: storageError }, store] = useState(() =>
    readCatalog(tr),
  );
  const [draft, edit] = useState<Draft | undefined>(() =>
    initial !== "browse" && selected
      ? { v: fromPart(selected, initial === "tool"), source: true }
      : undefined,
  );
  const [category, filter] = useState(""),
    [brand, choose] = useState(""),
    [query, search] = useState(""),
    [active, select] = useState(() =>
      selected?.catalog ? keyOf(selected.catalog) : "",
    );
  const [notice, notify] = useState(""),
    [error, fail] = useState("");
  const [pending, preview] = useState<Preset[] | null>(null),
    [replace, overwrite] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const reset = () => {
    fail("");
    notify("");
    preview(null);
    edit(undefined);
  };
  const clear = () => {
    search("");
    filter("");
    choose("");
  };
  const cancel = () => {
    if (draft || pending) reset();
    else close();
  };
  const brands = [...new Set(rows.map((v) => v.brand))].sort();
  const found = rows.filter(
    (v) =>
      (!category || category === v.category) &&
      (!brand || brand === v.brand) &&
      (v.brand + " " + v.model + " " + byCategory.get(v.category)!.label)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const current = found.find((v) => keyOf(v) === active) ?? found[0];
  const schema = current && byCategory.get(current.category)!;
  useEffect(() => {
    if (!draft)
      dialog.current
        ?.querySelector('.cmList [aria-pressed="true"]')
        ?.scrollIntoView({ block: "nearest" });
  }, [current, draft]);
  const matches = new Set(rows.map(keyOf));
  const duplicates = pending?.filter((v) => matches.has(keyOf(v))).length ?? 0;
  const commit = (next: Preset[], focus: Preset, message: string) => {
    try {
      if (next.length > 5000)
        throw Error(tr("เกิน 5,000 รายการ|More than 5,000 records"));
      if (storageError || localStorage.getItem(storageKey) !== raw)
        throw Error(
          tr(
            "ข้อมูลเปลี่ยนไป กรุณาปิดแล้วเปิดคลังใหม่|Catalog changed. Reopen the manager.",
          ),
        );
      const encoded = encodeJSON(next);
      if (new Blob([encoded]).size > 4 * 1024 * 1024)
        throw Error(tr("คลังใหญ่เกิน 4 MB|Catalog exceeds 4 MB"));
      localStorage.setItem(storageKey, encoded);
      store({ rows: next, raw: encoded, error: "" });
      reset();
      clear();
      select(keyOf(focus));
      notify(message);
    } catch (e) {
      fail(
        e instanceof DOMException
          ? tr(
              "บันทึกไม่ได้ ตรวจพื้นที่จัดเก็บของเบราว์เซอร์|Unable to save. Check browser storage.",
            )
          : (e as Error).message,
      );
    }
  };
  const save = (input: Preset) => {
    let v;
    try {
      v = validate(input);
    } catch (e) {
      fail(tr((e as Error).message));
      return;
    }
    const old = draft?.original;
    if (matches.has(keyOf(v)) && old !== keyOf(v)) {
      fail(
        tr(
          "มียี่ห้อและรุ่นนี้ในประเภทนี้แล้ว เปลี่ยนชื่อรุ่นหรือแก้ไขรายการเดิม|Model already exists. Edit it or use a new model name.",
        ),
      );
      return;
    }
    commit(
      old ? rows.map((r) => (keyOf(r) === old ? v : r)) : [...rows, v],
      v,
      tr("บันทึกแล้ว|Saved") + " · " + v.model,
    );
  };
  async function load(input: HTMLInputElement) {
    const source = input.files?.[0];
    input.value = "";
    if (!source) return;
    reset();
    try {
      if (!/\.(csv|json)$/i.test(source.name) || source.size > 4 * 1024 * 1024)
        throw Error(
          tr("ใช้ไฟล์ .csv หรือ .json ไม่เกิน 4 MB|Choose .csv or .json up to 4 MB"),
        );
      const raw = await source.text();
      if (raw.includes("\uFFFD"))
        throw Error(tr("กรุณาใช้ไฟล์ UTF-8|Please use UTF-8"));
      preview(decodeCatalog(raw, /\.csv$/i.test(source.name), tr));
      overwrite(false);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  const act = (add: boolean) => {
    if (apply(current, add)) close();
    else
      fail(
        tr(
          current.category === "cad"
            ? "ตรวจสอบชิ้นแม่ ข้อต่อหุ่นยนต์ และบล็อกเวลาเดิมก่อนเปลี่ยนรูปแบบ CAD|Check the parent, robot joint and existing timeline blocks before changing the CAD profile"
            : "ใช้สเปกไม่ได้ ตรวจสอบระยะ ข้อต่อ Mate และคำสั่งเดิม|Check travel, joints, mates and existing motion before applying",
        ),
      );
  };
  const start = (d: Draft) => {
    reset();
    edit(d);
  };
  return (
    <dialog
      ref={dialog}
      className="cm"
      aria-labelledby="cmTitle"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="cmHead">
        <LibraryBig />
        <div>
          <h2 id="cmTitle">
            {draft
              ? draft.original
                ? tr("แก้ไขพรีเซ็ต|Edit preset")
                : draft.source
                  ? tr("บันทึกเป็นพรีเซ็ต|Save as Preset")
                  : tr("เพิ่มพรีเซ็ต|Add preset")
              : tr("คลังสเปกอุปกรณ์|Catalog Manager")}
          </h2>
          <small>
            {draft?.source
              ? name
              : tr(
                  "แค็ตตาล็อกหลายยี่ห้อ · เก็บในเบราว์เซอร์นี้|Multi-brand catalog · Stored in this browser",
                )}
          </small>
        </div>
        <div className="cmSpacer" />
        {!draft && (
          <>
            <input
              ref={file}
              hidden
              type="file"
              accept=".json,.csv"
              onChange={(e) => load(e.currentTarget)}
            />
            <button onClick={() => file.current?.click()}>
              <Upload />
              {tr("นำเข้า|Import")}
            </button>
            {[false, true].map((csv) => (
              <button
                key={+csv}
                disabled={!rows.length}
                onClick={() => downloadCatalog(rows, csv)}
                title={tr("ส่งออกทั้งคลัง|Export entire catalog")}
              >
                <Download />
                {csv ? "CSV" : "JSON"}
              </button>
            ))}
            <button
              className="cmPrimary"
              onClick={() => start({ v: empty(category || "cylinder") })}
            >
              <Plus />
              {tr("เพิ่มพรีเซ็ต|Add preset")}
            </button>
          </>
        )}
        <button className="cmClose" aria-label={tr("ปิด|Close")} onClick={close}>
          <X />
        </button>
      </div>
      {(error || storageError || notice) && (
        <div
          className={error || storageError ? "cmError" : "cmNotice"}
          role={error || storageError ? "alert" : "status"}
        >
          {error || storageError || notice}
        </div>
      )}
      {draft ? (
        <Editor
          tr={tr}
          brands={brands}
          draft={draft}
          save={save}
          cancel={reset}
        />
      ) : (
        <>
          {pending && (
            <div className="cmImport">
              <strong>
                {tr("เพิ่มใหม่ |New ")}
                {pending.length - duplicates} · {tr("ซ้ำ |Existing ")}
                {duplicates}
              </strong>
              {!!duplicates && (
                <label className="cmCheck">
                  <input
                    type="checkbox"
                    checked={replace}
                    onChange={(e) => overwrite(e.target.checked)}
                  />
                  {tr("แทนที่รายการซ้ำ|Replace existing")}
                </label>
              )}
              <div className="cmSpacer" />
              <button onClick={reset}>{tr("ยกเลิก|Cancel")}</button>
              <button
                className="cmPrimary"
                disabled={!replace && pending.length === duplicates}
                onClick={() =>
                  commit(
                    mergeCatalog(rows, pending, replace),
                    pending.find((v) => !matches.has(keyOf(v))) ?? pending[0],
                    tr("นำเข้าแล้ว |Imported ") +
                      (pending.length - (replace ? 0 : duplicates)),
                  )
                }
              >
                <Check />
                {tr("ยืนยันนำเข้า|Confirm import")}
              </button>
            </div>
          )}
          <div className="cmFilters">
            <div>
              <Search size={17} />
              <input
                type="search"
                placeholder={tr(
                  "ค้นหายี่ห้อ รุ่น หรือประเภท|Search brand, model or category",
                )}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <select
              aria-label={tr("ประเภทอุปกรณ์|Category")}
              value={category}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">{tr("ทุกประเภท|All categories")}</option>
              <CategoryOptions tr={tr} />
            </select>
            <select
              aria-label={tr("ยี่ห้อ|Brand")}
              value={brand}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">{tr("ทุกยี่ห้อ|All brands")}</option>
              {brands.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
            <small>
              {found.length} / {rows.length} {tr("รุ่น|models")}
            </small>
          </div>
          <div className="cmBody">
            <div className="cmList">
              {found.map((v) => {
                const s = byCategory.get(v.category)!,
                  Icon = icons[s.k] ?? Grab;
                return (
                  <button
                    key={keyOf(v)}
                    aria-pressed={current === v}
                    onClick={() => select(keyOf(v))}
                  >
                    <Icon />
                    <div>
                      <strong>{v.model}</strong>
                      <small>{v.brand}</small>
                    </div>
                    <small>{tr(s.label)}</small>
                    <ChevronRight />
                  </button>
                );
              })}
              {!found.length && (
                <div className="cmEmpty">
                  {tr("ไม่พบรุ่นที่ค้นหา|No models found")}
                  <button onClick={clear}>
                    {tr("ล้างตัวกรอง|Clear filters")}
                  </button>
                </div>
              )}
            </div>
            {current && (
              <div className="cmDetail">
                <div className="cmInfo">
                  <small>
                    {tr(schema.label)} · {current.brand}
                  </small>
                  <h3>{current.model}</h3>
                  {current.reference && (
                    <p className="cmRef">
                      {tr(
                        "สเปกตัวอย่าง · ตรวจสอบกับ Datasheet ของผู้ผลิต|Reference Preset — verify with official datasheet",
                      )}
                    </p>
                  )}
                  <dl>
                    {valuesFor(current).map((key) => (
                      <div key={key}>
                        <dt>{tr(specName(current, key))}</dt>
                        <dd>
                          {enums[key]
                            ? tr(enums[key][current.specs[key]])
                            : ["extend", "retract"].includes(key) &&
                                current.specs[key] === 0
                              ? tr("อัตโนมัติ|Auto")
                              : +current.specs[key].toFixed(6) +
                                " " +
                                unit(key)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <SheetLink info={current} tr={tr} />
                  <div className="cmLine">
                    <button
                      onClick={() =>
                        start({ v: current, original: keyOf(current) })
                      }
                    >
                      <PenLine />
                      {tr("แก้ไข|Edit")}
                    </button>
                    <button
                      onClick={() =>
                        start({
                          v: { ...current, model: current.model + " (2)" },
                        })
                      }
                    >
                      <Copy />
                      {tr("ทำสำเนา|Duplicate")}
                    </button>
                  </div>
                </div>
                <div className="cmUse">
                  {compatible(current, selected) ? (
                    <button
                      className="cmApply"
                      onClick={() => act(false)}
                      title={name}
                    >
                      <Check />
                      <div>
                        {tr("ใช้กับ |Apply to ")}
                        {name}
                      </div>
                    </button>
                  ) : schema.k === -1 || schema.k === 7 ? (
                    <small>
                      {tr(
                        schema.k === 7
                          ? "เลือกชิ้น CAD ในฉากก่อนใช้|Select a CAD part first"
                          : "เลือกหุ่นยนต์หรือชุดหยิบวางก่อนใช้|Select a robot or pick and place unit first",
                      )}
                    </small>
                  ) : null}
                  {schema.k >= 0 && schema.k !== 7 && (
                    <button className="cmPrimary" onClick={() => act(true)}>
                      <Plus />
                      {tr("เพิ่มชิ้นใหม่ในฉาก|Insert new part")}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}
