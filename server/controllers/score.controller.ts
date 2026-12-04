import { Request, Response } from "express";
import { prisma } from "../database/db";
import AppError from "../utils/AppError";
import asyncDec from "../utils/asyncDec";

function resolveSector(req: Request, baseName?: string, suffixName?: string) {
  const user = req.captain as any;
  if (!user) {
    throw new AppError(401, "Unauthorized", "غير مصرح");
  }
  if (user.type === "regular") {
    return {
      baseName: user.rSectorBaseName as string,
      suffixName: (user.rSectorSuffixName ?? "") as string,
    };
  }
  if (!baseName) {
    return {
      baseName: (user.rSectorBaseName ?? "") as string,
      suffixName: (user.rSectorSuffixName ?? "") as string,
    };
  }
  return {
    baseName,
    suffixName: suffixName ?? "",
  };
}

function attendancePoints(status?: string | null): number {
  if (status === "attended") return 20;
  if (status === "execused" || status === "termExecused") return 10;
  return 0;
}

async function getScoresOverview(req: Request, res: Response) {
  const { baseName: qBase, suffixName: qSuffix, weekNumber: qWeek } =
    req.query as {
      baseName?: string;
      suffixName?: string;
      weekNumber?: string;
    };

  const { baseName, suffixName } = resolveSector(req, qBase, qSuffix);
  if (!baseName) {
    throw new AppError(400, "Sector is required", "القطاع مطلوب");
  }

  const currentTerm = await prisma.term.findFirst({
    orderBy: { termNumber: "desc" },
  });

  if (!currentTerm) {
    return res.status(200).json({
      term: null,
      weeks: [],
      selectedWeek: 1,
      scouts: [],
      masses: [],
    });
  }

  const weeks = await prisma.week.findMany({
    where: { termNumber: currentTerm.termNumber },
    orderBy: { weekNumber: "asc" },
  });

  const selectedWeek = qWeek
    ? parseInt(qWeek, 10)
    : weeks[0]?.weekNumber || 1;

  const scouts = await prisma.scout.findMany({
    where: {
      sectorBaseName: baseName,
      sectorSuffixName: suffixName,
      expelled: false,
    },
    orderBy: { name: "asc" },
    select: {
      scoutId: true,
      name: true,
      phoneNumber: true,
      gender: true,
      photoUpdatedAt: true,
    },
  });

  const scoutIds = scouts.map((s) => s.scoutId);

  const [attendances, evals, masses] = await Promise.all([
    prisma.scoutAttendance.findMany({
      where: {
        termNumber: currentTerm.termNumber,
        scoutId: { in: scoutIds },
      },
    }),
    prisma.scoutWeeklyEval.findMany({
      where: {
        termNumber: currentTerm.termNumber,
        scoutId: { in: scoutIds },
      },
    }),
    prisma.mass.findMany({
      where: {
        termNumber: currentTerm.termNumber,
        sectorBaseName: baseName,
        sectorSuffixName: suffixName,
      },
      include: {
        MassAttendance: {
          select: { scoutId: true, score: true },
        },
      },
      orderBy: { massId: "asc" },
    }),
  ]);

  // Only weeks that have started and weren't cancelled (e.g. exam weeks) count
  // towards totals; a term excuse fills future weeks ahead of time.
  const now = new Date();
  const countedWeeks = new Set(
    weeks.filter((w) => !w.cancelled && w.startDate <= now).map((w) => w.weekNumber),
  );

  const attMap = new Map<string, string>();
  const attCounts = new Map<number, { att: number; exc: number; pts: number }>();

  for (const a of attendances) {
    attMap.set(`${a.scoutId}_${a.weekNumber}`, a.attendanceStatus);
    if (!countedWeeks.has(a.weekNumber)) continue;
    const cur = attCounts.get(a.scoutId) || { att: 0, exc: 0, pts: 0 };
    if (a.attendanceStatus === "attended") cur.att++;
    if (
      a.attendanceStatus === "execused" ||
      a.attendanceStatus === "termExecused"
    ) {
      cur.exc++;
    }
    cur.pts += attendancePoints(a.attendanceStatus);
    attCounts.set(a.scoutId, cur);
  }

  const evalMap = new Map<
    string,
    { clothes: number; notebook: number; participation: number }
  >();
  const evalPts = new Map<number, number>();

  for (const e of evals) {
    evalMap.set(`${e.scoutId}_${e.weekNumber}`, {
      clothes: e.clothes,
      notebook: e.notebook,
      participation: e.participation,
    });
    if (!countedWeeks.has(e.weekNumber)) continue;
    const pts = e.clothes + e.notebook + e.participation;
    evalPts.set(e.scoutId, (evalPts.get(e.scoutId) || 0) + pts);
  }

  const massCounts = new Map<number, number>();
  const massPts = new Map<number, number>();
  let totalMassPoints = 0;
  for (const m of masses) {
    const fullPts = m.points ?? 20;
    totalMassPoints += fullPts;
    for (const ma of m.MassAttendance) {
      const earned = ma.score !== null && ma.score !== undefined ? ma.score : fullPts;
      if (earned > 0) {
        massCounts.set(ma.scoutId, (massCounts.get(ma.scoutId) || 0) + 1);
      }
      massPts.set(ma.scoutId, (massPts.get(ma.scoutId) || 0) + earned);
    }
  }

  const maxPossibleScore = countedWeeks.size * 100 + totalMassPoints;

  const formattedScouts = scouts.map((s) => {
    const ac = attCounts.get(s.scoutId) || { att: 0, exc: 0, pts: 0 };
    const ePts = evalPts.get(s.scoutId) || 0;
    const mCount = massCounts.get(s.scoutId) || 0;
    const mPts = massPts.get(s.scoutId) || 0;
    const totalScore = ac.pts + ePts + mPts;

    const weekStatus = attMap.get(`${s.scoutId}_${selectedWeek}`) || null;
    const weekAttScore = attendancePoints(weekStatus);
    const weekEval = evalMap.get(`${s.scoutId}_${selectedWeek}`) || {
      clothes: 0,
      notebook: 0,
      participation: 0,
    };
    const weekScore =
      weekAttScore +
      weekEval.clothes +
      weekEval.notebook +
      weekEval.participation;

    return {
      scoutId: s.scoutId,
      name: s.name,
      phoneNumber: s.phoneNumber,
      gender: s.gender,
      photoUpdatedAt: s.photoUpdatedAt,
      attendedCount: ac.att,
      excusedCount: ac.exc,
      massesCount: mCount,
      totalScore,
      maxPossibleScore,
      weekStatus,
      weekAttScore,
      clothes: weekEval.clothes,
      notebook: weekEval.notebook,
      participation: weekEval.participation,
      weekScore,
    };
  });

  const formattedMasses = masses.map((m) => {
    const fullPts = m.points ?? 20;
    const scoutScores: Record<number, number> = {};
    for (const ma of m.MassAttendance) {
      scoutScores[ma.scoutId] =
        ma.score !== null && ma.score !== undefined ? ma.score : fullPts;
    }
    return {
      massId: m.massId,
      title: m.title,
      date: m.date,
      points: fullPts,
      attendedScoutIds: m.MassAttendance.map((ma) => ma.scoutId),
      scoutScores,
    };
  });

  res.status(200).json({
    term: currentTerm,
    weeks,
    selectedWeek,
    scouts: formattedScouts,
    masses: formattedMasses,
  });
}

function clampScore(val: unknown): number {
  const n = Math.round(Number(val) || 0);
  return Math.max(0, Math.min(100, n));
}

async function upsertWeeklyEval(req: Request, res: Response) {
  const { weekNumber, records } = req.body as {
    weekNumber: number;
    records: {
      scoutId: number;
      clothes: number;
      notebook: number;
      participation: number;
    }[];
  };

  if (!weekNumber || !Array.isArray(records) || records.length === 0) {
    throw new AppError(400, "Invalid evaluation data", "بيانات التقييم غير صالحة");
  }

  const currentTerm = await prisma.term.findFirst({
    orderBy: { termNumber: "desc" },
  });

  if (!currentTerm) {
    throw new AppError(404, "No active term", "لا توجد فترة حالية");
  }

  await prisma.$transaction(
    records.map((r) => {
      const clothes = clampScore(r.clothes);
      const notebook = clampScore(r.notebook);
      const participation = clampScore(r.participation);
      return prisma.scoutWeeklyEval.upsert({
        where: {
          scoutId_weekNumber_termNumber: {
            scoutId: Number(r.scoutId),
            weekNumber: Number(weekNumber),
            termNumber: currentTerm.termNumber,
          },
        },
        update: { clothes, notebook, participation },
        create: {
          scoutId: Number(r.scoutId),
          weekNumber: Number(weekNumber),
          termNumber: currentTerm.termNumber,
          clothes,
          notebook,
          participation,
        },
      });
    }),
  );

  res.status(200).json({ message: "Evaluations saved" });
}

async function createMass(req: Request, res: Response) {
  const { baseName: qBase, suffixName: qSuffix, title, date, points } = req.body as {
    baseName?: string;
    suffixName?: string;
    title: string;
    date?: string;
    points?: number;
  };

  const { baseName, suffixName } = resolveSector(req, qBase, qSuffix);
  if (!baseName || !title?.trim()) {
    throw new AppError(400, "Title and sector are required", "اسم النشاط والقطاع مطلوبان");
  }

  const parsedPoints =
    points !== undefined && points !== null && !isNaN(Number(points))
      ? Math.max(0, Math.round(Number(points)))
      : 20;

  const currentTerm = await prisma.term.findFirst({
    orderBy: { termNumber: "desc" },
  });

  if (!currentTerm) {
    throw new AppError(404, "No active term", "لا توجد فترة حالية");
  }

  const mass = await prisma.mass.create({
    data: {
      title: title.trim(),
      date: date ? new Date(date) : null,
      points: parsedPoints,
      termNumber: currentTerm.termNumber,
      sectorBaseName: baseName,
      sectorSuffixName: suffixName,
    },
  });

  res.status(201).json({ mass });
}

async function deleteMass(req: Request, res: Response) {
  const massId = parseInt(req.params.massId, 10);
  if (isNaN(massId)) {
    throw new AppError(400, "Invalid massId", "معرف القداس غير صالح");
  }

  const existing = await prisma.mass.findUnique({ where: { massId } });
  if (!existing) {
    throw new AppError(404, "Mass not found", "القداس غير موجود");
  }

  const user = req.captain as any;
  if (
    user.type === "regular" &&
    (existing.sectorBaseName !== user.rSectorBaseName ||
      existing.sectorSuffixName !== (user.rSectorSuffixName ?? ""))
  ) {
    throw new AppError(403, "Forbidden", "غير مصرح بحذف قداس قطاع آخر");
  }

  await prisma.mass.delete({ where: { massId } });
  res.status(200).json({ message: "Mass deleted" });
}

async function saveMassAttendance(req: Request, res: Response) {
  const massId = parseInt(req.params.massId, 10);
  const { scoutIds, records } = req.body as {
    scoutIds?: number[];
    records?: { scoutId: number; score: number }[];
  };

  if (isNaN(massId) || (!Array.isArray(scoutIds) && !Array.isArray(records))) {
    throw new AppError(400, "Invalid data", "بيانات غير صالحة");
  }

  const existing = await prisma.mass.findUnique({ where: { massId } });
  if (!existing) {
    throw new AppError(404, "Mass not found", "النشاط غير موجود");
  }

  const user = req.captain as any;
  if (
    user.type === "regular" &&
    (existing.sectorBaseName !== user.rSectorBaseName ||
      existing.sectorSuffixName !== (user.rSectorSuffixName ?? ""))
  ) {
    throw new AppError(403, "Forbidden", "غير مصرح بتعديل نشاط قطاع آخر");
  }

  const maxPts = existing.points ?? 20;
  const rowsToInsert = Array.isArray(records)
    ? records
        .map((r) => ({
          massId,
          scoutId: Number(r.scoutId),
          score: Math.max(0, Math.min(maxPts, Math.round(Number(r.score) || 0))),
        }))
        .filter((r) => r.score > 0)
    : (scoutIds || []).map((scoutId) => ({
        massId,
        scoutId: Number(scoutId),
        score: maxPts,
      }));

  await prisma.$transaction([
    prisma.massAttendance.deleteMany({ where: { massId } }),
    ...(rowsToInsert.length > 0
      ? [
          prisma.massAttendance.createMany({
            data: rowsToInsert,
            skipDuplicates: true,
          }),
        ]
      : []),
  ]);

  res.status(200).json({ message: "Activity attendance saved" });
}

export default {
  getScoresOverview: asyncDec(getScoresOverview),
  upsertWeeklyEval: asyncDec(upsertWeeklyEval),
  createMass: asyncDec(createMass),
  deleteMass: asyncDec(deleteMass),
  saveMassAttendance: asyncDec(saveMassAttendance),
};

