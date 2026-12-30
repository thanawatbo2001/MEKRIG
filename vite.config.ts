import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig(({ mode, command }) => {
  const privateDemo = command === "serve" || mode === "local-demo";
  return {
    publicDir: false,
    build: {
      license: privateDemo ? false : { fileName: "bundle-licenses.json" },
    },
    plugins: [
      tailwind(),
      {
        name: "exclude-local-cad",
        enforce: "pre",
        load(id) {
          // Stop Vite from even discovering sample asset URLs in a shareable build.
          if (!privateDemo && id.endsWith("/localSample.ts"))
            return "export default undefined;";
        },
        generateBundle(_, files) {
          if (
            !privateDemo &&
            Object.keys(files).some((name) =>
              /\.(step|stp|stl|igs|iges|sldprt|sldasm)$/i.test(name),
            )
          )
            this.error("A CAD asset was included in a shareable build.");
        },
      },
    ],
  };
});
