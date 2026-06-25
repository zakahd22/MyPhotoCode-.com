// src/controllers/dongles.controller.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const n = (v: any) => (v === null || v === undefined) ? null : Number(v);
const online = (lastConn: any) =>
  lastConn && (Date.now() - new Date(lastConn).getTime()) < 10 * 60 * 1000;

function esc(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function getUser(req: Request) {
  return (req as any).user;
}

function canSeeBusinessData(req: Request): boolean {
  const role = getUser(req)?.role?.toLowerCase();
  return role === 'super' || role === 'distributor' || role === 'consultant';
}

// ── GET /api/v2/dongles ───────────────────────────────────────────────────
export async function getDongles(req: Request, res: Response, next: NextFunction) {
  try {
    const page   = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit  = Math.min(100, parseInt(req.query.limit as string) || 50);
    const offset = (page - 1) * limit;
    const search = esc((req.query.search as string || '').trim());
    const showBusiness = canSeeBusinessData(req);

    const where = search
      ? `WHERE b.dongle LIKE "%${search}%"
              OR b.reference LIKE "%${search}%"
              OR b.rand_string LIKE "%${search}%"
              OR ab.name LIKE "%${search}%"
              ${showBusiness ? `OR r.name LIKE "%${search}%"` : ''}`
      : '';

    const [rows, total] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          b.id, b.dongle, b.reference, b.rand_string, b.seccode,
          ${showBusiness ? 'b.rental_id, r.name AS rentalName,' : ''}
          abd.idBooth, ab.name AS boothName,
          ab.lastConn, ab.CLD_Status,
          abd.datetimeS, abd.datetimeF
        FROM booths b
        LEFT JOIN App_boothDongle abd ON b.id = abd.idDongle AND abd.datetimeF IS NULL
        LEFT JOIN App_booths      ab  ON abd.idBooth = ab.idBooth
        ${showBusiness ? 'LEFT JOIN rentals r ON b.rental_id = r.id' : ''}
        ${where}
        ORDER BY abd.datetimeS IS NULL ASC, abd.datetimeS DESC
        LIMIT ${limit} OFFSET ${offset}
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*) AS total
        FROM booths b
        LEFT JOIN App_boothDongle abd ON b.id = abd.idDongle AND abd.datetimeF IS NULL
        LEFT JOIN App_booths      ab  ON abd.idBooth = ab.idBooth
        ${showBusiness ? 'LEFT JOIN rentals r ON b.rental_id = r.id' : ''}
        ${where}
      `),
    ]);

    res.json({
      success: true,
      data: rows.map(r => ({
        id:         n(r.id),
        dongle:     r.dongle,
        reference:  r.reference,
        randString: r.rand_string,
        string:     r.rand_string,
        seccode:    r.seccode ?? null,
        rental: showBusiness && r.rental_id
          ? { id: n(r.rental_id), name: r.rentalName }
          : null,
        booth: r.idBooth
          ? { idBooth: n(r.idBooth), name: r.boothName, online: online(r.lastConn), status: n(r.CLD_Status), lastConn: r.lastConn }
          : null,
        assignedSince: r.datetimeS ?? null,
      })),
      total: Number(total[0].total),
      page, limit,
      pages: Math.ceil(Number(total[0].total) / limit),
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/dongles/search?q=XXX ─────────────────────────────────────
export async function searchDongles(req: Request, res: Response, next: NextFunction) {
  try {
    const q = esc((req.query.q as string || '').trim());
    if (!q) {
      res.status(400).json({ success: false, error: { message: 'q es obligatorio' } });
      return;
    }

    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT
        b.id, b.dongle, b.reference, b.rand_string,
        abd.idBooth,
        ab.name AS boothName
      FROM booths b
      LEFT JOIN App_boothDongle abd ON b.id = abd.idDongle AND abd.datetimeF IS NULL
      LEFT JOIN App_booths ab ON ab.idBooth = abd.idBooth
      WHERE b.dongle LIKE "%${q}%" 
         OR b.reference LIKE "%${q}%"
         OR b.rand_string LIKE "%${q}%"
      ORDER BY abd.idBooth IS NULL DESC, b.dongle ASC
      LIMIT 10
    `);

    res.json({
      success: true,
      data: rows.map(r => ({
        id:           n(r.id),
        dongle:       r.dongle,
        reference:    r.reference,
        randString:   r.rand_string,
        string:       r.rand_string,
        currentBooth: r.idBooth
          ? { idBooth: n(r.idBooth), name: r.boothName }
          : null,
      })),
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/dongles/:id ───────────────────────────────────────────────
export async function getDongleById(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ success: false, error: { message: 'Invalid id' } });
      return;
    }

    const showBusiness = canSeeBusinessData(req);

    const [dongle, history] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          b.id, b.dongle, b.reference, b.rand_string, b.seccode,
          ${showBusiness ? 'b.rental_id, r.name AS rentalName,' : ''}
          ab.name AS boothName, ab.lastConn, ab.CLD_Status, ab.location,
          abd.idBooth, abd.datetimeS
        FROM booths b
        ${showBusiness ? 'LEFT JOIN rentals r ON b.rental_id = r.id' : ''}
        LEFT JOIN App_boothDongle abd ON b.id = abd.idDongle AND abd.datetimeF IS NULL
        LEFT JOIN App_booths      ab  ON abd.idBooth = ab.idBooth
        WHERE b.id = ${id}
        LIMIT 1
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT abd.idBooth, ab.name AS boothName, abd.datetimeS, abd.datetimeF
        FROM App_boothDongle abd
        LEFT JOIN App_booths ab ON abd.idBooth = ab.idBooth
        WHERE abd.idDongle = ${id}
        ORDER BY abd.datetimeS DESC LIMIT 20
      `),
    ]);

    if (!dongle.length) {
      res.status(404).json({ success: false, error: { message: 'Dongle not found' } });
      return;
    }

    const d = dongle[0];
    res.json({
      success: true,
      data: {
        id:         n(d.id),
        dongle:     d.dongle,
        reference:  d.reference,
        randString: d.rand_string,
        string:     d.rand_string,
        seccode:    d.seccode ?? null,
        rental: showBusiness && d.rental_id
          ? { id: n(d.rental_id), name: d.rentalName }
          : null,
        currentBooth: d.idBooth
          ? { idBooth: n(d.idBooth), name: d.boothName, location: d.location ?? null, online: online(d.lastConn), status: n(d.CLD_Status), lastConn: d.lastConn ?? null, assignedSince: d.datetimeS ?? null }
          : null,
        history: history.map(h => ({
          idBooth: n(h.idBooth), boothName: h.boothName ?? null,
          from: h.datetimeS, to: h.datetimeF, active: !h.datetimeF,
        })),
      },
    });
  } catch (err) { next(err); }
}

// ── POST /api/v2/dongles/:id/assign ──────────────────────────────────────
export async function assignDongle(req: Request, res: Response, next: NextFunction) {
  try {
    const dongleId = parseInt(req.params.id);
    const boothId  = parseInt(req.body.idBooth);

    if (isNaN(dongleId)) {
      res.status(400).json({ success: false, error: { message: 'id de dongle inválido' } });
      return;
    }
    if (isNaN(boothId)) {
      res.status(400).json({ success: false, error: { message: 'idBooth es obligatorio' } });
      return;
    }

    const dongles = await prisma.$queryRawUnsafe<any[]>(
      `SELECT id, dongle FROM booths WHERE id = ${dongleId} LIMIT 1`
    );
    if (!dongles.length) {
      res.status(404).json({ success: false, error: { message: 'Dongle no encontrado' } });
      return;
    }

    const booths = await prisma.$queryRawUnsafe<any[]>(
      `SELECT idBooth, serialnumber FROM App_booths WHERE idBooth = ${boothId} LIMIT 1`
    );
    if (!booths.length) {
      res.status(404).json({ success: false, error: { message: 'Cabina no encontrada' } });
      return;
    }

    const existing = await prisma.$queryRawUnsafe<any[]>(`
      SELECT idBooth FROM App_boothDongle
      WHERE idDongle = ${dongleId} AND datetimeF IS NULL LIMIT 1
    `);

    if (existing.length && n(existing[0].idBooth) === boothId) {
      res.status(409).json({ success: false, error: { message: 'Este dongle ya está asignado a esta cabina' } });
      return;
    }

    if (existing.length) {
      await prisma.$queryRawUnsafe(`
        UPDATE App_boothDongle SET datetimeF = NOW()
        WHERE idDongle = ${dongleId} AND datetimeF IS NULL
      `);
    }

    await prisma.$queryRawUnsafe(`
      INSERT INTO App_boothDongle (idBooth, idDongle, datetimeS)
      VALUES (${boothId}, ${dongleId}, NOW())
    `);

    const sn = esc(booths[0].serialnumber ?? '');
    const dongleCode = esc(dongles[0].dongle ?? '');
    await prisma.$queryRawUnsafe(`
      INSERT INTO cld_historybooth (comment, data, idBooth, sn)
      VALUES ("Dongle ${dongleCode} assigned to Photobooth( SN : ${sn} )", NOW(), ${boothId}, "${sn}")
    `);

    res.json({
      success: true,
      message: `Dongle ${dongles[0].dongle} asignado correctamente a la cabina #${boothId}`,
    });
  } catch (err) { next(err); }
}

// ── DELETE /api/v2/dongles/:id/unassign ──────────────────────────────────
export async function unassignDongle(req: Request, res: Response, next: NextFunction) {
  try {
    const dongleId = parseInt(req.params.id);
    if (isNaN(dongleId)) {
      res.status(400).json({ success: false, error: { message: 'id inválido' } });
      return;
    }

    const existing = await prisma.$queryRawUnsafe<any[]>(`
      SELECT abd.idBooth, ab.serialnumber
      FROM App_boothDongle abd
      JOIN App_booths ab ON ab.idBooth = abd.idBooth
      WHERE abd.idDongle = ${dongleId} AND abd.datetimeF IS NULL LIMIT 1
    `);

    if (!existing.length) {
      res.status(404).json({ success: false, error: { message: 'Este dongle no tiene ninguna asignación activa' } });
      return;
    }

    await prisma.$queryRawUnsafe(`
      UPDATE App_boothDongle SET datetimeF = NOW()
      WHERE idDongle = ${dongleId} AND datetimeF IS NULL
    `);

    const idBooth = n(existing[0].idBooth);
    const sn = esc(existing[0].serialnumber ?? '');
    await prisma.$queryRawUnsafe(`
      INSERT INTO cld_historybooth (comment, data, idBooth, sn)
      VALUES ("Dongle unassigned from Photobooth( SN : ${sn} )", NOW(), ${idBooth}, "${sn}")
    `);

    res.json({ success: true, message: 'Dongle desvinculado correctamente' });
  } catch (err) { next(err); }
}