// src/controllers/devAlerts.controller.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Caché 60 segundos para alertas activas
let alertsCache: { data: any; ts: number } | null = null;
let statsCache: { data: any; ts: number } | null = null;
const CACHE_TTL = 60 * 1000;

// Traducción de i1 → texto (completar según documentación real)
const ERROR_LABELS: Record<number, string> = {
  1: 'Error tipo 1',
  2: 'Error tipo 2',
  3: 'Atasco de papel',
  4: 'Error tipo 4',
};

// Traducción de typeAlert → texto
const ALERT_TYPE_LABELS: Record<number, string> = {
  1:  'Alerta general',
  11: 'Temperatura alta',
  12: 'Batería baja',
  51: 'Sin papel',
  52: 'Sin tinta',
  53: 'Puerta abierta',
  54: 'Error de red',
};

// ── GET /api/v2/dev-alerts ────────────────────────────────────────────────────
// Alertas activas (estat = 0) agrupadas por máquina
export async function getActiveAlerts(req: Request, res: Response, next: NextFunction) {
  try {
    // Caché
    if (alertsCache && Date.now() - alertsCache.ts < CACHE_TTL) {
      return res.json({ success: true, cached: true, ...alertsCache.data });
    }

    const [activeAlerts, recentErrors, summary] = await Promise.all([

      // Alertas activas de App_boothAlert (estat=0)
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          ba.id,
          ba.idBooth,
          ab.name        AS boothName,
          ab.location    AS boothLocation,
          ab.serialnumber AS boothSerial,
          ab.lastConn,
          r.name         AS ownerName,
          ba.typeAlert,
          ba.\`when\`    AS alertDate,
          ba.estat,
          abd.value      AS threshold
        FROM App_boothAlert ba
        LEFT JOIN App_booths   ab  ON ab.idBooth = ba.idBooth
        LEFT JOIN rentals      r   ON r.id = ab.owner
        LEFT JOIN App_boothAlertDef abd ON abd.idBooth = ba.idBooth AND abd.typeAlert = ba.typeAlert
        WHERE ba.estat = 0
        ORDER BY ba.\`when\` DESC
        LIMIT 100
      `),

      // Errores recientes de App_info (typeInfo=40, últimas 24h)
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          ai.idInfo,
          ai.idBooth,
          ab.name        AS boothName,
          ab.location    AS boothLocation,
          ab.serialnumber AS boothSerial,
          r.name         AS ownerName,
          ai.\`when\`    AS errorDate,
          ai.i1          AS errorCode,
          ai.i2, ai.i3,
          ai.str1, ai.str2
        FROM App_info ai
        LEFT JOIN App_booths ab ON ab.idBooth = ai.idBooth
        LEFT JOIN rentals    r  ON r.id = ab.owner
        WHERE ai.typeInfo = 40
          AND ai.\`when\` >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
        ORDER BY ai.\`when\` DESC
        LIMIT 50
      `),

      // Resumen: total activas, máquinas afectadas, por tipo
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          typeAlert,
          COUNT(*) as total,
          SUM(estat = 0) as active,
          SUM(estat = 2) as resolved
        FROM App_boothAlert
        GROUP BY typeAlert
        ORDER BY active DESC
      `),
    ]);

    const data = {
      summary: {
        totalActive:    activeAlerts.length,
        boothsAffected: [...new Set(activeAlerts.map((a: any) => a.idBooth))].length,
        recentErrors:   recentErrors.length,
        byType: summary.map((s: any) => ({
          typeAlert: Number(s.typeAlert),
          label:     ALERT_TYPE_LABELS[Number(s.typeAlert)] ?? `Alerta ${s.typeAlert}`,
          active:    Number(s.active),
          resolved:  Number(s.resolved),
          total:     Number(s.total),
        })),
      },
      activeAlerts: activeAlerts.map((a: any) => ({
        id:            Number(a.id),
        boothId:       Number(a.idBooth),
        boothName:     a.boothName    ?? `Booth ${a.idBooth}`,
        boothLocation: a.boothLocation ?? null,
        boothSerial:   a.boothSerial  ?? null,
        lastConn:      a.lastConn     ?? null,
        ownerName:     a.ownerName    ?? null,
        typeAlert:     Number(a.typeAlert),
        alertLabel:    ALERT_TYPE_LABELS[Number(a.typeAlert)] ?? `Alerta ${a.typeAlert}`,
        alertDate:     a.alertDate,
        threshold:     a.threshold    ?? null,
      })),
      recentErrors: recentErrors.map((e: any) => ({
        id:         Number(e.idInfo),
        boothId:    Number(e.idBooth),
        boothName:  e.boothName    ?? `Booth ${e.idBooth}`,
        location:   e.boothLocation ?? null,
        serial:     e.boothSerial  ?? null,
        ownerName:  e.ownerName    ?? null,
        errorDate:  e.errorDate,
        errorCode:  Number(e.errorCode),
        errorLabel: ERROR_LABELS[Number(e.errorCode)] ?? `Error ${e.errorCode}`,
        detail:     e.str1 ?? null,
      })),
    };

    alertsCache = { data, ts: Date.now() };
    res.json({ success: true, cached: false, ...data });
  } catch (err) { next(err); }
}

// ── GET /api/v2/dev-alerts/booth/:id ──────────────────────────────────────────
// Historial completo de alertas de una máquina
export async function getBoothAlerts(req: Request, res: Response, next: NextFunction) {
  try {
    const boothId = parseInt(req.params.id);
    if (isNaN(boothId)) {
      return res.status(400).json({ success: false, error: 'Invalid booth id' });
    }

    const [alerts, errors, boothInfo] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT ba.*, abd.value AS threshold
        FROM App_boothAlert ba
        LEFT JOIN App_boothAlertDef abd ON abd.idBooth = ba.idBooth AND abd.typeAlert = ba.typeAlert
        WHERE ba.idBooth = ${boothId}
        ORDER BY ba.\`when\` DESC
        LIMIT 50
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT idInfo, \`when\`, typeInfo, i1, i2, i3, str1, str2
        FROM App_info
        WHERE idBooth = ${boothId} AND typeInfo = 40
        ORDER BY \`when\` DESC
        LIMIT 30
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT ab.*, r.name AS ownerName
        FROM App_booths ab
        LEFT JOIN rentals r ON r.id = ab.owner
        WHERE ab.idBooth = ${boothId}
        LIMIT 1
      `),
    ]);

    res.json({
      success: true,
      booth: boothInfo[0] ?? null,
      alerts: alerts.map((a: any) => ({
        id:         Number(a.id),
        typeAlert:  Number(a.typeAlert),
        alertLabel: ALERT_TYPE_LABELS[Number(a.typeAlert)] ?? `Alerta ${a.typeAlert}`,
        date:       a.when,
        estat:      Number(a.estat),
        resolved:   Number(a.estat) === 2,
        threshold:  a.threshold ?? null,
      })),
      errors: errors.map((e: any) => ({
        id:         Number(e.idInfo),
        date:       e.when,
        errorCode:  Number(e.i1),
        errorLabel: ERROR_LABELS[Number(e.i1)] ?? `Error ${e.i1}`,
        detail:     e.str1 ?? null,
      })),
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/dev-alerts/stats ──────────────────────────────────────────────
// Estadísticas de errores por periodo
export async function getAlertStats(req: Request, res: Response, next: NextFunction) {
  try {
    if (statsCache && Date.now() - statsCache.ts < CACHE_TTL) {
      return res.json({ success: true, cached: true, stats: statsCache.data });
    }

    const [byDay, topBooths, errorTypes] = await Promise.all([
      // Errores por día últimos 7 días
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          DATE(\`when\`) AS day,
          COUNT(*) AS total,
          COUNT(DISTINCT idBooth) AS booths_affected
        FROM App_info
        WHERE typeInfo = 40
          AND \`when\` >= DATE_SUB(NOW(), INTERVAL 7 DAY)
        GROUP BY DATE(\`when\`)
        ORDER BY day ASC
      `),
      // Top 10 máquinas con más errores
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          ai.idBooth,
          ab.name AS boothName,
          ab.location,
          r.name AS ownerName,
          COUNT(*) AS errorCount,
          MAX(ai.\`when\`) AS lastError
        FROM App_info ai
        LEFT JOIN App_booths ab ON ab.idBooth = ai.idBooth
        LEFT JOIN rentals r ON r.id = ab.owner
        WHERE ai.typeInfo = 40
          AND ai.\`when\` >= DATE_SUB(NOW(), INTERVAL 30 DAY)
        GROUP BY ai.idBooth, ab.name, ab.location, r.name
        ORDER BY errorCount DESC
        LIMIT 10
      `),
      // Distribución por tipo de error (i1)
      prisma.$queryRawUnsafe<any[]>(`
        SELECT i1 AS errorCode, COUNT(*) AS total
        FROM App_info
        WHERE typeInfo = 40
        GROUP BY i1
        ORDER BY total DESC
      `),
    ]);

    const stats = {
      byDay: byDay.map((d: any) => ({
        day:             d.day,
        total:           Number(d.total),
        boothsAffected:  Number(d.booths_affected),
      })),
      topBooths: topBooths.map((b: any) => ({
        boothId:    Number(b.idBooth),
        boothName:  b.boothName ?? `Booth ${b.idBooth}`,
        location:   b.location ?? null,
        ownerName:  b.ownerName ?? null,
        errorCount: Number(b.errorCount),
        lastError:  b.lastError,
      })),
      errorTypes: errorTypes.map((e: any) => ({
        errorCode:  Number(e.errorCode),
        errorLabel: ERROR_LABELS[Number(e.errorCode)] ?? `Error ${e.errorCode}`,
        total:      Number(e.total),
      })),
    };

    statsCache = { data: stats, ts: Date.now() };
    res.json({ success: true, cached: false, stats });
  } catch (err) { next(err); }
}

// ── POST /api/v2/dev-alerts/resolve/:id ───────────────────────────────────────
// Marcar alerta como resuelta manualmente
export async function resolveAlert(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, error: 'Invalid alert id' });
    }

    await prisma.$queryRawUnsafe(`
      UPDATE App_boothAlert SET estat = 2 WHERE id = ${id}
    `);

    // Invalidar caché
    alertsCache = null;
    statsCache = null;

    res.json({ success: true, message: 'Alert resolved', id });
  } catch (err) { next(err); }
}
