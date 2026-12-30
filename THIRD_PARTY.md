# MEKRIG third-party notices

MEKRIG uses **Open CASCADE Technology (OCCT)** to read STEP models in a Web Worker.
The ISC license applies to original MEKRIG code. Third-party components retain
their own licenses. The production build includes the notices and license texts
in `licenses.txt`. Keep this file with the deployed application.

## STEP import

- [occt-import-js 0.0.23 source](https://github.com/kovacsv/occt-import-js/tree/c2148e54b456b571238d35cac037d304053d64b2) uses GNU LGPL 2.1.
- [OCCT source pinned by that release](https://github.com/Open-Cascade-SAS/OCCT/tree/d2abb6d844231cb8f29be6894440874a4700e4a5) uses GNU LGPL 2.1 with the [Open CASCADE exception](licenses/OCCT_LGPL_EXCEPTION.txt).
- The upstream package provides the JavaScript loader, WebAssembly module, build scripts and license files. The app loads the module via `cadWorker.ts`.

To replace or modify the STEP reader, check out the linked wrapper revision.
Place the linked OCCT source tree under its `occt/` directory at the pinned
revision. Use the wrapper's CMake instructions and Emscripten 3.1.69.
On Windows the upstream scripts are `tools/setup_emscripten_win.bat` and
`tools/build_wasm_win_dist.bat`. After running `npm ci` in MEKRIG, replace
both `occt-import-js.js` and `occt-import-js.wasm` under
`node_modules/occt-import-js/dist/` with the rebuilt pair. Run `npm run build`
and test STEP import in a fresh browser profile. Repeat after reinstalling
dependencies. Changes to the library and reverse engineering for debugging
those changes are permitted under the LGPL.

When distributing binaries, provide the corresponding library source,
build instructions and the application material needed for relinking under
the LGPL. Retain a matching source copy alongside each distribution.

## Other components

Vite collects license text for the bundled browser packages. The build also
includes the license of Tailwind CSS and the STEP components above.
React Three Fiber 9.8.2 declares MIT in its package metadata. Its npm package
omits the license file, so the [upstream MIT license](https://github.com/pmndrs/react-three-fiber/blob/master/LICENSE)
is included in `licenses/react-three-fiber.txt`. React's MIT notice covers
the React reconciler bundled with the renderer.
