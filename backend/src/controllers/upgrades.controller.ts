// src/controllers/upgrades.controller.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();

// Directorio de uploads
const UPGRADES_DIR = path.join(process.cwd(), 'uploads', 'upgrades');
if (!fs.existsSync(UPGRADES_DIR)) {
  fs.mkdirSync(UPGRADES_DIR, { recursive: true });
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

// ── GET /api/v2/upgrades ──────────────────────────────────────────────────
// Lista de versiones disponibles + reglas de upgrade
export async function getUpgrades(req: Request, res: Response, next: NextFunction) {
  try {
    // Versiones disponibles (app_bootdc)
    const versions = await prisma.$queryRawUnsafe<any[]>(`
      SELECT * FROM app_bootdc ORDER BY idBootDC DESC
    `);

    // Reglas de upgrade activas (app_bootdcallowed)
    const rules = await prisma.$queryRawUnsafe<any[]>(`
      SELECT bda.*, bdc.textLine as versionName
      FROM app_bootdcallowed bda
      LEFT JOIN app_bootdc bdc ON bdc.idBootDC = bda.idBootDC
      ORDER BY bda.id DESC
    `);

    // Estado de cabinas (última versión instalada por cabina)
    const booths = await prisma.$queryRawUnsafe<any[]>(`
  SELECT
    bbd.idBooth,
    bbd.idDongle,
    bbd.UPGRADEid as currentVersion,
    bbd.idBootDC as currentBootDC,
    bbd.datetimeUpgCheck as lastCheck,
    bbd.ok,
    ab.name as boothName,
    ab.serialnumber,
    ab.location,
    r.name as ownerName
  FROM app_boothbootdc bbd
  LEFT JOIN app_booths ab ON ab.idBooth = bbd.idBooth
  LEFT JOIN rentals r ON r.id = ab.owner
  WHERE bbd.datetimeUpgCheck = (
    SELECT MAX(datetimeUpgCheck) FROM app_boothbootdc 
    WHERE idBooth = bbd.idBooth AND idDongle = bbd.idDongle
  )
  ORDER BY bbd.datetimeUpgCheck DESC
  LIMIT 200
`);

    res.json({
      success: true,
      data: {
        versions: versions.map(v => ({
          idBootDC: Number(v.idBootDC),
          textLine: v.textLine,
        })),
        rules: rules.map(r => ({
          id: Number(r.id),
          UPGRADEid: r.UPGRADEid,
          idBootDC: Number(r.idBootDC),
          versionName: r.versionName,
          allowedIds: r.allowedIds,
          response: r.response,
        })),
        booths: booths.map(b => ({
          idBooth: Number(b.idBooth),
          idDongle: Number(b.idDongle),
          currentVersion: b.currentVersion,
          currentBootDC: Number(b.currentBootDC),
          lastCheck: b.lastCheck,
          ok: Number(b.ok),
          boothName: b.boothName || `Booth ${b.idBooth}`,
          serialnumber: b.serialnumber,
          location: b.location,
          ownerName: b.ownerName,
        })),
      },
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/upgrades/versions ───────────────────────────────────────────
// Solo lista de versiones
export async function getVersions(req: Request, res: Response, next: NextFunction) {
  try {
    const versions = await prisma.$queryRawUnsafe<any[]>(`
      SELECT * FROM app_bootdc ORDER BY idBootDC DESC
    `);
    res.json({
      success: true,
      data: versions.map(v => ({ idBootDC: Number(v.idBootDC), textLine: v.textLine })),
    });
  } catch (err) { next(err); }
}

// ── POST /api/v2/upgrades/versions ──────────────────────────────────────────
// Crear nueva versión (metadata + archivo subido vía multer)
export async function createVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const { textLine } = req.body;
    const file = req.file;

    if (!textLine) {
      return res.status(400).json({ success: false, error: 'textLine (version name) is required' });
    }

    // Insertar en app_bootdc
    const result = await prisma.$queryRawUnsafe<any[]>(`
      INSERT INTO app_bootdc (textLine) VALUES ('${textLine.replace(/'/g, "\\'")}')
    `);

    // Obtener el id insertado
    const [newVersion] = await prisma.$queryRawUnsafe<any[]>(`
      SELECT idBootDC FROM app_bootdc WHERE textLine = '${textLine.replace(/'/g, "\\'")}' ORDER BY idBootDC DESC LIMIT 1
    `);

    const idBootDC = Number(newVersion.idBootDC);

    // Si hay archivo, renombrarlo con el idBootDC
    let filePath: string | null = null;
    if (file) {
      const ext = path.extname(file.originalname);
      const newName = `upg${idBootDC}${ext}`;
      const destPath = path.join(UPGRADES_DIR, newName);
      fs.renameSync(file.path, destPath);
      filePath = `/uploads/upgrades/${newName}`;
    }

    res.json({
      success: true,
      data: { idBootDC, textLine, filePath },
    });
  } catch (err) { next(err); }
}

// ── POST /api/v2/upgrades/rules ───────────────────────────────────────────
// Crear regla de upgrade (desde X → a Y, con allowedIds y response)
export async function createRule(req: Request, res: Response, next: NextFunction) {
  try {
    const { UPGRADEid, idBootDC, allowedIds, response } = req.body;

    if (!UPGRADEid || !idBootDC || !response) {
      return res.status(400).json({ success: false, error: 'UPGRADEid, idBootDC and response are required' });
    }

    const allowed = allowedIds ? allowedIds.replace(/'/g, "\\'") : null;
    const resp = response.replace(/'/g, "\\'");

    await prisma.$queryRawUnsafe(`
      INSERT INTO app_bootdcallowed (UPGRADEid, idBootDC, allowedIds, response)
      VALUES ('${UPGRADEid}', ${parseInt(idBootDC)}, ${allowed ? `'${allowed}'` : 'NULL'}, '${resp}')
    `);

    res.json({ success: true, message: 'Upgrade rule created' });
  } catch (err) { next(err); }
}

// ── DELETE /api/v2/upgrades/rules/:id ─────────────────────────────────────
// Eliminar regla de upgrade
export async function deleteRule(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, error: 'Invalid rule id' });
    }

    await prisma.$queryRawUnsafe(`DELETE FROM app_bootdcallowed WHERE id = ${id}`);
    res.json({ success: true, message: 'Rule deleted' });
  } catch (err) { next(err); }
}

// ── PUT /api/v2/upgrades/rules/:id ────────────────────────────────────────
// Editar regla (allowedIds, response)
export async function updateRule(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ success: false, error: 'Invalid rule id' });
    }

    const { allowedIds, response } = req.body;
    const updates: string[] = [];

    if (allowedIds !== undefined) {
      updates.push(`allowedIds = ${allowedIds ? `'${allowedIds.replace(/'/g, "\\'")}'` : 'NULL'}`);
    }
    if (response !== undefined) {
      updates.push(`response = '${response.replace(/'/g, "\\'")}'`);
    }

    if (updates.length === 0) {
      return res.status(400).json({ success: false, error: 'Nothing to update' });
    }

    await prisma.$queryRawUnsafe(`UPDATE app_bootdcallowed SET ${updates.join(', ')} WHERE id = ${id}`);
    res.json({ success: true, message: 'Rule updated' });
  } catch (err) { next(err); }
}

// ── GET /api/v2/upgrades/check ─────────────────────────────────────────────
// Endpoint que usa la cabina física para verificar si hay upgrade
// Query params: ?idBooth=X&idDongle=Y&UPGRADEid=Z
export async function checkUpgrade(req: Request, res: Response, next: NextFunction) {
  try {
    const idBooth = parseInt(req.query.idBooth as string);
    const idDongle = parseInt(req.query.idDongle as string);
    const UPGRADEid = req.query.UPGRADEid as string;

    if (!idBooth || !idDongle || !UPGRADEid) {
      return res.status(400).json({ success: false, error: 'idBooth, idDongle and UPGRADEid required' });
    }

    // Buscar reglas de upgrade para esta versión
    const rules = await prisma.$queryRawUnsafe<any[]>(`
      SELECT * FROM app_bootdcallowed WHERE UPGRADEid = '${UPGRADEid.replace(/'/g, "\\'")}'
    `);

    if (!rules.length) {
      return res.json({ update: false, message: 'No upgrade available' });
    }

    // Verificar allowedIds (Canary Rollout)
    let applicableRule = null;
    for (const rule of rules) {
      if (!rule.allowedIds || rule.allowedIds === '') {
        // Sin restricción: aplica a todas
        applicableRule = rule;
        break;
      }
      // allowedIds puede ser: "123,456,789" o "123"
      const allowedList = String(rule.allowedIds).split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n));
      if (allowedList.includes(idBooth)) {
        applicableRule = rule;
        break;
      }
    }

    if (!applicableRule) {
      return res.json({ update: false, message: 'Not in allowed list' });
    }

    // Verificar que la cabina no tenga ya esta versión
    const [current] = await prisma.$queryRawUnsafe<any[]>(`
      SELECT idBootDC FROM app_boothbootdc
      WHERE idBooth = ${idBooth} AND idDongle = ${idDongle}
      ORDER BY datetimeUpgCheck DESC LIMIT 1
    `);

    if (current && Number(current.idBootDC) === Number(applicableRule.idBootDC)) {
      return res.json({ update: false, message: 'Already up to date' });
    }

    // Buscar archivo de upgrade
    const [version] = await prisma.$queryRawUnsafe<any[]>(`
      SELECT textLine FROM app_bootdc WHERE idBootDC = ${applicableRule.idBootDC} LIMIT 1
    `);

    const versionName = version?.textLine || `v${applicableRule.idBootDC}`;
    const fileName = `upg${applicableRule.idBootDC}.exe`;
    const filePath = path.join(UPGRADES_DIR, fileName);
    const fileExists = fs.existsSync(filePath);

    // Registrar el check
    await prisma.$queryRawUnsafe(`
      INSERT INTO app_boothbootdc (idBooth, idDongle, UPGRADEid, idBootDC, ok)
      VALUES (${idBooth}, ${idDongle}, '${UPGRADEid.replace(/'/g, "\\'")}', ${applicableRule.idBootDC}, 0)
    `);

    res.json({
      update: true,
      response: applicableRule.response,
      idBootDC: Number(applicableRule.idBootDC),
      versionName,
      downloadUrl: fileExists ? `/api/v2/upgrades/download/${applicableRule.idBootDC}` : null,
      fileExists,
    });
  } catch (err) { next(err); }
}

// ── GET /api/v2/upgrades/download/:idBootDC ─────────────────────────────────
// Descargar archivo de upgrade (usado por la cabina)
export async function downloadUpgrade(req: Request, res: Response, next: NextFunction) {
  try {
    const idBootDC = parseInt(req.params.idBootDC);
    if (isNaN(idBootDC)) {
      return res.status(400).json({ success: false, error: 'Invalid idBootDC' });
    }

    // Buscar el archivo
    const fileName = `upg${idBootDC}.exe`;
    const filePath = path.join(UPGRADES_DIR, fileName);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'Upgrade file not found' });
    }

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', fs.statSync(filePath).size);

    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  } catch (err) { next(err); }
}

// ── POST /api/v2/upgrades/confirm ──────────────────────────────────────────
// La cabina confirma que se instaló el upgrade
export async function confirmUpgrade(req: Request, res: Response, next: NextFunction) {
  try {
    const { idBooth, idDongle, UPGRADEid, idBootDC } = req.body;

    if (!idBooth || !idDongle || !UPGRADEid || !idBootDC) {
      return res.status(400).json({ success: false, error: 'All fields required' });
    }

    await prisma.$queryRawUnsafe(`
      UPDATE app_boothbootdc
      SET ok = 1
      WHERE idBooth = ${parseInt(idBooth)} AND idDongle = ${parseInt(idDongle)}
        AND UPGRADEid = '${UPGRADEid.replace(/'/g, "\\'")}' AND idBootDC = ${parseInt(idBootDC)}
      ORDER BY datetimeUpgCheck DESC LIMIT 1
    `);

    res.json({ success: true, message: 'Upgrade confirmed' });
  } catch (err) { next(err); }
}

// ── GET /api/v2/upgrades/stats ─────────────────────────────────────────────
// Estadísticas de upgrades
export async function getUpgradeStats(req: Request, res: Response, next: NextFunction) {
  try {
    const [totalVersions, totalRules, totalChecks, pendingUpdates] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`SELECT COUNT(*) as total FROM app_bootdc`),
      prisma.$queryRawUnsafe<any[]>(`SELECT COUNT(*) as total FROM app_bootdcallowed`),
      prisma.$queryRawUnsafe<any[]>(`SELECT COUNT(*) as total FROM app_boothbootdc`),
      prisma.$queryRawUnsafe<any[]>(`SELECT COUNT(*) as total FROM app_boothbootdc WHERE ok = 0`),
    ]);

    res.json({
      success: true,
      stats: {
        totalVersions: Number(totalVersions[0]?.total ?? 0),
        totalRules: Number(totalRules[0]?.total ?? 0),
        totalChecks: Number(totalChecks[0]?.total ?? 0),
        pendingUpdates: Number(pendingUpdates[0]?.total ?? 0),
      },
    });
  } catch (err) { next(err); }
}
