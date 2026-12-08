import { Request, Response } from "express";
import { prisma } from "../database/db";
import AppError from "../utils/AppError";
import asyncDec from "../utils/asyncDec";
import { canManageSector } from "../utils/sectorAccess";

// Camps: general captains create them. Sector captains choose which scouts go,
// record what each scout paid (and to which captain), then hand the sector's
// money to the camp treasury through a general captain, who confirms receiving it. Captains who go are
// registered by general captains, who collect from them directly.

const isGeneral = (c: any) => c?.type === "general";
// Only القيادة العامة receive money for a camp's treasury and spend from it
const LEADERSHIP = "القيادة العامة";
const isLeadership = (c: any) => c?.type === "general" && c?.committee === LEADERSHIP;
const leadershipWhere = { type: "general" as const, committee: LEADERSHIP, archived: false };
const fullName = (c: { firstName: string; middleName: string }) => `${c.firstName} ${c.middleName}`.trim();
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

function requireGeneral(req: Request) {
  if (!isGeneral(req.captain)) throw new AppError(403, "General captains only", "الصفحة دي للقادة العامين بس");
}

function requireLeadership(req: Request) {
  if (!isLeadership(req.captain)) throw new AppError(403, "القيادة العامة only", "الخزنة للقيادة العامة بس");
}

// Camp treasury: confirmed sector handovers + captains' payments, minus expenses
async function treasuryOf(campId: number) {
  const [handed, fromCaptains, spent] = await Promise.all([
    prisma.campHandover.aggregate({ where: { campId, confirmedAt: { not: null } }, _sum: { amount: true } }),
    prisma.campPayment.aggregate({ where: { Participant: { campId, captainId: { not: null } } }, _sum: { amount: true } }),
    prisma.campExpense.aggregate({ where: { campId }, _sum: { amount: true } }),
  ]);
  const received = (handed._sum.amount ?? 0) + (fromCaptains._sum.amount ?? 0);
  const expenses = spent._sum.amount ?? 0;
  return { received, expenses, balance: received - expenses };
}

function toInt(v: unknown, field: string, { min = 0, required = true } = {}) {
  if ((v === undefined || v === null || v === "") && !required) return undefined;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min) throw new AppError(400, `Invalid ${field}`, `قيمة غير صحيحة: ${field}`);
  return n;
}

function toDate(v: unknown, field: string, required = true) {
  if (!v) {
    if (required) throw new AppError(400, `${field} is required`, "التاريخ مطلوب");
    return null;
  }
  const d = new Date(String(v).slice(0, 10) + "T00:00:00Z");
  if (isNaN(d.getTime())) throw new AppError(400, `Invalid ${field}`, "التاريخ غير صحيح");
  return d;
}

async function loadCamp(campId: number) {
  const camp = await prisma.camp.findUnique({ where: { campId }, include: { Prices: true } });
  if (!camp) throw new AppError(404, "Camp not found", "المعسكر غير موجود");
  return camp;
}

// Price for a sector group (or the camp's general price: captains, groups without their own)
type CampWithPrices = { price: number; Prices: { baseName: string; price: number }[] };
function priceFor(camp: CampWithPrices, baseName?: string | null) {
  return camp.Prices.find((x) => x.baseName === baseName)?.price ?? camp.price;
}

// [{ baseName, price }] from the request; empty = one price for everyone
function parsePrices(v: unknown) {
  if (!Array.isArray(v)) return [];
  const out = new Map<string, number>();
  for (const x of v) {
    const baseName = String(x?.baseName ?? "").trim();
    if (!baseName || x?.price === "" || x?.price == null) continue;
    out.set(baseName, toInt(x.price, `سعر ${baseName}`)!);
  }
  return [...out].map(([baseName, price]) => ({ baseName, price }));
}

async function requireSector(req: Request, baseName: string, suffixName: string) {
  if (!baseName) throw new AppError(400, "Sector is required", "القطاع مطلوب");
  if (!(await canManageSector(req.captain, baseName, suffixName))) {
    throw new AppError(403, "Not allowed for this sector", "ليس لديك صلاحية على هذا القطاع");
  }
}

// Who may change a participant: sector captains for scouts, general captains for captains
async function requireParticipantAccess(req: Request, p: { captainId: number | null; sectorBaseName: string | null; sectorSuffixName: string | null }) {
  if (p.captainId) return requireGeneral(req);
  await requireSector(req, p.sectorBaseName ?? "", p.sectorSuffixName ?? "");
}

async function captainNames(ids: number[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  const rows = unique.length
    ? await prisma.captain.findMany({ where: { captainId: { in: unique } }, select: { captainId: true, firstName: true, middleName: true } })
    : [];
  return Object.fromEntries(rows.map((c) => [c.captainId, fullName(c)])) as Record<number, string>;
}

// Money totals for one sector of a camp
async function sectorTotals(campId: number, camp: CampWithPrices, baseName: string, suffixName: string) {
  const price = priceFor(camp, baseName);
  const [participants, handovers] = await Promise.all([
    prisma.campParticipant.findMany({
      where: { campId, sectorBaseName: baseName, sectorSuffixName: suffixName, captainId: null },
      include: { Payments: { select: { amount: true } } },
    }),
    prisma.campHandover.findMany({ where: { campId, sectorBaseName: baseName, sectorSuffixName: suffixName } }),
  ]);
  const expected = sum(participants.map((p) => Math.max(0, price - p.discount)));
  const collected = sum(participants.flatMap((p) => p.Payments.map((x) => x.amount)));
  const handedConfirmed = sum(handovers.filter((h) => h.confirmedAt).map((h) => h.amount));
  const handedPending = sum(handovers.filter((h) => !h.confirmedAt).map((h) => h.amount));
  return {
    count: participants.length,
    expected,
    collected,
    handedConfirmed,
    handedPending,
    holding: collected - handedConfirmed - handedPending,
    owed: expected - collected,
  };
}

// @route GET /api/camp
async function listCamps(req: Request, res: Response) {
  const camps = await prisma.camp.findMany({
    orderBy: [{ closed: "asc" }, { createdAt: "desc" }],
    include: { _count: { select: { Participants: true } }, Prices: { orderBy: { baseName: "asc" } } },
  });
  // Treasury balance = sectors' confirmed handovers + captains' payments - expenses
  const [handed, fromCaptains] = await Promise.all([
    prisma.campHandover.groupBy({ by: ["campId"], where: { confirmedAt: { not: null } }, _sum: { amount: true } }),
    prisma.campPayment.findMany({ where: { Participant: { captainId: { not: null } } }, select: { amount: true, Participant: { select: { campId: true } } } }),
  ]);
  const treasury = new Map<number, number>();
  for (const h of handed) treasury.set(h.campId, (treasury.get(h.campId) ?? 0) + (h._sum.amount ?? 0));
  for (const x of fromCaptains) treasury.set(x.Participant.campId, (treasury.get(x.Participant.campId) ?? 0) + x.amount);
  for (const e of await prisma.campExpense.groupBy({ by: ["campId"], _sum: { amount: true } }))
    treasury.set(e.campId, (treasury.get(e.campId) ?? 0) - (e._sum.amount ?? 0));
  const pendingForMe = isGeneral(req.captain)
    ? await prisma.campHandover.count({ where: { toCaptainId: req.captain!.captainId, confirmedAt: null } })
    : 0;
  res.status(200).json({
    message: "Successful retrieval",
    body: {
      pendingForMe,
      camps: camps.map(({ _count, ...c }) => ({
        ...c,
        participants: _count.Participants,
        // Only general captains see money totals in the list
        treasury: isGeneral(req.captain) ? treasury.get(c.campId) ?? 0 : undefined,
      })),
    },
  });
}

// @route POST /api/camp
async function createCamp(req: Request, res: Response) {
  requireGeneral(req);
  const { name, startDate, endDate, price, notes, prices } = req.body || {};
  if (!String(name ?? "").trim()) throw new AppError(400, "Name is required", "اسم المعسكر مطلوب");
  const camp = await prisma.camp.create({
    data: {
      name: String(name).trim().slice(0, 255),
      startDate: toDate(startDate, "startDate", false),
      endDate: toDate(endDate, "endDate", false),
      price: toInt(price, "السعر")!,
      notes: notes ? String(notes).trim() : null,
      createdById: req.captain!.captainId,
      Prices: { create: parsePrices(prices) },
    },
    include: { Prices: true },
  });
  res.status(201).json({ message: "Created", body: camp });
}

// @route PATCH /api/camp/:campId
async function updateCamp(req: Request, res: Response) {
  requireGeneral(req);
  const camp = await loadCamp(parseInt(req.params.campId));
  const { name, startDate, endDate, price, notes, closed, prices } = req.body || {};
  const data: any = {};
  if (name !== undefined) {
    if (!String(name).trim()) throw new AppError(400, "Name is required", "اسم المعسكر مطلوب");
    data.name = String(name).trim().slice(0, 255);
  }
  if (startDate !== undefined) data.startDate = toDate(startDate, "startDate", false);
  if (endDate !== undefined) data.endDate = toDate(endDate, "endDate", false);
  const newPrices = prices !== undefined ? parsePrices(prices) : undefined;
  if (price !== undefined) data.price = toInt(price, "السعر");
  if (price !== undefined || newPrices) {
    // A lower price can't go under what someone already paid
    const after = { price: data.price ?? camp.price, Prices: newPrices ?? camp.Prices };
    const paid = await prisma.campParticipant.findMany({
      where: { campId: camp.campId },
      include: { Payments: { select: { amount: true } } },
    });
    const over = paid.find((p) => sum(p.Payments.map((x) => x.amount)) > priceFor(after, p.captainId ? null : p.sectorBaseName) - p.discount);
    if (over) {
      throw new AppError(400, "Someone already paid more than the new price", `${over.name} دفع أكتر من السعر الجديد`);
    }
  }
  if (notes !== undefined) data.notes = notes ? String(notes).trim() : null;
  if (closed !== undefined) data.closed = !!closed;
  const updated = await prisma.$transaction(async (tx) => {
    if (newPrices) {
      await tx.campPrice.deleteMany({ where: { campId: camp.campId } });
      if (newPrices.length) await tx.campPrice.createMany({ data: newPrices.map((x) => ({ ...x, campId: camp.campId })) });
    }
    return tx.camp.update({ where: { campId: camp.campId }, data, include: { Prices: true } });
  });
  res.status(200).json({ message: "Updated", body: updated });
}

// @route DELETE /api/camp/:campId   (only while no money is recorded)
async function deleteCamp(req: Request, res: Response) {
  requireGeneral(req);
  const campId = parseInt(req.params.campId);
  await loadCamp(campId);
  const [payments, handovers] = await Promise.all([
    prisma.campPayment.count({ where: { Participant: { campId } } }),
    prisma.campHandover.count({ where: { campId } }),
  ]);
  if (payments || handovers) {
    throw new AppError(400, "Camp has money records", "مينفعش تمسح معسكر متسجل فيه فلوس. اقفله بدل كده.");
  }
  await prisma.camp.delete({ where: { campId } });
  res.status(200).json({ message: "Deleted" });
}

// @route GET /api/camp/:campId/sector?baseName=&suffixName=
async function getSectorCamp(req: Request, res: Response) {
  const camp = await loadCamp(parseInt(req.params.campId));
  const baseName = String(req.query.baseName ?? "");
  const suffixName = String(req.query.suffixName ?? "");
  await requireSector(req, baseName, suffixName);

  const [scouts, participants, handovers, sector, generals] = await Promise.all([
    prisma.scout.findMany({
      where: { sectorBaseName: baseName, sectorSuffixName: suffixName, expelled: false },
      orderBy: { name: "asc" },
      select: { scoutId: true, name: true, gender: true, photoUpdatedAt: true },
    }),
    prisma.campParticipant.findMany({
      where: { campId: camp.campId, sectorBaseName: baseName, sectorSuffixName: suffixName, captainId: null },
      include: { Payments: { orderBy: { date: "asc" } } },
    }),
    prisma.campHandover.findMany({
      where: { campId: camp.campId, sectorBaseName: baseName, sectorSuffixName: suffixName },
      orderBy: { date: "asc" },
    }),
    prisma.sector.findUnique({ where: { baseName_suffixName: { baseName, suffixName } } }),
    prisma.captain.findMany({
      where: leadershipWhere,
      select: { captainId: true, firstName: true, middleName: true, committee: true },
      orderBy: { firstName: "asc" },
    }),
  ]);

  // Captains who can receive money from scouts: the sector's captains, its unit captain, and me
  const sectorCaptains = await prisma.captain.findMany({
    where: {
      archived: false,
      OR: [
        { rSectorBaseName: baseName, rSectorSuffixName: suffixName },
        ...(sector?.unitCaptainId ? [{ captainId: sector.unitCaptainId }] : []),
        { captainId: req.captain!.captainId },
      ],
    },
    select: { captainId: true, firstName: true, middleName: true },
    orderBy: { firstName: "asc" },
  });

  const names = await captainNames([
    ...participants.flatMap((p) => p.Payments.map((x) => x.receivedById)),
    ...handovers.flatMap((h) => [h.fromCaptainId, h.toCaptainId]),
  ]);

  const shape = (p: (typeof participants)[number]) => {
    const due = Math.max(0, priceFor(camp, baseName) - p.discount);
    const paid = sum(p.Payments.map((x) => x.amount));
    return {
      id: p.id,
      discount: p.discount,
      due,
      paid,
      remaining: due - paid,
      payments: p.Payments.map((x) => ({
        id: x.id,
        amount: x.amount,
        date: x.date,
        receivedById: x.receivedById,
        receivedBy: names[x.receivedById] ?? "—",
      })),
    };
  };

  const byScout = new Map(participants.filter((p) => p.scoutId).map((p) => [p.scoutId!, p]));
  const rows = scouts.map((s) => {
    const p = byScout.get(s.scoutId);
    return { scoutId: s.scoutId, name: s.name.trim(), gender: s.gender, photoUpdatedAt: s.photoUpdatedAt, participant: p ? shape(p) : null };
  });
  // Participants who left the sector (moved, expelled or deleted) stay listed: their money is still here
  const inSector = new Set(scouts.map((s) => s.scoutId));
  const others = participants
    .filter((p) => !p.scoutId || !inSector.has(p.scoutId))
    .map((p) => ({ scoutId: p.scoutId, name: p.name, gender: null, photoUpdatedAt: null, left: true, participant: shape(p) }));

  res.status(200).json({
    message: "Successful retrieval",
    body: {
      camp,
      rows: [...rows, ...others],
      handovers: handovers.map((h) => ({
        id: h.id,
        amount: h.amount,
        date: h.date,
        from: names[h.fromCaptainId] ?? "—",
        to: names[h.toCaptainId] ?? "—",
        confirmedAt: h.confirmedAt,
      })),
      price: priceFor(camp, baseName),
      totals: await sectorTotals(camp.campId, camp, baseName, suffixName),
      sectorCaptains: sectorCaptains.map((c) => ({ captainId: c.captainId, name: fullName(c) })),
      generalCaptains: generals.map((c) => ({ captainId: c.captainId, name: fullName(c), committee: c.committee })),
    },
  });
}

// @route POST /api/camp/:campId/participant  { scoutId } or { captainId } (general captains)
async function addParticipant(req: Request, res: Response) {
  const camp = await loadCamp(parseInt(req.params.campId));
  if (camp.closed) throw new AppError(400, "Camp is closed", "المعسكر مقفول");
  const { scoutId, captainId } = req.body || {};

  if (captainId) {
    requireGeneral(req);
    const c = await prisma.captain.findUnique({ where: { captainId: parseInt(captainId) } });
    if (!c || c.archived) throw new AppError(404, "Captain not found", "القائد غير موجود");
    const p = await prisma.campParticipant.upsert({
      where: { campId_captainId: { campId: camp.campId, captainId: c.captainId } },
      update: {},
      create: { campId: camp.campId, captainId: c.captainId, name: `${c.firstName} ${c.middleName} ${c.lastName}`.trim() },
    });
    return res.status(201).json({ message: "Added", body: p });
  }

  const scout = await prisma.scout.findUnique({ where: { scoutId: parseInt(scoutId) } });
  if (!scout || scout.expelled) throw new AppError(404, "Scout not found", "الكشاف غير موجود");
  await requireSector(req, scout.sectorBaseName, scout.sectorSuffixName);
  const p = await prisma.campParticipant.upsert({
    where: { campId_scoutId: { campId: camp.campId, scoutId: scout.scoutId } },
    update: {},
    create: {
      campId: camp.campId,
      scoutId: scout.scoutId,
      name: scout.name.trim(),
      sectorBaseName: scout.sectorBaseName,
      sectorSuffixName: scout.sectorSuffixName,
    },
  });
  res.status(201).json({ message: "Added", body: p });
}

async function loadParticipant(req: Request) {
  const p = await prisma.campParticipant.findUnique({
    where: { id: parseInt(req.params.id) },
    include: { Camp: { include: { Prices: true } }, Payments: true },
  });
  if (!p) throw new AppError(404, "Not found", "غير موجود");
  await requireParticipantAccess(req, p);
  return p;
}

// @route DELETE /api/camp/participant/:id   (only if nothing was paid)
async function removeParticipant(req: Request, res: Response) {
  const p = await loadParticipant(req);
  if (p.Camp.closed) throw new AppError(400, "Camp is closed", "المعسكر مقفول");
  if (p.Payments.length) {
    throw new AppError(400, "Has payments", `${p.name} ليه فلوس متسجلة. امسح الدفعات الأول لو عايز تشيله.`);
  }
  await prisma.campParticipant.delete({ where: { id: p.id } });
  res.status(200).json({ message: "Removed" });
}

// @route PATCH /api/camp/participant/:id  { discount }
async function setDiscount(req: Request, res: Response) {
  const p = await loadParticipant(req);
  const discount = toInt(req.body?.discount, "الخصم")!;
  const price = priceFor(p.Camp, p.captainId ? null : p.sectorBaseName);
  if (discount > price) throw new AppError(400, "Discount above price", "الخصم أكبر من سعر المعسكر");
  if (sum(p.Payments.map((x) => x.amount)) > price - discount) {
    throw new AppError(400, "Already paid more", "الكشاف دفع أكتر من المبلغ بعد الخصم");
  }
  const updated = await prisma.campParticipant.update({ where: { id: p.id }, data: { discount } });
  res.status(200).json({ message: "Updated", body: updated });
}

// @route POST /api/camp/participant/:id/payment  { amount, date, receivedById }
async function addPayment(req: Request, res: Response) {
  const p = await loadParticipant(req);
  const amount = toInt(req.body?.amount, "المبلغ", { min: 1 })!;
  const date = toDate(req.body?.date, "date")!;
  const receivedById = toInt(req.body?.receivedById, "القائد المستلم", { min: 1 })!;
  const receiver = await prisma.captain.findUnique({ where: { captainId: receivedById } });
  if (!receiver) throw new AppError(404, "Captain not found", "القائد المستلم غير موجود");
  if (p.captainId && !isLeadership(receiver)) {
    throw new AppError(400, "Captains pay القيادة العامة", "فلوس القادة بيستلمها حد من القيادة العامة");
  }
  const remaining = Math.max(0, priceFor(p.Camp, p.captainId ? null : p.sectorBaseName) - p.discount) - sum(p.Payments.map((x) => x.amount));
  if (amount > remaining) throw new AppError(400, "More than remaining", `المتبقي عليه ${remaining} بس`);
  const payment = await prisma.campPayment.create({
    data: { participantId: p.id, amount, date, receivedById, createdById: req.captain!.captainId },
  });
  res.status(201).json({ message: "Added", body: payment });
}

// @route DELETE /api/camp/payment/:id
async function deletePayment(req: Request, res: Response) {
  const payment = await prisma.campPayment.findUnique({ where: { id: parseInt(req.params.id) }, include: { Participant: { include: { Camp: { include: { Prices: true } } } } } });
  if (!payment) throw new AppError(404, "Not found", "غير موجود");
  const p = payment.Participant;
  await requireParticipantAccess(req, p);
  if (!p.captainId) {
    // The sector can't end up having handed over more than it collected
    const t = await sectorTotals(p.campId, p.Camp, p.sectorBaseName ?? "", p.sectorSuffixName ?? "");
    if (t.holding - payment.amount < 0) {
      throw new AppError(400, "Already handed over", "الفلوس دي اتسلمت لخزنة المعسكر خلاص، مينفعش تتمسح");
    }
  } else if ((await treasuryOf(p.campId)).balance - payment.amount < 0) {
    throw new AppError(400, "Already spent", "الفلوس دي اتصرفت من الخزنة، مينفعش تتمسح");
  }
  await prisma.campPayment.delete({ where: { id: payment.id } });
  res.status(200).json({ message: "Deleted" });
}

// @route POST /api/camp/:campId/handover  { baseName, suffixName, amount, date, toCaptainId }
async function addHandover(req: Request, res: Response) {
  const camp = await loadCamp(parseInt(req.params.campId));
  const baseName = String(req.body?.baseName ?? "");
  const suffixName = String(req.body?.suffixName ?? "");
  await requireSector(req, baseName, suffixName);
  const amount = toInt(req.body?.amount, "المبلغ", { min: 1 })!;
  const date = toDate(req.body?.date, "date")!;
  const to = await prisma.captain.findUnique({ where: { captainId: parseInt(req.body?.toCaptainId) } });
  if (!to || !isLeadership(to)) throw new AppError(400, "Choose someone from القيادة العامة", "اختار حد من القيادة العامة");
  const t = await sectorTotals(camp.campId, camp, baseName, suffixName);
  if (amount > t.holding) throw new AppError(400, "More than the sector holds", `اللي مع القطاع ${t.holding} بس`);
  const h = await prisma.campHandover.create({
    data: { campId: camp.campId, sectorBaseName: baseName, sectorSuffixName: suffixName, amount, date, fromCaptainId: req.captain!.captainId, toCaptainId: to.captainId },
  });
  res.status(201).json({ message: "Added", body: h });
}

// @route DELETE /api/camp/handover/:id
// Before confirming: sector captains cancel it, or the receiver rejects it.
// After confirming: only the receiver can delete it (the money goes back to the sector's balance).
async function deleteHandover(req: Request, res: Response) {
  const h = await prisma.campHandover.findUnique({ where: { id: parseInt(req.params.id) } });
  if (!h) throw new AppError(404, "Not found", "غير موجود");
  const isReceiver = h.toCaptainId === req.captain?.captainId;
  if (h.confirmedAt) {
    if (!isReceiver) throw new AppError(400, "Already confirmed", "التسليم ده اتأكد خلاص، اللي استلمه بس هو اللي يقدر يمسحه");
    if ((await treasuryOf(h.campId)).balance - h.amount < 0) {
      throw new AppError(400, "Already spent", "الفلوس دي اتصرفت من الخزنة، امسح المصاريف الأول");
    }
  } else if (!isReceiver) {
    await requireSector(req, h.sectorBaseName, h.sectorSuffixName);
  }
  await prisma.campHandover.delete({ where: { id: h.id } });
  res.status(200).json({ message: "Deleted" });
}

// @route POST /api/camp/handover/:id/confirm   (only the receiving captain)
async function confirmHandover(req: Request, res: Response) {
  const h = await prisma.campHandover.findUnique({ where: { id: parseInt(req.params.id) } });
  if (!h) throw new AppError(404, "Not found", "غير موجود");
  if (h.toCaptainId !== req.captain?.captainId) {
    throw new AppError(403, "Only the receiver confirms", "القائد اللي استلم بس هو اللي يأكد");
  }
  const updated = await prisma.campHandover.update({ where: { id: h.id }, data: { confirmedAt: h.confirmedAt ?? new Date() } });
  res.status(200).json({ message: "Confirmed", body: updated });
}

// @route GET /api/camp/:campId/summary   (general captains)
async function getSummary(req: Request, res: Response) {
  requireGeneral(req);
  const camp = await loadCamp(parseInt(req.params.campId));
  const [participants, handovers, sectors, generals, expenses] = await Promise.all([
    prisma.campParticipant.findMany({ where: { campId: camp.campId }, include: { Payments: { orderBy: { date: "asc" } } }, orderBy: { name: "asc" } }),
    prisma.campHandover.findMany({ where: { campId: camp.campId }, orderBy: { date: "asc" } }),
    prisma.sector.findMany({ where: { archived: false }, select: { baseName: true, suffixName: true } }),
    prisma.captain.findMany({ where: { archived: false }, select: { captainId: true, firstName: true, middleName: true, lastName: true, type: true, committee: true }, orderBy: { firstName: "asc" } }),
    prisma.campExpense.findMany({ where: { campId: camp.campId }, orderBy: [{ date: "asc" }, { id: "asc" }] }),
  ]);
  const names = await captainNames([
    ...participants.flatMap((p) => p.Payments.map((x) => x.receivedById)),
    ...handovers.flatMap((h) => [h.fromCaptainId, h.toCaptainId]),
    ...expenses.map((e) => e.createdById ?? 0),
  ]);
  const spent = sum(expenses.map((e) => e.amount));
  const due = (p: { discount: number; captainId: number | null; sectorBaseName: string | null }) =>
    Math.max(0, priceFor(camp, p.captainId ? null : p.sectorBaseName) - p.discount);
  const paidOf = (p: (typeof participants)[number]) => sum(p.Payments.map((x) => x.amount));

  // One row per sector that has participants or handovers (plus all active sectors, for the full picture)
  const keys = new Map<string, { baseName: string; suffixName: string }>();
  for (const s of sectors) keys.set(`${s.baseName}|${s.suffixName}`, s);
  for (const p of participants) if (!p.captainId) keys.set(`${p.sectorBaseName}|${p.sectorSuffixName}`, { baseName: p.sectorBaseName ?? "", suffixName: p.sectorSuffixName ?? "" });
  for (const h of handovers) keys.set(`${h.sectorBaseName}|${h.sectorSuffixName}`, { baseName: h.sectorBaseName, suffixName: h.sectorSuffixName });

  const sectorRows = [...keys.values()]
    .map((s) => {
      const ps = participants.filter((p) => !p.captainId && p.sectorBaseName === s.baseName && p.sectorSuffixName === s.suffixName);
      const hs = handovers.filter((h) => h.sectorBaseName === s.baseName && h.sectorSuffixName === s.suffixName);
      const collected = sum(ps.map(paidOf));
      const handedConfirmed = sum(hs.filter((h) => h.confirmedAt).map((h) => h.amount));
      const handedPending = sum(hs.filter((h) => !h.confirmedAt).map((h) => h.amount));
      const expected = sum(ps.map(due));
      return {
        sector: `${s.baseName} ${s.suffixName}`.trim(),
        baseName: s.baseName,
        suffixName: s.suffixName,
        price: priceFor(camp, s.baseName),
        count: ps.length,
        expected,
        collected,
        handedConfirmed,
        handedPending,
        holding: collected - handedConfirmed - handedPending,
        owed: expected - collected,
      };
    })
    .sort((a, b) => b.count - a.count || a.sector.localeCompare(b.sector, "ar"));

  const captainRows = participants
    .filter((p) => p.captainId)
    .map((p) => ({
      id: p.id,
      captainId: p.captainId,
      name: p.name,
      discount: p.discount,
      due: due(p),
      paid: paidOf(p),
      remaining: due(p) - paidOf(p),
      payments: p.Payments.map((x) => ({ id: x.id, amount: x.amount, date: x.date, receivedBy: names[x.receivedById] ?? "—" })),
    }));

  // What each general captain has received: confirmed handovers + captains' payments
  const byReceiver = new Map<number, { confirmed: number; pending: number; fromCaptains: number }>();
  const bump = (id: number, k: "confirmed" | "pending" | "fromCaptains", n: number) => {
    const r = byReceiver.get(id) ?? { confirmed: 0, pending: 0, fromCaptains: 0 };
    r[k] += n;
    byReceiver.set(id, r);
  };
  for (const h of handovers) bump(h.toCaptainId, h.confirmedAt ? "confirmed" : "pending", h.amount);
  for (const p of participants.filter((x) => x.captainId)) for (const x of p.Payments) bump(x.receivedById, "fromCaptains", x.amount);

  const tot = (k: keyof (typeof sectorRows)[number]) => sum(sectorRows.map((r) => Number(r[k]) || 0));
  const captainsPaid = sum(captainRows.map((r) => r.paid));
  res.status(200).json({
    message: "Successful retrieval",
    body: {
      camp,
      sectors: sectorRows,
      captains: captainRows,
      receivers: [...byReceiver.entries()].map(([id, r]) => ({ captainId: id, name: names[id] ?? "—", ...r, total: r.confirmed + r.fromCaptains })),
      handovers: handovers.map((h) => ({
        id: h.id,
        sector: `${h.sectorBaseName} ${h.sectorSuffixName}`.trim(),
        amount: h.amount,
        date: h.date,
        from: names[h.fromCaptainId] ?? "—",
        to: names[h.toCaptainId] ?? "—",
        toCaptainId: h.toCaptainId,
        confirmedAt: h.confirmedAt,
      })),
      totals: {
        scouts: tot("count"),
        captains: captainRows.length,
        expected: tot("expected") + sum(captainRows.map((r) => r.due)),
        collected: tot("collected") + captainsPaid,
        // Money that reached the treasury: confirmed handovers + captains' payments
        received: tot("handedConfirmed") + captainsPaid,
        expenses: spent,
        balance: tot("handedConfirmed") + captainsPaid - spent,
        pending: tot("handedPending"),
        holding: tot("holding"),
        owed: tot("owed") + sum(captainRows.map((r) => r.remaining)),
      },
      expenses: expenses.map((e) => ({ id: e.id, amount: e.amount, date: e.date, description: e.description, by: e.createdById ? names[e.createdById] ?? "—" : "—" })),
      canManageTreasury: isLeadership(req.captain),
      allCaptains: generals.map((c) => ({
        captainId: c.captainId,
        name: `${c.firstName} ${c.middleName} ${c.lastName}`.trim(),
        type: c.type,
        leadership: isLeadership(c),
      })),
    },
  });
}

// @route GET /api/camp/receipts   (general captains: handovers sent to me)
async function getMyReceipts(req: Request, res: Response) {
  requireGeneral(req);
  const me = req.captain!.captainId;
  const [handovers, payments] = await Promise.all([
    prisma.campHandover.findMany({ where: { toCaptainId: me }, include: { Camp: { select: { name: true } } }, orderBy: [{ date: "desc" }] }),
    prisma.campPayment.findMany({
      where: { receivedById: me, Participant: { captainId: { not: null } } },
      include: { Participant: { select: { name: true, Camp: { select: { name: true } } } } },
      orderBy: { date: "desc" },
    }),
  ]);
  const names = await captainNames(handovers.map((h) => h.fromCaptainId));
  res.status(200).json({
    message: "Successful retrieval",
    body: {
      handovers: handovers
        .map((h) => ({
          id: h.id,
          camp: h.Camp.name,
          sector: `${h.sectorBaseName} ${h.sectorSuffixName}`.trim(),
          amount: h.amount,
          date: h.date,
          from: names[h.fromCaptainId] ?? "—",
          confirmedAt: h.confirmedAt,
        }))
        .sort((a, b) => Number(!!a.confirmedAt) - Number(!!b.confirmedAt)),
      captainPayments: payments.map((x) => ({ id: x.id, camp: x.Participant.Camp.name, name: x.Participant.name, amount: x.amount, date: x.date })),
      totals: {
        confirmed: sum(handovers.filter((h) => h.confirmedAt).map((h) => h.amount)),
        pending: sum(handovers.filter((h) => !h.confirmedAt).map((h) => h.amount)),
        fromCaptains: sum(payments.map((x) => x.amount)),
      },
    },
  });
}

// @route POST /api/camp/:campId/expense  { amount, date, description }   (القيادة العامة)
async function addExpense(req: Request, res: Response) {
  requireLeadership(req);
  const camp = await loadCamp(parseInt(req.params.campId));
  const amount = toInt(req.body?.amount, "المبلغ", { min: 1 })!;
  const date = toDate(req.body?.date, "date")!;
  const description = String(req.body?.description ?? "").trim().slice(0, 255);
  if (!description) throw new AppError(400, "Description is required", "اكتب المصروف ده كان على إيه");
  const { balance } = await treasuryOf(camp.campId);
  if (amount > balance) throw new AppError(400, "More than the treasury has", `اللي في الخزنة ${balance} بس`);
  const e = await prisma.campExpense.create({ data: { campId: camp.campId, amount, date, description, createdById: req.captain!.captainId } });
  res.status(201).json({ message: "Added", body: e });
}

// @route DELETE /api/camp/expense/:id   (القيادة العامة)
async function deleteExpense(req: Request, res: Response) {
  requireLeadership(req);
  const e = await prisma.campExpense.findUnique({ where: { id: parseInt(req.params.id) } });
  if (!e) throw new AppError(404, "Not found", "غير موجود");
  await prisma.campExpense.delete({ where: { id: e.id } });
  res.status(200).json({ message: "Deleted" });
}

const campController = {
  addExpense: asyncDec(addExpense),
  deleteExpense: asyncDec(deleteExpense),
  listCamps: asyncDec(listCamps),
  createCamp: asyncDec(createCamp),
  updateCamp: asyncDec(updateCamp),
  deleteCamp: asyncDec(deleteCamp),
  getSectorCamp: asyncDec(getSectorCamp),
  addParticipant: asyncDec(addParticipant),
  removeParticipant: asyncDec(removeParticipant),
  setDiscount: asyncDec(setDiscount),
  addPayment: asyncDec(addPayment),
  deletePayment: asyncDec(deletePayment),
  addHandover: asyncDec(addHandover),
  deleteHandover: asyncDec(deleteHandover),
  confirmHandover: asyncDec(confirmHandover),
  getSummary: asyncDec(getSummary),
  getMyReceipts: asyncDec(getMyReceipts),
};

export default campController;
