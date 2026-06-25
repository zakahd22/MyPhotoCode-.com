import { PrismaClient } from "@prisma/client";
import { logger } from "../config/logger";

const prisma = new PrismaClient();

function okResp(idBooth: number, sessionId: number | string): string {
  return "OK#" + idBooth + "#" + sessionId + "#";
}

function parseBoothTime(t?: string): Date {
  if (!t || t.length < 14) return new Date();
  const s = t.substring(0, 14);
  return new Date(
    s.substring(0,4) + "-" + s.substring(4,6) + "-" + s.substring(6,8) +
    "T" + s.substring(8,10) + ":" + s.substring(10,12) + ":" + s.substring(12,14)
  );
}

async function authenticateBooth(dongle: string, idmaq: string) {
  if (!dongle || !idmaq || idmaq.length !== 4) return null;
  const randString = idmaq.substring(1);
  const rows = await prisma.$queryRaw<any[]>`
    SELECT abd.idBooth, b.id as idDongle, b.rental_id,
           ab.name, ab.timeZone, ab.location, b.seccode
    FROM booths b
    LEFT JOIN App_boothDongle abd ON b.id = abd.idDongle
    LEFT JOIN App_booths ab ON abd.idBooth = ab.idBooth
    WHERE b.dongle = ${dongle} AND b.rand_string = ${randString}
    ORDER BY abd.datetimeS DESC LIMIT 1
  `;
  if (!rows.length) return null;
  return rows[0];
}

async function updateLastConn(idBooth: number, version?: string) {
  const now = new Date();
  try {
    if (version) {
      await prisma.$executeRaw`
        UPDATE App_booths
        SET version=${version}, lastConn=${now}, lastConnZone=${now}
        WHERE idBooth=${idBooth}
      `;
    } else {
      await prisma.$executeRaw`
        UPDATE App_booths
        SET lastConn=${now}, lastConnZone=${now}
        WHERE idBooth=${idBooth}
      `;
    }
  } catch (err: any) {
    // En BD local faltan columnas que sí existen en producción — no es error crítico
    logger.warn(`updateLastConn idBooth=${idBooth} — columna faltante en BD local: ${err.message}`);
  }
}

async function manageSession(
  idBooth: number, idDongle: number, inTime: Date, isStart: boolean
): Promise<number> {
  if (isStart) {
    const result = await prisma.app_sessions.create({
      data: { idBooth, idDongle, start: inTime, last: inTime },
    });
    return Number(result.id);
  }
  const session = await prisma.app_sessions.findFirst({
    where: { idBooth, start: { lte: inTime } },
    orderBy: { start: "desc" },
  });
  if (session) {
    await prisma.app_sessions.update({
      where: { id: session.id },
      data: { last: inTime },
    });
    return Number(session.id);
  }
  logger.warn("Booth " + idBooth + " sin sesion activa");
  return -1;
}

export async function boothStart(params: {
  dongle: string; idmaq: string; t?: string; vr?: string;
  nwlt?: string; c?: string; i2?: number; i3?: number; i4?: number;
  str1?: string; str2?: string; ccsn?: string; pb?: number;
}) {
  const booth = await authenticateBooth(params.dongle, params.idmaq);
  if (!booth) throw new Error("Error - code 05");

  const idBooth: number = Number(booth.idBooth);
  const idDongle: number = Number(booth.idDongle);
  const inTime = parseBoothTime(params.t);

  await updateLastConn(idBooth, params.vr);

  if (params.nwlt) {
    const lastTime = parseBoothTime(params.nwlt);
    await prisma.$executeRaw`
      INSERT INTO App_info (\`when\`,idBooth,idDongle,typeInfo,currency,i2,i3,i4,str1,str2)
      VALUES (${lastTime},${idBooth},${idDongle},60,
        ${params.c ?? null},${params.i2 ?? null},${params.i3 ?? null},${params.i4 ?? null},
        ${params.str1 ?? null},${params.str2 ?? null})
    `;
  }

  await prisma.$executeRaw`
    INSERT INTO App_info (\`when\`,idBooth,idDongle,typeInfo,str1)
    VALUES (${inTime},${idBooth},${idDongle},50,${params.vr ?? null})
  `;

  if (params.ccsn) {
    await prisma.$executeRaw`UPDATE App_booths SET cardReaderSN=${params.ccsn} WHERE idBooth=${idBooth}`;
  }

  const sessionId = await manageSession(idBooth, idDongle, inTime, true);
  logger.info("Booth START idBooth=" + idBooth);
  return okResp(idBooth, sessionId);
}

export async function boothPlay(params: {
  dongle: string; idmaq: string; t?: string; pb?: number;
  m?: number; m2?: number; c?: string; s?: number;
  i1?: number; i2?: number; i3?: number; i4?: number; i5?: number; i6?: number;
  str1?: string; str2?: string;
  in1?: number; in2?: number; in3?: number; in4?: number;
  in5?: number; in6?: number; in7?: number; in8?: number;
}) {
  const booth = await authenticateBooth(params.dongle, params.idmaq);
  if (!booth) throw new Error("Error - code 05");

  const idBooth: number = Number(booth.idBooth);
  const idDongle: number = Number(booth.idDongle);
  const inTime = parseBoothTime(params.t);

  await updateLastConn(idBooth);

  await prisma.$executeRaw`
    INSERT INTO App_info
      (\`when\`,idBooth,idDongle,typeInfo,money,money2,currency,stock,
       i1,i2,i3,i4,i5,str1,str2,in1,in2,in3,in4,in5,in6,in7,in8)
    VALUES
      (${inTime},${idBooth},${idDongle},10,
       ${params.m ?? null},${params.m2 ?? null},${params.c ?? null},${params.s ?? null},
       ${params.i1 ?? null},${params.i2 ?? null},${params.i3 ?? null},
       ${params.i4 ?? null},${params.i5 ?? null},
       ${params.str1 ?? null},${params.str2 ?? null},
       ${params.in1 ?? null},${params.in2 ?? null},${params.in3 ?? null},
       ${params.in4 ?? null},${params.in5 ?? null},${params.in6 ?? null},
       ${params.in7 ?? null},${params.in8 ?? 1})
  `;

  const sessionId = await manageSession(idBooth, idDongle, inTime, false);
  logger.info("Booth PLAY idBooth=" + idBooth + " money=" + params.m);
  return okResp(idBooth, sessionId);
}

export async function boothAlive(params: {
  dongle: string; idmaq: string; t?: string;
}) {
  const booth = await authenticateBooth(params.dongle, params.idmaq);
  if (!booth) throw new Error("Error - code 05");

  const idBooth: number = Number(booth.idBooth);
  const idDongle: number = Number(booth.idDongle);
  const inTime = parseBoothTime(params.t);

  await updateLastConn(idBooth);
  const sessionId = await manageSession(idBooth, idDongle, inTime, false);
  logger.info("Booth ALIVE idBooth=" + idBooth);
  return okResp(idBooth, sessionId);
}

export async function boothError(params: {
  dongle: string; idmaq: string; t?: string; i1: number; pb?: number;
}) {
  if (!params.i1) throw new Error("Error - type not found - code 01.1");

  const booth = await authenticateBooth(params.dongle, params.idmaq);
  if (!booth) throw new Error("Error - code 05");

  const idBooth: number = Number(booth.idBooth);
  const idDongle: number = Number(booth.idDongle);
  const inTime = parseBoothTime(params.t);

  await prisma.$executeRaw`
    INSERT INTO App_info (\`when\`,idBooth,idDongle,typeInfo,i1)
    VALUES (${inTime},${idBooth},${idDongle},40,${params.i1})
  `;
try {
  await prisma.$executeRaw`UPDATE App_booths SET cldStatus=1 WHERE idBooth=${idBooth}`;
} catch (err: any) {
  logger.warn(`boothError cldStatus — columna faltante en BD local: ${err.message}`);
}

  logger.warn("Booth ERROR idBooth=" + idBooth + " type=" + params.i1);
  return okResp(idBooth, -1);
}

export async function boothShare(params: {
  dongle: string; idmaq: string; idb?: number;
  pb?: string; code: string; mtd: number; dt: string;
}) {
  const booth = await authenticateBooth(params.dongle, params.idmaq);
  if (!booth) throw new Error("Error - code 05");

  const idBooth: number = Number(booth.idBooth);
  const now = new Date();

  let contact = params.dt;
  try { contact = Buffer.from(params.dt, "base64").toString("utf8"); } catch {}

  const c = params.code.slice(-3);
  const rand = Math.floor(1000 + Math.random() * 9000);
  let token = "";
  if (params.mtd === 1) token = "SMS" + c + rand;
  else if (params.mtd === 3) token = "WAPP" + c + rand;

  const photoRows = await prisma.$queryRaw<any[]>`
    SELECT ab.owner, p.pbs_id
    FROM photos p
    LEFT JOIN App_booths ab ON ab.idBooth = p.pbs_id
    WHERE p.code = ${params.code}
    LIMIT 1
  `;
  const owner = photoRows[0]?.owner ?? 0;
  const photoBoothId = photoRows[0]?.pbs_id ?? idBooth;

  // Reemplaza estas líneas (228-241) en booth.service.ts:

const existing = await prisma.gestor.findFirst({
    where: { code: params.code, contact, method: Number(params.mtd) },
  });

  if (!existing) {
    await prisma.gestor.create({
      data: {
        code: params.code,
        method: Number(params.mtd),
        contact,
        timestamp: now,
        state: 0,
        versioPB: params.pb || '',
        token,
        idb: Number(photoBoothId),
      },
    });
  }

  logger.info("Booth SHARE idBooth=" + idBooth + " code=" + params.code + " method=" + params.mtd);
  return okResp(idBooth, 0);
}