import { useEffect, useMemo } from "react";
import * as T from "three";
import type { Part } from "./model";
import { indexSign, stationAngle } from "./indexTable";

function draw(p: Part) {
  const canvas = document.createElement("canvas");
  const resolution = p.d.stations > 16 ? 1024 : 512;
  canvas.width = canvas.height = resolution;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(resolution / 2, resolution / 2);
  ctx.scale(resolution / 360, resolution / 360);
  const n = p.d.stations;
  if (p.indexTable?.numbers !== false) {
    const radius = Math.min(17, 440 / n);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold " + radius * 1.17 + "px Arial, sans-serif";
    for (let i = 1; i <= n; i++) {
      const a = stationAngle(p, i);
      const x = 155 * Math.cos(a),
        z = -155 * Math.sin(a);
      ctx.beginPath();
      ctx.arc(x, z, radius, 0, Math.PI * 2);
      ctx.fillStyle = i === 1 ? "#075dd6" : "#122e47";
      ctx.fill();
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = "#c0ecff";
      ctx.stroke();
      ctx.fillStyle = "white";
      ctx.fillText(String(i), x, z + radius * 0.06);
    }
  }
  if (p.indexTable?.arrow !== false) {
    ctx.scale(1, -indexSign(p));
    ctx.strokeStyle = ctx.fillStyle = "#0074cf";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, 61, -0.75, 1.23);
    ctx.stroke();
    ctx.rotate(1.23);
    ctx.beginPath();
    ctx.moveTo(48, -2);
    ctx.lineTo(74, -2);
    ctx.lineTo(61, 17);
    ctx.closePath();
    ctx.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

// Sibling of the selectable surface. Guides never enter the camera, picking
// or measurement geometry. Use the design pose even during timeline scrubbing.
export function IndexGuides({
  part,
  opacity,
}: {
  part: Part;
  opacity: number;
}) {
  const map = useMemo(
    () => draw(part),
    [
      part.d.stations,
      part.d.angle,
      part.indexTable?.clockwise,
      part.indexTable?.numbers,
      part.indexTable?.arrow,
    ],
  );
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh
      name={part.indexTable?.numbers === false ? "" : "indexStations"}
      rotation-x={-Math.PI / 2}
      position-y={84}
      raycast={() => {}}
      renderOrder={1}
    >
      <planeGeometry args={[360, 360]} />
      <meshBasicMaterial
        map={map}
        transparent
        opacity={opacity}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}
