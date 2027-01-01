import * as T from "three";

export const workspaceFov = 42;
export const frustumScale =
  2 * Math.tan(T.MathUtils.degToRad(workspaceFov / 2));
type WorkspaceCamera = T.PerspectiveCamera | T.OrthographicCamera;

// React Three Fiber uses CSS-pixel frustum dimensions for orthographic cameras.
// Match magnification at the orbit target, including after a pan or wheel zoom.
export function alternateCamera(
  camera: WorkspaceCamera,
  target: T.Vector3,
  { width, height }: { width: number; height: number },
) {
  const back = camera.position.clone().sub(target);
  let next: WorkspaceCamera;
  if (camera instanceof T.PerspectiveCamera) {
    next = new T.OrthographicCamera(
      -width / 2,
      width / 2,
      height / 2,
      -height / 2,
      camera.near,
      camera.far,
    );
    next.zoom = height / (frustumScale * back.length());
    // Zoom is independent of distance. Keep nearby objects in front of the eye.
    back.setLength(Math.max(2000, back.length()));
  } else {
    next = new T.PerspectiveCamera(
      workspaceFov,
      width / height,
      camera.near,
      camera.far,
    );
    back.setLength((camera.top - camera.bottom) / (camera.zoom * frustumScale));
  }
  next.position.copy(target).add(back);
  next.up.copy(camera.up);
  next.lookAt(target);
  next.updateProjectionMatrix();
  next.updateMatrixWorld();
  return next;
}
