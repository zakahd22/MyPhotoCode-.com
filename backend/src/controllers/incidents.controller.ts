
//incidents.controller.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const n = (v: any) => (v === null || v === undefined) ? null : Number(v);

const STATUS_LABELS: Record<number, string> = {
  0: 'Nuevo',
  1: 'Pendiente',
  2: 'Cerrado',
};

// ── GET /api/v2/incidents ──────────────────────────────────────────────────
export async function getIncidents(req: Request, res: Response, next: NextFunction) {
  try {
    const page   = Math.max(1, parseInt(req.query.page  as string) || 1);
    const limit  = Math.min(100, parseInt(req.query.limit as string) || 50);
    const offset = (page - 1) * limit;
    const search = (req.query.search as string || '').trim();
    const status = req.query.status as string | undefined;

    const conditions: string[] = [];
    if (search) conditions.push(`(i.coment LIKE "%${search}%" OR i.user LIKE "%${search}%" OR i.code LIKE "%${search}%")`);
    if (status !== undefined && status !== '') conditions.push(`i.status = ${parseInt(status)}`);

    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    const [rows, total, counts] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          i.id, i.idBooth, i.coment, i.datetime, i.code, i.user, i.status,
          ab.name AS boothName,
          (SELECT COUNT(*) FROM CLD_Inc_coments c WHERE c.incident = i.id) AS commentCount
        FROM CLD_Incidents i
        LEFT JOIN App_booths ab ON i.idBooth = ab.idBooth
        ${where}
        ORDER BY FIELD(i.status, 0, 1, 2), i.datetime DESC
        LIMIT ${limit} OFFSET ${offset}
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*) AS total
        FROM CLD_Incidents i
        ${where}
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT status, COUNT(*) AS total
        FROM CLD_Incidents
        GROUP BY status
      `),
    ]);

    res.json({
      success: true,
      data: rows.map(r => ({
        id:           n(r.id),
        idBooth:      n(r.idBooth),
        boothName:    r.boothName ?? null,
        coment:       r.coment,
        datetime:     r.datetime,
        code:         r.code,
        user:         r.user,
        status:       n(r.status),
        statusLabel:  STATUS_LABELS[n(r.status) ?? 0] ?? 'Desconocido',
        commentCount: Number(r.commentCount),
      })),
      total:  Number(total[0].total),
      page,
      limit,
      pages:  Math.ceil(Number(total[0].total) / limit),
      counts: {
        nuevo:    Number(counts.find((c: any) => n(c.status) === 0)?.total ?? 0),
        pendiente: Number(counts.find((c: any) => n(c.status) === 1)?.total ?? 0),
        cerrado:  Number(counts.find((c: any) => n(c.status) === 2)?.total ?? 0),
      },
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/incidents/:id ──────────────────────────────────────────────
export async function getIncidentById(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ success: false, error: { message: 'Invalid id' } });
      return;
    }

    const [rows, comments] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          i.id, i.idBooth, i.coment, i.datetime, i.code, i.user, i.status,
          ab.name AS boothName, ab.location AS boothLocation
        FROM CLD_Incidents i
        LEFT JOIN App_booths ab ON i.idBooth = ab.idBooth
        WHERE i.id = ${id}
        LIMIT 1
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT id, coment, datetime, user
        FROM CLD_Inc_coments
        WHERE incident = ${id}
        ORDER BY datetime ASC
      `),
    ]);

    if (!rows.length) {
      res.status(404).json({ success: false, error: { message: 'Incidencia no encontrada' } });
      return;
    }

    const i = rows[0];
    res.json({
      success: true,
      data: {
        id:            n(i.id),
        idBooth:       n(i.idBooth),
        boothName:     i.boothName     ?? null,
        boothLocation: i.boothLocation ?? null,
        coment:        i.coment,
        datetime:      i.datetime,
        code:          i.code,
        user:          i.user,
        status:        n(i.status),
        statusLabel:   STATUS_LABELS[n(i.status) ?? 0] ?? 'Desconocido',
        comments: comments.map(c => ({
          id:       n(c.id),
          coment:   c.coment,
          datetime: c.datetime,
          user:     c.user,
        })),
      },
    });
  } catch (err) { next(err); }
}

// ── PATCH /api/v2/incidents/:id ────────────────────────────────────────────
export async function updateIncident(req: Request, res: Response, next: NextFunction) {
  try {
    const id     = parseInt(req.params.id);
    const { status } = req.body;

    if (status === undefined) {
      res.status(400).json({ success: false, error: { message: 'Nada que actualizar' } });
      return;
    }

    await prisma.$queryRawUnsafe(`
      UPDATE CLD_Incidents SET status = ${parseInt(status)} WHERE id = ${id}
    `);

    res.json({ success: true });
  } catch (err) { next(err); }
}

// ── POST /api/v2/incidents/:id/comments ───────────────────────────────────
export async function addComment(req: Request, res: Response, next: NextFunction) {
  try {
    const id      = parseInt(req.params.id);
    const coment  = (req.body.coment as string || '').trim();
    const user    = (req.body.user   as string || 'superadmin').trim();

    if (!coment) {
      res.status(400).json({ success: false, error: { message: 'coment requerido' } });
      return;
    }

    await prisma.$queryRawUnsafe(`
      INSERT INTO CLD_Inc_coments (coment, incident, datetime, user)
      VALUES ("${coment}", ${id}, NOW(), "${user}")
    `);

    res.json({ success: true });
  } catch (err) { next(err); }
}