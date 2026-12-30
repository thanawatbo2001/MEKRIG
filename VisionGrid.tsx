import { useCallback, useMemo, useState } from "react";
import { Camera, Maximize2, PanelsTopLeft } from "lucide-react";
import type { Part } from "./model";
import { OpticalScene } from "./VisionFeed";
import {
  cameraPhase,
  phaseLabels,
  latestExposures,
  type Report,
} from "./visionLogic";

type Still = { report: Report; src: string };

export function VisionGrid({
  cameras,
  reports,
  frameAt,
  time,
  tr,
  name,
  open,
  single,
}: {
  cameras: Part[];
  reports: Report[];
  frameAt: (t: number) => Part[];
  time: number;
  tr: (s: string) => string;
  name: (p: Part) => string;
  open: (id: number) => void;
  single: () => void;
}) {
  const latest = latestExposures(reports, time);
  const started = new Map<number, Report>();
  for (const r of reports) if (r.begin <= time) started.set(r.camera, r);
  const [images, setImages] = useState(new Map<number, Still>());
  // Reference equality also invalidates captures when the simulation is
  // recompiled. Only queue the latest visible exposure for each camera.
  const last = [...images.values()].at(-1)?.report;
  const pending = cameras
    .map((c) => latest.get(c.id))
    .find((r) => r && images.get(r.camera)?.report !== r);
  // Leave the renderer parked on the last exposure between jobs.
  const job =
    pending ?? (last && latest.get(last.camera) === last ? last : undefined);
  const scene = useMemo(() => job && frameAt(job.capture), [job, frameAt]);
  const save = useCallback(
    (src: string) => {
      if (!job) return;
      setImages((previous) => {
        const next = new Map(previous);
        next.delete(job.camera);
        next.set(job.camera, { report: job, src });
        return next;
      });
    },
    [job],
  );
  const expand = tr("ขยายภาพกล้อง|Expand camera view");
  return (
    <>
      <div className="gridToolbar">
        <strong>{tr("ภาพล่าสุด|Latest captures")}</strong>
        <button onClick={single}>
          <PanelsTopLeft />
          {tr("กล้องเดียว|Single view")}
        </button>
      </div>
      <div className="cameraGrid">
        {cameras.map((cam) => {
          const r = latest.get(cam.id);
          const phase = cameraPhase(started.get(cam.id), time);
          const still = images.get(cam.id);
          const item = r?.source ?? r?.shot?.item;
          const status = !r
            ? tr("รอถ่าย|Waiting")
            : time < r.end
              ? tr("ประมวลผล|Busy")
              : r.ng
                ? "NG"
                : "OK";
          const ratio = cam.d.fovW / cam.d.fovH;
          const label = name(cam);
          return (
            <button
              key={cam.id}
              className="cameraTile"
              data-status={status}
              data-phase={phase}
              title={expand + " · " + label}
              onClick={() => open(cam.id)}
            >
              <span>
                <strong>{label}</strong>
                <b>{status}</b>
              </span>
              <span className="tileImage">
                {r && still?.report === r ? (
                  <img
                    alt=""
                    src={still.src}
                    style={{
                      width: "min(100cqw, " + ratio * 100 + "cqh)",
                      aspectRatio: String(ratio),
                    }}
                  />
                ) : (
                  <Camera />
                )}
              </span>
              <span>
                {r ? r.capture.toFixed(3) + " s" : "—"}
                {item !== undefined && <strong>#{item}</strong>}
                <em>{tr(phaseLabels[phase])}</em>
                <Maximize2 />
              </span>
            </button>
          );
        })}
      </div>
      {job && scene && (
        <div className="gridRenderer" aria-hidden="true">
          <OpticalScene scene={scene} id={job.camera} hd={false} save={save} />
        </div>
      )}
    </>
  );
}
