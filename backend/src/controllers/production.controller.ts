// src/controllers/production.controller.ts
//
// Órdenes de Producción — paso 1 del flujo de fabricación:
//   1. Jefe de taller crea una orden: tipo de cabina + cantidad
//   2. El sistema autogenera los números de serie correlativos usando
//      booth_types.CLD_modelSN + CLD_lastSN
//   3. Se crean las filas en App_booths con CLD_Status = 0 (en producción)
//      y se registra cada SN en cld_productionbooth
//   4. La orden queda en cld_productions con status = 0 (abierta)

import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const n = (v: any) => (v === null || v === undefined) ? null : Number(v);

function esc(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/'/g, "\\'");
}

// ── GET /api/v2/productions ────────────────────────────────────────────────
// Usa raw query para leer (evita validación de fechas inválidas '0000-00-00')
// y Prisma Client para conteos (evita JOIN collation problem)
export async function getProductions(req: Request, res: Response, next: NextFunction) {
  try {
    const page   = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit  = Math.min(100, parseInt(req.query.limit as string) || 50);
    const offset = (page - 1) * limit;
    const status = req.query.status;

    const conditions: string[] = [];
    if (status !== undefined) conditions.push(`status = ${parseInt(status as string)}`);
    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    // Query 1: órdenes base con raw query (sin endDate para evitar '0000-00-00')
    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT id, boothType, num_products, startDate, status
      FROM cld_productions
      ${where}
      ORDER BY startDate DESC
      LIMIT ${limit} OFFSET ${offset}
    `);

    const total = await prisma.$queryRawUnsafe<any[]>(`
      SELECT CAST(COUNT(*) AS CHAR) as \`total\` FROM cld_productions ${where}
    `);

    if (!rows.length) {
      res.json({
        success: true,
        data: [],
        total: 0,
        page,
        limit,
        pages: 0,
      });
      return;
    }

    // Query 2: SNs y estados con Prisma Client (sin JOIN collation problem)
    const prodIds = rows.map(r => r.id);
    const boothsInProd = await prisma.cld_productionbooth.findMany({
      where: { id: { in: prodIds } },
      select: { id: true, sn: true },
    });

    const allSNs = boothsInProd.map(b => b.sn);
    let statusMap: Record<string, number> = {};
    if (allSNs.length) {
      const booths = await prisma.app_booths.findMany({
        where: { serialnumber: { in: allSNs } },
        select: { serialnumber: true, CLD_Status: true },
      });
      for (const b of booths) {
        if (b.serialnumber) {
          statusMap[b.serialnumber] = b.CLD_Status ?? -1;
        }
      }
    }

    // Agrupar SNs por id
    const snMap: Record<number, string[]> = {};
    for (const b of boothsInProd) {
      if (!snMap[b.id]) snMap[b.id] = [];
      snMap[b.id].push(b.sn);
    }

    // Armar respuesta
    const data = rows.map(r => {
      const sns = snMap[r.id] || [];
      const generated = sns.length;
      let finished = 0;
      let inProduction = 0;
      for (const sn of sns) {
        const st = statusMap[sn];
        if (st !== undefined) {
          if (st >= 1) finished++;
          else if (st === 0) inProduction++;
        }
      }

      return {
        id: n(r.id),
        boothType: r.boothType,
        numProducts: n(r.num_products),
        startDate: r.startDate,
        endDate: null, // No leemos endDate para evitar '0000-00-00'
        status: n(r.status),
        generated,
        finished,
        inProduction,
      };
    });

    res.json({
      success: true,
      data,
      total: parseInt(total[0].total) || 0,
      page,
      limit,
      pages: Math.ceil((parseInt(total[0].total) || 0) / limit),
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/productions/:id ────────────────────────────────────────────
export async function getProductionById(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ success: false, error: { message: 'id inválido' } });
      return;
    }

    // Raw query sin endDate para evitar '0000-00-00'
    const productions = await prisma.$queryRawUnsafe<any[]>(`
      SELECT id, boothType, num_products, startDate, status
      FROM cld_productions WHERE id = ${id} LIMIT 1
    `);
    if (!productions.length) {
      res.status(404).json({ success: false, error: { message: 'Orden de producción no encontrada' } });
      return;
    }

    const prod = productions[0];
    const boothsInProd = await prisma.cld_productionbooth.findMany({
      where: { id },
      select: { sn: true },
    });

    const sns = boothsInProd.map(b => b.sn);
    let booths: any[] = [];
    if (sns.length) {
      booths = await prisma.app_booths.findMany({
        where: { serialnumber: { in: sns } },
        select: {
          serialnumber: true,
          idBooth: true,
          CLD_Status: true,
          CLD_date_start_production: true,
          CLD_date_production: true,
          CLD_ControlQuality: true,
          CLD_Distributor: true,
        },
      });
    }

    const boothMap = new Map(booths.map(b => [b.serialnumber, b]));

    res.json({
      success: true,
      data: {
        id: n(prod.id),
        boothType: prod.boothType,
        numProducts: n(prod.num_products),
        startDate: prod.startDate,
        endDate: null,
        status: n(prod.status),
        booths: sns.map(sn => {
          const b = boothMap.get(sn);
          return {
            sn,
            idBooth: b?.idBooth ?? null,
            cldStatus: b?.CLD_Status ?? -1,
            startProduction: b?.CLD_date_start_production ?? null,
            endProduction: b?.CLD_date_production ?? null,
            controlQuality: b?.CLD_ControlQuality ?? null,
            distributor: b?.CLD_Distributor ?? null,
          };
        }),
      },
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/productions/booth-types ───────────────────────────────────
// IMPORTANTE: esta ruta debe registrarse ANTES de /:id en las rutas
export async function getBoothTypes(req: Request, res: Response, next: NextFunction) {
  try {
    const types = await prisma.booth_types.findMany({
      where: { CLD_modelSN: { not: null } },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        char: true,
        name: true,
        CLD_modelSN: true,
        CLD_lastSN: true,
      },
    });

    res.json({
      success: true,
      data: types.map(t => ({
        id: Number(t.id),
        char: t.char,
        name: t.name,
        modelSN: t.CLD_modelSN,
        lastSN: t.CLD_lastSN ?? 0,
      })),
    });
  } catch (err) { next(err); }
}

// ── POST /api/v2/productions ───────────────────────────────────────────────
export async function createProduction(req: Request, res: Response, next: NextFunction) {
  try {
    const { boothType, numProducts, boothTypeId } = req.body;

    if (!boothType || typeof boothType !== 'string' || !boothType.trim()) {
      res.status(400).json({ success: false, error: { message: 'boothType es obligatorio' } });
      return;
    }
    const qty = parseInt(numProducts);
    if (isNaN(qty) || qty < 1 || qty > 100) {
      res.status(400).json({ success: false, error: { message: 'numProducts debe ser entre 1 y 100' } });
      return;
    }
    const typeId = parseInt(boothTypeId);
    if (isNaN(typeId)) {
      res.status(400).json({ success: false, error: { message: 'boothTypeId es obligatorio' } });
      return;
    }

    const boothTypeRow = await prisma.booth_types.findUnique({
      where: { id: BigInt(typeId) },
    });
    if (!boothTypeRow) {
      res.status(404).json({ success: false, error: { message: 'Tipo de cabina no encontrado' } });
      return;
    }

    const modelSN = boothTypeRow.CLD_modelSN;
    const lastSN = boothTypeRow.CLD_lastSN ?? 0;
    const typeChar = boothTypeRow.char;

    if (modelSN === null) {
      res.status(400).json({
        success: false,
        error: { message: 'Este tipo de cabina no tiene configurado CLD_modelSN' },
      });
      return;
    }

    const newSNs: string[] = [];
    for (let i = 1; i <= qty; i++) {
      newSNs.push(`${modelSN}${String(lastSN + i).padStart(3, '0')}`);
    }

    const today = new Date().toISOString().slice(0, 10);

    const productionId = await prisma.$transaction(async (tx) => {
      const created = await tx.cld_productions.create({
        data: {
          boothType: boothType.trim(),
          num_products: qty,
          startDate: new Date(today),
          endDate: new Date(today),
          status: 0,
        },
      });
      const prodId = created.id;

      for (const sn of newSNs) {
        const newBooth = await tx.app_booths.create({
          data: {
            name: sn,
            serialnumber: sn,
            type: typeChar,
            owner: 0,
            estat: 0,
            CLD_Status: 0,
            CLD_date_start_production: new Date(),
            CLD_production: prodId,
            CLD_subDistributor: 0,
            hS: 0,
            mS: 0,
            hE: 23,
            mE: 59,
            hmS: 0,
            hmE: 2359,
            report: 'none',
            alertOffline: false,
            midnight: false,
          },
        });

        await tx.cld_productionbooth.create({
          data: { id: prodId, sn },
        });

        await tx.cld_historybooth.create({
          data: {
            comment: `The Photobooth( SN : ${sn} ) has been created and added to production order #${prodId}`,
            data: new Date(),
            idBooth: newBooth.idBooth,
            sn,
          },
        });
      }

      await tx.booth_types.update({
        where: { id: BigInt(typeId) },
        data: { CLD_lastSN: lastSN + qty },
      });

      return prodId;
    });

    const created = await prisma.cld_productions.findUnique({
      where: { id: productionId },
    });

    res.status(201).json({
      success: true,
      message: `Orden de producción creada: ${qty} máquina(s) generadas`,
      data: {
        id: created!.id,
        boothType: created!.boothType,
        numProducts: created!.num_products,
        startDate: created!.startDate,
        endDate: created!.endDate,
        status: created!.status,
        serialNumbers: newSNs,
      },
    });
  } catch (err) { next(err); }
}

// ── PATCH /api/v2/productions/:id ──────────────────────────────────────────
export async function updateProduction(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ success: false, error: { message: 'id inválido' } });
      return;
    }

    const { status, endDate } = req.body;
    const newStatus = parseInt(status);
    if (isNaN(newStatus) || ![1, 2].includes(newStatus)) {
      res.status(400).json({ success: false, error: { message: 'status debe ser 1 (cerrar) o 2 (cancelar)' } });
      return;
    }

    const user = (req as any).user;
    if (newStatus === 2 && user?.role !== 'super') {
      res.status(403).json({ success: false, error: { message: 'Solo el Super Admin puede cancelar órdenes' } });
      return;
    }

    // Raw query sin endDate para evitar '0000-00-00'
    const productions = await prisma.$queryRawUnsafe<any[]>(`
      SELECT id, status FROM cld_productions WHERE id = ${id} LIMIT 1
    `);
    if (!productions.length) {
      res.status(404).json({ success: false, error: { message: 'Orden no encontrada' } });
      return;
    }
    if (n(productions[0].status) !== 0) {
      res.status(400).json({ success: false, error: { message: 'Esta orden ya está cerrada o cancelada' } });
      return;
    }

    if (newStatus === 1) {
      const boothsInProd = await prisma.cld_productionbooth.findMany({
        where: { id },
        select: { sn: true },
      });
      const sns = boothsInProd.map(b => b.sn);

      let pendingCount = 0;
      if (sns.length) {
        pendingCount = await prisma.app_booths.count({
          where: {
            serialnumber: { in: sns },
            CLD_Status: 0,
          },
        });
      }

      if (pendingCount > 0) {
        res.status(400).json({
          success: false,
          error: {
            message: `No se puede cerrar la orden: ${pendingCount} máquina(s) aún en producción (Status 0). ` +
                     `Completa el proceso Finish PB de todas las máquinas primero.`,
          },
        });
        return;
      }
    }

    const today = new Date().toISOString().slice(0, 10);
    const finalDate = endDate ? new Date(endDate as string) : new Date(today);

    await prisma.cld_productions.update({
      where: { id },
      data: {
        status: newStatus,
        endDate: finalDate,
      },
    });

    res.json({
      success: true,
      message: newStatus === 1 ? 'Orden cerrada correctamente' : 'Orden cancelada',
      id,
      status: newStatus,
    });
  } catch (err) { next(err); }
}