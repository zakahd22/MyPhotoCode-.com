// src/controllers/components.controller.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const n = (v: any) => (v === null || v === undefined) ? null : Number(v);

const STATUS_LABELS: Record<number, string> = {
  0: 'Almacén',
  1: 'Instalado',
  2: 'Baja',
  3: 'Stock',
};

function esc(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

// ── GET /api/v2/components ─────────────────────────────────────────────────
export async function getComponents(req: Request, res: Response, next: NextFunction) {
  try {
    const page   = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit  = Math.min(100, parseInt(req.query.limit as string) || 50);
    const offset = (page - 1) * limit;
    const search = (req.query.search as string || '').trim();
    const status = req.query.status as string | undefined;
    const type   = req.query.type   as string | undefined;

    const conditions: string[] = [];
    if (search) conditions.push(`c.serialnumber LIKE "%${esc(search)}%"`);
    if (status !== undefined && status !== '') conditions.push(`c.Status = ${parseInt(status)}`);
    if (type   !== undefined && type   !== '') conditions.push(`c.type = ${parseInt(type)}`);

    const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

    const [rows, total] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          c.serialnumber, c.Status, c.owner, c.booth,
          c.data_entrada, c.data_owner, c.optional,
          t.id AS type_id, t.type AS type_name, t.marca, t.model,
          t.descripcio, t.controlable
        FROM CLD_components c
        JOIN CLD_typeComponents t ON c.type = t.id
        ${where}
        ORDER BY c.data_entrada DESC
        LIMIT ${limit} OFFSET ${offset}
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*) AS total
        FROM CLD_components c
        JOIN CLD_typeComponents t ON c.type = t.id
        ${where}
      `),
    ]);

    res.json({
      success: true,
      data: rows.map(r => ({
        serialnumber: r.serialnumber,
        status:       n(r.Status),
        statusLabel:  STATUS_LABELS[n(r.Status) ?? 0] ?? 'Desconocido',
        owner:        n(r.owner),
        booth:        n(r.booth),
        dataEntrada:  r.data_entrada ?? null,
        dataOwner:    r.data_owner   ?? null,
        optional:     n(r.optional),
        type: {
          id:          n(r.type_id),
          name:        r.type_name,
          marca:       r.marca,
          model:       r.model,
          descripcio:  r.descripcio ?? null,
          controlable: n(r.controlable),
        },
      })),
      total:  Number(total[0].total),
      page,
      limit,
      pages:  Math.ceil(Number(total[0].total) / limit),
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/components/stats ───────────────────────────────────────────
export async function getComponentStats(req: Request, res: Response, next: NextFunction) {
  try {
    const [byStatus, byType] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT Status, COUNT(*) AS total
        FROM CLD_components
        GROUP BY Status ORDER BY Status
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          t.id, t.type, t.marca, t.model,
          SUM(CASE WHEN c.Status = 0 THEN 1 ELSE 0 END) AS almacen,
          SUM(CASE WHEN c.Status = 1 THEN 1 ELSE 0 END) AS instalado,
          SUM(CASE WHEN c.Status = 2 THEN 1 ELSE 0 END) AS baja,
          SUM(CASE WHEN c.Status = 3 THEN 1 ELSE 0 END) AS stock,
          COUNT(*) AS total
        FROM CLD_components c
        JOIN CLD_typeComponents t ON c.type = t.id
        GROUP BY t.id ORDER BY total DESC
      `),
    ]);

    res.json({
      success: true,
      data: {
        byStatus: byStatus.map(r => ({
          status:      n(r.Status),
          statusLabel: STATUS_LABELS[n(r.Status) ?? 0] ?? 'Desconocido',
          total:       Number(r.total),
        })),
        byType: byType.map(r => ({
          id:        n(r.id),
          type:      r.type,
          marca:     r.marca,
          model:     r.model,
          almacen:   Number(r.almacen),
          instalado: Number(r.instalado),
          baja:      Number(r.baja),
          stock:     Number(r.stock),
          total:     Number(r.total),
        })),
      },
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/components/types ───────────────────────────────────────────
export async function getComponentTypes(req: Request, res: Response, next: NextFunction) {
  try {
    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT id, type, marca, model, descripcio, controlable
      FROM CLD_typeComponents ORDER BY type
    `);

    res.json({
      success: true,
      data: rows.map(r => ({
        id:          n(r.id),
        type:        r.type,
        marca:       r.marca,
        model:       r.model,
        descripcio:  r.descripcio ?? null,
        controlable: n(r.controlable),
      })),
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/components/:sn ─────────────────────────────────────────────
export async function getComponentBySn(req: Request, res: Response, next: NextFunction) {
  try {
    const sn = esc(req.params.sn);

    const [rows, history] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          c.serialnumber, c.Status, c.owner, c.booth,
          c.data_entrada, c.data_distribuidor, c.data_owner, c.optional,
          t.id AS type_id, t.type AS type_name, t.marca, t.model,
          t.descripcio, t.controlable
        FROM CLD_components c
        JOIN CLD_typeComponents t ON c.type = t.id
        WHERE c.serialnumber = "${sn}"
        LIMIT 1
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT id, comment, data, component_sn
        FROM CLD_historyComponents
        WHERE component_sn = "${sn}"
        ORDER BY data DESC LIMIT 50
      `),
    ]);

    if (!rows.length) {
      res.status(404).json({ success: false, error: { message: 'Componente no encontrado' } });
      return;
    }

    const c = rows[0];
    res.json({
      success: true,
      data: {
        serialnumber:     c.serialnumber,
        status:           n(c.Status),
        statusLabel:      STATUS_LABELS[n(c.Status) ?? 0] ?? 'Desconocido',
        owner:            n(c.owner),
        booth:            n(c.booth),
        dataEntrada:      c.data_entrada      ?? null,
        dataDistribuidor: c.data_distribuidor ?? null,
        dataOwner:        c.data_owner        ?? null,
        optional:         n(c.optional),
        type: {
          id:          n(c.type_id),
          name:        c.type_name,
          marca:       c.marca,
          model:       c.model,
          descripcio:  c.descripcio  ?? null,
          controlable: n(c.controlable),
        },
        history: history.map(h => ({
          id:      n(h.id),
          comment: h.comment,
          date:    h.data,
        })),
      },
    });
  } catch (err) { next(err); }
}

// ── POST /api/v2/components ────────────────────────────────────────────────
export async function createComponent(req: Request, res: Response, next: NextFunction) {
  try {
    const { serialnumber, type, status, optional } = req.body;

    if (!serialnumber || !type) {
      res.status(400).json({ success: false, error: { message: 'serialnumber y type son obligatorios' } });
      return;
    }

    const snEscaped = esc(String(serialnumber).trim());
    if (!snEscaped) {
      res.status(400).json({ success: false, error: { message: 'serialnumber no puede estar vacío' } });
      return;
    }

    const existing = await prisma.$queryRawUnsafe<any[]>(
      `SELECT serialnumber FROM CLD_components WHERE serialnumber = "${snEscaped}" LIMIT 1`
    );
    if (existing.length > 0) {
      res.status(409).json({
        success: false,
        error: { message: 'Este número de serie ya existe. Si es un duplicado de fábrica, añade un sufijo (ej: -D80, -2)' },
      });
      return;
    }

    await prisma.$queryRawUnsafe(`
      INSERT INTO CLD_components (serialnumber, type, Status, owner, booth, data_entrada, optional)
      VALUES ("${snEscaped}", ${parseInt(type)}, ${status !== undefined ? parseInt(status) : 0}, NULL, NULL, NOW(), ${optional ? 1 : 0})
    `);

    res.status(201).json({ success: true, message: 'Componente creado correctamente' });
  } catch (err) { next(err); }
}

// ── PATCH /api/v2/components/:sn ───────────────────────────────────────────
export async function updateComponent(req: Request, res: Response, next: NextFunction) {
  try {
    const sn = esc(req.params.sn);
    const { Status, booth, owner } = req.body;

    const sets: string[] = [];
    if (Status !== undefined) sets.push(`Status = ${parseInt(Status)}`);
    if (booth  !== undefined) sets.push(`booth = ${booth === null ? 'NULL' : parseInt(booth)}`);
    if (owner  !== undefined) sets.push(`owner = ${owner === null ? 'NULL' : parseInt(owner)}`);

    if (!sets.length) {
      res.status(400).json({ success: false, error: { message: 'Nada que actualizar' } });
      return;
    }

    // ✅ FIX: verificar que el componente existe antes de hacer el UPDATE
    const existing = await prisma.$queryRawUnsafe<any[]>(
      `SELECT serialnumber FROM CLD_components WHERE serialnumber = "${sn}" LIMIT 1`
    );
    if (!existing.length) {
      res.status(404).json({ success: false, error: { message: 'Componente no encontrado' } });
      return;
    }

    await prisma.$queryRawUnsafe(`
      UPDATE CLD_components SET ${sets.join(', ')} WHERE serialnumber = "${sn}"
    `);

    res.json({ success: true });
  } catch (err) { next(err); }
}

// ── POST /api/v2/components/:sn/history ───────────────────────────────────
export async function addComponentHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const sn      = esc(req.params.sn);
    const comment = esc((req.body.comment as string || '').trim());

    if (!comment) {
      res.status(400).json({ success: false, error: { message: 'comment requerido' } });
      return;
    }

    await prisma.$queryRawUnsafe(`
      INSERT INTO CLD_historyComponents (comment, data, component_sn)
      VALUES ("${comment}", NOW(), "${sn}")
    `);

    res.json({ success: true });
  } catch (err) { next(err); }
}