import { prisma } from "../database/db";

// Who may act on a sector: general captains on any sector, unit captains on
// their unit's sectors, regular captains on their own sector.
export async function canManageSector(captain: any, baseName: string, suffixName: string) {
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
