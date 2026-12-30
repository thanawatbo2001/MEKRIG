declare module "occt-import-js" {
  export default function init(options: { locateFile: () => string }): Promise<{
    ReadStepFile(
      bytes: Uint8Array,
      options: null,
    ): {
      success: boolean;
      meshes: {
        index: { array: number[] };
        attributes: {
          position: { array: number[] };
          normal?: { array: number[] };
        };
        brep_faces?: { first: number; last: number }[];
      }[];
    };
  }>;
}
