// src/controllers/photos.controller.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const n = (v: any) => (v === null || v === undefined) ? null : Number(v);

// ── Helpers ─────────────────────────────────────────────────────────────────
// Builds a SQL WHERE condition string based on the logged-in user's role.
// Returns an empty string if the user is 'super' or 'consultant' (they see all).
// Otherwise, filters by owner or distributor ID.
function buildOwnerFilterCondition(req: Request, boothAlias = 'ab'): string {
  const user = (req as any).user;
  if (!user) return ''; // Should not happen if authenticate middleware is used
  if (user.role === 'super' || user.role === 'consultant') return '';
  if (user.role === 'owner') {
    return `${boothAlias}.owner = ${user.id}`;
  }
  if (user.role === 'distributor') {
    return `${boothAlias}.CLD_Distributor = ${user.id}`;
  }
  return '';
}

// ── Stats cache (5 min TTL) ───────────────────────────────────────────────
let statsCache: { data: any; ts: number } | null = null;
const STATS_TTL = 5 * 60 * 1000;

// ── GET /api/v2/photos ────────────────────────────────────────────────────
export async function getPhotos(req: Request, res: Response, next: NextFunction) {
  try {
    const page     = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit    = Math.min(100, parseInt(req.query.limit as string) || 50);
    const offset   = (page - 1) * limit;
    const search   = (req.query.search as string || '').trim();
    const eventId  = req.query.eventId  ? parseInt(req.query.eventId as string)  : null;
    const boothId  = req.query.boothId  ? parseInt(req.query.boothId as string)  : null;
    const dateFrom = req.query.dateFrom as string || null;
    const dateTo   = req.query.dateTo   as string || null;
    const deleted  = req.query.deleted  === 'true' ? 0 : 1;
    
    const ownerCondition = buildOwnerFilterCondition(req, 'ab');

    // Construct the FROM and WHERE clauses for the inner query (pagination)
    let innerFromClause = `FROM photos p`;
    const innerWhereConditions: string[] = [`p.CLD_pDelete = ${deleted}`];

    if (ownerCondition) {
      innerFromClause += ` LEFT JOIN App_booths ab ON ab.idBooth = p.booth_id`;
      innerWhereConditions.push(ownerCondition);
    }

    if (search)   innerWhereConditions.push(`p.code = '${search.replace(/'/g, "\\'")}'`);
    if (eventId)  innerWhereConditions.push(`p.event_id = ${eventId}`);
    if (boothId)  innerWhereConditions.push(`p.booth_id = ${boothId}`);
    if (dateFrom) innerWhereConditions.push(`p.Appusr_datetime >= '${dateFrom}'`);
    if (dateTo)   innerWhereConditions.push(`p.Appusr_datetime <= '${dateTo} 23:59:59'`);

    const innerWhereClause = innerWhereConditions.length > 0 ? 'WHERE ' + innerWhereConditions.join(' AND ') : '';

    const countResult = await prisma.$queryRawUnsafe<any[]>(`
      SELECT COUNT(*) as total ${innerFromClause} ${innerWhereClause}
    `);
    const totalNum = Number(countResult[0].total);

    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT
        p.id, p.code, p.event_id, p.booth_id, p.Appusr_datetime,
        p.CLD_pDelete, p.flag,
        e.title      AS eventTitle,
        ab.name      AS boothName,
        ab.location  AS boothLocation,
        r.name       AS ownerName
      FROM (
        SELECT p.id
        ${innerFromClause}
        ${innerWhereClause}
        ORDER BY p.Appusr_datetime DESC
        LIMIT ${limit} OFFSET ${offset}
      ) AS paginated
      JOIN photos p ON p.id = paginated.id
      LEFT JOIN events     e  ON e.id      = p.event_id
      LEFT JOIN App_booths ab ON ab.idBooth = p.booth_id
      LEFT JOIN rentals    r  ON r.id       = ab.owner
      ORDER BY p.Appusr_datetime DESC
    `);

    const data = rows.map(r => ({
      id:            n(r.id),
      code:          r.code,
      eventId:       n(r.event_id),
      eventTitle:    r.eventTitle    ?? null,
      boothId:       n(r.booth_id),
      boothName:     r.boothName     ?? null,
      boothLocation: r.boothLocation ?? null,
      ownerName:     r.ownerName     ?? null,
      takenAt:       r.Appusr_datetime ?? null,
      deleted:       r.CLD_pDelete === 0,
      flag:          n(r.flag),
    }));

    res.json({
      success: true,
      cached:  false,
      data,
      total:   totalNum,
      page, limit,
      pages:   Math.ceil(totalNum / limit),
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/photos/search?code=XXX ───────────────────────────────────
export async function searchByCode(req: Request, res: Response, next: NextFunction) {
  try {
    const code = (req.query.code as string || req.params.code || '').trim().toUpperCase();
    const ownerCondition = buildOwnerFilterCondition(req, 'ab');

    if (!code || code.length < 2) {
      res.status(400).json({ success: false, error: 'Code must be at least 2 characters' });
      return;
    }

    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT
        p.id, p.code, p.event_id, p.booth_id, p.Appusr_datetime,
        p.CLD_pDelete, p.flag,
        e.title      AS eventTitle,
        e.start_date AS eventDate,
        ab.name      AS boothName,
        ab.location  AS boothLocation,
        ab.serialnumber AS boothSerial,
        r.name       AS ownerName,
        r.App_email  AS ownerEmail
      FROM photos p
      LEFT JOIN events     e  ON e.id      = p.event_id
      LEFT JOIN App_booths ab ON ab.idBooth = p.booth_id
      LEFT JOIN rentals    r  ON r.id       = ab.owner
      WHERE p.code = '${code.replace(/'/g, "\\'")}' 
      ${ownerCondition ? `AND ${ownerCondition}` : ''}
      ORDER BY p.Appusr_datetime DESC
      LIMIT 20
    `);

    res.json({
      success: true,
      query:   code,
      total:   rows.length,
      results: rows.map(r => ({
        id:            n(r.id),
        code:          r.code,
        eventId:       n(r.event_id),
        eventTitle:    r.eventTitle    ?? null,
        boothId:       n(r.booth_id),
        boothName:     r.boothName     ?? null,
        boothLocation: r.boothLocation ?? null,
        boothSerial:   r.boothSerial   ?? null,
        ownerName:     r.ownerName     ?? null,
        ownerEmail:    r.ownerEmail    ?? null,
        takenAt:       r.Appusr_datetime ?? null,
        deleted:       r.CLD_pDelete === 0,
      })),
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/photos/:id ────────────────────────────────────────────────
export async function getPhotoById(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ success: false, error: 'Invalid id' }); return; }
    const ownerCondition = buildOwnerFilterCondition(req, 'ab');

    const [rows, shares] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          p.id, p.code, p.event_id, p.booth_id, p.Appusr_datetime,
          p.CLD_pDelete, p.flag, p.pbs_id,
          e.title            AS eventTitle,
          e.start_date       AS eventDate,
          e.CLD_SecurityCode AS eventCode,
          ab.name            AS boothName,
          ab.location        AS boothLocation,
          ab.serialnumber    AS boothSerial,
          ab.version         AS boothVersion,
          r.name             AS ownerName,
          r.App_email        AS ownerEmail
        FROM photos p
        LEFT JOIN events     e  ON e.id      = p.event_id
        LEFT JOIN App_booths ab ON ab.idBooth = p.booth_id
        LEFT JOIN rentals    r  ON r.id       = ab.owner
        WHERE p.id = ${id} ${ownerCondition ? `AND ${ownerCondition}` : ''}
        LIMIT 1
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT id, method, contact, timestamp, state, cost, ISOCountry, prefix
        FROM gestor
        WHERE code = (SELECT code FROM photos WHERE id = ${id} LIMIT 1)
        ORDER BY timestamp DESC
        LIMIT 10
      `).catch(() => []),
    ]);

    if (!rows.length) {
      res.status(404).json({ success: false, error: 'Photo not found' });
      return;
    }

    const p = rows[0];
    const methodLabel = (m: number) =>
      ({ 1: 'SMS', 2: 'WhatsApp', 3: 'Email', 4: 'Facebook' }[m] ?? `Method ${m}`);

    res.json({
      success: true,
      data: {
        id:      n(p.id),
        code:    p.code,
        takenAt: p.Appusr_datetime ?? null,
        deleted: p.CLD_pDelete === 0,
        flag:    n(p.flag),
        pbsId:   n(p.pbs_id),
        event: p.event_id ? {
          id:        n(p.event_id),
          title:     p.eventTitle  ?? null,
          startDate: p.eventDate   ?? null,
          code:      p.eventCode   ?? null,
        } : null,
        booth: p.booth_id ? {
          id:       n(p.booth_id),
          name:     p.boothName     ?? null,
          location: p.boothLocation ?? null,
          serial:   p.boothSerial   ?? null,
          version:  p.boothVersion  ?? null,
        } : null,
        owner: p.ownerName ? {
          name:  p.ownerName,
          email: p.ownerEmail ?? null,
        } : null,
        shares: shares.map((s: any) => ({
          id:      n(s.id),
          method:  methodLabel(n(s.method) ?? 0),
          contact: s.contact,
          sentAt:  s.timestamp,
          status:  s.state === 1 ? 'sent' : s.state === 2 ? 'failed' : 'pending',
          cost:    s.cost ? Number(s.cost) : 0,
          country: s.ISOCountry ?? null,
        })),
      },
    });
  } catch (err) { next(err); }
}

// ── DELETE /api/v2/photos/:id ─────────────────────────────────────────────
export async function deletePhoto(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ success: false, error: 'Invalid id' }); return; }

    const ownerCondition = buildOwnerFilterCondition(req, 'ab');
    
    // Verificar existencia y propiedad
    const check = await prisma.$queryRawUnsafe<any[]>(`
      SELECT p.id, p.CLD_pDelete 
      FROM photos p
      LEFT JOIN App_booths ab ON ab.idBooth = p.booth_id
      WHERE p.id = ${id} ${ownerCondition ? `AND ${ownerCondition}` : ''}
      LIMIT 1
    `);

    if (!check.length) {
      res.status(404).json({ success: false, error: 'Photo not found' });
      return;
    }
    if (check[0].CLD_pDelete === 0) {
      res.status(400).json({ success: false, error: 'Photo already deleted' });
      return;
    }

    await prisma.photos.update({
      where: { id: BigInt(id) },
      data:  { CLD_pDelete: 0 },
    });

    // Invalidar cachés
    statsCache = null;

    res.json({
      success: true,
      message: 'Photo marked as deleted (GDPR soft delete)',
      id,
      note: 'Physical file removal requires server-side job (Phase 7)',
    });
  } catch (err) { next(err); }
}

// ── PATCH /api/v2/photos/:id/restore ─────────────────────────────────────
export async function restorePhoto(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ success: false, error: 'Invalid id' }); return; }

    const ownerCondition = buildOwnerFilterCondition(req, 'ab');
    const check = await prisma.$queryRawUnsafe<any[]>(`
      SELECT p.id, p.CLD_pDelete 
      FROM photos p
      LEFT JOIN App_booths ab ON ab.idBooth = p.booth_id
      WHERE p.id = ${id} ${ownerCondition ? `AND ${ownerCondition}` : ''}
      LIMIT 1
    `);

    if (!check.length) {
      res.status(404).json({ success: false, error: 'Photo not found' });
      return;
    }
    if (check[0].CLD_pDelete === 1) {
      res.status(400).json({ success: false, error: 'Photo is not deleted' });
      return;
    }

    await prisma.photos.update({
      where: { id: BigInt(id) },
      data:  { CLD_pDelete: 1 },
    });

    // Invalidar cachés
    statsCache = null;

    res.json({ success: true, message: 'Photo restored', id });
  } catch (err) { next(err); }
}

// ── GET /api/v2/photos/stats ──────────────────────────────────────────────
export async function getPhotoStats(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerCondition = buildOwnerFilterCondition(req, 'ab');
    const isGlobal = !ownerCondition;

    // Solo usar caché para administradores (datos globales)
    if (isGlobal && statsCache && Date.now() - statsCache.ts < STATS_TTL) {
      res.json({ success: true, cached: true, data: statsCache.data });
      return;
    }

    const joinBooth = ownerCondition ? ` LEFT JOIN App_booths ab ON ab.idBooth = p.booth_id ` : '';
    const wherePrefix = ownerCondition ? ` WHERE ${ownerCondition} ` : '';
    const whereAnd = ownerCondition ? ` AND ${ownerCondition} ` : '';

    // ✅ OPTIMIZACIÓN: Queries separadas con índices, sin JOINs innecesarios
    const [totals, topBooths, byMonth, sharesByMethod] = await Promise.all([
      // Totales: solo tabla photos, usa índice en CLD_pDelete + Appusr_datetime
      prisma.$queryRawUnsafe<any[]>(ownerCondition ? `
        SELECT
          COUNT(*)                                                            AS total,
          SUM(p.CLD_pDelete = 0)                                               AS deleted,
          SUM(p.CLD_pDelete = 1)                                               AS active,
          SUM(DATE(p.Appusr_datetime) = CURDATE())                             AS today,
          SUM(DATE(p.Appusr_datetime) >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)) AS last7days
        FROM photos p
        ${joinBooth}
        ${wherePrefix}
      ` : `
        SELECT
          COUNT(*)                                                            AS total,
          SUM(CLD_pDelete = 0)                                               AS deleted,
          SUM(CLD_pDelete = 1)                                               AS active,
          SUM(DATE(Appusr_datetime) = CURDATE())                             AS today,
          SUM(DATE(Appusr_datetime) >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)) AS last7days
        FROM photos
        FORCE INDEX (idx_photos_delete_date)
      `).catch(() => prisma.$queryRawUnsafe<any[]>(`
        SELECT
          COUNT(*)                                                            AS total,
          SUM(CLD_pDelete = 0)                                               AS deleted,
          SUM(CLD_pDelete = 1)                                               AS active,
          SUM(DATE(Appusr_datetime) = CURDATE())                             AS today,
          SUM(DATE(Appusr_datetime) >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)) AS last7days
        FROM photos
      `)),
      
      // Top booths: LIMIT 10 reduce carga
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          ab.idBooth, ab.name AS boothName, ab.location,
          COUNT(p.id) AS photoCount,
          SUM(p.Appusr_datetime >= DATE_SUB(NOW(), INTERVAL 7 DAY)) AS last7days,
          r.name AS ownerName
        FROM photos p
        FORCE INDEX FOR JOIN (idx_photos_booth_delete)
        LEFT JOIN App_booths ab ON ab.idBooth = p.booth_id
        LEFT JOIN rentals r ON r.id = ab.owner
        WHERE p.CLD_pDelete = 1 ${whereAnd}
        GROUP BY ab.idBooth, ab.name, ab.location, r.name
        ORDER BY photoCount DESC
        LIMIT 10
      `).catch(() => prisma.$queryRawUnsafe<any[]>(`
        SELECT
          ab.idBooth, ab.name AS boothName, ab.location,
          COUNT(p.id) AS photoCount,
          SUM(p.Appusr_datetime >= DATE_SUB(NOW(), INTERVAL 7 DAY)) AS last7days,
          r.name AS ownerName
        FROM photos p
        LEFT JOIN App_booths ab ON ab.idBooth = p.booth_id
        LEFT JOIN rentals r ON r.id = ab.owner
        WHERE p.CLD_pDelete = 1 ${whereAnd}
        GROUP BY ab.idBooth, ab.name, ab.location, r.name
        ORDER BY photoCount DESC
        LIMIT 10
      `)),
      
      // By month: solo 6 meses
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          DATE_FORMAT(p.Appusr_datetime, '%Y-%m') AS month,
          COUNT(*) AS count
        FROM photos p
        ${joinBooth}
        WHERE p.Appusr_datetime >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
          AND p.CLD_pDelete = 1
          ${whereAnd}
        GROUP BY month
        ORDER BY month ASC
      `),
      
      // Shares: tabla pequeña, rápida
      prisma.$queryRawUnsafe<any[]>(`
        SELECT g.method, COUNT(*) AS count
        FROM gestor g
        JOIN photos p ON p.code = g.code
        ${joinBooth}
        ${wherePrefix}
        GROUP BY g.method
        ORDER BY count DESC
      `).catch(() => []),
    ]);

    const t = totals[0];
    const methodLabel = (m: number) =>
      ({ 1: 'SMS', 2: 'WhatsApp', 3: 'Email', 4: 'Facebook' }[m] ?? `Method ${m}`);

    const data = {
      totals: {
        total:     Number(t.total),
        active:    Number(t.active),
        deleted:   Number(t.deleted),
        today:     Number(t.today),
        last7days: Number(t.last7days),
      },
      topBooths: topBooths.map(b => ({
        boothId:    n(b.idBooth),
        boothName:  b.boothName,
        location:   b.location   ?? null,
        ownerName:  b.ownerName  ?? null,
        photoCount: Number(b.photoCount),
        last7days:  Number(b.last7days),
      })),
      byMonth: byMonth.map(m => ({
        month: m.month,
        count: Number(m.count),
      })),
      sharesByMethod: sharesByMethod.map((s: any) => ({
        method: methodLabel(n(s.method) ?? 0),
        count:  Number(s.count),
      })),
    };

    // Guardar en caché solo si son datos globales
    if (isGlobal) {
      statsCache = { data, ts: Date.now() };
    }
    res.json({ success: true, cached: false, data });
  } catch (err) { next(err); }
}