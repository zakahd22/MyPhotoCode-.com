import { Request, Response, NextFunction } from "express";
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const n = (v: any) => (v === null || v === undefined) ? null : Number(v);

export async function getDongles(req: Request, res: Response, next: NextFunction) {
  try {
    const page   = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit  = Math.min(100, parseInt(req.query.limit as string) || 50);
    const search = (req.query.search as string || "").trim();
    const offset = (page - 1) * limit;
    const where  = search ? `WHERE b.dongle LIKE "%${search}%" OR b.reference LIKE "%${search}%" OR b.rand_string LIKE "%${search}%" OR ab.name LIKE "%${search}%"` : "";

    const [rows, total] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT b.id, b.dongle, b.reference, b.rand_string, b.seccode,
               b.rental_id, r.name as rentalName,
               abd.idBooth, ab.name as boothName,
               ab.lastConn, ab.CLD_Status,
               abd.datetimeS, abd.datetimeF
        FROM booths b
        LEFT JOIN App_boothDongle abd ON b.id = abd.idDongle AND abd.datetimeF IS NULL
        LEFT JOIN App_booths ab ON abd.idBooth = ab.idBooth
        LEFT JOIN rentals r ON b.rental_id = r.id
        ${where}
        ORDER BY abd.datetimeS DESC
        LIMIT ${limit} OFFSET ${offset}
      `),
      prisma.$queryRawUnsafe<any[]>(`SELECT COUNT(*) as total FROM booths b LEFT JOIN App_boothDongle abd ON b.id=abd.idDongle AND abd.datetimeF IS NULL LEFT JOIN App_booths ab ON abd.idBooth=ab.idBooth ${where}`),
    ]);

    const online = (lastConn: any) => lastConn && (Date.now() - new Date(lastConn).getTime()) < 10 * 60 * 1000;

    res.json({
      success: true,
      data: rows.map(r => ({
        id:         n(r.id),
        dongle:     r.dongle,
        reference:  r.reference,
        randString: r.rand_string,
        seccode:    r.seccode ?? null,
        rental:     r.rental_id ? { id: n(r.rental_id), name: r.rentalName } : null,
        booth:      r.idBooth ? {
          idBooth:  n(r.idBooth),
          name:     r.boothName,
          online:   online(r.lastConn),
          status:   n(r.CLD_Status),
          lastConn: r.lastConn,
        } : null,
        assignedSince: r.datetimeS ?? null,
      })),
      total:  Number(total[0].total),
      page, limit,
      pages:  Math.ceil(Number(total[0].total) / limit),
    });
  } catch (err) { next(err); }
}

export async function getDongleById(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    const [dongle, history] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT b.*, r.name as rentalName,
               ab.name as boothName, ab.lastConn, ab.CLD_Status, ab.location
        FROM booths b
        LEFT JOIN rentals r ON b.rental_id = r.id
        LEFT JOIN App_boothDongle abd ON b.id = abd.idDongle AND abd.datetimeF IS NULL
        LEFT JOIN App_booths ab ON abd.idBooth = ab.idBooth
        WHERE b.id = ${id}
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT abd.idBooth, ab.name as boothName, abd.datetimeS, abd.datetimeF
        FROM App_boothDongle abd
        LEFT JOIN App_booths ab ON abd.idBooth = ab.idBooth
        WHERE abd.idDongle = ${id}
        ORDER BY abd.datetimeS DESC
        LIMIT 20
      `),
    ]);

    if (!dongle.length) { res.status(404).json({ success: false, error: { message: "Dongle not found" } }); return; }
    const d = dongle[0];
    const online = d.lastConn && (Date.now() - new Date(d.lastConn).getTime()) < 10 * 60 * 1000;

    res.json({
      success: true,
      data: {
        id:         n(d.id),
        dongle:     d.dongle,
        reference:  d.reference,
        randString: d.rand_string,
        seccode:    d.seccode,
        rental:     d.rental_id ? { id: n(d.rental_id), name: d.rentalName } : null,
        currentBooth: d.idBooth ? {
          idBooth:  n(d.idBooth),
          name:     d.boothName,
          location: d.location,
          online,
          status:   n(d.CLD_Status),
          lastConn: d.lastConn,
        } : null,
        history: history.map(h => ({
          idBooth:   n(h.idBooth),
          boothName: h.boothName,
          from:      h.datetimeS,
          to:        h.datetimeF,
          active:    !h.datetimeF,
        })),
      },
    });
  } catch (err) { next(err); }
}