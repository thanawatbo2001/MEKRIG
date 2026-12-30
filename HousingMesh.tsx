import { DoubleSide } from "three";
import { housingPose, type Housing } from "./housing";

export function HousingMesh({ model }: { model: Housing }) {
  const { position, rotation, scale } = housingPose(model);
  return (
    <mesh
      geometry={model.asset.geo}
      position={position}
      rotation={rotation}
      scale={scale}
      castShadow
      receiveShadow
    >
      <meshStandardMaterial
        color={model.color}
        side={DoubleSide}
        metalness={0.32}
        roughness={0.44}
      />
    </mesh>
  );
}
