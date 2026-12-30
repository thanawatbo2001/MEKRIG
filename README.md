# MEKRIG

MEKRIG เป็นเว็บแอปจำลองเครื่องจักร 3 มิติ ใช้ประกอบชิ้นส่วน กำหนดการเคลื่อนที่ ทดลองกล้องและเซนเซอร์ และนำเสนอการทำงานของเครื่อง รุ่นนี้อยู่ระหว่างทดสอบ ใช้ผลจำลองเพื่อวางแผนเท่านั้น การรับรองความปลอดภัยต้องตรวจเครื่องจริง

MEKRIG is a browser-based 3D machine simulator for arranging parts, sequencing motion and testing virtual cameras and sensors. This beta supports design reviews. Validate safety on the real equipment.

## ทดลองใช้งาน

เปิดด้วย Chrome หรือ Edge บนคอมพิวเตอร์ที่รองรับ WebGL 2 เลือก **ไฟล์ → ตัวอย่าง** แล้วกดเล่น ลองเพิ่มชิ้นส่วนหรือเปิดโมเดล STEP และ STL ของคุณเอง ผ่าน **ไฟล์ → นำเข้า CAD**

บันทึกโปรเจกต์เป็น JSON ก่อนย้ายเครื่อง ไฟล์อาจรวมข้อมูล CAD ต้นฉบับ ตรวจไฟล์ก่อนส่งต่อหรือแนบรายงานปัญหา ใช้ข้อมูลจำลองเมื่อต้องการให้คนอื่นทำซ้ำปัญหา

## Run locally

Use Node.js 22.12 or newer and npm. Run these commands from the directory containing `package.json`.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Use `/?new` for a blank project or `/?demo=trigger` for the sensor example. Choose **EN** to switch the interface to English.

## Build and install

```sh
npm run build
npm run preview
```

Serve the complete `dist/` directory at the root of a dedicated HTTPS origin or use localhost for testing. Serve `sw.js` as JavaScript and `.wasm` as `application/wasm`. Use **File → Install & use offline** for installation instructions and update checks. Open the installed app online once and wait for the offline status. Save work in each tab before closing all MEKRIG windows to activate a pending update.

Projects and recovery copies live on the device. Export JSON to move work between browsers or back it up. The exported file can contain CAD geometry. Share synthetic examples when reporting issues.

## Checks

- `npm run test:vision` checks the simulated cameras, triggers and assemblies.
- After a production build, run `node offline-test.mjs` and `node update-test.mjs` with Chrome installed. Set `CHROME_PATH` to a Chromium executable if needed.
- Set `PREVIOUS_DIST` to a previous production build directory for a cross-version project test.

## Licensing

Original MEKRIG code is available under the [ISC license](LICENSE). Keep the notice with copies and modifications. The STEP reader uses **Open CASCADE Technology** through occt-import-js. See [third-party notices and rebuilding instructions](THIRD_PARTY.md) and the generated file `dist/licenses.txt` when serving the compiled app.
