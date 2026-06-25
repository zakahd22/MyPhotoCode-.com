// src/controllers/finishpb.controller.ts
//
// Flujo "Finish PB" — paso 3 del proceso de fabricación documentado:
// 1. Buscar booth por serialnumber (debe estar en CLD_Status = 0, producción)
// 2. Listar componentes ya asignados a ese booth (CLD_components.booth)
// 3. Permitir añadir más componentes al booth si faltan
// 4. Registrar control de calidad (CLD_ControlQuality = "JS" o "JT")
// 5. "Factory Finish Product" → CLD_Status = 1 + CLD_date_production = NOW()

import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const n = (v: any) => (v === null || v === undefined) ? null : Number(v);

function esc(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

// ── GET /api/v2/finishpb/search?serialnumber=XXX ──────────────────────────
// Busca un booth EN PRODUCCIÓN (CLD_Status = 0) por número de serie.
// Si no está en producción, no aparece — igual que el comportamiento
// descrito: "Si la màquina no està amb l'status de producció no ens sortirà"
export async function searchBoothForFinish(req: Request, res: Response, next: NextFunction) {
  try {
    const serialnumber = (req.query.serialnumber as string || '').trim();

    if (!serialnumber) {
      res.status(400).json({ success: false, error: { message: 'serialnumber es obligatorio' } });
      return;
    }

    const snEscaped = esc(serialnumber);

    const booths = await prisma.$queryRawUnsafe<any[]>(`
      SELECT idBooth, name, serialnumber, type, CLD_Status,
             CLD_date_start_production, CLD_ControlQuality
      FROM App_booths
      WHERE serialnumber = "${snEscaped}"
        AND CLD_Status = 0
      LIMIT 1
    `);

    if (!booths.length) {
      res.status(404).json({
        success: false,
        error: { message: 'No se encontró ningún PhotoBooth en producción con ese número de serie' },
      });
      return;
    }

    const booth = booths[0];

    // Componentes ya asignados a este booth
    const components = await prisma.$queryRawUnsafe<any[]>(`
      SELECT c.serialnumber, c.Status, t.id as type_id, t.type as type_name, t.marca, t.model
      FROM CLD_components c
      JOIN CLD_typeComponents t ON c.type = t.id
      WHERE c.booth = ${n(booth.idBooth)}
      ORDER BY t.type ASC
    `);

    res.json({
      success: true,
      data: {
        idBooth:       n(booth.idBooth),
        name:          booth.name,
        serialnumber:  booth.serialnumber,
        type:          booth.type,
        cldStatus:     n(booth.CLD_Status),
        startProduction: booth.CLD_date_start_production ?? null,
        controlQuality: booth.CLD_ControlQuality ?? null,
        components: components.map(c => ({
          serialnumber: c.serialnumber,
          status:       n(c.Status),
          type: {
            id:    n(c.type_id),
            name:  c.type_name,
            marca: c.marca,
            model: c.model,
          },
        })),
      },
    });
  } catch (err) { next(err); }
}

// ── POST /api/v2/finishpb/:idBooth/assign-component ───────────────────────
// Asigna un componente existente (por su S/N) a este booth.
// El componente debe existir ya en CLD_components (creado en el paso 2,
// "Add New" en la sección Components) y no estar ya asignado a otro booth.
export async function assignComponentToBooth(req: Request, res: Response, next: NextFunction) {
  try {
    const idBooth = parseInt(req.params.idBooth);
    const { serialnumber } = req.body;

    if (isNaN(idBooth)) {
      res.status(400).json({ success: false, error: { message: 'idBooth inválido' } });
      return;
    }
    if (!serialnumber?.trim()) {
      res.status(400).json({ success: false, error: { message: 'serialnumber es obligatorio' } });
      return;
    }

    const snEscaped = esc(serialnumber.trim());

    // Verificar que el booth existe y está en producción
    const booths = await prisma.$queryRawUnsafe<any[]>(`
      SELECT idBooth, CLD_Status FROM App_booths WHERE idBooth = ${idBooth} LIMIT 1
    `);
    if (!booths.length) {
      res.status(404).json({ success: false, error: { message: 'PhotoBooth no encontrado' } });
      return;
    }
    if (n(booths[0].CLD_Status) !== 0) {
      res.status(400).json({
        success: false,
        error: { message: 'El PhotoBooth no está en estado de producción (Status 0)' },
      });
      return;
    }

    // Verificar que el componente existe
    const components = await prisma.$queryRawUnsafe<any[]>(`
      SELECT serialnumber, booth FROM CLD_components WHERE serialnumber = "${snEscaped}" LIMIT 1
    `);
    if (!components.length) {
      res.status(404).json({
        success: false,
        error: { message: 'Componente no encontrado. Debe añadirse primero en la sección Components.' },
      });
      return;
    }

    // ✅ Comprobar que no está ya asignado a OTRO booth distinto
    const currentBooth = components[0].booth;
    if (currentBooth !== null && n(currentBooth) !== idBooth) {
      res.status(409).json({
        success: false,
        error: {
          message: `Este componente ya está asignado a otra máquina (booth #${n(currentBooth)}). ` +
                   `Si es un duplicado de fábrica, créalo de nuevo con sufijo (ej: -2, -D80).`,
        },
      });
      return;
    }

    await prisma.$queryRawUnsafe(`
      UPDATE CLD_components SET booth = ${idBooth}, owner = NULL WHERE serialnumber = "${snEscaped}"
    `);

    res.json({ success: true, message: 'Componente asignado correctamente', serialnumber: snEscaped, idBooth });
  } catch (err) { next(err); }
}

// ── DELETE /api/v2/finishpb/:idBooth/component/:sn ─────────────────────────
// Quita un componente del booth (por si se introdujo por error)
export async function unassignComponentFromBooth(req: Request, res: Response, next: NextFunction) {
  try {
    const idBooth = parseInt(req.params.idBooth);
    const sn = esc(req.params.sn);

    if (isNaN(idBooth)) {
      res.status(400).json({ success: false, error: { message: 'idBooth inválido' } });
      return;
    }

    await prisma.$queryRawUnsafe(`
      UPDATE CLD_components SET booth = NULL WHERE serialnumber = "${sn}" AND booth = ${idBooth}
    `);

    res.json({ success: true, message: 'Componente desasignado' });
  } catch (err) { next(err); }
}

// ── POST /api/v2/finishpb/:idBooth/finish ──────────────────────────────────
// "Factory Finish Product" — paso final:
// registra control de calidad (JS/JT) y pasa el booth a CLD_Status = 1
export async function finishProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const idBooth = parseInt(req.params.idBooth);
    const { controlQuality } = req.body;

    if (isNaN(idBooth)) {
      res.status(400).json({ success: false, error: { message: 'idBooth inválido' } });
      return;
    }

    const cq = (controlQuality || '').trim().toUpperCase();
    if (cq !== 'JS' && cq !== 'JT') {
      res.status(400).json({
        success: false,
        error: { message: 'controlQuality debe ser "JS" o "JT"' },
      });
      return;
    }

    // Verificar que el booth existe y está en producción
    const booths = await prisma.$queryRawUnsafe<any[]>(`
      SELECT idBooth, CLD_Status, serialnumber FROM App_booths WHERE idBooth = ${idBooth} LIMIT 1
    `);
    if (!booths.length) {
      res.status(404).json({ success: false, error: { message: 'PhotoBooth no encontrado' } });
      return;
    }
    if (n(booths[0].CLD_Status) !== 0) {
      res.status(400).json({
        success: false,
        error: { message: 'El PhotoBooth no está en estado de producción (Status 0)' },
      });
      return;
    }

    const serialnumber = booths[0].serialnumber ?? '';

    // ✅ Verificar que tiene al menos un componente asignado.
    // El documento dice: "Si hi ha algun component que no tenim... demanar
    // a l'Aleix o en Ferran que ens canviïn l'status a través de la bbdd" —
    // es decir, el sistema NO debería dejar avanzar el status si falta algo,
    // y eso solo se fuerza manualmente por BD en casos excepcionales.
    const components = await prisma.$queryRawUnsafe<any[]>(`
      SELECT COUNT(*) as total FROM CLD_components WHERE booth = ${idBooth}
    `);
    if (Number(components[0].total) === 0) {
      res.status(400).json({
        success: false,
        error: {
          message: 'No hay componentes asignados a esta máquina. ' +
                    'Si falta algún componente físico y necesitas forzar el avance, contacta con el equipo técnico.',
        },
      });
      return;
    }

    await prisma.$queryRawUnsafe(`
      UPDATE App_booths
      SET CLD_Status = 1,
          CLD_date_production = NOW(),
          CLD_ControlQuality = "${cq}"
      WHERE idBooth = ${idBooth}
    `);

    // ✅ NUEVO: log histórico — replica exactamente el comportamiento del PHP original.
    // Mensaje idéntico al que describiste: "The Photobooth( SN : XXX ) has changed
    // from production to finished factory product"
    const snEscaped = esc(serialnumber);
    await prisma.$queryRawUnsafe(`
      INSERT INTO CLD_historyBooth (comment, data, idBooth, sn)
      VALUES ("The Photobooth( SN : ${snEscaped} ) has changed from production to finished factory product", NOW(), ${idBooth}, "${snEscaped}")
    `);

    res.json({
      success: true,
      message: 'Producto finalizado correctamente (Factory Finish Product)',
      idBooth,
      controlQuality: cq,
    });
  } catch (err) { next(err); }
}