# MEKRIG

MEKRIG เป็นเว็บแอปจำลองเครื่องจักร 3 มิติ ใช้ประกอบชิ้นส่วน กำหนดการเคลื่อนที่ ทดลองกล้องและเซนเซอร์ และนำเสนอการทำงานของเครื่อง รุ่นนี้อยู่ระหว่างทดสอบ ใช้ผลจำลองเพื่อวางแผนเท่านั้น การรับรองความปลอดภัยต้องตรวจเครื่องจริง

MEKRIG is a browser-based 3D machine simulator for arranging parts, sequencing motion and testing virtual cameras and sensors. This beta supports design reviews. Validate safety on the real equipment.

![MEKRIG showing the Delta robot, inspection camera and index table](docs/delta-sorter.webp)

**0.9.5 Beta** · [มีอะไรใหม่ / Release notes](CHANGELOG.md) · [คู่มือไฟล์ ZIP / ZIP instructions](docs/START.txt) · [License](LICENSE)

## ทดลองใช้งาน

หากดาวน์โหลดชุดพร้อมใช้ ให้แตก ZIP แล้วทำตาม START.txt เลือก **Open This Machine → เล่น** เพื่อดูหุ่นยนต์ Delta ตรวจชิ้นงาน 3 ชิ้นด้วยกล้องด้านล่าง จากนั้นแยกงานผ่านลงโต๊ะหมุนและงานเสียลงกล่อง

For the packaged release, extract the ZIP and follow START.txt. Select **Open This Machine → Play** to watch the robot inspect three parts. Use **EN** to switch languages. The simulator is designed for desktop Chrome or Edge with WebGL 2.

เปิดด้วย Chrome หรือ Edge บนคอมพิวเตอร์ที่รองรับ WebGL 2 เลือก **ไฟล์ → ตัวอย่าง** แล้วกดเล่น ลองเพิ่มชิ้นส่วนหรือเปิดโมเดล STEP และ STL ของคุณเอง ผ่าน **ไฟล์ → นำเข้า CAD**

บันทึกโปรเจกต์เป็น JSON ก่อนย้ายเครื่อง ไฟล์อาจรวมข้อมูล CAD ต้นฉบับ ตรวจไฟล์ก่อนส่งต่อหรือแนบรายงานปัญหา ใช้ข้อมูลจำลองเมื่อต้องการให้คนอื่นทำซ้ำปัญหา

## ลองโต๊ะหมุนและกล้อง / Index table and vision

เลือก **ไฟล์ → ตัวอย่าง → โต๊ะหมุน · ตรวจและคัดแยก OK / NG** แล้วกดเล่น หุ่นยนต์วางชิ้นงานที่สถานี 1 กล้องตรวจที่สถานี 2 และหุ่นยนต์อีกตัวแยกชิ้นงานที่สถานี 3 ลองคลิกตัวเลขเวลา พิมพ์ `6.25` แล้วกด Enter จะเห็นว่ากล้องตรวจแล้ว 1 ชิ้น แต่ยังไม่ได้คัดออก

กด **หยุด** แล้วเล่นจากต้นจนจบรอบในโหมด Auto จะได้ OK 2 ชิ้น NG 1 ชิ้น คัดแล้ว 3 ชิ้น การเลื่อนเวลากลางรอบไม่เพิ่มยอดสะสม ถ้ามีคำสั่ง **ยังรอ** ให้กดดูชื่อชิ้นงานและเลือกบล็อกตรวจเพื่อเปิดค่ากล้อง

Open **File → Examples → Index table · Vision sorting** or `/?demo=index-vision`. At 6.25 s the first part has been inspected but has not yet been sorted. Stop and play a full cycle in Auto to see two OK parts and one NG part. Open **Waiting** to investigate a stalled pickup and select the relevant inspection to view its camera settings.

## Run locally

Use Node.js 22.12 or newer and npm. Run these commands from the directory containing `package.json`.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Use `/?demo=sorter` for Delta inspection, `/?new` for a blank project or `/?demo=trigger` for the sensor example. Choose **EN** to switch the interface to English.

## Build and install

```sh
npm run build
npm run preview
```

Serve the complete `dist/` directory at the root of a dedicated HTTPS origin or use localhost for testing. Serve `sw.js` as JavaScript and `.wasm` as `application/wasm`. Use **File → Install & use offline** for installation instructions and update checks. Open the installed app online once and wait for the offline status. Save work in each tab before closing all MEKRIG windows to activate a pending update.

Projects and recovery copies live on the device. Export JSON to move work between browsers or back it up. The exported file can contain CAD geometry. Share synthetic examples when reporting issues.

## Web deployment

Cloudflare Pages reads the generated `dist/_headers`. Other hosts must send the equivalent HTTP headers themselves. The local Python quick start does not apply them. Keep the HTML script policies and allow same-origin worker and WebAssembly loads for STEP. The CAD worker uses Emscripten runtime bindings. Test a saved project offline after changing the policy.

## Checks

- `npm run test:vision` checks the simulated cameras, triggers and assemblies.
- After a production build, run `node offline-test.mjs` and `node update-test.mjs` with Chrome installed. Set `CHROME_PATH` to a Chromium executable if needed.
- Set `PREVIOUS_DIST` to a previous production build directory for a cross-version project test.

## Licensing

Original MEKRIG code is available under the [ISC license](LICENSE). Keep the notice with copies and modifications. The STEP reader uses **Open CASCADE Technology** through occt-import-js. See [third-party notices and rebuilding instructions](THIRD_PARTY.md) and the generated file `dist/licenses.txt` when serving the compiled app.

## Delta Sorter and product site

Run `npm run dev:site` for the landing page at `/website/`. Use `npm run build:release` to build the combined release. Serve the contents of `dist/` at the origin root. The product page lives at `/site/` and **Open This Machine** launches `/?demo=sorter`. The installable simulator keeps its existing root path. The product page is separate from the simulator's offline cache.

The sample feeds three silver cylinders to a Delta robot. A transfer to the upward-facing camera holds the part at the configured working distance. The simulated bottom-hole check uses the part shape, orientation, field of view and focus. It does not classify camera pixels. Two passing parts go to the six-station index table and one solid part goes to the reject bin. The sequence takes 18.08 seconds of simulated time. Load this project in a build supporting the sorter. Older builds do not recognize the new inspection and bin settings.

Run `npm run test:sorter` to verify project round-tripping, reach, camera results, motion and routing. The animated product page and simulator share the scene in `sorter.ts`.


## Reporting issues / แจ้งปัญหา

Include the version, browser, steps to reproduce, expected result and what happened. Use a synthetic project. Remove personal details and company data from screenshots and attachments.

ระบุรุ่น เบราว์เซอร์ ขั้นตอนที่ทำ ผลที่คาดหวัง และสิ่งที่เกิดขึ้น ใช้ชิ้นงานสมมติแทนไฟล์บริษัท ตรวจภาพและไฟล์แนบก่อนโพสต์

## Publish a version / ออกรุ่น

ใน GitHub เลือก **Actions → Publish MEKRIG → Run workflow** ใช้สาขา **main** แล้วกด **Run workflow** เพื่อยืนยัน ระบบอ่านเลขรุ่นจาก package.json ทดสอบ สร้าง ZIP และเผยแพร่ใน Releases โดยอัตโนมัติ ถ้าเลขรุ่นซ้ำ ระบบจะหยุดเพื่อรักษาไฟล์เดิม

Run **Publish MEKRIG** manually on main after the version, lockfile and release notes are merged. Pre-release versions such as 0.9.5-beta are marked accordingly. Normal pushes only update the website. If an interrupted upload leaves a draft, check its assets before retrying. To package locally on Linux, run `npm ci`, `npm run build:release` and `bash scripts/package-release.sh` in a clean checkout. The ZIP and checksum appear under `release/`.
