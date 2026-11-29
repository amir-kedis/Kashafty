import { Request, Response } from "express";
import { prisma } from "../database/db";
import { Notification } from "@prisma/client";
import asyncDec from "../utils/asyncDec";

interface GetSubscriptionRequest extends Request {
  query: {
    sectorBaseName: string;
    sectorSuffixName: string;
    weekNumber: string;
    termNumber: string;
  };
}

// @desc    Get a budget
// @route   GET /api/finance/budget
// @access  Private

async function getBudget(_: Request, res: Response) {
  // All-time: income - expense = current treasury balance
  const incomeAgg = await prisma.financeItem.aggregate({
    _sum: { value: true },
    where: { type: "income" },
  });
  const income = incomeAgg._sum.value || 0;

  const expenseAgg = await prisma.financeItem.aggregate({
    _sum: { value: true },
    where: { type: "expense" },
  });
  const expense = expenseAgg._sum.value || 0;

  const totalBudget = income - expense; // محتوى الخزنة (بعد المصروف)

  // Current term: income only (إيرادات الفترة بدون خصم المصروف)
  const currentTerm = await prisma.term.findFirst({
    orderBy: { termNumber: "desc" },
  });

  let termIncome = 0;
  if (currentTerm) {
    const termIncomeAgg = await prisma.financeItem.aggregate({
      _sum: { value: true },
      where: { type: "income", timestamp: { gte: currentTerm.startDate } },
    });
    termIncome = termIncomeAgg._sum.value || 0;
  }

  return res.status(200).json({
    message: "Get budget successfully",
    body: { total: totalBudget, currentTerm: termIncome },
  });
}

// @desc    Get income
// @route   GET /api/finance/income
// @access  Private

async function getIncome(_: Request, res: Response) {
  const result = await prisma.financeItem.findMany({
    where: {
      type: "income",
    },
    include: {
      OtherItem: true,
    },
  });

  const income = result;

  res.status(200).json({
    message: "Get income successfully",
    body: income,
  });
}

// @desc    Get expense
// @route   GET /api/finance/expense
// @access  Private

async function getExpense(_: Request, res: Response) {
  const result = await prisma.financeItem.findMany({
    where: {
      type: "expense",
    },
    include: {
      OtherItem: true,
    },
  });

  const expense = result;

  res.status(200).json({
    message: "Get expense successfully",
    body: expense,
  });
}

// @desc    Add a subscription
// @route   POST /api/finance/subscription
// @access  Private

async function addSubscription(req: Request, res: Response) {
  const { value, sectorBaseName, sectorSuffixName, termNumber, weekNumber } =
    req.body as {
      value: number;
      sectorBaseName: string;
      sectorSuffixName: string;
      termNumber: string;
      weekNumber: string;
    };

  // let result = await db.query(
  //   `SELECT "itemId" AS id
  //           FROM "Subscription"
  //           WHERE "sectorBaseName" = $1 AND "sectorSuffixName" = $2 AND "termNumber" = $3 AND "weekNumber" = $4;`,
  //   [sectorBaseName, sectorSuffixName, termNumber, weekNumber],
  // );

  let subscr = await prisma.subscription.findFirst({
    where: {
      sectorBaseName: sectorBaseName,
      sectorSuffixName: sectorSuffixName,
      weekNumber: parseInt(weekNumber),
      termNumber: parseInt(termNumber),
    },
  });

  let result: any;

  if (!subscr) {
    result = await prisma.financeItem.create({
      data: {
        value: value,
        type: "income",
        timestamp: new Date(),
      },
    });
  } else {
    result = await prisma.financeItem.update({
      where: {
        itemId: subscr.itemId,
      },
      data: {
        value: value,
        timestamp: new Date(),
      },
    });
  }

  const financeItem = result;

  result = await prisma.subscription.upsert({
    where: {
      itemId: financeItem.itemId,
    },
    update: {
      sectorBaseName: sectorBaseName,
      sectorSuffixName: sectorSuffixName,
      weekNumber: parseInt(weekNumber),
      termNumber: parseInt(termNumber),
    },
    create: {
      itemId: financeItem.itemId,
      sectorBaseName: sectorBaseName,
      sectorSuffixName: sectorSuffixName,
      weekNumber: parseInt(weekNumber),
      termNumber: parseInt(termNumber),
    },
  });

  const subscription = result;

  // Notify general captains
  const generalCaptains = await prisma.captain.findMany({
    where: {
      type: "general",
    },
  });

  const notifications = generalCaptains.map((captain) => ({
    captainId: captain.captainId,
    type: "financeItemCreated",
    status: "UNREAD",
    title: "تحديث اشتراك",
    message: `تم ${subscr ? "تحديث" : "إنشاء"} اشتراك لقطاع ${sectorBaseName} ${sectorSuffixName} بقيمة ${value}.`,
  }));

  const sentMsgs = await prisma.notification.createMany({
    data: notifications as Notification[],
  });

  console.log(sentMsgs);

  res.status(200).json({
    message: "Add subscription successfully",
    body: { financeItem: financeItem, subscription: subscription },
  });
}

// @desc    Get all subscriptions of current week
// @route   GET /api/finance/subscription/all
// @access  Private

async function getAllSubscriptionsOfCurrentWeek(req: any, res: Response) {
  const subscription = await prisma.subscription.findMany({
    where: {
      termNumber: req.currentWeek.termNumber,
      weekNumber: req.currentWeek.weekNumber,
    },
    include: {
      FinanceItem: true,
    },
  });

  const subscriptionValue = subscription.reduce(
    (acc, curr) => acc + curr.FinanceItem.value,
    0,
  );

  res.status(200).json({
    message: "Get subscription successfully",
    body: subscriptionValue,
  });
}

// @desc    Get a subscription
// @route   GET /api/finance/subscription
// @access  Private

async function getSubscription(req: GetSubscriptionRequest, res: Response) {
  let { sectorBaseName, sectorSuffixName, weekNumber, termNumber }: any =
    req.query;

  if (weekNumber === undefined)
    weekNumber = req?.currentWeek?.weekNumber.toString();

  if (termNumber === undefined)
    termNumber = req?.currentWeek?.termNumber.toString();

  const subscription = await prisma.subscription.findFirst({
    where: {
      sectorBaseName: sectorBaseName,
      sectorSuffixName: sectorSuffixName,
      weekNumber: parseInt(weekNumber),
      termNumber: parseInt(termNumber),
    },
    include: {
      FinanceItem: true,
    },
  });

  const subscriptionValue = subscription?.FinanceItem.value || 0;

  res.status(200).json({
    message: "Get subscription successfully",
    body: subscriptionValue,
  });
}

// @desc    Add an other item
// @route   POST /api/finance/otherItem
// @access  Private
async function addOtherItem(req: Request, res: Response) {
  const { value, type, description } = req.body;

  const financeItem = await prisma.financeItem.create({
    data: {
      value: parseInt(value),
      type: type,
      timestamp: new Date(),
    },
  });

  const otherItem = await prisma.otherItem.create({
    data: {
      description: description,
      itemId: financeItem.itemId,
    },
  });

  res.status(200).json({
    message: "Add other item successfully",
    body: { financeItem: financeItem, otherItem: otherItem },
  });
}

// @desc    Get weekly subscription totals for current term
// @route   GET /api/finance/subscription/weekly
// @access  Private
async function getWeeklySubscriptions(_: Request, res: Response) {
  const currentTerm = await prisma.term.findFirst({
    orderBy: { termNumber: "desc" },
  });

  if (!currentTerm) {
    return res.status(404).json({ message: "No term found" });
  }

  const rows = await prisma.subscription.groupBy({
    by: ["weekNumber"],
    where: { termNumber: currentTerm.termNumber },
    _sum: { itemId: false } as any,
  });

  // Use raw query for sum
  const result = await prisma.$queryRaw<
    { weekNumber: number; total: number }[]
  >`
    SELECT s."weekNumber", SUM(f.value) as total
    FROM "Subscription" s
    JOIN "FinanceItem" f ON s."itemId" = f."itemId"
    WHERE s."termNumber" = ${currentTerm.termNumber}
    GROUP BY s."weekNumber"
    ORDER BY s."weekNumber" DESC
  `;

  return res.status(200).json({
    message: "Get weekly subscriptions successfully",
    body: result,
  });
}

// @desc    Get All items
// @route   GET /api/finance/all
// @access  Private
async function getAllItems(req: Request, res: Response) {
  let financeItems: any = await prisma.financeItem.findMany({
    include: {
      OtherItem: true,
      Subscription: true,
    },
    orderBy: { timestamp: "desc" },
  });

  financeItems = financeItems.map((item: any) => {
    return {
      itemId: item.itemId,
      value: item.value,
      type: item.type,
      timestamp: item.timestamp,
      isSubscription: item.Subscription ? true : false,
      description: item.OtherItem?.description,
      sectorBaseName: item.Subscription?.sectorBaseName,
      sectorSuffixName: item.Subscription?.sectorSuffixName,
      weekNumber: item.Subscription?.weekNumber,
      termNumber: item.Subscription?.termNumber,
    };
  });

  res.status(200).json({
    message: "Get all items successfully",
    body: { financeItems: financeItems },
  });
}

// @desc    Delete an Item
// @route   DELETE /api/finance/item
// @access  Private
async function deleteItem(req: Request, res: Response) {
  console.log(req.body);
  const { itemId } = req.body;

  if (!itemId) {
    return res.status(400).json({
      message: "itemId is required",
    });
  }

  const deletedItem = await prisma.financeItem.delete({
    where: {
      itemId: parseInt(itemId),
    },
  });

  if (!deletedItem) {
    return res.status(404).json({
      message: "Item not found",
    });
  }

  res.status(200).json({
    message: "Delete item successfully",
    body: { deletedItem: deletedItem },
  });
}

const financeController = {
  getBudget: asyncDec(getBudget),
  getIncome: asyncDec(getIncome),
  getExpense: asyncDec(getExpense),
  addSubscription: asyncDec(addSubscription),
  getAllSubscriptionsOfCurrentWeek: asyncDec(getAllSubscriptionsOfCurrentWeek),
  getWeeklySubscriptions: asyncDec(getWeeklySubscriptions),
  getSubscription: asyncDec(getSubscription),
  addOtherItem: asyncDec(addOtherItem),
  getAllItems: asyncDec(getAllItems),
  deleteItem: asyncDec(deleteItem),
};

export default financeController;
