import { PrismaClient } from "@prisma/client";
import { logger } from "../config/logger";

const prisma = new PrismaClient();
const BASE_URL = process.env.PHOTOS_BASE_URL || "https://www.myphotocode.com";

export async function getPhotosByCode(code: string) {
  if (!code || code.trim().length < 3) throw new Error("Código inválido");

  const cleanCode = code.trim().toUpperCase();

  const photos = await prisma.$queryRaw<any[]>`
    SELECT p.id, p.code, p.event_id, p.booth_id, p.flag, p.CLD_pDelete,
           e.start_date, e.title as event_title
    FROM photos p
    LEFT JOIN events e ON e.id = p.event_id
    WHERE p.code = ${cleanCode} AND p.CLD_pDelete = 0
    ORDER BY p.id ASC
  `;

  if (!photos.length) throw new Error("No se encontraron fotos para este código");

  return photos.map((photo: any) => {
    const startDate = photo.start_date?.toString() ?? "";
    const eventId   = photo.event_id?.toString() ?? "";
    const folder    = `${startDate}${eventId}`;
    return {
      id:         photo.id?.toString(),
      code:       photo.code,
      eventId,
      eventTitle: photo.event_title ?? "",
      urlOriginal: `${BASE_URL}/events/${folder}/${cleanCode}.jpg`,
      urlMobile:   `${BASE_URL}/app/user/photomobile/${cleanCode}.jpg`,
      urlWall:     `${BASE_URL}/app/user/photowall/${cleanCode}.jpg`,
    };
  });
}
