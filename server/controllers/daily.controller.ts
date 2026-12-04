import { Request, Response } from "express";
import { AttendanceStatus } from "@prisma/client";
import { prisma } from "../database/db";
import AppError from "../utils/AppError";
import asyncDec from "../utils/asyncDec";
import { canManageSector } from "../utils/sectorAccess";

// Daily attendance + one daily score + fines, for sectors in "daily score mode"
// (الجوالة، اعداد قادة). A week is worth DAILY_MAX: attending gives the site's
// usual 20 attendance points (10 when excused) and the rest of the daily score
// is stored in the weekly evaluation, split over clothes/notebook/participation,
// so totals everywhere (grades, ranking) equal the daily score.
const DAILY_MAX = 50;
// Bonus: attending scouts can be given more than DAILY_MAX, up to this
const BONUS_MAX = 100;
const EXCUSED_DEFAULT = 25;
const attendancePoints = (s: string) => (s === "attended" ? 20 : s === "execused" || s === "termExecused" ? 10 : 0);

function splitEval(rest: number) {
  const r = Math.max(0, Math.round(rest));
  const base = Math.floor(r / 3);
  const extra = r - base * 3; // 0..2, given to clothes then notebook
  return { clothes: base + (extra > 0 ? 1 : 0), notebook: base + (extra > 1 ? 1 : 0), participation: base };
}

async function loadSector(req: Request, baseName: string, suffixName: string) {
  if (!baseName) throw new AppError(400, "Sector is required", "القطاع مطلوب");
  const sector = await prisma.sector.findUnique({ where: { baseName_suffixName: { baseName, suffixName } } });
  if (!sector || sector.archived) throw new AppError(404, "Sector not found", "القطاع غير موجود");
  if (!sector.dailyScoreMode) {
    throw new AppError(400, "This sector doesn't use the daily score page", "القطاع ده مش بيستخدم صفحة التقييم اليومي");
  }
  if (!(await canManageSector(req.captain, baseName, suffixName))) {
    throw new AppError(403, "Not allowed for this sector", "ليس لديك صلاحية على هذا القطاع");
  }
  return sector;
}

// @route GET /api/daily?baseName=&suffixName=&weekNumber=&termNumber=
async function getDaily(req: Request, res: Response) {
  const baseName = String(req.query.baseName ?? "");
  const suffixName = String(req.query.suffixName ?? "");
  await loadSector(req, baseName, suffixName);

  const term = req.query.termNumber
    ? { termNumber: parseInt(String(req.query.termNumber)) }
    : await prisma.term.findFirst({ orderBy: { termNumber: "desc" } });
  if (!term) throw new AppError(404, "No term", "لا توجد فترة");
  const termNumber = term.termNumber;
  const weekNumber = parseInt(String(req.query.weekNumber));
  if (!weekNumber) throw new AppError(400, "Week is required", "الأسبوع مطلوب");

  const scouts = await prisma.scout.findMany({
    where: { sectorBaseName: baseName, sectorSuffixName: suffixName, expelled: false },
    orderBy: [{ patrol: "asc" }, { name: "asc" }],
    select: {
      scoutId: true,
      name: true,
      patrol: true,
      gender: true,
      photoUpdatedAt: true,
      ScoutAttendance: { where: { termNumber, weekNumber }, select: { attendanceStatus: true } },
      ScoutWeeklyEval: { where: { termNumber, weekNumber } },
      Fines: { where: { termNumber, weekNumber }, select: { reason: true } },
    },
  });

  const usedReasons = await prisma.scoutFine.groupBy({
    by: ["reason"],
    where: { Scout: { sectorBaseName: baseName, sectorSuffixName: suffixName } },
    _count: true,
    orderBy: { _count: { reason: "desc" } },
  });

  const rows = scouts.map((s) => {
    const status = s.ScoutAttendance[0]?.attendanceStatus ?? null;
    const ev = s.ScoutWeeklyEval[0];
    const score = status ? attendancePoints(status) + (ev ? ev.clothes + ev.notebook + ev.participation : 0) : null;
    return {
      scoutId: s.scoutId,
      name: s.name.trim(),
      patrol: s.patrol,
      gender: s.gender,
      photoUpdatedAt: s.photoUpdatedAt,
      status,
      score,
      fines: s.Fines.map((f) => f.reason),
    };
  });

  res.status(200).json({
    message: "Successful retrieval",
    body: {
      termNumber,
      weekNumber,
      dailyMax: DAILY_MAX,
      bonusMax: BONUS_MAX,
      excusedDefault: EXCUSED_DEFAULT,
      patrols: [...new Set(rows.map((r) => r.patrol).filter(Boolean))].sort(),
      fineReasons: usedReasons.map((r) => r.reason),
      rows,
    },
  });
}

// @route POST /api/daily  { baseName, suffixName, weekNumber, termNumber?, records: [{ scoutId, status, score, fines }] }
async function saveDaily(req: Request, res: Response) {
  const { baseName = "", suffixName = "", weekNumber: wk, termNumber: tn, records } = req.body || {};
  await loadSector(req, String(baseName), String(suffixName ?? ""));

  const term = tn ? { termNumber: parseInt(tn) } : await prisma.term.findFirst({ orderBy: { termNumber: "desc" } });
  if (!term) throw new AppError(404, "No term", "لا توجد فترة");
  const termNumber = term.termNumber;
  const weekNumber = parseInt(wk);
  const week = await prisma.week.findUnique({ where: { weekNumber_termNumber: { weekNumber, termNumber } } });
  if (!week) throw new AppError(404, "Week not found", "الأسبوع غير موجود");
  if (!Array.isArray(records) || !records.length) throw new AppError(400, "Nothing to save", "مفيش بيانات للحفظ");

  // Only scouts of this sector can be saved through it
  const ids = records.map((r: any) => parseInt(r.scoutId));
  const valid = new Set(
    (
      await prisma.scout.findMany({
        where: { scoutId: { in: ids }, sectorBaseName: baseName, sectorSuffixName: suffixName ?? "", expelled: false },
        select: { scoutId: true },
      })
    ).map((s) => s.scoutId),
  );

  let saved = 0;
  await prisma.$transaction(
    async (tx) => {
      for (const r of records) {
        const scoutId = parseInt(r.scoutId);
        if (!valid.has(scoutId)) continue;
        const status = r.status as AttendanceStatus;
        if (!["attended", "execused", "absent", "termExecused"].includes(status)) continue;
        const key = { scoutId, weekNumber, termNumber };

        await tx.scoutAttendance.upsert({
          where: { scoutId_weekNumber_termNumber: key },
          update: { attendanceStatus: status },
          create: { ...key, attendanceStatus: status },
        });

        const max = status === "attended" ? BONUS_MAX : status === "absent" ? 0 : EXCUSED_DEFAULT;
        const score = Math.min(max, Math.max(0, Number(r.score) || 0));
        const evalParts = splitEval(score - attendancePoints(status));
        await tx.scoutWeeklyEval.upsert({
          where: { scoutId_weekNumber_termNumber: key },
          update: evalParts,
          create: { ...key, ...evalParts },
        });

        await tx.scoutFine.deleteMany({ where: key });
        const fines = (Array.isArray(r.fines) ? r.fines : [])
          .map((f: any) => String(f).trim().slice(0, 255))
          .filter(Boolean);
        if (fines.length) {
          await tx.scoutFine.createMany({
            data: fines.map((reason: string) => ({ ...key, reason, captainId: req.captain?.captainId ?? null })),
          });
        }
        saved++;
      }
    },
    { maxWait: 20000, timeout: 60000 },
  );

  res.status(200).json({ message: "Saved", saved });
}

// @route PATCH /api/daily/patrol  { scoutId, patrol }
async function setPatrol(req: Request, res: Response) {
  const scoutId = parseInt(req.body?.scoutId);
  const patrol = req.body?.patrol ? String(req.body.patrol).trim().slice(0, 100) : null;
  const scout = await prisma.scout.findUnique({ where: { scoutId } });
  if (!scout) throw new AppError(404, "Scout not found", "الكشاف غير موجود");
  if (!(await canManageSector(req.captain, scout.sectorBaseName, scout.sectorSuffixName))) {
    throw new AppError(403, "Not allowed", "ليس لديك صلاحية على هذا الكشاف");
  }
  await prisma.scout.update({ where: { scoutId }, data: { patrol } });
  res.status(200).json({ message: "Saved" });
}

const dailyController = {
  getDaily: asyncDec(getDaily),
  saveDaily: asyncDec(saveDaily),
  setPatrol: asyncDec(setPatrol),
};

export default dailyController;
