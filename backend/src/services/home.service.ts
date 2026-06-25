// src/services/home.service.ts
import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();

async function getHomeStats() {
  const [total, online, alerts, photosToday, revenueToday, chart, incidents, feed] = await Promise.all([
    p.$queryRawUnsafe<any[]>("SELECT COUNT(*) as total FROM App_booths"),
    p.$queryRawUnsafe<any[]>("SELECT COUNT(*) as total FROM App_booths WHERE lastConn >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)"),
    p.$queryRawUnsafe<any[]>("SELECT COUNT(*) as total FROM App_booths WHERE CLD_Status = 1"),
    p.$queryRawUnsafe<any[]>("SELECT COUNT(*) as total FROM App_info WHERE typeInfo=10 AND `when` >= CURDATE()"),
    p.$queryRawUnsafe<any[]>("SELECT COALESCE(SUM(money),0) as total FROM App_info WHERE typeInfo=10 AND `when` >= CURDATE()"),
    p.$queryRawUnsafe<any[]>("SELECT DATE(`when`) as day, COUNT(*) as photos FROM App_info WHERE typeInfo=10 AND `when` >= DATE_SUB(CURDATE(),INTERVAL 7 DAY) GROUP BY DATE(`when`) ORDER BY day ASC"),
    p.$queryRawUnsafe<any[]>("SELECT COUNT(*) as total FROM cld_incidents WHERE status=0"),
    p.$queryRawUnsafe<any[]>("SELECT ai.typeInfo, ab.name, ab.idBooth, ai.`when` as evt FROM App_info ai LEFT JOIN App_booths ab ON ai.idBooth=ab.idBooth WHERE ai.typeInfo IN (50,40,60) ORDER BY ai.`when` DESC LIMIT 15")
  ]);
  return {
    fleet: {
      total: Number(total[0].total),
      online: Number(online[0].total),
      offline: Number(total[0].total) - Number(online[0].total),
      alerts: Number(alerts[0].total),
    },
    today: {
      photos: Number(photosToday[0].total),
      revenue: Number(revenueToday[0].total),
    },
    chart: chart.map((r: any) => ({ day: r.day, photos: Number(r.photos) })),
    openIncidents: Number(incidents[0].total),
    feed: feed.map((r: any) => ({
      typeInfo: r.typeInfo,
      name: r.name,
      idBooth: r.idBooth,
      evt: r.evt,
    })),
  };
}

export { getHomeStats };