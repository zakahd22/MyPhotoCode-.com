// src/controllers/audits.controller.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Caché con TTL variable según el rango de fechas
let auditsCache: { data: any; ts: number; filter: string; boothId: string | null } | null = null;
const CACHE_TTL_SHORT = 60 * 1000;        // today, 7days, 30days — cambian rápido
const CACHE_TTL_LONG  = 10 * 60 * 1000;   // thisMonth, lastMonth, thisYear — rangos pesados, cambian poco

function getCacheTTL(filter: string): number {
  return ['thisYear', 'lastMonth', 'thisMonth'].includes(filter)
    ? CACHE_TTL_LONG
    : CACHE_TTL_SHORT;
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function getDateRange(filter: string): { start: string; end: string } {
  const now = new Date();
  const end = now.toISOString().slice(0, 10) + ' 23:59:59';
  let start: string;

  switch (filter) {
    case 'today':
      start = now.toISOString().slice(0, 10) + ' 00:00:00';
      break;
    case '7days':
      start = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10) + ' 00:00:00';
      break;
    case '30days':
      start = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10) + ' 00:00:00';
      break;
    case 'thisMonth':
      start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01 00:00:00`;
      break;
    case 'lastMonth': {
      const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      start = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01 00:00:00`;
      break;
    }
    case 'thisYear':
      start = `${now.getFullYear()}-01-01 00:00:00`;
      break;
    default:
      start = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10) + ' 00:00:00';
  }
  return { start, end };
}

function buildOwnerFilter(req: Request, boothAlias = 'ab'): string {
  const user = (req as any).user;
  if (!user || !user.role) return ' AND 1=0';
  const role = user.role.toLowerCase();
  if (role === 'super' || role === 'consultant') return '';
  if (role === 'owner') {
    return ` AND ${boothAlias}.owner = ${user.id}`;
  }
  if (role === 'distributor') {
    return ` AND ${boothAlias}.CLD_Distributor = ${user.id}`;
  }
  return ' AND 1=0';
}

// ✅ FIX (bug "Unknown column 'owner'"): filtro para tablas que SOLO tienen
// idBooth (App_info, App_sales, App_sessions...) y NO tienen columna
// owner/CLD_Distributor propia ni alias a App_booths en esa query concreta.
// Antes se intentaba "quitar el alias" a buildOwnerFilter con un .replace(),
// lo que dejaba "AND owner = X" apuntando a una columna que no existe en
// App_info. Ahora se filtra con una subquery directa a App_booths.
function buildOwnerFilterByBoothSubquery(req: Request, boothColumn = 'idBooth'): string {
  const user = (req as any).user;
  if (!user || !user.role) return ' AND 1=0';
  const role = user.role.toLowerCase();
  if (role === 'super' || role === 'consultant') return '';
  if (role === 'owner') {
    return ` AND ${boothColumn} IN (SELECT idBooth FROM App_booths WHERE owner = ${user.id})`;
  }
  if (role === 'distributor') {
    return ` AND ${boothColumn} IN (SELECT idBooth FROM App_booths WHERE CLD_Distributor = ${user.id})`;
  }
  return ' AND 1=0';
}

async function queryWithTimeout<T>(query: string, timeoutMs = 15000): Promise<T> {
  return Promise.race([
    prisma.$queryRawUnsafe<T>(query),
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error('Query timeout: ' + query.slice(0, 80))), timeoutMs)
    )
  ]);
}

// ── GET /api/v2/audits ──────────────────────────────────────────────────────
export async function getAudits(req: Request, res: Response, next: NextFunction) {
  try {
    const filter = (req.query.filter as string) || '30days';
    const boothId = req.query.boothId ? parseInt(req.query.boothId as string) : null;
    const cacheKey = `${filter}_${boothId || 'all'}`;

    const ttl = getCacheTTL(filter);
    if (auditsCache && auditsCache.filter === cacheKey && Date.now() - auditsCache.ts < ttl) {
      res.json({ success: true, cached: true, data: auditsCache.data });
      return;
    }

    const { start, end } = getDateRange(filter);
    const ownerFilter = buildOwnerFilter(req);                       // para queries con JOIN a ab
    const ownerFilterByBooth = buildOwnerFilterByBoothSubquery(req); // ✅ FIX: para queries sin JOIN
    const boothFilter = boothId ? ` AND ai.idBooth = ${boothId}` : '';

    const [totalRevenue, totalSales, totalSessions] = await Promise.all([
      queryWithTimeout<any[]>(`
        SELECT COALESCE(SUM(money), 0) as total
        FROM App_info
        WHERE typeInfo = 10
          AND \`when\` >= '${start}' AND \`when\` <= '${end}'
          ${boothFilter}
          ${ownerFilterByBooth}
      `), // ✅ FIX: antes ownerFilter.replace(/ab\./g, '') -> "Unknown column 'owner'"
      queryWithTimeout<any[]>(`
        SELECT COUNT(*) as total
        FROM App_sales
        WHERE \`when\` >= '${start}' AND \`when\` <= '${end}'
          ${boothId ? ` AND idBooth = ${boothId}` : ''}
          ${ownerFilterByBooth}
      `),
      queryWithTimeout<any[]>(`
        SELECT COUNT(*) as total
        FROM App_sessions
        WHERE start >= '${start}' AND start <= '${end}'
          ${boothId ? ` AND idBooth = ${boothId}` : ''}
          ${ownerFilterByBooth}
      `),
    ]);

    const [dailyRevenue, productBreakdown, recentSales] = await Promise.all([
      queryWithTimeout<any[]>(`
        SELECT
          DATE(\`when\`) as day,
          COALESCE(SUM(money), 0) as revenue,
          COUNT(*) as transactions
        FROM App_info
        WHERE typeInfo = 10
          AND \`when\` >= '${start}' AND \`when\` <= '${end}'
          ${boothFilter}
          ${ownerFilterByBooth}
        GROUP BY DATE(\`when\`)
        ORDER BY day ASC
        LIMIT 31
      `),
      queryWithTimeout<any[]>(`
        SELECT
          idProducte,
          descrProducte,
          material,
          COALESCE(SUM(quantity), 0) as totalQty,
          COALESCE(SUM(money), 0) as totalRevenue,
          COUNT(*) as totalSales
        FROM App_sales
        WHERE \`when\` >= '${start}' AND \`when\` <= '${end}'
          ${boothId ? ` AND idBooth = ${boothId}` : ''}
          ${ownerFilterByBooth}
        GROUP BY idProducte, descrProducte, material
        ORDER BY totalRevenue DESC
        LIMIT 20
      `),
      queryWithTimeout<any[]>(`
        SELECT
          ai.idInfo,
          ai.\`when\`,
          ai.idBooth,
          ab.name as boothName,
          ab.location,
          r.name as ownerName,
          ai.money,
          ai.currency,
          ai.idDongle,
          ai.stock
        FROM App_info ai
        LEFT JOIN App_booths ab ON ab.idBooth = ai.idBooth
        LEFT JOIN rentals r ON r.id = ab.owner
        WHERE ai.typeInfo = 10
          AND ai.\`when\` >= '${start}' AND ai.\`when\` <= '${end}'
          ${boothFilter}
          ${ownerFilter}
        ORDER BY ai.\`when\` DESC
        LIMIT 50
      `),
    ]);

    // ── Top cabinas por recaudación (solo si no hay boothId filtro) ───────
    let topBooths: any[] = [];
    if (!boothId) {
      topBooths = await queryWithTimeout<any[]>(`
        SELECT
          ai.idBooth,
          ab.name as boothName,
          ab.location,
          ab.serialnumber,
          r.name as ownerName,
          COALESCE(SUM(ai.money), 0) as revenue,
          COUNT(*) as transactions
        FROM App_info ai
        LEFT JOIN App_booths ab ON ab.idBooth = ai.idBooth
        LEFT JOIN rentals r ON r.id = ab.owner
        WHERE ai.typeInfo = 10
          AND ai.\`when\` >= '${start}' AND ai.\`when\` <= '${end}'
          ${ownerFilter}
        GROUP BY ai.idBooth, ab.name, ab.location, ab.serialnumber, r.name
        ORDER BY revenue DESC
        LIMIT 10
      `);
    }

    // ── Lista de cabinas del usuario ──────────────────────────────────────
    let userBooths: any[] = [];
    const reqUser = (req as any).user;
    if (reqUser && (reqUser.role === 'owner' || reqUser.role === 'distributor')) {
      userBooths = await queryWithTimeout<any[]>(`
        SELECT ab.idBooth, ab.name, ab.location, ab.serialnumber
        FROM App_booths ab
        WHERE 1=1 ${ownerFilter}
        ORDER BY ab.name
      `);
    }

    const data = {
      cards: {
        totalRevenue: Number(totalRevenue[0]?.total ?? 0),
        totalSales: Number(totalSales[0]?.total ?? 0),
        totalSessions: Number(totalSessions[0]?.total ?? 0),
        avgPerSession: Number(totalRevenue[0]?.total ?? 0) / Math.max(Number(totalSessions[0]?.total ?? 1), 1),
      },
      dailyRevenue: dailyRevenue.map(d => ({
        day: d.day,
        revenue: Number(d.revenue),
        transactions: Number(d.transactions),
      })),
      productBreakdown: productBreakdown.map(p => ({
        idProducte: p.idProducte,
        descrProducte: p.descrProducte,
        material: p.material,
        totalQty: Number(p.totalQty),
        totalRevenue: Number(p.totalRevenue),
        totalSales: Number(p.totalSales),
      })),
      topBooths: topBooths.map(b => ({
        boothId: Number(b.idBooth),
        boothName: b.boothName ?? `Booth ${b.idBooth}`,
        location: b.location ?? null,
        serialnumber: b.serialnumber ?? null,
        ownerName: b.ownerName ?? null,
        revenue: Number(b.revenue),
        transactions: Number(b.transactions),
      })),
      recentSales: recentSales.map(s => ({
        idInfo: Number(s.idInfo),
        when: s.when,
        boothId: Number(s.idBooth),
        boothName: s.boothName ?? `Booth ${s.idBooth}`,
        location: s.location ?? null,
        ownerName: s.ownerName ?? null,
        money: Number(s.money),
        currency: s.currency ?? 'EUR',
        idDongle: Number(s.idDongle),
        stock: Number(s.stock),
      })),
      userBooths: reqUser?.role === 'super' || reqUser?.role === 'consultant'
        ? null
        : userBooths.map(b => ({
            boothId: Number(b.idBooth),
            boothName: b.name,
            location: b.location ?? null,
            serialnumber: b.serialnumber ?? null,
          })),
      filter,
      dateRange: { start, end },
    };

    auditsCache = { data, ts: Date.now(), filter: cacheKey, boothId: boothId ? String(boothId) : null };
    res.json({ success: true, cached: false, data });
  } catch (err) {
    console.error('>>> AUDITS ERROR:', err);
    next(err);
  }
}

// ── GET /api/v2/audits/stats ────────────────────────────────────────────────
export async function getAuditStats(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerFilterByBooth = buildOwnerFilterByBoothSubquery(req); // ✅ FIX

    const monthlyRevenue = await queryWithTimeout<any[]>(`
      SELECT
        DATE_FORMAT(\`when\`, '%Y-%m') as month,
        COALESCE(SUM(money), 0) as revenue,
        COUNT(*) as transactions
      FROM App_info
      WHERE typeInfo = 10
        AND \`when\` >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
        ${ownerFilterByBooth}
      GROUP BY DATE_FORMAT(\`when\`, '%Y-%m')
      ORDER BY month ASC
    `); // ✅ FIX: antes ownerFilter.replace(/ab\./g, '') -> mismo bug que en getAudits

    const stats = {
      monthlyRevenue: monthlyRevenue.map(m => ({
        month: m.month,
        revenue: Number(m.revenue),
        transactions: Number(m.transactions),
      })),
    };

    res.json({ success: true, stats });
  } catch (err) {
    console.error('>>> AUDITS STATS ERROR:', err);
    next(err);
  }
}

// ── GET /api/v2/audits/booth/:id ────────────────────────────────────────────
export async function getBoothAudit(req: Request, res: Response, next: NextFunction) {
  try {
    const boothId = parseInt(req.params.id);
    if (isNaN(boothId)) {
      res.status(400).json({ success: false, error: 'Invalid booth id' });
      return;
    }

    const filter = (req.query.filter as string) || '30days';
    const { start, end } = getDateRange(filter);
    const ownerFilter = buildOwnerFilter(req);

    const [boothCheck] = await queryWithTimeout<any[]>(`
      SELECT idBooth FROM App_booths ab WHERE ab.idBooth = ${boothId} ${ownerFilter}
    `);
    if (!boothCheck) {
      res.status(403).json({ success: false, error: 'No access to this booth' });
      return;
    }

    const [revenueSummary, dailyRevenue, productBreakdown, recentSales, sessions, boothInfo] = await Promise.all([
      queryWithTimeout<any[]>(`
        SELECT
          COALESCE(SUM(money), 0) as totalRevenue,
          COUNT(*) as totalTransactions,
          COALESCE(AVG(money), 0) as avgTicket,
          MIN(\`when\`) as firstSale,
          MAX(\`when\`) as lastSale
        FROM App_info
        WHERE typeInfo = 10 AND idBooth = ${boothId}
          AND \`when\` >= '${start}' AND \`when\` <= '${end}'
      `),
      queryWithTimeout<any[]>(`
        SELECT
          DATE(\`when\`) as day,
          COALESCE(SUM(money), 0) as revenue,
          COUNT(*) as transactions
        FROM App_info
        WHERE typeInfo = 10 AND idBooth = ${boothId}
          AND \`when\` >= '${start}' AND \`when\` <= '${end}'
        GROUP BY DATE(\`when\`)
        ORDER BY day ASC
      `),
      queryWithTimeout<any[]>(`
        SELECT
          idProducte,
          descrProducte,
          material,
          COALESCE(SUM(quantity), 0) as totalQty,
          COALESCE(SUM(money), 0) as totalRevenue,
          COUNT(*) as totalSales
        FROM App_sales
        WHERE idBooth = ${boothId}
          AND \`when\` >= '${start}' AND \`when\` <= '${end}'
        GROUP BY idProducte, descrProducte, material
        ORDER BY totalRevenue DESC
      `),
      queryWithTimeout<any[]>(`
        SELECT *
        FROM App_info
        WHERE typeInfo = 10 AND idBooth = ${boothId}
          AND \`when\` >= '${start}' AND \`when\` <= '${end}'
        ORDER BY \`when\` DESC
        LIMIT 50
      `),
      queryWithTimeout<any[]>(`
        SELECT
          DATE(start) as day,
          COUNT(*) as sessions,
          COALESCE(AVG(TIMESTAMPDIFF(MINUTE, start, last)), 0) as avgDuration
        FROM App_sessions
        WHERE idBooth = ${boothId}
          AND start >= '${start}' AND start <= '${end}'
        GROUP BY DATE(start)
        ORDER BY day ASC
      `),
      queryWithTimeout<any[]>(`
        SELECT
  ab.idBooth, ab.name, ab.location, ab.serialnumber,
  ab.version, ab.estat, ab.type, ab.owner,
  ab.lastConn, ab.lastConnLocal,
  r.name as ownerName
FROM App_booths ab
LEFT JOIN rentals r ON r.id = ab.owner
WHERE ab.idBooth = ${boothId}
LIMIT 1
      `),
    ]);

    res.json({
      success: true,
      booth: boothInfo[0] ?? null,
      summary: {
        totalRevenue: Number(revenueSummary[0]?.totalRevenue ?? 0),
        totalTransactions: Number(revenueSummary[0]?.totalTransactions ?? 0),
        avgTicket: Number(revenueSummary[0]?.avgTicket ?? 0),
        firstSale: revenueSummary[0]?.firstSale ?? null,
        lastSale: revenueSummary[0]?.lastSale ?? null,
      },
      dailyRevenue: dailyRevenue.map(d => ({
        day: d.day,
        revenue: Number(d.revenue),
        transactions: Number(d.transactions),
      })),
      productBreakdown: productBreakdown.map(p => ({
        idProducte: p.idProducte,
        descrProducte: p.descrProducte,
        material: p.material,
        totalQty: Number(p.totalQty),
        totalRevenue: Number(p.totalRevenue),
        totalSales: Number(p.totalSales),
      })),
      recentSales: recentSales.map(s => ({
        idInfo: Number(s.idInfo),
        when: s.when,
        money: Number(s.money),
        currency: s.currency ?? 'EUR',
        idDongle: Number(s.idDongle),
        stock: Number(s.stock),
      })),
      sessions: sessions.map(s => ({
        day: s.day,
        sessions: Number(s.sessions),
        avgDuration: Number(s.avgDuration),
      })),
    });
  } catch (err) {
    console.error('>>> BOOTH AUDIT ERROR:', err);
    next(err);
  }
}

// ── POST /api/v2/audits/export ──────────────────────────────────────────────
export async function exportAudits(req: Request, res: Response, next: NextFunction) {
  try {
    res.json({ success: true, message: 'Export feature coming soon' });
  } catch (err) { next(err); }
}