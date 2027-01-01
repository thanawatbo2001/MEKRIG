export const fields: Record<string, string> = {
  lens: "ชนิดเลนส์|Lens type",
  wd: "ระยะทำงาน WD|Working distance",
  fovW: "FOV กว้าง|FOV width",
  fovH: "FOV สูง|FOV height",
  tolerance: "คลาดเคลื่อน WD ±|WD tolerance ±",
  mount: "แนวเลนส์|Lens direction",
  lighting: "ไฟติดกล้อง|Built-in light",
  clearDiameter: "ช่องแสง Ø|Clear diameter",
  clearWidth: "ช่องแสงกว้าง|Clear width",
  rim: "ความหนาขอบ|Rim width",
  delay: "หน่วงถ่ายภาพ|Trigger delay",
  processing: "ประมวลผล|Processing",
  radius: "รัศมี|Radius",
  reach: "ระยะแขน|Reach",
  lift: "ระยะยก|Lift",
  length: "ยาว|Length",
  wall: "ความสูงขอบกล่อง|Bin wall height",
  width: "กว้าง|Width",
  height: "สูง|Height",
  profile: "หน้าตัด|Profile",
  bore: "ขนาดกระบอกสูบ Ø|Bore Ø",
  stroke: "ระยะชัก|Stroke",
  bar: "แรงดัน|Pressure",
  travel: "ตำแหน่งเริ่มต้น|Start position",
  speed: "ความเร็ว|Speed",
  acc: "เร่ง|Accel",
  dec: "ลดความเร็ว|Decel",
  angle: "มุม|Angle",
  stations: "สถานี|Stations",
  type: "ชนิด|Type",
  on: "สัญญาณ|Signal",
  requireHole: "ตรวจรูด้านล่าง|Bottom hole check",
  shape: "รูปทรง|Shape",
};
export const units: Record<string, string> = {
  delay: "ms",
  processing: "ms",
  speed: "mm/s",
  bar: "bar",
  acc: "mm/s²",
  dec: "mm/s²",
  angle: "°",
  stations: "",
  travel: "%",
};
export const options: Record<string, string[]> = {
  lens: ["CCTV", "Telecentric"],
  mount: ["ลง −Y|Down −Y", "ขึ้น +Y|Up +Y", "+X", "−X", "+Z", "−Z"],
  lighting: ["Coaxial", "Ring", "Square", "Backlight", "ไม่มี|None"],
  type: ["แสง|Photoelectric", "ตรวจจับระยะ|Proximity"],
  requireHole: ["ปิด|Off", "เปิด|On"],
  shape: [
    "กล่อง|Box",
    "ทรงกระบอก|Cylinder",
    "ทรงกระบอกเจาะรูด้านล่าง|Cylinder with blind bore",
  ],
  on: ["ปิด|Off", "เปิด|On"],
};

// Keep the stored schema intact. Round parts use length as the diameter and
// retain the last box width for switching back to a rectangular workpiece.
type Dimensions = Record<string, number>;
export function visibleField(k: number, d: Dimensions, key: string) {
  return !(k === 6 && d.shape && key === "width");
}
export function fieldLabel(
  k: number,
  d: Dimensions,
  key: string,
  fallback = fields[key],
) {
  if (k === 6 && d.shape && key === "length")
    return "เส้นผ่านศูนย์กลาง Ø|Diameter Ø";
  if (k === 4 && key === "angle") return "มุมต่อครั้ง|Angle per step";
  if (k === 4 && key === "stations") return "จำนวนสถานี|Stations";
  if ((k === 8 || k === 9) && key === "speed") return "ความเร็วที่ตั้ง|Set speed";
  if (k >= 10 && k <= 14 && key === "lift") return "ระยะยกชิ้นงาน|Transfer lift";
  if (key === "reach") {
    if (k === 10 || k === 14) return "ช่วง X/Z เริ่มต้น|Default X/Z span";
    if (k === 11 || k === 12) return "ความยาวแขนรวม|Total arm length";
    if (k === 13) return "ขนาดอ้างอิง Delta|Delta size reference";
  }
  return fallback;
}
export const workpieceWidth = (d: Dimensions) => (d.shape ? d.length : d.width);
export const boreDiameter = (d: number) => d * 0.42;
export const boreDepth = (h: number) => h * 0.6;

// A non-standard step in an existing project is a user override.
export const followsStations = (d: Dimensions) => d.angle === 360 / d.stations;
export function editSpec(d: Dimensions, key: string, value: number) {
  if (key !== "stations") return { ...d, [key]: value };
  // Catalog number inputs can be temporarily empty while typing.
  const linked = followsStations(d) || !Number.isFinite(d.angle);
  return {
    ...d,
    stations: value,
    angle: linked ? (value > 0 ? 360 / value : NaN) : d.angle,
  };
}
