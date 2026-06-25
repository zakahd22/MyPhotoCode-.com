import { Request, Response, NextFunction } from "express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const n = (v: any) => Number(v);

function buildOwnerFilterCondition(req: Request, boothAlias = "ab"): string {
  const user = (req as any).user;
  if (!user || !user.role) return "1=0";
  const role = user.role.toLowerCase();
  if (role === "super" || role === "consultant") return "";

  if (role === "owner") return `${boothAlias}.owner = ${user.id}`;
  if (role === "distributor") return `${boothAlias}.CLD_Distributor = ${user.id}`;
  return "1=0"; // ✅ FIX: rol desconocido o no contemplado (ej. customer) → no debe ver nada de booths
}


function fmtDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function getHomeStats(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerCondition = buildOwnerFilterCondition(req, "ab");
    const hasFilter = !!ownerCondition;
    const wherePrefix = hasFilter ? `WHERE ${ownerCondition}` : "";
    const andPrefix   = hasFilter ? `AND ${ownerCondition}`   : "";

    const [total, online, photosToday, revenueToday, chart, incidents] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`SELECT COUNT(*) as total FROM App_booths ab ${wherePrefix}`),
      prisma.$queryRawUnsafe<any[]>(`SELECT COUNT(*) as total FROM App_booths ab WHERE ab.lastConn >= DATE_SUB(NOW(), INTERVAL 10 MINUTE) ${andPrefix}`),
      prisma.$queryRawUnsafe<any[]>(hasFilter
        ? `SELECT COUNT(*) as total FROM App_info ai JOIN App_booths ab ON ai.idBooth = ab.idBooth WHERE ai.typeInfo=10 AND ai.\`when\` >= CURDATE() ${andPrefix}`
        : `SELECT COUNT(*) as total FROM App_info WHERE typeInfo=10 AND \`when\` >= CURDATE()`),
      prisma.$queryRawUnsafe<any[]>(hasFilter
        ? `SELECT COALESCE(SUM(ai.money),0) as total FROM App_info ai JOIN App_booths ab ON ai.idBooth = ab.idBooth WHERE ai.typeInfo=10 AND ai.\`when\` >= CURDATE() ${andPrefix}`
        : `SELECT COALESCE(SUM(money),0) as total FROM App_info WHERE typeInfo=10 AND \`when\` >= CURDATE()`),
      prisma.$queryRawUnsafe<any[]>(hasFilter
        ? `SELECT DATE(ai.\`when\`) as day, COUNT(*) as photos FROM App_info ai JOIN App_booths ab ON ai.idBooth = ab.idBooth WHERE ai.typeInfo=10 AND ai.\`when\` >= DATE_SUB(CURDATE(),INTERVAL 6 DAY) ${andPrefix} GROUP BY DATE(ai.\`when\`) ORDER BY day ASC`
        : `SELECT DATE(\`when\`) as day, COUNT(*) as photos FROM App_info WHERE typeInfo=10 AND \`when\` >= DATE_SUB(CURDATE(),INTERVAL 6 DAY) GROUP BY DATE(\`when\`) ORDER BY day ASC`),
      prisma.$queryRawUnsafe<any[]>(hasFilter
        ? `SELECT COUNT(*) as total FROM cld_incidents i JOIN App_booths ab ON i.idBooth = ab.idBooth WHERE i.status=0 ${andPrefix}`
        : `SELECT COUNT(*) as total FROM cld_incidents WHERE status=0`),
    ]);

    // Rellenar los 7 dias completos (hoy y 6 anteriores), aunque no haya fotos
    const chartMap = new Map<string, number>();
    chart.forEach(r => {
      const key = fmtDate(new Date(r.day));
      chartMap.set(key, n(r.photos));
    });

    const weeklyChart: { day: string; photos: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = fmtDate(d);
      weeklyChart.push({ day: key, photos: chartMap.get(key) ?? 0 });
    }

    res.json({
      success: true,
      data: {
        totalBooths:   n(total[0].total),
        onlineBooths:  n(online[0].total),
        photosToday:   n(photosToday[0].total),
        revenueToday:  n(revenueToday[0].total),
        openIncidents: n(incidents[0].total),
        weeklyChart,
      },
    });
  } catch (err) { next(err); }
}