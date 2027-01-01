import { useEffect, useLayoutEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import type { OrbitControls } from "three-stdlib";
import * as T from "three";
import { frustumScale } from "./projection";

export type ViewTools = {
  groups: Map<number, T.Group>;
  footprint: boolean;
  fit: React.MutableRefObject<() => void>;
  canHide: boolean;
  blocked: boolean;
  canPick: (id: number, restore: boolean) => boolean;
  togglePart: (id: number) => void;
};

// Surface is the first child. Nested parts have their own entries. Do not
// include transform handles, sensor rays, working envelopes or edge overlays.
export function visitMeshes(
  groups: ViewTools["groups"],
  include: (id: number) => boolean,
  visit: (m: T.Mesh, id: number) => void,
) {
  for (const [id, root] of groups) {
    const surface = root.children[0];
    if (!surface || !include(id)) continue;
    surface.updateWorldMatrix(true, true);
    surface.traverse((node) => {
      if (
        node instanceof T.Mesh &&
        node.material instanceof T.MeshStandardMaterial
      )
        visit(node, id);
    });
  }
}

function frameVisible(
  camera: T.PerspectiveCamera | T.OrthographicCamera,
  orbit: OrbitControls,
  groups: ViewTools["groups"],
  height: number,
  isolated: boolean,
  footprint: boolean,
) {
  const bounds = new T.Box3(),
    tmp = new T.Box3();
  visitMeshes(
    groups,
    (id) => footprint || !!groups.get(id)?.children[0]?.visible,
    (mesh) => {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      bounds.union(
        tmp.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld),
      );
    },
  );
  // Frame the station labels without including them in footprint or picking.
  if (!footprint) {
    for (const root of groups.values()) {
      const labels = root.children.find(
        (child) => child.name === "indexStations",
      );
      if (labels) bounds.expandByObject(labels);
    }
  }
  if (bounds.isEmpty()) return;
  const center = bounds.getCenter(new T.Vector3());
  const backwards = camera.getWorldDirection(new T.Vector3()).negate();
  const inv = camera.quaternion.clone().invert();
  const ortho = camera instanceof T.OrthographicCamera;
  const tanY = ortho
    ? 1
    : Math.tan(T.MathUtils.degToRad(camera.getEffectiveFOV() / 2));
  const tanX =
    tanY *
    (ortho
      ? (camera.right - camera.left) / (camera.top - camera.bottom)
      : camera.aspect);
  const padding = Math.max(0.42, 1 - (footprint ? 310 : 160) / height);
  // Allow extra room for the restore bar below the isolated model.
  const bottom = isolated ? Math.max(0.35, 1 - 260 / height) : padding;
  let extent = ortho ? 15 * frustumScale : 30;
  for (let i = 0; i < 8; i++) {
    const v = new T.Vector3(
      i & 1 ? bounds.max.x : bounds.min.x,
      i & 2 ? bounds.max.y : bounds.min.y,
      i & 4 ? bounds.max.z : bounds.min.z,
    )
      .sub(center)
      .applyQuaternion(inv);
    extent = Math.max(
      extent,
      (ortho ? 0 : v.z) +
        Math.max(
          Math.abs(v.x) / (tanX * (footprint ? 0.76 : 0.9)),
          Math.abs(v.y) / (tanY * (v.y < 0 ? bottom : padding)),
          camera.near * 2,
        ),
    );
  }
  // Parallel rays only depend on the projected width and height, not on
  // corner depth. Move back far enough for the nearest face to remain visible.
  const diagonal = bounds.getSize(new T.Vector3()).length();
  const distance = ortho ? Math.max(2000, diagonal) : extent;
  if (ortho) {
    camera.zoom = (camera.top - camera.bottom) / (2 * extent);
    orbit.minZoom = Math.min(orbit.minZoom, camera.zoom / 1.5);
  }
  orbit.maxDistance = Math.max(15000, distance * 1.5);
  camera.far = Math.max(30000, distance * 2 + diagonal);
  camera.updateProjectionMatrix();
  orbit.target.copy(center);
  camera.position.copy(center).addScaledVector(backwards, distance);
  orbit.update();
}

export function useViewportKeys(
  tools: ViewTools,
  orbit: React.RefObject<OrbitControls | null>,
) {
  const { gl, camera, invalidate } = useThree();
  const latest = useRef(tools);
  useLayoutEffect(() => {
    latest.current = tools;
  });
  useEffect(() => {
    const canvas = gl.domElement;
    let pointer: T.Vector2 | null = null;
    const remember = (e: PointerEvent) => {
      pointer = new T.Vector2(e.clientX, e.clientY);
    };
    const leave = () => {
      pointer = null;
    };
    const fit = () => {
      if (orbit.current) {
        frameVisible(
          camera,
          orbit.current,
          latest.current.groups,
          canvas.clientHeight,
          !!canvas.closest("section")?.querySelector(".soloBar"),
          latest.current.footprint,
        );
        invalidate();
      }
    };
    tools.fit.current = fit;
    function key(e: KeyboardEvent) {
      const state = latest.current;
      if (
        state.blocked ||
        e.defaultPrevented ||
        e.isComposing ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target instanceof Element &&
          e.target.closest(
            "input,textarea,select,[contenteditable=true],[role=menu]",
          )) ||
        document.querySelector(".commandBar .commands,.veil")
      )
        return;
      if (!e.shiftKey && (e.code === "KeyF" || e.key.toLowerCase() === "f")) {
        e.preventDefault();
        if (!e.repeat) fit();
        return;
      }
      if (
        e.key !== "Tab" ||
        !pointer ||
        !state.canHide ||
        document.elementFromPoint(pointer.x, pointer.y) !== canvas
      )
        return;
      const rect = canvas.getBoundingClientRect();
      const ray = new T.Raycaster();
      ray.setFromCamera(
        new T.Vector2(
          ((pointer.x - rect.left) * 2) / rect.width - 1,
          1 - ((pointer.y - rect.top) * 2) / rect.height,
        ),
        camera,
      );
      let hit = 0;
      const hits: T.Intersection[] = [];
      // Shift+Tab tests hidden meshes directly without unhiding them for normal clicks.
      visitMeshes(
        state.groups,
        (id) => state.canPick(id, e.shiftKey),
        (mesh, id) => {
          hits.length = 0;
          mesh.raycast(ray, hits);
          for (const h of hits)
            if (h.distance < ray.far) {
              hit = id;
              ray.far = h.distance;
            }
        },
      );
      if (!hit) return;
      e.preventDefault();
      if (!e.repeat) state.togglePart(hit);
    }
    canvas.addEventListener("pointermove", remember);
    canvas.addEventListener("pointerleave", leave);
    document.addEventListener("focusin", leave);
    window.addEventListener("blur", leave);
    window.addEventListener("keydown", key);
    return () => {
      canvas.removeEventListener("pointermove", remember);
      canvas.removeEventListener("pointerleave", leave);
      document.removeEventListener("focusin", leave);
      window.removeEventListener("blur", leave);
      window.removeEventListener("keydown", key);
    };
  }, [camera, gl, invalidate, orbit, tools.fit]);
}
