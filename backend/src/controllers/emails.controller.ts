// src/controllers/emails.controller.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const n = (v: any) => (v === null || v === undefined) ? null : Number(v);

const TYPE_LABELS: Record<number, string> = {
  0: 'Photo delivery',
  1: 'Owner notification',
  2: 'Welcome / credentials',
};

// ✅ NUEVO: helper de filtrado por rol — events.rental_id = rentals.id directamente
// (confirmado: no hace falta pasar por App_booths)
function buildEventOwnerFilter(req: Request, eventAlias = 'e'): string {
  const user = (req as any).user;
  if (!user || !user.role) return ' AND 1=0';
  const role = user.role.toLowerCase();
  if (role === 'super' || role === 'consultant') return '';
  if (role === 'owner') return ` AND ${eventAlias}.rental_id = ${user.id}`;
  // distributor: requeriría cruzar rentals.CLD_DistributorId — lo añadimos
  // cuando trabajemos el rol distributor específicamente
  return ' AND 1=0';
}

// Igual pero para usar como condición standalone con WHERE (no AND)
function buildEventOwnerWhereClause(req: Request, eventAlias = 'e'): string {
  const filter = buildEventOwnerFilter(req, eventAlias);
  return filter ? filter.replace(/^ AND /, 'WHERE ') : '';
}

// ── GET /api/v2/emails/templates ──────────────────────────────────────────
export async function getTemplates(req: Request, res: Response, next: NextFunction) {
  try {
    const eventId = req.query.eventId ? parseInt(req.query.eventId as string) : null;
    const type    = req.query.type    !== undefined ? parseInt(req.query.type as string) : null;

    const conditions: string[] = [];
    if (eventId !== null) conditions.push(`t.event = ${eventId}`);
    if (type    !== null) conditions.push(`t.type = ${type}`);

    // ✅ FIX: filtro por rol — owner solo ve plantillas de SUS eventos
    const ownerFilter = buildEventOwnerFilter(req, 'e');
    const baseWhere = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
    const fullWhere = baseWhere
      ? `${baseWhere} ${ownerFilter}`
      : (ownerFilter ? `WHERE 1=1 ${ownerFilter}` : '');

    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT t.id, t.event, t.type, t.text,
             e.title AS eventTitle
      FROM CLD_emailsText t
      LEFT JOIN events e ON e.id = t.event
      ${fullWhere}
      ORDER BY t.event ASC, t.type ASC
    `);

    res.json({
      success: true,
      total: rows.length,
      data: rows.map(r => ({
        id:         n(r.id),
        eventId:    n(r.event),
        eventTitle: r.eventTitle ?? null,
        type:       n(r.type),
        typeLabel:  TYPE_LABELS[n(r.type) ?? -1] ?? `Type ${n(r.type)}`,
        text:       r.text,
      })),
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/emails/templates/:id ─────────────────────────────────────
export async function getTemplateById(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ success: false, error: 'Invalid id' }); return; }

    // ✅ FIX: filtro por rol aplicado también al detalle individual,
    // así un owner no puede ver el contenido de una plantilla ajena
    // adivinando/iterando ids por la URL
    const ownerFilter = buildEventOwnerFilter(req, 'e');

    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT t.id, t.event, t.type, t.text,
             e.title AS eventTitle
      FROM CLD_emailsText t
      LEFT JOIN events e ON e.id = t.event
      WHERE t.id = ${id}
      ${ownerFilter}
      LIMIT 1
    `);

    if (!rows.length) {
      res.status(404).json({ success: false, error: 'Template not found' });
      return;
    }

    const r = rows[0];
    res.json({
      success: true,
      data: {
        id:         n(r.id),
        eventId:    n(r.event),
        eventTitle: r.eventTitle ?? null,
        type:       n(r.type),
        typeLabel:  TYPE_LABELS[n(r.type) ?? -1] ?? `Type ${n(r.type)}`,
        text:       r.text,
      },
    });
  } catch (err) { next(err); }
}

// ── PUT /api/v2/emails/templates/:id ─────────────────────────────────────
// ✅ FIX: solo super/consultant pueden editar plantillas (acción administrativa).
// Si en el futuro quieres que owner edite SUS propias plantillas, añade aquí
// la misma verificación de buildEventOwnerFilter antes del UPDATE.
export async function updateTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const role = user?.role?.toLowerCase();
    if (role !== 'super' && role !== 'consultant') {
      res.status(403).json({ success: false, error: 'No permission to edit templates' });
      return;
    }

    const id   = parseInt(req.params.id);
    const text = req.body.text as string;

    if (isNaN(id))          { res.status(400).json({ success: false, error: 'Invalid id' }); return; }
    if (!text?.trim())      { res.status(400).json({ success: false, error: 'text is required' }); return; }

    const existing = await prisma.$queryRawUnsafe<any[]>(`SELECT id FROM CLD_emailsText WHERE id = ${id} LIMIT 1`);
    if (!existing.length) {
      res.status(404).json({ success: false, error: 'Template not found' });
      return;
    }

    const escaped = text.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    await prisma.$queryRawUnsafe(`UPDATE CLD_emailsText SET text = '${escaped}' WHERE id = ${id}`);

    res.json({ success: true, message: 'Template updated', id });
  } catch (err) { next(err); }
}

// ── POST /api/v2/emails/templates ────────────────────────────────────────
// ✅ FIX: solo super/consultant pueden crear plantillas
export async function createTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const role = user?.role?.toLowerCase();
    if (role !== 'super' && role !== 'consultant') {
      res.status(403).json({ success: false, error: 'No permission to create templates' });
      return;
    }

    const { eventId, type, text } = req.body;

    if (!eventId || type === undefined || !text?.trim()) {
      res.status(400).json({ success: false, error: 'eventId, type and text are required' });
      return;
    }

    const escaped = text.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const result  = await prisma.$queryRawUnsafe<any>(`
      INSERT INTO CLD_emailsText (event, type, text) VALUES (${eventId}, ${type}, '${escaped}')
    `);

    res.status(201).json({ success: true, message: 'Template created', id: Number((result as any).insertId) });
  } catch (err) { next(err); }
}

// ── DELETE /api/v2/emails/templates/:id ──────────────────────────────────
// ✅ FIX: solo super/consultant pueden borrar plantillas
export async function deleteTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const role = user?.role?.toLowerCase();
    if (role !== 'super' && role !== 'consultant') {
      res.status(403).json({ success: false, error: 'No permission to delete templates' });
      return;
    }

    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ success: false, error: 'Invalid id' }); return; }

    const existing = await prisma.$queryRawUnsafe<any[]>(`SELECT id FROM CLD_emailsText WHERE id = ${id} LIMIT 1`);
    if (!existing.length) {
      res.status(404).json({ success: false, error: 'Template not found' }); return;
    }

    await prisma.$queryRawUnsafe(`DELETE FROM CLD_emailsText WHERE id = ${id}`);
    res.json({ success: true, message: 'Template deleted', id });
  } catch (err) { next(err); }
}

// ── GET /api/v2/emails/logs ───────────────────────────────────────────────
// 25M filas — siempre filtrar, nunca sin WHERE + paginación obligatoria
export async function getLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const page    = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit   = Math.min(100, parseInt(req.query.limit as string) || 50);
    const offset  = (page - 1) * limit;
    const email   = (req.query.email   as string || '').trim();
    const eventId = req.query.eventId  ? parseInt(req.query.eventId as string) : null;
    const dateFrom= req.query.dateFrom as string || null;
    const dateTo  = req.query.dateTo   as string || null;

    const user = (req as any).user;
    const role = user?.role?.toLowerCase();

    // ✅ FIX: para owner, NO es opcional filtrar — siempre se restringe a sus eventos,
    // y eso YA cuenta como "al menos un filtro", aunque no pase email/eventId/fechas
    const isOwnerScoped = role === 'owner';

    // ⚠️ Con 25M filas obligamos al menos un filtro (salvo que el rol ya limite el scope)
    if (!isOwnerScoped && !email && !eventId && !dateFrom && !dateTo) {
      res.status(400).json({
        success: false,
        error: 'At least one filter is required (email, eventId, dateFrom or dateTo)',
      });
      return;
    }

    const conditions: string[] = [];
    if (email)   conditions.push(`r.email LIKE "${email.replace(/"/g, '')}%"`);
    if (eventId) conditions.push(`r.event_id = ${eventId}`);
    if (dateFrom)conditions.push(`r.fecha >= "${dateFrom}"`);
    if (dateTo)  conditions.push(`r.fecha <= "${dateTo} 23:59:59"`);

    // ✅ FIX: si es owner, restringimos a event_id dentro de SUS eventos via subquery
    // (registre_emails no tiene rental_id directo, así que cruzamos por event_id)
    if (isOwnerScoped) {
      conditions.push(`r.event_id IN (SELECT id FROM events WHERE rental_id = ${user.id})`);
    }

    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    const [rows, total] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT r.id, r.email, r.event_id, r.fecha
        FROM registre_emails r
        ${where}
        ORDER BY r.fecha DESC
        LIMIT ${limit} OFFSET ${offset}
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*) as total FROM registre_emails r ${where}
      `),
    ]);

    res.json({
      success: true,
      data: rows.map(r => ({
        id:      n(r.id),
        email:   r.email,
        eventId: r.event_id,
        sentAt:  r.fecha,
      })),
      total:  Number(total[0].total),
      page, limit,
      pages:  Math.ceil(Number(total[0].total) / limit),
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/emails/questions ──────────────────────────────────────────
export async function getQuestions(req: Request, res: Response, next: NextFunction) {
  try {
    const page   = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit  = Math.min(100, parseInt(req.query.limit as string) || 50);
    const offset = (page - 1) * limit;

    // ✅ FIX: filtro por rol — owner solo ve preguntas de sus propios eventos
    const ownerFilter = buildEventOwnerFilter(req, 'e');
    const where = ownerFilter ? `WHERE 1=1 ${ownerFilter}` : '';

    const [rows, total] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT q.id, q.event, q.email,
               e.title AS eventTitle
        FROM CLD_questions_emails q
        LEFT JOIN events e ON e.id = q.event
        ${where}
        ORDER BY q.id DESC
        LIMIT ${limit} OFFSET ${offset}
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*) as total
        FROM CLD_questions_emails q
        LEFT JOIN events e ON e.id = q.event
        ${where}
      `),
    ]);

    res.json({
      success: true,
      data: rows.map(r => ({
        id:         n(r.id),
        eventId:    n(r.event),
        eventTitle: r.eventTitle ?? null,
        email:      r.email,
      })),
      total:  Number(total[0].total),
      page, limit,
      pages:  Math.ceil(Number(total[0].total) / limit),
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/emails/stats ──────────────────────────────────────────────
// ✅ FIX: caché separado por scope (global para super, por owner para owner)
// — antes el caché era único y compartido entre TODOS los usuarios,
// lo cual habría filtrado datos de un owner a otro a través del caché
let emailStatsCache: Map<string, { data: any; ts: number }> = new Map();
const EMAIL_STATS_TTL = 10 * 60 * 1000; // 10 min — tabla de 25M filas

export async function getEmailStats(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    const role = user?.role?.toLowerCase();
    const isOwnerScoped = role === 'owner';
    const cacheKey = isOwnerScoped ? `owner_${user.id}` : 'global';

    const cached = emailStatsCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < EMAIL_STATS_TTL) {
      res.json({ success: true, cached: true, data: cached.data });
      return;
    }

    // ✅ FIX: si es owner, filtramos registre_emails por sus eventos
    const ownerSubquery = isOwnerScoped
      ? ` AND event_id IN (SELECT id FROM events WHERE rental_id = ${user.id})`
      : '';

    const [totals, byMonth] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          COUNT(*) AS total,
          SUM(DATE(fecha) = CURDATE()) AS today,
          SUM(fecha >= DATE_SUB(NOW(), INTERVAL 7 DAY)) AS last7days,
          SUM(fecha >= DATE_SUB(NOW(), INTERVAL 30 DAY)) AS last30days
        FROM registre_emails
        WHERE 1=1 ${ownerSubquery}
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT DATE_FORMAT(fecha, '%Y-%m') AS month, COUNT(*) AS count
        FROM registre_emails
        WHERE fecha >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
        ${ownerSubquery}
        GROUP BY month
        ORDER BY month ASC
      `),
    ]);

    const t = totals[0];
    const data = {
      total:     Number(t.total),
      today:     Number(t.today),
      last7days: Number(t.last7days),
      last30days:Number(t.last30days),
      byMonth:   byMonth.map(m => ({ month: m.month, count: Number(m.count) })),
    };

    emailStatsCache.set(cacheKey, { data, ts: Date.now() });
    res.json({ success: true, cached: false, data });
  } catch (err) { next(err); }
}