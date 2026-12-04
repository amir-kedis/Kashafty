// Import patrols (الرهط) and weekly fines (الغرامات) for a daily-mode sector
// from its Google Sheet export. Attendance/scores were imported earlier.
// Usage: set -a; . ./.env.production; set +a; node prisma/import-daily-sheet.js <xlsx> "<baseName>" [--dry]
const ExcelJS = require("exceljs");
const { PrismaClient } = require("@prisma/client");

const [file, baseName] = process.argv.slice(2);
const suffixName = "";
const dry = process.argv.includes("--dry");
const TERM = 5;
const TERM_START = Date.UTC(2026, 8, 17);
const REASON_FIX = { "تاخير": "تأخير" };
const norm = (s) => String(s || "").trim().replace(/[ـً-ٟ]/g, "").replace(/[أإآ]/g, "ا")
  .replace(/[ىئ]/g, "ي").replace(/ة/g, "ه").replace(/چ/g, "ج").replace(/\s+/g, " ");
const val = (c) => { let v = c.value; if (v && typeof v === "object" && !(v instanceof Date)) v = v.result ?? v.text ?? ""; return v; };
const prisma = new PrismaClient({ datasources: { db: { url: process.env.PROD_DB_URL } } });

(async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const scouts = await prisma.scout.findMany({ where: { sectorBaseName: baseName, sectorSuffixName: suffixName, expelled: false } });
  const find = (name) => {
    const k = norm(name);
    let m = scouts.filter((s) => norm(s.name) === k);
    if (m.length !== 1) m = scouts.filter((s) => norm(s.name).startsWith(k) || k.startsWith(norm(s.name)));
    if (m.length !== 1) { const w = k.split(" "); m = scouts.filter((s) => { const b = norm(s.name).split(" "); return w.length >= 2 && b[0] === w[0] && b[1] === w[1]; }); }
    return m.length === 1 ? m[0] : null;
  };

  // Patrols and gender (columns found by their header, the two sheets differ)
  const patrols = []; const unmatched = [];
  const data = wb.getWorksheet("البيانات");
  const colOf = (title) => { let c = null; data.getRow(1).eachCell((cell, i) => { if (String(val(cell)).trim() === title) c = i; }); return c; };
  const NAME = colOf("الاسم الثلاثي") || 2, PATROL = colOf("الرهط"), GENDER = colOf("النوع");
  const GENDERS = { "ولد": "male", "بنت": "female" };
  data.eachRow((r, i) => {
    if (i === 1) return; const name = String(val(r.getCell(NAME)) || "").trim(); if (!name) return;
    const s = find(name);
    const patrol = PATROL ? String(val(r.getCell(PATROL)) || "").trim() || null : undefined;
    const gender = GENDER ? GENDERS[String(val(r.getCell(GENDER)) || "").trim()] : undefined;
    if (!s) unmatched.push(name); else patrols.push({ scoutId: s.scoutId, name: s.name, patrol, gender });
  });

  // Fines: header row has dates, one column per week
  const ws = wb.getWorksheet("الغرامات"); const cols = [];
  ws.getRow(1).eachCell((c, col) => { const v = val(c); if (v instanceof Date) { const d = Date.UTC(v.getFullYear(), v.getMonth(), v.getDate()); cols.push({ col, weekNumber: Math.round((d - TERM_START) / (7 * 86400000)) + 1 }); } });
  const fines = [];
  ws.eachRow((r, i) => {
    if (i === 1) return; const name = String(val(r.getCell(2)) || "").trim(); if (!name) return; const s = find(name); if (!s) return;
    for (const { col, weekNumber } of cols) String(val(r.getCell(col)) || "").split(/[،,\n]/).map((x) => x.trim()).filter(Boolean)
      .forEach((reason) => fines.push({ scoutId: s.scoutId, weekNumber, termNumber: TERM, reason: REASON_FIX[reason] || reason }));
  });

  const byPatrol = {}; patrols.forEach((p) => (byPatrol[p.patrol] = (byPatrol[p.patrol] || 0) + 1));
  const byGender = {}; patrols.forEach((p) => (byGender[p.gender || "?"] = (byGender[p.gender || "?"] || 0) + 1));
  console.log("gender from sheet:", JSON.stringify(byGender));
  const byWeek = {}; fines.forEach((f) => (byWeek[f.weekNumber] = (byWeek[f.weekNumber] || 0) + 1));
  console.log(`site scouts: ${scouts.length} | matched: ${patrols.length} | unmatched: ${unmatched.join("، ") || "-"}`);
  console.log("patrols:", JSON.stringify(byPatrol), "| fines:", fines.length, "by week:", JSON.stringify(byWeek));
  const noPatrol = scouts.filter((s) => !patrols.some((p) => p.scoutId === s.scoutId)).map((s) => s.name.trim());
  console.log("on site but not in sheet:", noPatrol.join("، ") || "-");
  if (dry) return prisma.$disconnect();

  await prisma.$transaction(async (tx) => {
    for (const p of patrols) {
      const data = {};
      if (p.patrol !== undefined) data.patrol = p.patrol;
      if (p.gender) data.gender = p.gender;
      if (Object.keys(data).length) await tx.scout.update({ where: { scoutId: p.scoutId }, data });
    }
    await tx.scoutFine.deleteMany({ where: { termNumber: TERM, scoutId: { in: scouts.map((s) => s.scoutId) } } });
    if (fines.length) await tx.scoutFine.createMany({ data: fines });
  }, { maxWait: 20000, timeout: 60000 });
  console.log("Imported.");
  await prisma.$disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
