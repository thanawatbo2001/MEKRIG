import type { Part } from "./model";
import { pocketRows, type Visit } from "./pockets";

export function IndexContents({
  table,
  phase,
  parts,
  visits,
  time,
  tr,
}: {
  table: Part;
  phase: number;
  parts: Part[];
  visits: Visit[];
  time: number;
  tr: (text: string) => string;
}) {
  const rows = pocketRows(table, phase, visits, time);
  const occupied = rows.filter((r) => r.items.length).length;
  const label = (id: number) => {
    const part = parts.find((p) => p.id === id);
    return ["#" + id, part?.name].filter(Boolean).join(" ");
  };
  return (
    <details
      className="propertyGroup indexContents"
      open={visits.some((v) => v.table === table.id)}
    >
      <summary>
        {tr("ชิ้นงานบนจาน|Table contents")} · {occupied}/{rows.length}
      </summary>
      {rows.some((r) => r.items.length > 1) && (
        <small role="alert">
          {tr("มีชิ้นงานซ้อนกันในเบ้า|Multiple parts in one pocket")}
        </small>
      )}
      {rows[0]?.station === undefined && (
        <small>{tr("เบ้าอยู่ระหว่างสถานี|Pockets between stations")}</small>
      )}
      <div>
        <table>
          <thead>
            <tr>
              <th>{tr("สถานี|Station")}</th>
              <th>{tr("เบ้า|Pocket")}</th>
              <th>{tr("ชิ้นงาน|Workpiece")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ station, pocket, items }) => {
              const text = items.map(label).join(", ");
              return (
                <tr key={pocket} data-pocket={pocket}>
                  <td>{station ?? "—"}</td>
                  <td>{pocket}</td>
                  <td title={text}>
                    {items.length ? <strong>{text}</strong> : tr("ว่าง|Empty")}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}
