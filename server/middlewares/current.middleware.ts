import { Request, Response, NextFunction } from "express";
import { prisma } from "../database/db";
import asyncDec from "../utils/asyncDec";

declare global {
  namespace Express {
    interface Request {
      currentTerm?: {
        termNumber: number;
        [key: string]: any;
      };
      currentWeek?: {
        termNumber: number;
        weekNumber: number;
      };
    }
  }
}

async function _getCurrentTermMiddleware_(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const currentTerm = await prisma.term.findFirst({
    orderBy: {
      termNumber: "desc",
    },
  });

  if (!currentTerm) {
    req.currentTerm = {
      termNumber: 0,
    };
  } else req.currentTerm = currentTerm;

  next();
}

async function _getCurrentWeekMiddleware_(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const currentTerm = await prisma.term.findFirst({
    orderBy: {
      termNumber: "desc",
    },
  });

  // Current week = the last week that has already started. The weeks table can
  // hold the whole term ahead of time, so the highest week number isn't "now".
  const currentWeek =
    (await prisma.week.findFirst({
      where: {
        termNumber: currentTerm?.termNumber,
        startDate: { lte: new Date() },
      },
      orderBy: { weekNumber: "desc" },
    })) ??
    // Term hasn't started yet: use its first week
    (await prisma.week.findFirst({
      where: { termNumber: currentTerm?.termNumber },
      orderBy: { weekNumber: "asc" },
    }));

  if (!currentWeek) {
    req.currentWeek = {
      termNumber: 0,
      weekNumber: 0,
    };
  } else req.currentWeek = currentWeek;

  next();
}

export const getCurrentTermMiddleware = asyncDec(_getCurrentTermMiddleware_);
export const getCurrentWeekMiddleware = asyncDec(_getCurrentWeekMiddleware_);
