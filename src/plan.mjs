// Metres. +x east, +z south. Each rectangle includes its half-walls.
// A room's door faces the indicated direction. The east annex retains its original door on the corridor.
const data = [
  ["ADM", -6, 9, 6, 20, "S", "البهو والاستقبال", "Accueil", "Main lobby"],
  [
    "SMP",
    6,
    9,
    15,
    20,
    "W",
    "استقبال العينات",
    "Réception des échantillons",
    "Sample intake",
  ],
  ["STO", -15, 9, -6, 20, "E", "مخزن اللوازم", "Magasin", "Supplies"],
  ["TRN", -25, 9, -15, 20, "N", "قاعة التكوين", "Formation", "Training"],
  ["QMS", 15, 9, 25, 20, "N", "إدارة الجودة", "Qualité", "Quality office"],
  [
    "CHM",
    2.5,
    -7,
    14,
    5,
    "S",
    "التحاليل الفيزيوكيميائية",
    "Physico-chimie",
    "Physical chemistry",
  ],
  ["PRE", -14, -7, -2.5, 5, "S", "تحضير العينات", "Préparation", "Preparation"],
  ["WSH", -25, -1, -14, 5, "S", "غسل الزجاجيات", "Laverie", "Glassware wash"],
  ["MET", -25, -7, -14, -1, "N", "المترولوجيا", "Métrologie", "Metrology"],
  [
    "PHY",
    14,
    -1,
    25,
    5,
    "S",
    "التحاليل الفيزيائية",
    "Physique",
    "Physical testing",
  ],
  [
    "INS",
    14,
    -7,
    25,
    -1,
    "N",
    "التحاليل الآلية",
    "Instrumentation",
    "Instrumentation",
  ],
  [
    "SEN",
    -25,
    -20,
    -16,
    -11,
    "S",
    "التحاليل الحسّية",
    "Analyse sensorielle",
    "Sensory analysis",
  ],
  ["ICT", -16, -20, -11.5, -11, "S", "المعلوماتية", "Informatique", "IT"],
  ["MNT", -11.5, -20, -7, -11, "S", "الصيانة", "Maintenance", "Maintenance"],
  [
    "TEC",
    -7,
    -20,
    -2.5,
    -11,
    "S",
    "الخدمات التقنية",
    "Services techniques",
    "Utilities",
  ],
  [
    "CLD",
    2.5,
    -20,
    7,
    -11,
    "S",
    "التخزين المبرد",
    "Stockage au froid",
    "Cold storage",
  ],
  ["SAF", 7, -20, 11.5, -11, "S", "السلامة", "Sécurité", "Safety"],
  ["ENV", 11.5, -20, 16, -11, "S", "البيئة", "Environnement", "Environment"],
  ["WST", 16, -20, 20.5, -11, "S", "إدارة النفايات", "Déchets", "Waste"],
  [
    "MB",
    20.5,
    -20,
    35,
    -11,
    "S",
    "مخبر الأحياء الدقيقة",
    "Microbiologie",
    "Microbiology",
  ],
];
export const rooms = data.map(([id, x1, z1, x2, z2, side, ...name]) => ({
  id,
  x1,
  z1,
  x2,
  z2,
  side,
  name,
  doorX: id === "MB" ? 22.75 : (x1 + x2) / 2,
  x: (x1 + x2) / 2,
  z: (z1 + z2) / 2,
  area: (x2 - x1) * (z2 - z1),
}));
export const byId = Object.fromEntries(rooms.map((r) => [r.id, r]));
export const zones = {
  ...Object.fromEntries(rooms.map((r) => [r.id, r.name])),
  COR: ["الممر الداخلي", "Circulation", "Corridor"],
  EXT: ["الساحة الخارجية", "Parvis", "Forecourt"],
};
export const roomAt = (x, z) =>
  rooms.find((r) => x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2)?.id ||
  (Math.abs(x) > 25 || Math.abs(z) > 20 ? "EXT" : "COR");
export const stops = {
  MB: [21.86, -15.45, -Math.PI / 2, -0.06],
  WST: [18.25, -16.5, 0, -0.27],
  EXT: [0, 30, 0, 0.055],
  ADM: [0, 18, 0, -0.05],
  SMP: [10.5, 16.46, 0, -0.18],
  STO: [-10.5, 15.33, 0, -0.18],
  CHM: [7.8, 3.15, -0.155, -0.144],
  PRE: [-8.25, 2.29, 0, -0.22],
  COR: [0.1, 7, 0, -0.04],
  EXIT: [0, -23, Math.PI, 0],
};
for (const r of rooms)
  if (!stops[r.id])
    stops[r.id] = [
      r.x,
      r.z + (r.side === "N" ? -1.4 : 1.4),
      r.side === "N" ? Math.PI : 0,
      -0.14,
    ];
// Door viewpoints remain on the corridor side, so a visit can start before crossing.
export const viewpoints = {
  "PH-01": [4.36, -2.58, 0, -0.27],
  "BAL-S": [12.85, 18.54, 0, -0.24],
  "STO-N": [-10.5, 6.65, Math.PI, 0.09],
  "MB-ENTRY": [22.75, -8.95, 0, 0.005],
  "MB-REG": [24.22, -16.75, 0, -0.18],
  "MB-REV": [33.5, -16.64, 0, -0.18],
  "MB-OPT1": [28.3, -15.45, 0, -0.16],
  "MB-OPT2": [30.56, -15.45, 0, -0.16],
  "MB-OPT3": [28.3, -15.45, Math.PI, -0.16],
  "MB-OPT4": [30.56, -15.45, Math.PI, -0.16],
};
export const routes = [
  [
    "#1177c1",
    "العاملون",
    "Personnel",
    "People",
    [
      [0, 24],
      [0, 7],
      [-8, 7],
      [-8, 2],
    ],
  ],
  [
    "#dc5d1c",
    "العينات",
    "Échantillons",
    "Samples",
    [
      [0, 22],
      [0, 14.5],
      [10.5, 14.5],
      [10.5, 7],
      [8.25, 7],
      [8.25, 1],
    ],
  ],
  [
    "#099c85",
    "اللوازم النظيفة",
    "Matériel propre",
    "Clean supply",
    [
      [-8.3, 14.8],
      [-10.5, 14.8],
      [-10.5, 7],
      [8.25, 7],
      [8.25, 2],
    ],
  ],
  [
    "#8c51c6",
    "الأدوات المستعملة",
    "Matériel utilisé",
    "Used items",
    [
      [8.25, 2],
      [8.25, 7],
      [-19.5, 7],
      [-19.5, 2],
    ],
  ],
  [
    "#b6255d",
    "النفايات",
    "Déchets",
    "Waste",
    [
      [8.25, -2],
      [8.25, -9],
      [18.25, -9],
      [18.25, -15],
    ],
  ],
  [
    "#47a8c8",
    "الهواء",
    "Air",
    "Air",
    [
      [-4.75, -16],
      [-4.75, -8],
      [7, -8],
      [7, -1],
    ],
  ],
  [
    "#485fc8",
    "المياه",
    "Eau",
    "Water",
    [
      [-5, -22],
      [-5, -5],
      [12, -5],
      [12, 0],
    ],
  ],
  [
    "#f29b29",
    "الغازات",
    "Gaz",
    "Gas",
    [
      [28, -4],
      [19, -4],
      [11, -4],
    ],
  ],
  [
    "#865131",
    "الكهرباء",
    "Électricité",
    "Power",
    [
      [-4, -23],
      [-4, -10],
      [21, -10],
      [21, 3],
    ],
  ],
  [
    "#148343",
    "الإخلاء",
    "Évacuation",
    "Exit",
    [
      [8.25, 3],
      [8.25, 6.5],
      [26.5, 6.5],
      [30, 6.5],
      [30, 25],
    ],
  ],
];
// Explicit slots prevent interpenetrating props. Height is surface elevation.
export const surfaces = {
  SMP: { x: 10.5, z: 13.82, y: 0.94, room: "SMP", n: 5 },
  CHM: { x: 9.55, z: 0.45, y: 0.94, room: "CHM", n: 4 },
  STO: { x: -8.3, z: 13.35, y: 0.94, room: "STO", n: 5 },
  shelf: { x: -12.54, z: 13.14, y: 1.21, room: "STO", n: 3, inside: "cabinet" },
  tray: { x: -8.3, z: 13.4, y: 0.693, room: "STO", n: 3, inside: "drawer" },
  PRE: { x: -8.25, z: 0, y: 0.94, room: "PRE", n: 6 },
};
export const slots = (id, open = {}) => {
  const t = surfaces[id];
  return Array.from({ length: t.n }, (_, i) => [
    t.x + (i - (t.n - 1) / 2) * 0.26,
    t.y,
    t.z + (id === "tray" && open.drawer ? 0.49 : 0),
  ]);
};
export const objects = {
  sample: [
    "عينة الماء",
    "Échantillon",
    "Water sample",
    "SMP",
    2,
    "500 mL · TH",
  ],
  beaker: ["كأس مخبرية", "Bécher", "Beaker", "STO", 3, "250 mL"],
  flask: ["دورق مخروطي", "Erlenmeyer", "Conical flask", "shelf", 1, "250 mL"],
  amber: [
    "قارورة عنبرية",
    "Flacon ambré",
    "Amber bottle",
    "shelf",
    0,
    "100 mL",
  ],
  pipette: [
    "ماصة حجمية",
    "Pipette jaugée",
    "Volumetric pipette",
    "tray",
    1,
    "25 mL",
  ],
  vial: ["قارورة فارغة", "Flacon vide", "Empty vial", "CHM", 3, "100 mL"],
  cylinder: ["مخبار مدرّج", "Éprouvette", "Cylinder", "PRE", 1, "100 mL"],
};
export const initialObjects = () =>
  Object.fromEntries(
    Object.entries(objects).map(([id, o]) => [id, [o[3], o[4]]]),
  );
export function transfer(w, id, to) {
  if (!Object.hasOwn(objects, id)) return false;
  const [from] = w.items[id],
    t = surfaces[to];
  if (
    (to === "tray" && id !== "pipette") ||
    (id === "pipette" && to === "shelf")
  )
    return false;
  if (from === to || (surfaces[from]?.inside && !w.open[surfaces[from].inside]))
    return false;
  if (to === "hand") {
    if (w.hand) return false;
    w.hand = id;
    w.items[id] = ["hand", 0];
    return true;
  }
  if (!t || (t.inside && !w.open[t.inside])) return false;
  const i = slots(to).findIndex(
    (_, i) => !Object.values(w.items).some(([s, k]) => s === to && k === i),
  );
  if (i < 0) return false;
  if (w.hand === id) w.hand = null;
  w.items[id] = [to, i];
  return true;
}
// Swept motion split in pieces shorter than the avatar radius. Axis sliding.
export function touches(x, z, b, r = 0.29) {
  const dx = Math.max(0, Math.abs(x - b.x) - b.w / 2),
    dz = Math.max(0, Math.abs(z - b.z) - b.d / 2);
  return dx * dx + dz * dz < r * r;
}
export function blocked(x, z, walls, open) {
  return (
    Math.abs(x) > 39 ||
    z > 39 ||
    z < -31 ||
    walls.some((b) => !(b.door && open[b.door]) && touches(x, z, b))
  );
}
export function move(p, dx, dz, walls, open) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
  for (let i = 0; i < n; i++) {
    if (!blocked(p[0] + dx / n, p[1], walls, open)) p[0] += dx / n;
    if (!blocked(p[0], p[1] + dz / n, walls, open)) p[1] += dz / n;
  }
}
export function lineOfSight(p, x, z, walls, open, ignore) {
  const n = Math.ceil(Math.hypot(p[0] - x, p[1] - z) / 0.09);
  for (let i = 1; i < n; i++)
    if (
      walls.some(
        (b) =>
          b.partition &&
          (!b.door || (!open[b.door] && b.door !== ignore)) &&
          touches(
            p[0] + ((x - p[0]) * i) / n,
            p[1] + ((z - p[1]) * i) / n,
            b,
            0.02,
          ),
      )
    )
      return false;
  return true;
}

// Horizontal reach to the target centre. Door controls work from either side.
export const reach = 3.42;
export function proximity(p, t, walls, open, zone = roomAt(...p)) {
  if (t.disabled || (t.type !== "door" && roomAt(t.x, t.z) !== zone))
    return null;
  const distance = Math.hypot(t.x - p[0], t.z - p[1]);
  if (distance > reach || !lineOfSight(p, t.x, t.z, walls, open, t.id))
    return null;
  return distance;
}
