import { Color, Vector4, type MeshStandardMaterial } from "three";
import type { MountedLight } from "./lightMount";
import type { Part } from "./model";
import { isVisionLight, RING_LIGHT } from "./visionLogic";

export const defaultOutput = { enabled: true, power: 75, color: "#ffffff" };

export function validOutput(part: Part) {
  const output = part.lightOutput;
  return (
    output === undefined ||
    (isVisionLight(part.k) &&
      output !== null &&
      typeof output.enabled === "boolean" &&
      Number.isFinite(output.power) &&
      output.power >= 0 &&
      output.power <= 100 &&
      typeof output.color === "string" &&
      /^#[0-9a-f]{6}$/i.test(output.color))
  );
}

// The feed uses opticalView. In its coordinates the lens is at the origin,
// all mounted exits face -Z, and scene distances are in camera-local mm.
// xy = mid-ring radii or half-aperture, z = exit distance, w = rim/radius.
export function writeLamp(light: MountedLight, shape: Vector4, flux: Color) {
  const { enabled, color, power } = light.lightOutput ?? defaultOutput;
  const ring = light.k === RING_LIGHT;
  const radius = ring
    ? (light.d.clearDiameter + light.d.rim) / 2
    : light.d.clearWidth / 2;
  shape.set(
    radius * light.size[0],
    radius * light.size[2],
    light.lightDistance,
    ring ? light.d.rim / radius : 0,
  );
  // Relative gain per type compensates for glancing vs normal incidence.
  // These are preview settings, not a calibration in lux.
  flux
    .set(color)
    .multiplyScalar(enabled ? (power / 100) * (ring ? 9 : 0.95) : 0);
}

// Reuse the standard Three.js material's direct diffuse/specular response.
// The normal, receiver depth and view vector come from the actual fragment,
// including for a tilted workpiece and for orthographic (telecentric) views.
const illumination = /* glsl */ `
for (int lamp = 0; lamp < LAMP_COUNT; ++lamp) {
  vec4 shape = lampShape[lamp];
  vec3 flux = lampFlux[lamp];
  float gap = -geometryPosition.z - shape.z;
  if (gap <= 0.0 || max3(flux) <= 0.0) continue;
  directLight.visible = true;
  if (shape.w == 0.0) {
    // A coaxial beam splitter gives a nearly parallel square field.
    // Spread the edges and conserve power as the footprint grows.
    vec2 spread = vec2(0.08 * gap);
    vec2 extent = shape.xy + spread;
    vec2 offset = abs(geometryPosition.xy);
    vec2 beam = 1.0 - smoothstep(shape.xy, extent, offset);
    vec2 ratio = shape.xy / (shape.xy + 0.5 * spread);
    directLight.direction = vec3(0.0, 0.0, 1.0);
    directLight.color = flux * (beam.x * beam.y * ratio.x * ratio.y);
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir,
              geometryClearcoatNormal, material, reflectedLight);
  } else {
    // Integrate a diffuse annulus. Each patch contributes projected area
    // over squared distance, softened by patch size near the diffuser.
    float area = 2.0 * PI * shape.x * shape.y * shape.w / float(RING_SAMPLES);
    for (int i = 0; i < RING_SAMPLES; ++i) {
      float angle = (float(i) + 0.5) * 2.0 * PI / float(RING_SAMPLES);
      vec2 source = shape.xy * vec2(cos(angle), sin(angle));
      vec3 ray = vec3(source - geometryPosition.xy, gap);
      float d2 = dot(ray, ray);
      directLight.direction = ray * inversesqrt(d2);
      directLight.color = flux * (area * directLight.direction.z / (d2 + area / PI));
      RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir,
                geometryClearcoatNormal, material, reflectedLight);
    }
  }
}
`;

// Lamp edits update shared uniforms. Only changing the number of sources or
// the sampling quality requires another shader variant.
export function lampField(count: number, hd: boolean) {
  const shapes = Array.from({ length: count }, () => new Vector4());
  const flux = Array.from({ length: count }, () => new Color());
  const samples = hd ? 16 : 8;
  const onBeforeCompile: MeshStandardMaterial["onBeforeCompile"] = (shader) => {
    shader.uniforms.lampShape = { value: shapes };
    shader.uniforms.lampFlux = { value: flux };
    const anchor = "#include <lights_fragment_begin>";
    shader.fragmentShader =
      `
      #define LAMP_COUNT ${count}
      #define RING_SAMPLES ${samples}
      uniform vec4 lampShape[LAMP_COUNT];
      uniform vec3 lampFlux[LAMP_COUNT];
    ` + shader.fragmentShader.replace(anchor, anchor + "\n" + illumination);
  };
  return {
    update(lights: MountedLight[]) {
      lights.forEach((light, i) => writeLamp(light, shapes[i], flux[i]));
    },
    onBeforeCompile,
    customProgramCacheKey: () => "vision-lamps-" + count + "-" + samples,
  };
}
