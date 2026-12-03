import { Request, Response } from "express";
import { DisciplineType } from "@prisma/client";
import { prisma } from "../database/db";
import AppError from "../utils/AppError";
import asyncDec from "../utils/asyncDec";

// Who may act on a sector: general captains on any sector, unit captains on
// their unit's sectors, regular captains on their own sector.
async function canManageSector(captain: any, baseName: string, suffixName: string) {
  if (!captain) return false;
  if (captain.type === "general") return true;
  if (captain.type === "unit") {
    const sector = await prisma.sector.findUnique({
      where: { baseName_suffixName: { baseName, suffixName } },
    });
    return sector?.unitCaptainId === captain.captainId;
  }
  return captain.rSectorBaseName === baseName && (captain.rSectorSuffixName ?? "") === suffixName;
}

const isHigher = (captain?: any) => captain?.type === "general" || captain?.type === "unit";

async function currentTermAndWeek() {
  const term = await prisma.term.findFirst({ orderBy: { termNumber: "desc" } });
  if (!term) throw new AppError(404, "No term found", "لا توجد فترة حالية");
  const weeks = await prisma.week.findMany({
    where: { termNumber: term.termNumber },
    orderBy: { weekNumber: "asc" },
  });
  // Current week = the last week that has already started
  const now = new Date();
  const started = weeks.filter((w) => w.startDate <= now);
  const currentWeek = started.length ? started[started.length - 1].weekNumber : weeks[0]?.weekNumber ?? 1;
  return { term, weeks, currentWeek };
}

// @desc   Scouts of a sector (not expelled) with their discipline counts
// @route  GET /api/discipline/sector?baseName=&suffixName=
async function getSectorDiscipline(req: Request, res: Response) {
  const baseName = String(req.query.baseName ?? "");
  const suffixName = String(req.query.suffixName ?? "");
  if (!baseName) throw new AppError(400, "Sector is required", "معلومات القطاع مطلوبة");
  if (!(await canManageSector(req.captain, baseName, suffixName))) {
    throw new AppError(403, "Not allowed for this sector", "ليس لديك صلاحية على هذا القطاع");
  }
  const { term } = await currentTermAndWeek();

  const scouts = await prisma.scout.findMany({
    where: { sectorBaseName: baseName, sectorSuffixName: suffixName, expelled: false },
    orderBy: { name: "asc" },
    select: {
      scoutId: true,
      name: true,
      Discipline: { select: { type: true, termNumber: true, note: true, createdAt: true }, orderBy: { createdAt: "desc" } },
    },
  });

  const body = scouts.map((s) => {
    const thisTerm = s.Discipline.filter((d) => d.termNumber === term.termNumber);
    return {
      scoutId: s.scoutId,
      name: s.name.trim(),
      warnings: s.Discipline.filter((d) => d.type === "warning").length,
      warningsThisTerm: thisTerm.filter((d) => d.type === "warning").length,
      honorCouncils: s.Discipline.filter((d) => d.type === "honorCouncil").length,
      termExcused: thisTerm.some((d) => d.type === "termExcuse"),
      last: s.Discipline[0] ?? null,
    };
  });

  res.status(200).json({ message: "Successful retrieval", body, termNumber: term.termNumber });
}

// @desc   Record an action on a scout
// @route  POST /api/discipline/scout/:scoutId  { type, note }
async function addDiscipline(req: Request, res: Response) {
  const scoutId = parseInt(req.params.scoutId);
  const type = req.body?.type as DisciplineType;
  const note = req.body?.note ? String(req.body.note).trim().slice(0, 1000) : null;

  if (!Object.values(DisciplineType).includes(type)) {
    throw new AppError(400, "Invalid action type", "نوع الإجراء غير صحيح");
  }
  const scout = await prisma.scout.findUnique({ where: { scoutId } });
  if (!scout) throw new AppError(404, "Scout not found", "الكشاف غير موجود");
  if (!(await canManageSector(req.captain, scout.sectorBaseName, scout.sectorSuffixName))) {
    throw new AppError(403, "Not allowed for this scout", "ليس لديك صلاحية على هذا الكشاف");
  }
  if (type === "unexpel" && !isHigher(req.captain)) {
    throw new AppError(403, "Only unit or general captains can reinstate", "إلغاء الرفد للقادة الأكبر فقط");
  }
  if (type === "unexpel" && !scout.expelled) {
    throw new AppError(400, "Scout is not expelled", "الكشاف ده مش مرفود");
  }
  if (type !== "unexpel" && scout.expelled) {
    throw new AppError(400, "Scout is expelled", "الكشاف ده مرفود");
  }

  const { term, weeks, currentWeek } = await currentTermAndWeek();

  const result = await prisma.$transaction(async (tx) => {
    let weeksMarked = 0;
    if (type === "termExcuse") {
      // Mark this week and every remaining week of the term as a term excuse
      // Weeks that already started keep any attendance already recorded
      const now = new Date();
      for (const w of weeks.filter((w) => w.weekNumber >= currentWeek)) {
        await tx.scoutAttendance.upsert({
          where: { scoutId_weekNumber_termNumber: { scoutId, weekNumber: w.weekNumber, termNumber: term.termNumber } },
          update: w.startDate <= now ? {} : { attendanceStatus: "termExecused" },
          create: { scoutId, weekNumber: w.weekNumber, termNumber: term.termNumber, attendanceStatus: "termExecused" },
        });
        weeksMarked++;
      }
    }
    if (type === "expel") {
      await tx.scout.update({ where: { scoutId }, data: { expelled: true, expelDate: new Date() } });
    }
    if (type === "unexpel") {
      await tx.scout.update({ where: { scoutId }, data: { expelled: false, expelDate: null } });
    }
    const action = await tx.scoutDiscipline.create({
      data: {
        scoutId,
        type,
        note,
        termNumber: term.termNumber,
        sectorBaseName: scout.sectorBaseName,
        sectorSuffixName: scout.sectorSuffixName,
        captainId: req.captain?.captainId ?? null,
      },
    });
    return { action, weeksMarked };
  });

  res.status(200).json({ message: "Saved", body: result.action, weeksMarked: result.weeksMarked });
}

// @desc   Full discipline log (all terms) for unit and general captains
// @route  GET /api/discipline/log?type=&termNumber=
async function getDisciplineLog(req: Request, res: Response) {
  if (!isHigher(req.captain)) {
    throw new AppError(403, "Only unit or general captains can see the log", "السجل متاح للقادة الأكبر فقط");
  }
  const where: any = {};
  if (req.query.type) where.type = String(req.query.type);
  if (req.query.termNumber) where.termNumber = parseInt(String(req.query.termNumber));

  if (req.captain?.type === "unit") {
    const sectors = await prisma.sector.findMany({ where: { unitCaptainId: req.captain.captainId } });
    where.OR = sectors.map((s) => ({ sectorBaseName: s.baseName, sectorSuffixName: s.suffixName }));
    if (!sectors.length) return res.status(200).json({ message: "Successful retrieval", body: [] });
  }

  const rows = await prisma.scoutDiscipline.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      Scout: { select: { name: true, expelled: true } },
      Captain: { select: { firstName: true, middleName: true } },
    },
  });
  const terms = Object.fromEntries((await prisma.term.findMany()).map((t) => [t.termNumber, t.termName]));

  res.status(200).json({
    message: "Successful retrieval",
    body: rows.map((r) => ({
      id: r.id,
      scoutId: r.scoutId,
      scoutName: r.Scout.name.trim(),
      scoutExpelled: r.Scout.expelled,
      type: r.type,
      note: r.note,
      termNumber: r.termNumber,
      termName: r.termNumber ? terms[r.termNumber] ?? null : null,
      sector: `${r.sectorBaseName} ${r.sectorSuffixName}`.trim(),
      captain: r.Captain ? `${r.Captain.firstName} ${r.Captain.middleName}`.trim() : null,
      createdAt: r.createdAt,
    })),
  });
}

const disciplineController = {
  getSectorDiscipline: asyncDec(getSectorDiscipline),
  addDiscipline: asyncDec(addDiscipline),
  getDisciplineLog: asyncDec(getDisciplineLog),
};

export default disciplineController;
