/*==================================================================================================
 *
 *
 *
 *     ██████╗██████╗  ██████╗ ███╗   ██╗
 *    ██╔════╝██╔══██╗██╔═══██╗████╗  ██║
 *    ██║     ██████╔╝██║   ██║██╔██╗ ██║
 *    ██║     ██╔══██╗██║   ██║██║╚██╗██║
 *    ╚██████╗██║  ██║╚██████╔╝██║ ╚████║██╗
 *     ╚═════╝╚═╝  ╚═╝ ╚═════╝ ╚═╝  ╚═══╝╚═╝
 *
 *
 *    handles all repeated requests.
 *
 *    Author: Amir Kedis
 *
 *==================================================================================================*/

import { Request, Response } from "express";
import { prisma } from "../database/db";
import { NotificationStatus, NotificationType } from "@prisma/client";
import asyncDec from "../utils/asyncDec";
import AppError from "../utils/AppError";

interface SectorGroup {
  sectorBaseName: string;
  sectorSuffixName: string;
  scouts: Array<{
    name: string;
    [key: string]: any;
  }>;
}

interface SectorGroups {
  [key: string]: SectorGroup;
}

const cronController = {
  createMissingWeeks: asyncDec(async (_req: Request, res: Response) => {
    const curTerm = await prisma.term.findFirst({
      orderBy: {
        termNumber: "desc",
      },
      include: {
        Week: true,
      },
    });

    if (!curTerm) {
      throw new AppError(404, "No current term found", "لم يتم العثور على فترة حالية");
    }

    const today = new Date();
    const startDate = new Date(curTerm.startDate);

    const totalWeeks = Math.ceil(
      (today.getTime() - startDate.getTime()) / (7 * 24 * 60 * 60 * 1000),
    );

    const existingWeeks = new Set(
      curTerm.Week.map((week) => week.weekNumber),
    );

    // Create missing weeks
    for (let i = 1; i <= totalWeeks; i++) {
      if (!existingWeeks.has(i)) {
        await prisma.week.create({
          data: {
            weekNumber: i,
            termNumber: curTerm.termNumber,
            startDate: new Date(
              startDate.getTime() + (i - 1) * 7 * 24 * 60 * 60 * 1000,
            ),
          },
        });
      }
    }

    return res.status(200).json({ 
      message: "Missing weeks created successfully",
      arabicMessage: "تم إنشاء الأسابيع المفقودة بنجاح"
    });
  }),

  sendScoutsAbsenceNotification: asyncDec(async (_req: Request, res: Response) => {
    // Get current term with weeks and attendance data
    const curTerm = await prisma.term.findFirst({
      orderBy: {
        termNumber: "desc",
      },
      include: {
        Week: {
          include: {
            ScoutAttendance: true,
          },
        },
      },
    });

    if (!curTerm) {
      throw new AppError(404, "No current term found", "لم يتم العثور على فترة حالية");
    }

    // Get current week number
    const today = new Date();
    const currentWeek = await prisma.week.findFirst({
      where: {
        termNumber: curTerm.termNumber,
        startDate: {
          lte: today,
        },
      },
      orderBy: {
        weekNumber: "desc",
      },
    });

    if (!currentWeek) {
      throw new AppError(404, "No current week found", "لم يتم العثور على أسبوع حالي");
    }

    // Get all scouts with their attendance records
    const attendanceRates = await prisma.scout.findMany({
      where: { expelled: false, Sector: { archived: false } },
      include: {
        ScoutAttendance: {
          where: {
            Week: {
              termNumber: curTerm.termNumber,
            },
          },
        },
        Sector: true,
      },
    });

    // Filter scouts with attendance rate below 50%
    const scoutsToNotify = attendanceRates.filter((scout) => {
      const totalDays = scout.ScoutAttendance.length;
      if (totalDays === 0) return false; // Skip scouts with no attendance records
      
      const totalAttendance = scout.ScoutAttendance.filter(
        (attendance) => attendance.attendanceStatus === "attended",
      ).length;
      const attendanceRate = totalAttendance / totalDays;

      return attendanceRate < 0.5;
    });

    // Group scouts by sector
    const scoutsBySector = scoutsToNotify.reduce<SectorGroups>((acc, scout) => {
      const sectorKey = `${scout.sectorBaseName}_${scout.sectorSuffixName}`;
      if (!acc[sectorKey]) {
        acc[sectorKey] = {
          sectorBaseName: scout.sectorBaseName,
          sectorSuffixName: scout.sectorSuffixName,
          scouts: [],
        };
      }
      acc[sectorKey].scouts.push(scout);
      return acc;
    }, {});

    // For each sector, create and send notifications
    let totalNotificationsSent = 0;
    
    for (const sectorKey in scoutsBySector) {
      const sector = scoutsBySector[sectorKey];
      
      // Get sector captains
      const sectorCaptains = await prisma.captain.findMany({
        where: {
          rSectorBaseName: sector.sectorBaseName,
          rSectorSuffixName: sector.sectorSuffixName,
          archived: false,
        },
      });

      // Format scout names for the message
      const scoutNames = sector.scouts.map(scout => scout.name).join("، ");
      
      // Create notification message
      const title = `غياب كشافة قطاع ${sector.sectorBaseName} ${sector.sectorSuffixName}`;
      const message = `
        الأسبوع ${currentWeek.weekNumber} - الفترة ${curTerm.termNumber} (${curTerm.termName || ""})
        
        الكشافة التالية تخطى غيابهم الـ 50%:
        ${scoutNames}
        
        عدد الكشافة: ${sector.scouts.length}
      `;
      
      // Create notifications array
      const notifications: any[] = [];

      // Only the sector's own captains get this (follow-up list for their scouts)
      // Add notifications for sector captains
      sectorCaptains.forEach((captain) => {
        notifications.push({
          captainId: captain.captainId,
          title,
          message,
          type: NotificationType.attendance,
          status: NotificationStatus.UNREAD,
        });
      });


      // Create notifications in database
      if (notifications.length > 0) {
        const result = await prisma.notification.createMany({
          data: notifications,
        });
        totalNotificationsSent += result.count;
      }
    }

    return res.status(200).json({ 
      message: `Sent ${totalNotificationsSent} notifications for ${Object.keys(scoutsBySector).length} sectors`,
      arabicMessage: `تم إرسال ${totalNotificationsSent} إشعار لـ ${Object.keys(scoutsBySector).length} قطاع`
    });
  }),

  sendCaptainsAbsenceNotification: asyncDec(async (_req: Request, res: Response) => {
    // Disabled: captain-absence notifications were too many; leadership sees
    // captain attendance on the captains stats page. The scheduled call stays.
    return res.status(200).json({
      message: "Captain absence notifications are disabled",
      arabicMessage: "إشعارات غياب القادة متوقفة",
    });
  }),
};

export default cronController;
