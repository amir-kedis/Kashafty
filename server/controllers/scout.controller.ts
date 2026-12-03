import { NextFunction, Request, Response } from "express";
import { prisma } from "../database/db";
import { Gender } from "@prisma/client";
import AppError from "../utils/AppError";
import asyncDec from "../utils/asyncDec";
import getScoutByName from "../utils/getScoutsByName";

// =================================================
// TODO: This module needs testing
// =================================================

interface GetScoutsInSectorRequest extends Request {
  query: {
    sectorBaseName: string;
    sectorSuffixName: string;
  };
}

interface GetScoutsInUnitRequest extends Request {
  params: {
    unitCaptainId: string;
  };
}

interface UpdateScoutRequest extends Request {
  params: {
    scoutId: string;
  };
  body: {
    name: string;
    address?: string;
    phoneNumber?: string;
    gender?: string;
    sectorBaseName: string;
    sectorSuffixName: string;
    birthDate?: string;
    enrollDate?: string;
  };
}

interface InsertScoutRequest extends Request {
  body: {
    name: string;
    address?: string;
    phoneNumber?: string;
    gender?: string;
    sectorBaseName: string;
    sectorSuffixName: string;
    birthDate?: string;
    enrollDate?: string;
  };
}

// Get all scouts

async function getAllScouts(req: Request, res: Response) {
  let scouts, count;
  if (req.query.name) {
    scouts = await getScoutByName(req.query.name as string, {});
    count = scouts ? 1 : 0;
  } else {
    scouts = await prisma.scout.findMany({ where: { expelled: false, Sector: { archived: false } } });
    count = scouts.length;
  }

  if (!scouts) {
    throw new AppError(404, "No scouts found", "لم يتم العثور على كشافين");
  }

  res.status(200).json({
    message: "Successful retrieval",
    body: scouts,
    count,
  });
}

// Get scouts in a specific sector

async function getScoutsInSector(req: GetScoutsInSectorRequest, res: Response) {
  const { sectorBaseName, sectorSuffixName } = req.query;

  const result = await prisma.scout.findMany({
    where: {
      sectorBaseName: sectorBaseName,
      sectorSuffixName: sectorSuffixName,
      expelled: false,
    },
    orderBy: {
      name: "asc",
    },
  });

  res.status(200).json({
    message: "Successful retrieval",
    body: result,
    count: result.length,
  });
}

// Get scouts in a specific unit
async function getScoutsInUnit(req: GetScoutsInUnitRequest, res: Response) {
  const { unitCaptainId } = req.params;

  const result = await prisma.scout.findMany({
    where: {
      expelled: false,
      Sector: {
        unitCaptainId: parseInt(unitCaptainId),
        archived: false,
      },
    },
    orderBy: {
      name: "asc",
    },
  });

  res.status(200).json({
    message: "Successful retrieval",
    body: result,
    count: result.length,
  });
}

// Get a specific scout by ID

async function getScout(req: Request, res: Response) {
  const { scoutId: id } = req.params;
  
  if (!id || isNaN(parseInt(id))) {
    throw new AppError(400, 'Invalid scout ID', 'معرف الكشاف غير صالح');
  }
  
  const scout = await prisma.scout.findUnique({
    where: {
      scoutId: parseInt(id),
    },
    include: {
      Sector: true,
    },
  });
  
  if (!scout) {
    throw new AppError(404, 'Scout not found', 'لم يتم العثور على الكشاف');
  }
  
  return res.status(200).json({
    message: 'Scout retrieved successfully',
    arabicMessage: 'تم استرجاع بيانات الكشاف بنجاح',
    body: scout,
  });
}

// Update a specific scout by ID
async function updateScout(req: UpdateScoutRequest, res: Response) {
  const { scoutId } = req.params;
  const {
    name,
    address,
    phoneNumber,
    gender,
    sectorBaseName,
    sectorSuffixName,
    birthDate,
    enrollDate,
  } = req.body;

  const enrollDateParsed = enrollDate ? new Date(enrollDate) : null;
  const birthDateParsed = birthDate ? new Date(birthDate) : null;

  const scout = await prisma.scout.update({
    where: {
      scoutId: parseInt(scoutId),
    },
    data: {
      name,
      address,
      phoneNumber,
      gender: gender === "male" ? Gender.male : Gender.female,
      sectorBaseName,
      sectorSuffixName,
      enrollDate: enrollDateParsed,
      birthDate: birthDateParsed,
    },
  });

  res.status(200).json({
    message: "Successful update",
    body: scout,
  });
}

// Insert a new scout
async function insertScout(req: InsertScoutRequest, res: Response) {
  const {
    name,
    address,
    phoneNumber,
    gender,
    sectorBaseName,
    sectorSuffixName,
    birthDate,
    enrollDate,
  } = req.body;

  if (req.captain?.type === "regular") {
    if (
      !req.captain.rSectorBaseName ||
      req.captain.rSectorSuffixName === null ||
      req.captain.rSectorSuffixName === undefined
    ) {
      throw new AppError(
        403,
        "You must be assigned to a sector to add a scout",
        "يجب تعيين القطاع الخاص بك لإضافة كشاف",
      );
    }

    if (
      sectorBaseName !== req.captain.rSectorBaseName ||
      (sectorSuffixName || "") !== (req.captain.rSectorSuffixName || "")
    ) {
      throw new AppError(
        403,
        "You can only add scouts to your own sector",
        "يمكنك إضافة كشاف في قطاعك الخاص فقط",
      );
    }
  }

  // Don't add the same scout twice in one sector
  const normName = (n: string) =>
    String(n || "").trim().replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ");
  const sameSector = await prisma.scout.findMany({
    where: { sectorBaseName, sectorSuffixName: sectorSuffixName ?? "" },
    select: { name: true },
  });
  if (sameSector.some((s) => normName(s.name) === normName(name))) {
    throw new AppError(
      409,
      "A scout with this name already exists in this sector",
      "يوجد كشاف بنفس الاسم في هذا القطاع بالفعل",
    );
  }

  const enrollDateParsed = enrollDate ? new Date(enrollDate) : undefined;
  const birthDateParsed = birthDate ? new Date(birthDate) : undefined;

  const scout = await prisma.scout.create({
    data: {
      name: String(name).trim(),
      address,
      phoneNumber,
      gender: gender === "male" ? Gender.male : Gender.female,
      sectorBaseName,
      sectorSuffixName,
      enrollDate: enrollDateParsed,
      birthDate: birthDateParsed,
    },
  });

  res.status(200).json({
    message: "Successful insertion",
    body: scout,
  });
}

// Delete a specific scout by ID (expel)
async function expelScout(req: Request, res: Response) {
  const { scoutId } = req.params;

  const scout = await prisma.scout.update({
    where: {
      scoutId: parseInt(scoutId),
    },
    data: {
      expelled: true,
      expelDate: new Date(),
    },
  });

  if (!scout) {
    throw new AppError(404, "No scout found", "لم يتم العثور على الكشاف");
  }

  res.status(204).json({
    message: "Successful Removal",
    body: null,
  });
}

interface DeleteScoutRequest extends Request {
  params: {
    scoutId: string;
  };
  captain: {
    captainId: number;
    type: string;
    firstName: string;
    lastName: string;
    rSectorBaseName?: string;
    rSectorSuffixName?: string;
  };
}


async function deleteScoutHandler(req: DeleteScoutRequest, res: Response) {
  const { scoutId } = req.params;
  
  if (!scoutId || isNaN(parseInt(scoutId))) {
    throw new AppError(400, "Invalid scout ID", "معرف الكشاف غير صالح");
  }
  
  // Find the scout
  const scout = await prisma.scout.findUnique({
    where: { scoutId: parseInt(scoutId) },
  });
  
  if (!scout) {
    throw new AppError(404, "Scout not found", "الكشاف غير موجود");
  }
  
  // Check permissions for unit captains
  if (req.captain.type === "unit") {
    if (
      scout.sectorBaseName !== req.captain.rSectorBaseName ||
      scout.sectorSuffixName !== req.captain.rSectorSuffixName
    ) {
      throw new AppError(
        403, 
        "You cannot delete scouts from other sectors", 
        "لا يمكنك حذف كشاف من قطاع آخر"
      );
    }
  }
  
  // Create audit log
  await prisma.notification.create({
    data: {
      type: "other",
      status: "UNREAD",
      title: "حذف كشاف",
      message: `تم حذف الكشاف ${scout.name} بواسطة ${req.captain.firstName} ${req.captain.lastName}`,
      captainId: req.captain.captainId,
    },
  });
  
  // Delete the scout
  await prisma.scout.delete({
    where: { scoutId: parseInt(scoutId) },
  });
  
  res.status(200).json({
    message: "Scout deleted successfully",
    arabicMessage: "تم حذف الكشاف بنجاح",
  });
}

async function getScoutsBySectorWithAttendance(req: Request, res: Response) {
  const { baseName, suffixName } = req.query;
  
  if (!baseName || suffixName === undefined || suffixName === null) {
    throw new AppError(400, 'Sector information is required', 'معلومات القطاع مطلوبة');
  }
  
  // Get current term
  const currentTerm = await prisma.term.findFirst({
    orderBy: { termNumber: 'desc' },
  });
  
  if (!currentTerm) {
    throw new AppError(404, 'No active term found', 'لا يوجد فترة نشطة');
  }
  
  // Get scouts with attendance data
  const scouts = await prisma.scout.findMany({
    where: {
      sectorBaseName: baseName as string,
      sectorSuffixName: suffixName as string,
      expelled: false,
    },
    include: {
      ScoutAttendance: {
        where: {
          Week: {
            termNumber: currentTerm.termNumber,
          },
        },
      },
    },
    orderBy: {
      name: 'asc',
    },
  });
  
  // Calculate attendance statistics
  const scoutsWithStats = scouts.map(scout => {
    const attendedCount = scout.ScoutAttendance.filter(
      a => a.attendanceStatus === 'attended'
    ).length;
    
    const absentCount = scout.ScoutAttendance.filter(
      a => a.attendanceStatus === 'absent'
    ).length;
    
    return {
      ...scout,
      attendedCount,
      absentCount,
    };
  });
  
  return res.status(200).json({
    message: 'Scouts retrieved successfully',
    arabicMessage: 'تم استرجاع بيانات الكشافة بنجاح',
    body: scoutsWithStats,
  });
}

// Controller with asyncDec decorator applied and error handling

// @desc    Scout birthdays in a month, between two days (e.g. 1-15), current sectors only
// @route   GET /api/scout/birthdays?month=12&from=1&to=15
// @access  General captains (incl. committees)
async function getBirthdays(req: Request, res: Response) {
  if (req.captain?.type !== "general") {
    throw new AppError(403, "Only general captains can see birthdays", "أعياد الميلاد متاحة للقيادة واللجان فقط");
  }
  const month = parseInt(String(req.query.month));
  const from = parseInt(String(req.query.from ?? "1"));
  const to = parseInt(String(req.query.to ?? "31"));
  if (!(month >= 1 && month <= 12) || !(from >= 1 && to <= 31 && from <= to)) {
    throw new AppError(400, "Invalid month or day range", "الشهر أو الأيام غير صحيحة");
  }

  const scouts = await prisma.$queryRaw<
    { scoutId: number; name: string; birthDate: Date; sectorBaseName: string; sectorSuffixName: string }[]
  >`
    SELECT s."scoutId", s."name", s."birthDate", s."sectorBaseName", s."sectorSuffixName"
    FROM "Scout" s
    JOIN "Sector" t ON t."baseName" = s."sectorBaseName" AND t."suffixName" = s."sectorSuffixName"
    WHERE t."archived" = false AND s."expelled" = false AND s."birthDate" IS NOT NULL
      AND EXTRACT(MONTH FROM s."birthDate") = ${month}
      AND EXTRACT(DAY FROM s."birthDate") BETWEEN ${from} AND ${to}
    ORDER BY EXTRACT(DAY FROM s."birthDate"), s."sectorBaseName", s."sectorSuffixName", s."name"
  `;

  // Sectors with scouts that have no birth date recorded (so the list is incomplete there)
  const missing = await prisma.$queryRaw<{ sectorBaseName: string; sectorSuffixName: string; missing: number; total: number }[]>`
    SELECT s."sectorBaseName", s."sectorSuffixName",
           COUNT(*) FILTER (WHERE s."birthDate" IS NULL)::int AS missing, COUNT(*)::int AS total
    FROM "Scout" s
    JOIN "Sector" t ON t."baseName" = s."sectorBaseName" AND t."suffixName" = s."sectorSuffixName"
    WHERE t."archived" = false AND s."expelled" = false
    GROUP BY s."sectorBaseName", s."sectorSuffixName"
    HAVING COUNT(*) FILTER (WHERE s."birthDate" IS NULL) > 0
    ORDER BY s."sectorBaseName", s."sectorSuffixName"
  `;

  res.status(200).json({
    message: "Successful retrieval",
    body: scouts.map((s) => ({ ...s, name: s.name.trim() })),
    missingBirthDates: missing,
    count: scouts.length,
  });
}

const scoutController = {
  getBirthdays: asyncDec(getBirthdays),
  getAllScouts: asyncDec(getAllScouts),
  getScoutsInSector: asyncDec(getScoutsInSector),
  getScoutsInUnit: asyncDec(getScoutsInUnit),
  getScout: asyncDec(getScout),
  updateScout: asyncDec(updateScout),
  insertScout: asyncDec(insertScout),
  deleteScout: asyncDec(deleteScoutHandler),
  unexpelScout: asyncDec(expelScout),
  expelScout: asyncDec(expelScout),
  getScoutsBySectorWithAttendance: asyncDec(getScoutsBySectorWithAttendance),
};

export default scoutController;
