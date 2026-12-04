import { Request, Response } from "express";
import { prisma } from "../database/db";
import { Captain } from "@prisma/client";
import AppError from "../utils/AppError";
import asyncDec from "../utils/asyncDec";

interface GetAllCaptainsRequest extends Request {
  query: {
    type?: string;
  };
}

interface GetCaptainsInSectorRequest extends Request {
  query: {
    baseName: string;
    suffixName: string;
  };
}

interface GetCaptainsInUnitRequest extends Request {
  params: {
    unitCaptainId: string;
  };
}

interface GetCaptainRequest extends Request {
  params: {
    captainId: string;
  };
}

async function getAllCaptains(req: GetAllCaptainsRequest, res: Response) {
  const { type } = req.query;

  let result: Captain[] = await prisma.captain.findMany({
    where: { archived: false, NOT: { Sector_Captain_rSectorBaseName_rSectorSuffixNameToSector: { is: { archived: true } } } },
    orderBy: [{ firstName: "asc" }, { middleName: "asc" }],
  });

  if (type) {
    result = result.filter((captain) => captain.type === type);
  }

  return res.status(200).json({
    message: "Successful retrieval",
    body: result,
    count: result.length,
  });
}

async function getCaptainsInSector(
  req: GetCaptainsInSectorRequest,
  res: Response,
) {
  const { baseName, suffixName } = req.query;

  const result = await prisma.captain.findMany({
    where: {
      rSectorBaseName: baseName,
      rSectorSuffixName: suffixName,
    },
    orderBy: [{ firstName: "asc" }, { middleName: "asc" }, { lastName: "asc" }],
  });

  return res.status(200).json({
    message: "Successful retrieval",
    body: result,
    count: result.length,
  });
}

async function getCaptainsInUnit(req: GetCaptainsInUnitRequest, res: Response) {
  const { unitCaptainId } = req.params;

  const result = await prisma.captain.findMany({
    where: {
      type: "regular",
      Sector_Captain_rSectorBaseName_rSectorSuffixNameToSector: {
        unitCaptainId: parseInt(unitCaptainId),
        archived: false,
      },
    },
    orderBy: [{ firstName: "asc" }, { middleName: "asc" }, { lastName: "asc" }],
  });

  return res.status(200).json({
    message: "Successful retrieval",
    body: result,
    count: result.length,
  });
}

async function getCaptain(req: GetCaptainRequest, res: Response): Promise<any> {
  const { captainId } = req.params;

  if (!captainId) {
    throw new AppError(400, "Please enter a valid id", "الرجاء إدخال رقم صحيح");
  }

  console.log({captainId});
  const result = await prisma.captain.findUnique({
    where: {
      captainId: parseInt(captainId),
    },
    include: {
      SectorHistory: { orderBy: [{ termNumber: "desc" }, { id: "desc" }] },
    },
  });

  if (!result) {
    throw new AppError(404, "Captain not found!", "القائد غير موجود");
  }

  return res.status(200).json({
    message: "Successful retrieval",
    body: result,
  });
}

async function setCaptainType(req: Request, res: Response): Promise<any> {
  const { captainId } = req.params;
  const { type } = req.body;

  if (!captainId) {
    throw new AppError(400, "Please enter a valid id", "الرجاء إدخال رقم صحيح");
  }

  if (type !== "regular" && type !== "unit" && type !== "general") {
    throw new AppError(
      400,
      "Please enter a valid captain type",
      "الرجاء إدخال نوع قائد صحيح",
    );
  }

  const result = await prisma.captain.update({
    where: {
      captainId: parseInt(captainId),
    },
    data: {
      type,
    },
  });

  return res.status(200).json({
    message: "Successful update",
    body: result,
  });
}

async function getCaptainsBySector(req: Request, res: Response) {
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
  
  // Get captains with attendance data
  const captains = await prisma.captain.findMany({
    where: {
      rSectorBaseName: baseName as string,
      rSectorSuffixName: suffixName as string,
    },
    include: {
      CaptainAttendance: {
        where: {
          Week: {
            termNumber: currentTerm.termNumber,
          },
        },
      },
    },
    orderBy: {
      firstName: 'asc',
    },
  });
  
  // Calculate attendance statistics
  const captainsWithStats = captains.map(captain => {
    const attendedCount = captain.CaptainAttendance.filter(
      a => a.attendanceStatus === 'attended'
    ).length;
    
    const absentCount = captain.CaptainAttendance.filter(
      a => a.attendanceStatus === 'absent'
    ).length;
    
    return {
      ...captain,
      attendedCount,
      absentCount,
    };
  });
  
  return res.status(200).json({
    message: 'Captains retrieved successfully',
    arabicMessage: 'تم استرجاع بيانات القادة بنجاح',
    body: captainsWithStats,
  });
}

async function getCaptainsStats(req: Request, res: Response) {
  const currentTerm = await prisma.term.findFirst({
    orderBy: { termNumber: "desc" },
  });

  if (!currentTerm) {
    throw new AppError(404, "No active term found", "لا يوجد فترة نشطة");
  }

  const whereClause: any =
    req.captain?.type === "unit"
      ? {
          Sector_Captain_rSectorBaseName_rSectorSuffixNameToSector: {
            unitCaptainId: req.captain.captainId,
            archived: false,
          },
          archived: false,
        }
      : { archived: false, NOT: { Sector_Captain_rSectorBaseName_rSectorSuffixNameToSector: { is: { archived: true } } } };

  const captains = await prisma.captain.findMany({
    where: whereClause,
    include: {
      CaptainAttendance: {
        where: {
          Week: {
            termNumber: currentTerm.termNumber,
          },
        },
      },
    },
    orderBy: [{ firstName: "asc" }, { middleName: "asc" }],
  });

  const captainsWithStats = captains.map((captain) => {
    const attendedCount = captain.CaptainAttendance.filter(
      (a) => a.attendanceStatus === "attended",
    ).length;
    const absentCount = captain.CaptainAttendance.filter(
      (a) => a.attendanceStatus === "absent",
    ).length;
    const excusedCount = captain.CaptainAttendance.filter(
      (a) => a.attendanceStatus === "execused",
    ).length;

    return {
      ...captain,
      attendedCount,
      absentCount,
      excusedCount,
    };
  });

  return res.status(200).json({
    message: "Captains stats retrieved successfully",
    arabicMessage: "تم استرجاع إحصائيات القادة بنجاح",
    body: captainsWithStats,
  });
}


// @desc    A captain updates their own name, phone number or email
// @route   PATCH /api/captain/me  { firstName?, middleName?, lastName?, phoneNumber?, email? }
// @access  Any signed-in captain (only their own account)
async function updateMyProfile(req: Request, res: Response): Promise<any> {
  const captainId = req.captain?.captainId;
  if (!captainId) throw new AppError(401, "Unauthorized", "غير مصرح");

  const clean = (v: any) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : undefined);
  const NAME = /^[\u0600-\u06FFa-zA-Z]+(?: [\u0600-\u06FFa-zA-Z]+)*$/;
  const data: any = {};

  for (const field of ["firstName", "middleName"] as const) {
    const v = clean(req.body?.[field]);
    if (v === undefined) continue;
    if (!v || !NAME.test(v)) {
      throw new AppError(400, `Invalid ${field}`, "الاسم يكون حروف عربية أو إنجليزية فقط");
    }
    data[field] = v;
  }
  const last = clean(req.body?.lastName);
  if (last !== undefined) {
    if (last && !NAME.test(last)) throw new AppError(400, "Invalid lastName", "الاسم يكون حروف عربية أو إنجليزية فقط");
    data.lastName = last;
  }

  const phoneRaw = clean(req.body?.phoneNumber);
  if (phoneRaw !== undefined) {
    // Accept Arabic digits too
    const phone = phoneRaw.replace(/[\u0660-\u0669]/g, (d: string) => String(d.charCodeAt(0) - 0x0660)).replace(/\s/g, "");
    if (!/^01[0-9]{9}$/.test(phone)) {
      throw new AppError(400, "Invalid phone number", "رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01");
    }
    const taken = await prisma.captain.findFirst({ where: { phoneNumber: phone, NOT: { captainId } } });
    if (taken) throw new AppError(409, "Phone number already used", "رقم الموبايل ده مستخدم في حساب تاني");
    data.phoneNumber = phone;
  }

  const emailRaw = clean(req.body?.email);
  if (emailRaw !== undefined) {
    if (emailRaw === "") {
      data.email = null;
    } else {
      const email = emailRaw.toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new AppError(400, "Invalid email", "البريد الإلكتروني غير صحيح");
      }
      const taken = await prisma.captain.findFirst({ where: { email, NOT: { captainId } } });
      if (taken) throw new AppError(409, "Email already used", "البريد الإلكتروني ده مستخدم في حساب تاني");
      data.email = email;
    }
  }

  if (!Object.keys(data).length) {
    throw new AppError(400, "Nothing to update", "مفيش بيانات للتعديل");
  }

  const result = await prisma.captain.update({ where: { captainId }, data });
  return res.status(200).json({ message: "Profile updated", body: result });
}

const captainController = {
  updateMyProfile: asyncDec(updateMyProfile),
  getAllCaptains: asyncDec(getAllCaptains),
  getCaptainsInSector: asyncDec(getCaptainsInSector),
  getCaptainsInUnit: asyncDec(getCaptainsInUnit),
  getCaptain: asyncDec(getCaptain),
  setCaptainType: asyncDec(setCaptainType),
  getCaptainsBySector: asyncDec(getCaptainsBySector),
  getCaptainsStats: asyncDec(getCaptainsStats),
};

export default captainController;
