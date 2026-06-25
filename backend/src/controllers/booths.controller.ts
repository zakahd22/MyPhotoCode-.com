// booths.controller.ts — FILTRO MULTITENANT COMPLETO POR ROL
import { Request, Response, NextFunction } from "express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const n = (v: any) => (v === null || v === undefined) ? null : Number(v);
const online = (lastConn: any) => lastConn && (Date.now() - new Date(lastConn).getTime()) < 10 * 60 * 1000;

function getUser(req: Request) {
  return (req as any).user;
}

function buildBoothWhere(req: Request, baseConditions: string[] = []): string {
  const user = getUser(req);
  const role = user?.role?.toLowerCase();
  const conditions = [...baseConditions];

  switch (role) {
    case 'owner':
      conditions.push(`ab.owner = ${user.id}`);
      break;
    case 'distributor':
      conditions.push(`ab.CLD_Distributor = ${user.id}`);
      break;
    case 'manufacturer':
      break;
    case 'consultant':
      break;
    case 'super':
      break;
    case 'customer':
      conditions.push(`1 = 0`);
      break;
    default:
      conditions.push(`1 = 0`);
  }

  if (conditions.length) return "WHERE " + conditions.join(" AND ");
  return "";
}

async function canAccessBooth(req: Request, boothId: number): Promise<boolean> {
  const user = getUser(req);
  const role = user?.role?.toLowerCase();

  switch (role) {
    case 'super':
    case 'consultant':
      return true;
    case 'owner': {
      const result = await prisma.$queryRawUnsafe<any[]>(
        `SELECT owner FROM App_booths WHERE idBooth = ${boothId}`
      );
      return result.length > 0 && result[0].owner === user.id;
    }
    case 'distributor': {
      const result = await prisma.$queryRawUnsafe<any[]>(
        `SELECT CLD_Distributor FROM App_booths WHERE idBooth = ${boothId}`
      );
      return result.length > 0 && result[0].CLD_Distributor === user.id;
    }
    case 'manufacturer':
      return true;
    case 'customer':
    default:
      return false;
  }
}

function canSeeBusinessData(req: Request): boolean {
  const user = getUser(req);
  const role = user?.role?.toLowerCase();
  return role === 'super' || role === 'owner' || role === 'distributor' || role === 'consultant';
}

export async function getBooths(req: Request, res: Response, next: NextFunction) {
  try {
    const page   = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit  = Math.min(100, parseInt(req.query.limit as string) || 50);
    const search = (req.query.search as string || "").trim();
    const status = req.query.status as string || "all";
    const dongleSearch = (req.query.dongle as string || "").trim();
    const offset = (page - 1) * limit;

    const baseConditions: string[] = [];
    if (search) baseConditions.push(`(ab.name LIKE "%${search}%" OR ab.location LIKE "%${search}%" OR ab.serialnumber LIKE "%${search}%")`);
    if (status === "online")  baseConditions.push("ab.lastConn >= DATE_SUB(NOW(), INTERVAL 10 MINUTE)");
    if (status === "offline") baseConditions.push("(ab.lastConn IS NULL OR ab.lastConn < DATE_SUB(NOW(), INTERVAL 10 MINUTE))");
    if (status === "alert")   baseConditions.push("ab.CLD_Status = 1");
    if (dongleSearch) baseConditions.push(`(b.dongle LIKE "%${dongleSearch}%" OR b.rand_string LIKE "%${dongleSearch}%")`);

    const where = buildBoothWhere(req, baseConditions);
    const showBusiness = canSeeBusinessData(req);
    const needsDongleJoin = dongleSearch.length > 0;

    const [rows, total] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT ab.idBooth, ab.name, ab.location, ab.serialnumber, ab.version,
               ab.lastConn, ab.CLD_Status, ab.owner, ab.type,
               ab.latitude, ab.longitude, ab.CLD_Distributor
               ${showBusiness ? ', r.name as ownerName, r.id as ownerId' : ''}
               ${needsDongleJoin ? ', b.dongle as dongleCode, b.reference as dongleRef, b.rand_string as dongleString' : ''}
        FROM App_booths ab
        ${needsDongleJoin ? 'LEFT JOIN App_boothDongle abd ON abd.idBooth = ab.idBooth AND abd.datetimeF IS NULL' : ''}
        ${needsDongleJoin ? 'LEFT JOIN booths b ON b.id = abd.idDongle' : ''}
        ${showBusiness ? 'LEFT JOIN rentals r ON r.id = ab.owner' : ''}
        ${where}
        ORDER BY ab.lastConn DESC
        LIMIT ${limit} OFFSET ${offset}
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(DISTINCT ab.idBooth) as total 
        FROM App_booths ab
        ${needsDongleJoin ? 'LEFT JOIN App_boothDongle abd ON abd.idBooth = ab.idBooth AND abd.datetimeF IS NULL' : ''}
        ${needsDongleJoin ? 'LEFT JOIN booths b ON b.id = abd.idDongle' : ''}
        ${where}
      `),
    ]);

    res.json({
      success: true,
      data: rows.map(r => ({
        idBooth:      n(r.idBooth),
        name:         r.name,
        location:     r.location ?? null,
        serialnumber: r.serialnumber ?? null,
        version:      r.version ?? null,
        lastConn:     r.lastConn ?? null,
        online:       online(r.lastConn),
        cldStatus:    n(r.CLD_Status),
        owner:        showBusiness && r.ownerId ? { id: n(r.ownerId), name: r.ownerName } : null,
        type:         r.type ?? null,
        lat:          r.latitude ?? null,
        lng:          r.longitude ?? null,
        dongle: needsDongleJoin && r.dongleCode ? {
          code: r.dongleCode,
          reference: r.dongleRef ?? null,
          string: r.dongleString ?? null,
        } : undefined,
      })),
      total:  Number(total[0].total),
      page,
      limit,
      pages:  Math.ceil(Number(total[0].total) / limit),
    });
  } catch (err) { next(err); }
}

export async function getBoothById(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    const hasAccess = await canAccessBooth(req, id);
    if (!hasAccess) {
      res.status(403).json({ success: false, error: { message: "No access to this booth" } });
      return;
    }

    const showBusiness = canSeeBusinessData(req);

    const [booth, dongles, recentEvents] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT ab.*
               ${showBusiness ? ', r.name as ownerName, r.id as ownerId' : ''}
        FROM App_booths ab
        ${showBusiness ? 'LEFT JOIN rentals r ON r.id = ab.owner' : ''}
        WHERE ab.idBooth = ${id}
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT b.dongle, b.rand_string, b.reference, abd.datetimeS, abd.datetimeF, b.id as dongleId
        FROM App_boothDongle abd
        LEFT JOIN booths b ON b.id = abd.idDongle
        WHERE abd.idBooth = ${id}
        ORDER BY abd.datetimeS DESC LIMIT 5
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT typeInfo, \`when\`, ${showBusiness ? 'money,' : ''} stock, i1
        FROM App_info
        WHERE idBooth = ${id}
        ORDER BY \`when\` DESC LIMIT 20
      `)
    ]);

    if (!booth.length) {
      res.status(404).json({ success: false, error: { message: "Cabina no encontrada" } });
      return;
    }

    const b = booth[0];
    res.json({
      success: true,
      data: {
        idBooth:      n(b.idBooth),
        name:         b.name,
        location:     b.location,
        serialnumber: b.serialnumber,
        version:      b.version,
        lastConn:     b.lastConn,
        online:       online(b.lastConn),
        cldStatus:    n(b.CLD_Status),
        type:         b.type,
        lat:          b.latitude,
        lng:          b.longitude,
        owner:        showBusiness && b.ownerId ? { id: n(b.ownerId), name: b.ownerName } : null,
        dongles:      dongles.map(d => ({
          dongleId:   n(d.dongleId),
          dongle:     d.dongle,
          randString: d.rand_string,
          reference:  d.reference,
          from:       d.datetimeS,
          to:         d.datetimeF,
        })),
        recentEvents: recentEvents.map(e => ({
          typeInfo: n(e.typeInfo),
          when:     e.when,
          money:    showBusiness && e.money !== undefined ? Number(e.money) : null,
          stock:    n(e.stock),
          i1:       n(e.i1),
        })),
      },
    });
  } catch (err) { next(err); }
}