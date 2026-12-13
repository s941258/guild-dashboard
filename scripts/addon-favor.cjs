// 產生天崩助手的木箱資料（addon/TianBeng/FavorData.lua）
// 來源：data/favor.json（木箱可以裝哪些材料）＋ 材料名稱 → 物品編號
// 用法：node scripts/addon-favor.cjs <names.json>
//   names.json 是 ah-data 分支的物品名稱對照；拍賣場沒出現過的材料寫在 MANUAL 裡。
// 插件裡只放物品編號和數量（遊戲本身的資料），價格在遊戲裡讀 Auctionator。
const fs = require("fs");
const path = require("path");

const MANUAL = {
  "一把銅螺栓": 4359,
  "真銀轉換器": 10560,
  "黃金參": 13464,
};

const root = path.join(__dirname, "..");
const favor = JSON.parse(fs.readFileSync(path.join(root, "data/favor.json"), "utf8"));
const namesFile = process.argv[2];
if (!namesFile) { console.error("用法：node scripts/addon-favor.cjs <names.json>"); process.exit(1); }
const names = JSON.parse(fs.readFileSync(namesFile, "utf8"));

const byName = new Map(Object.entries(MANUAL));
for (const [id, v] of Object.entries(names)) {
  const n = Array.isArray(v) ? v[0] : v;
  if (typeof n === "string" && !byName.has(n)) byName.set(n, Number(id));
}

const q = (s) => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
const missing = new Set();
const lines = [];
let crates = 0;
for (const [cat, list] of Object.entries(favor.crates || {})) {
  for (const c of list) {
    const fills = [];
    for (const f of c.fills) {
      const mats = [];
      for (const part of f.split("、")) {
        const m = part.trim().match(/^(.+?)\s+(\d+)$/);
        if (!m) continue;
        const id = byName.get(m[1].trim());
        if (!id) { missing.add(m[1].trim()); continue; }
        mats.push(`{ ${id}, ${Number(m[2])}, ${q(m[1].trim())} }`);
      }
      if (mats.length) fills.push(`{ ${mats.join(", ")} }`);
    }
    lines.push(`  { cat = ${q(cat)}, name = ${q(c.name)}, level = ${Number(c.level) || 0}, fills = {\n    ${fills.join(",\n    ")},\n  } },`);
    crates++;
  }
}
if (missing.size) {
  console.error("這些材料對不到物品編號，請加進 MANUAL：" + [...missing].join("、"));
  process.exit(1);
}

const out = `-- 天崩助手：遭攔截的木箱資料（自動產生，請勿手動修改）
-- 產生方式：node scripts/addon-favor.cjs <names.json>
-- 資料整理自公會網站「商人貢獻點」分頁（${favor.updated}）；只含物品編號與數量，價格在遊戲裡讀 Auctionator。
local ADDON, ns = ...
ns.FavorData = {
  updated = ${q(favor.updated)},
  crates = {
${lines.join("\n")}
  },
}
`;
fs.writeFileSync(path.join(root, "addon/TianBeng/FavorData.lua"), out);
console.log(`木箱 ${crates} 個，已寫入 addon/TianBeng/FavorData.lua`);
