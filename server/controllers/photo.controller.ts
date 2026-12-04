import { Request, Response } from "express";
import { prisma } from "../database/db";
import AppError from "../utils/AppError";
import asyncDec from "../utils/asyncDec";
import { canManageSector } from "../utils/sectorAccess";

// Profile photos for scouts and captains. The browser shrinks the picture to a
// small square JPEG before uploading, so a photo is a few dozen KB and lives in
// the Photo table. Scout/Captain.photoUpdatedAt says a photo exists and is used
// as a version in the URL so browsers can cache it.
const MAX_BYTES = 300 * 1024;
const KINDS = ["scout", "captain"] as const;
type Kind = (typeof KINDS)[number];

function parse(req: Request): { kind: Kind; id: number; key: string } {
  const kind = req.params.kind as Kind;
  const id = parseInt(req.params.id);
  if (!KINDS.includes(kind) || !Number.isInteger(id) || id <= 0) {
    throw new AppError(400, "Invalid photo target", "طلب غير صالح");
  }
  return { kind, id, key: `${kind}:${id}` };
}

// Scouts: captains who manage the scout's sector. Captains: themselves, or a
// general captain.
async function canEdit(captain: any, kind: Kind, id: number) {
  if (kind === "captain") return captain.captainId === id || captain.type === "general";
  const scout = await prisma.scout.findUnique({
    where: { scoutId: id },
    select: { sectorBaseName: true, sectorSuffixName: true },
  });
  if (!scout) throw new AppError(404, "Scout not found", "الكشاف غير موجود");
  return canManageSector(captain, scout.sectorBaseName, scout.sectorSuffixName);
}

async function setUpdatedAt(kind: Kind, id: number, at: Date | null) {
  if (kind === "scout") {
    await prisma.scout.update({ where: { scoutId: id }, data: { photoUpdatedAt: at } });
  } else {
    await prisma.captain.update({ where: { captainId: id }, data: { photoUpdatedAt: at } });
  }
}

const photoController = {
  getPhoto: asyncDec(async (req: Request, res: Response) => {
    const { key } = parse(req);
    const photo = await prisma.photo.findUnique({ where: { key } });
    if (!photo) throw new AppError(404, "No photo", "لا توجد صورة");
    res.setHeader("Content-Type", photo.mimeType);
    // URLs carry ?v=<photoUpdatedAt>, so a cached copy is never stale.
    res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
    res.status(200).send(Buffer.from(photo.data));
  }),

  setPhoto: asyncDec(async (req: Request, res: Response) => {
    const { kind, id, key } = parse(req);
    if (!(await canEdit(req.captain, kind, id))) {
      throw new AppError(403, "Not allowed", "ليس لديك صلاحية لتغيير هذه الصورة");
    }
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.image ?? ""));
    if (!match) throw new AppError(400, "Invalid image", "الصورة غير صالحة");
    const data = Buffer.from(match[2], "base64");
    if (data.length === 0 || data.length > MAX_BYTES) {
      throw new AppError(400, "Image too large", "حجم الصورة كبير");
    }
    const now = new Date();
    await prisma.photo.upsert({
      where: { key },
      update: { data, mimeType: match[1], updatedAt: now },
      create: { key, data, mimeType: match[1], updatedAt: now },
    });
    await setUpdatedAt(kind, id, now);
    res.status(200).json({ message: "Photo saved", body: { photoUpdatedAt: now } });
  }),

  deletePhoto: asyncDec(async (req: Request, res: Response) => {
    const { kind, id, key } = parse(req);
    if (!(await canEdit(req.captain, kind, id))) {
      throw new AppError(403, "Not allowed", "ليس لديك صلاحية لتغيير هذه الصورة");
    }
    await prisma.photo.deleteMany({ where: { key } });
    await setUpdatedAt(kind, id, null);
    res.status(200).json({ message: "Photo removed", body: { photoUpdatedAt: null } });
  }),
};

export default photoController;
