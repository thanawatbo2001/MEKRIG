# MEKRIG 0.9.5 Beta

## สิ่งที่เปลี่ยน
- เพิ่มตัวอย่างโต๊ะหมุนพร้อมหุ่นยนต์ SCARA สองตัว กล้องตรวจที่สถานี 2 และคัดแยกตามผลของชิ้นงานแต่ละชิ้นที่สถานี 3 เลือกทิศหมุนและเปิดปิดเลขสถานีกับลูกศรได้
- แยกยอดตรวจและยอดคัด พร้อมแสดงสาเหตุที่รอและทางลัดไปยังการตั้งค่ากล้อง เลือกพิมพ์เวลาหรือลากแถบเพื่อย้อนดูเหตุการณ์ได้
- เพิ่มมุมมอง Orthographic สำหรับเทียบขนาดโดยระยะลึกไม่มีผลต่อขนาดที่เห็น
- เพิ่มเมนูคลิกขวาและการจัดการหลายพาร์ท ปรับหน่วยแกนหุ่นยนต์ ขนาดทรงกระบอก และคำอธิบายความเร็วรางป้อน
- เพิ่มทางเลือกดาวน์โหลดสำเนาเมื่อเขียนไฟล์โดยตรงไม่สำเร็จ สำรองงานเดิมเป็น JSON ก่อนอัปเดต

## Highlights
- Try the dual-SCARA example with inspection at station 2 and per-part sorting at station 3. Choose rotation direction and toggle station labels and the direction arrow.
- Track inspections and completed sorts separately. Follow waiting actions to camera settings, enter an exact time or drag the playhead.
- Compare dimensions in Orthographic view, use context menus for multiple parts and see clearer robot units, cylinder dimensions and feeder speed estimates.
- Download a copy if direct saving fails. Back up existing projects as JSON before updating.

# MEKRIG 0.9.4 Beta

- เว็บบน Cloudflare Pages จำกัดการเชื่อมต่อของแอปไว้ที่โดเมนเดียวกันและป้องกันการฝังหน้าเว็บในเฟรม
- งานที่มี CAD จะพักบันทึกอัตโนมัติทั้งโปรเจกต์จนกว่าจะอนุญาตให้เก็บ CAD ในเบราว์เซอร์ บันทึก JSON ก่อนปิดงานและตรวจสิทธิ์ก่อนส่งต่อ เพราะไฟล์รวมต้นฉบับ CAD แม้ซ่อนพาร์ทไว้
- Cloudflare Pages restricts app network connections to the same origin and blocks framing. Updated Thai and English prompts explain when autosave pauses and what the exported JSON contains. The project format is unchanged.

# MEKRIG 0.9.3 Beta

## สิ่งที่ลองได้
- เปิด **ไฟล์ → ตัวอย่าง → Delta · Bottom Vision → Index / NG** แล้วกดเล่น ภายใน 18.08 วินาทีของเวลาจำลอง ชิ้นงานมีรู 2 ชิ้นลงโต๊ะหมุน ชิ้นตัน 1 ชิ้นลงกล่อง
- เปลี่ยนลำดับชิ้นงานได้ หุ่นยนต์วางที่จุดเดิมหลังโต๊ะหมุนและเรียงชิ้นงานในกล่องตามระดับ
- เลื่อนดูขั้นตอนทำงานบนหน้าเว็บ เลือกช่วงเวลา ดูผลตรวจ และเปิดเครื่องตัวอย่างในแอป

สำรองงานเป็น JSON ก่อนอัปเดต เปิดไฟล์งานเดิมจากรุ่น 0.9.2 ได้ งานที่ใช้กล้องตรวจรูและกล่องแบบใหม่ควรเปิดด้วยรุ่น 0.9.3 ขึ้นไป การตรวจรูจำลองจากรูปทรงและตำแหน่งกล้อง

## What to try
- Open **File → Examples → Delta · Bottom Vision → Index / NG** and press Play. In 18.08 simulated seconds, two bored cylinders reach the index table and one solid cylinder drops into the bin.
- Change the part sequence to test fixed-position loading and stacked rejects. The camera checks geometry, orientation, field of view and focus. It does not process real camera images.
- Scrub through the product tour and open the same editable machine in the simulator.

Export a JSON backup before updating. Projects from 0.9.2 can be opened here. Use 0.9.3 or later for projects using the new inspection or bin settings.
