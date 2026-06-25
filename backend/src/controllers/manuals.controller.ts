// src/controllers/manuals.controller.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import path from 'path';
import fs from 'fs';

const prisma = new PrismaClient();

const UPLOADS_DIR = path.join(process.cwd(), 'uploads', 'manuals');
const BASE_URL = process.env.MANUALS_BASE_URL || '';

// ============================================================
// GET /api/v2/manuals
// ============================================================
export async function getAllManuals(req: Request, res: Response, next: NextFunction) {
  try {
    const manuals = await prisma.$queryRawUnsafe<any[]>(`
      SELECT id, name, version FROM manuals ORDER BY id DESC
    `);

    const mapped = await Promise.all(manuals.map(async (m: any) => {
      const items = await prisma.$queryRawUnsafe<any[]>(`
        SELECT id, manual_id, type, data, \`desc\` FROM manualsitems WHERE manual_id = ${m.id}
      `);
      const booths = await prisma.$queryRawUnsafe<any[]>(`
        SELECT mb.booth_id, b.dongle, b.reference 
        FROM manualsbooths mb 
        LEFT JOIN booths b ON b.id = mb.booth_id 
        WHERE mb.manual_id = ${m.id}
      `);

      return {
        id: m.id,
        name: m.name,
        version: m.version,
        items: items.map((item: any) => ({
          id: item.id,
          type: item.type,
          data: item.data,
          desc: item.desc,
          url: item.type === 'pdf' || item.type === 'video'
            ? `${BASE_URL}/api/v2/manuals/download/${item.data}`
            : item.data,
        })),
        booths: booths.map((b: any) => ({
          id: b.booth_id,
          dongle: b.dongle,
          reference: b.reference,
        })),
        boothCount: booths.length,
        itemCount: items.length,
      };
    }));

    res.json({ success: true, manuals: mapped });
  } catch (err) { next(err); }
}

// ============================================================
// GET /api/v2/manuals/:id
// ============================================================
export async function getManualById(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid manual id' });

    const [manualRows, items, booths] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`SELECT id, name, version FROM manuals WHERE id = ${id} LIMIT 1`),
      prisma.$queryRawUnsafe<any[]>(`SELECT id, manual_id, type, data, \`desc\` FROM manualsitems WHERE manual_id = ${id}`),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT mb.booth_id, b.dongle, b.reference 
        FROM manualsbooths mb 
        LEFT JOIN booths b ON b.id = mb.booth_id 
        WHERE mb.manual_id = ${id}
      `),
    ]);

    if (!manualRows.length) return res.status(404).json({ success: false, error: 'Manual not found' });

    const manual = manualRows[0];

    res.json({
      success: true,
      manual: {
        id: manual.id,
        name: manual.name,
        version: manual.version,
        items: items.map((item: any) => ({
          id: item.id,
          type: item.type,
          data: item.data,
          desc: item.desc,
          url: item.type === 'pdf' || item.type === 'video'
            ? `${BASE_URL}/api/v2/manuals/download/${item.data}`
            : item.data,
        })),
        booths: booths.map((b: any) => ({
          id: b.booth_id,
          dongle: b.dongle,
          reference: b.reference,
        })),
      }
    });
  } catch (err) { next(err); }
}

// ============================================================
// POST /api/v2/manuals
// ============================================================
export async function createManual(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, version, boothIds } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: 'Name is required' });
    }

    const result = await prisma.$queryRawUnsafe<any>(`
      INSERT INTO manuals (name, version) VALUES ('${name.trim().replace(/'/g, "\\'")}', ${version ? `'${version.trim().replace(/'/g, "\\'")}'` : 'NULL'})
    `);

    // Obtener el ID insertado
    const newManual = await prisma.$queryRawUnsafe<any[]>(`
      SELECT id FROM manuals WHERE name = '${name.trim().replace(/'/g, "\\'")}' ORDER BY id DESC LIMIT 1
    `);
    const manualId = newManual[0]?.id;

    // Asignar booths si se proporcionaron
    if (Array.isArray(boothIds) && boothIds.length > 0 && manualId) {
      const values = boothIds.map((bid: number) => `(${manualId}, ${bid})`).join(',');
      await prisma.$queryRawUnsafe(`INSERT IGNORE INTO manualsbooths (manual_id, booth_id) VALUES ${values}`);
    }

    res.status(201).json({ success: true, manual: { id: manualId, name: name.trim(), version: version?.trim() || null } });
  } catch (err) { next(err); }
}

// ============================================================
// PUT /api/v2/manuals/:id
// ============================================================
export async function updateManual(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid manual id' });

    const { name, version } = req.body;
    const updates: string[] = [];
    
    if (name !== undefined) updates.push(`name = '${name.trim().replace(/'/g, "\\'")}'`);
    if (version !== undefined) updates.push(`version = ${version ? `'${version.trim().replace(/'/g, "\\'")}'` : 'NULL'}`);

    if (updates.length > 0) {
      await prisma.$queryRawUnsafe(`UPDATE manuals SET ${updates.join(', ')} WHERE id = ${id}`);
    }

    res.json({ success: true, message: 'Manual updated' });
  } catch (err) { next(err); }
}

// ============================================================
// DELETE /api/v2/manuals/:id
// ============================================================
export async function deleteManual(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid manual id' });

    // Obtener items para borrar archivos fisicos
    const items = await prisma.$queryRawUnsafe<any[]>(`SELECT id, type, data FROM manualsitems WHERE manual_id = ${id}`);

    // Borrar archivos fisicos
    for (const item of items) {
      if (item.type === 'pdf' || item.type === 'video') {
        const filePath = path.join(UPLOADS_DIR, item.data);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }
    }

    // Borrar en orden: items -> booths -> manual
    await prisma.$queryRawUnsafe(`DELETE FROM manualsitems WHERE manual_id = ${id}`);
    await prisma.$queryRawUnsafe(`DELETE FROM manualsbooths WHERE manual_id = ${id}`);
    await prisma.$queryRawUnsafe(`DELETE FROM manuals WHERE id = ${id}`);

    res.json({ success: true, message: 'Manual deleted', id });
  } catch (err) { next(err); }
}

// ============================================================
// POST /api/v2/manuals/:id/items
// ============================================================
export async function uploadManualItem(req: Request, res: Response, next: NextFunction) {
  try {
    const manualId = parseInt(req.params.id);
    if (isNaN(manualId)) return res.status(400).json({ success: false, error: 'Invalid manual id' });

    const file = req.file;
    if (!file) return res.status(400).json({ success: false, error: 'No file uploaded' });

    const { type, desc } = req.body;
    const itemType = type === 'video' ? 'video' : 'pdf';

    await prisma.$queryRawUnsafe(`
      INSERT INTO manualsitems (manual_id, type, data, \`desc\`) 
      VALUES (${manualId}, '${itemType}', '${file.filename}', ${desc ? `'${desc.trim().replace(/'/g, "\\'")}'` : 'NULL'})
    `);

    const newItem = await prisma.$queryRawUnsafe<any[]>(`
      SELECT id, manual_id, type, data, \`desc\` FROM manualsitems 
      WHERE manual_id = ${manualId} AND data = '${file.filename}' 
      ORDER BY id DESC LIMIT 1
    `);

    res.status(201).json({
      success: true,
      item: {
        id: newItem[0].id,
        type: itemType,
        data: file.filename,
        desc: desc || null,
        url: `${BASE_URL}/api/v2/manuals/download/${file.filename}`,
      }
    });
  } catch (err) { next(err); }
}

// ============================================================
// DELETE /api/v2/manuals/items/:itemId
// ============================================================
export async function deleteManualItem(req: Request, res: Response, next: NextFunction) {
  try {
    const itemId = parseInt(req.params.itemId);
    if (isNaN(itemId)) return res.status(400).json({ success: false, error: 'Invalid item id' });

    const item = await prisma.$queryRawUnsafe<any[]>(`SELECT id, type, data FROM manualsitems WHERE id = ${itemId} LIMIT 1`);
    if (!item.length) return res.status(404).json({ success: false, error: 'Item not found' });

    // Borrar archivo fisico si existe
    if (item[0].type === 'pdf' || item[0].type === 'video') {
      const filePath = path.join(UPLOADS_DIR, item[0].data);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    await prisma.$queryRawUnsafe(`DELETE FROM manualsitems WHERE id = ${itemId}`);

    res.json({ success: true, message: 'Item deleted', id: itemId });
  } catch (err) { next(err); }
}

// ============================================================
// GET /api/v2/manuals/:id/booths
// ============================================================
export async function getBoothsForManual(req: Request, res: Response, next: NextFunction) {
  try {
    const manualId = parseInt(req.params.id);
    if (isNaN(manualId)) return res.status(400).json({ success: false, error: 'Invalid manual id' });

    const booths = await prisma.$queryRawUnsafe<any[]>(`
      SELECT mb.booth_id, b.dongle, b.reference 
      FROM manualsbooths mb 
      LEFT JOIN booths b ON b.id = mb.booth_id 
      WHERE mb.manual_id = ${manualId}
    `);

    res.json({
      success: true,
      booths: booths.map((b: any) => ({
        id: b.booth_id,
        dongle: b.dongle,
        reference: b.reference,
      }))
    });
  } catch (err) { next(err); }
}

// ============================================================
// POST /api/v2/manuals/:id/booths
// ============================================================
export async function assignBoothsToManual(req: Request, res: Response, next: NextFunction) {
  try {
    const manualId = parseInt(req.params.id);
    if (isNaN(manualId)) return res.status(400).json({ success: false, error: 'Invalid manual id' });

    const { boothIds } = req.body;
    if (!Array.isArray(boothIds) || boothIds.length === 0) {
      return res.status(400).json({ success: false, error: 'boothIds array required' });
    }

    const values = boothIds.map((bid: number) => `(${manualId}, ${bid})`).join(',');
    await prisma.$queryRawUnsafe(`INSERT IGNORE INTO manualsbooths (manual_id, booth_id) VALUES ${values}`);

    res.json({ success: true, message: 'Booths assigned' });
  } catch (err) { next(err); }
}

// ============================================================
// DELETE /api/v2/manuals/:id/booths/:boothId
// ============================================================
export async function removeBoothFromManual(req: Request, res: Response, next: NextFunction) {
  try {
    const manualId = parseInt(req.params.id);
    const boothId = parseInt(req.params.boothId);
    if (isNaN(manualId) || isNaN(boothId)) {
      return res.status(400).json({ success: false, error: 'Invalid ids' });
    }

    await prisma.$queryRawUnsafe(`DELETE FROM manualsbooths WHERE manual_id = ${manualId} AND booth_id = ${boothId}`);

    res.json({ success: true, message: 'Booth removed from manual' });
  } catch (err) { next(err); }
}

// ============================================================
// GET /api/v2/manuals/download/:filename
// ============================================================
export async function downloadManualItem(req: Request, res: Response, next: NextFunction) {
  try {
    const filename = req.params.filename;
    if (!filename || filename.includes('..')) {
      return res.status(400).json({ success: false, error: 'Invalid filename' });
    }

    const filePath = path.join(UPLOADS_DIR, filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'File not found' });
    }

    res.sendFile(filePath);
  } catch (err) { next(err); }
}