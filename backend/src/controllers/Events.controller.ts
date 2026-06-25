// Events.controller.ts — FILTRO MULTITENANT COMPLETO POR ROL
import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

(BigInt.prototype as any).toJSON = function () { return Number(this); };

const prisma = new PrismaClient();

function getUser(req: Request) {
  return (req as any).user;
}

// ✅ Verificar si un distributor puede ver un evento (a través de sus owners)
async function canDistributorSeeEvent(distributorId: number, eventRentalId: bigint): Promise<boolean> {
  const owner = await prisma.rentals.findUnique({
    where: { id: eventRentalId },
    select: { CLD_DistributorId: true },
  });
  return owner?.CLD_DistributorId === distributorId;
}

// ✅ Verificar acceso a un evento específico
async function canAccessEvent(req: Request, eventId: number): Promise<boolean> {
  const user = getUser(req);
  const role = user?.role?.toLowerCase();

  const event = await prisma.events.findUnique({
    where: { id: BigInt(eventId) },
    select: { rental_id: true },
  });

  if (!event) return false;

  switch (role) {
    case 'super':
    case 'consultant':
      return true;

    case 'owner':
      return Number(event.rental_id) === user.id;

    case 'distributor':
      return await canDistributorSeeEvent(user.id, event.rental_id);

    case 'manufacturer':
      // Manufacturer no tiene acceso a events según tu matriz
      return false;

    case 'customer':
      // Customer accede con PIN, no por este endpoint
      return false;

    default:
      return false;
  }
}

// ─── LIST events with pagination + search + filters ──────────────────────────
export const getEvents = async (req: Request, res: Response) => {
  try {
    const user = getUser(req);
    const role = user?.role?.toLowerCase();
    const page      = parseInt(req.query.page   as string) || 1;
    const limit     = parseInt(req.query.limit  as string) || 25;
    const search    = (req.query.search  as string) || '';
    const available = req.query.available;
    const skip      = (page - 1) * limit;

    const where: any = {};

    // ✅ FILTRO MULTITENANT POR ROL
    switch (role) {
      case 'owner':
        // Owner: SOLO sus eventos
        where.rental_id = BigInt(user.id);
        break;

      case 'distributor': {
        // Distributor: eventos de sus owners
        const hisOwners = await prisma.rentals.findMany({
          where: { CLD_DistributorId: user.id },
          select: { id: true },
        });
        const ownerIds = hisOwners.map(o => o.id);
        if (ownerIds.length === 0) {
          // No tiene owners, devolver vacío
          res.json({ data: [], total: 0, page, limit, pages: 0 });
          return;
        }
        where.rental_id = { in: ownerIds };
        break;
      }

      case 'manufacturer':
      case 'customer':
        // Sin acceso
        res.json({ data: [], total: 0, page, limit, pages: 0 });
        return;

      case 'super':
      case 'consultant':
      default:
        // Acceso total
        break;
    }

    if (search) {
      where.OR = [
        { title:           { contains: search } },
        { CLD_invitedName: { contains: search } },
        { hashtag:         { contains: search } },
      ];
    }

    if (available !== undefined) {
      where.available = BigInt(available as string);
    }

    const [events, total] = await Promise.all([
      prisma.events.findMany({
        where,
        skip,
        take: limit,
        orderBy: { id: 'desc' },
        select: {
          id:                 true,
          rental_id:          true,
          title:              true,
          start_date:         true,
          available:          true,
          private:            true,
          CLD_invitedName:    true,
          CLD_invitedEmail:   true,
          CLD_date_lastPhoto: true,
          trashed:            true,
          autocreated:        true,
        },
      }),
      prisma.events.count({ where }),
    ]);

    // Attach owner name + booth count per event
    const rentalIds = [...new Set(events.map(e => Number(e.rental_id)))];

    const [owners, boothLinks] = await Promise.all([
      prisma.rentals.findMany({
        where: { id: { in: rentalIds.map(id => BigInt(id)) } },
        select: { id: true, name: true, username: true },
      }),
      prisma.cld_event_booths.findMany({
        where: { idEvent: { in: events.map(e => Number(e.id)) } },
        select: { idEvent: true, idBooth: true },
      }),
    ]);

    const ownerMap = Object.fromEntries(owners.map(o => [Number(o.id), o]));
    const boothCountMap: Record<number, number> = {};
    boothLinks.forEach(b => {
      boothCountMap[b.idEvent] = (boothCountMap[b.idEvent] || 0) + 1;
    });

    const result = events.map(e => ({
      ...e,
      id:        Number(e.id),
      rental_id: Number(e.rental_id),
      available: Number(e.available),
      private:   Number(e.private),
      owner:     ownerMap[Number(e.rental_id)] || null,
      boothCount: boothCountMap[Number(e.id)] || 0,
    }));

    res.json({ data: result, total, page, limit, pages: Math.ceil(total / limit) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching events' });
  }
};

// ─── EVENT DETAIL ─────────────────────────────────────────────────────────────
export const getEventById = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);

    // ✅ Verificar acceso
    const hasAccess = await canAccessEvent(req, id);
    if (!hasAccess) {
      return res.status(403).json({ error: 'No access to this event' });
    }

    const event = await prisma.events.findUnique({ where: { id: BigInt(id) } });
    if (!event) return res.status(404).json({ error: 'Event not found' });

    const [owner, boothLinks, frames, background, photoStats] = await Promise.all([
      prisma.rentals.findUnique({
        where: { id: event.rental_id },
        select: { id: true, name: true, username: true, App_email: true },
      }),
      prisma.cld_event_booths.findMany({
        where: { idEvent: id },
        select: { idBooth: true },
      }),
      prisma.event_frame.findMany({
        where: { id_event: String(id) },
        select: { id: true, frame: true, collage: true },
      }),
      event.background_id
        ? prisma.event_backgrounds.findUnique({
            where: { id: event.background_id },
          }).catch(() => null)
        : null,
      prisma.cld_event_booths.findMany({
        where: { idEvent: id },
        select: { idBooth: true },
      }),
    ]);

    const boothIds = boothLinks.map(b => b.idBooth);
    const booths = boothIds.length > 0
      ? await prisma.app_booths.findMany({
          where: { idBooth: { in: boothIds } },
          select: { idBooth: true, name: true, location: true, serialnumber: true, lastConn: true },
        })
      : [];

    let photoCount = 0;
    if (boothIds.length > 0) {
      photoCount = await prisma.app_info.count({
        where: {
          idBooth:  { in: boothIds },
          typeInfo: 10,
        },
      });
    }

    res.json({
      event:      { ...event, id: Number(event.id), rental_id: Number(event.rental_id), available: Number(event.available) },
      owner:      owner ? { ...owner, id: Number(owner.id) } : null,
      booths,
      frames,
      background: background ? { ...background, id: Number(background.id) } : null,
      stats: {
        photoCount,
        boothCount: boothIds.length,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching event' });
  }
};

// ─── TOGGLE AVAILABILITY ─────────────────────────────────────────────────────
export const toggleAvailable = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);

    // ✅ Verificar acceso
    const hasAccess = await canAccessEvent(req, id);
    if (!hasAccess) {
      return res.status(403).json({ error: 'No access to this event' });
    }

    const event = await prisma.events.findUnique({
      where:  { id: BigInt(id) },
      select: { available: true },
    });
    if (!event) return res.status(404).json({ error: 'Event not found' });

    const newAvailable = Number(event.available) === 1 ? BigInt(0) : BigInt(1);

    await prisma.events.update({
      where: { id: BigInt(id) },
      data:  { available: newAvailable },
    });

    res.json({ success: true, available: Number(newAvailable) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error toggling event availability' });
  }
};

// ─── TRASH EVENT ──────────────────────────────────────────────────────────────
export const trashEvent = async (req: Request, res: Response) => {
  try {
    const user = getUser(req);
    const id = parseInt(req.params.id);

    const event = await prisma.events.findUnique({
      where:  { id: BigInt(id) },
      select: { rental_id: true },
    });
    if (!event) return res.status(404).json({ error: 'Event not found' });

    // ✅ Solo Owner de su evento o Super pueden trash
    const role = user?.role?.toLowerCase();
    if (role === 'owner' && Number(event.rental_id) !== user.id) {
      return res.status(403).json({ error: 'No access to this event' });
    }
    if (role !== 'super' && role !== 'owner') {
      return res.status(403).json({ error: 'No permission to trash events' });
    }

    await prisma.events.update({
      where: { id: BigInt(id) },
      data:  { trashed: 1, available: BigInt(0) },
    });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error trashing event' });
  }
};

// ─── EVENT PERFORMANCE STATS ──────────────────────────────────────────────────
export const getEventStats = async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);

    // ✅ Verificar acceso
    const hasAccess = await canAccessEvent(req, id);
    if (!hasAccess) {
      return res.status(403).json({ error: 'No access to this event' });
    }

    const boothLinks = await prisma.cld_event_booths.findMany({
      where:  { idEvent: id },
      select: { idBooth: true },
    });

    const boothIds = boothLinks.map(b => b.idBooth);

    if (boothIds.length === 0) {
      return res.json({ photos: 0, shares: 0, errors: 0, byDay: [] });
    }

    const [photos, shares, errors, byDayRaw] = await Promise.all([
      prisma.app_info.count({ where: { idBooth: { in: boothIds }, typeInfo: 10 } }),
      prisma.app_info.count({ where: { idBooth: { in: boothIds }, typeInfo: 60 } }),
      prisma.app_info.count({ where: { idBooth: { in: boothIds }, typeInfo: 40 } }),
      prisma.app_info.findMany({
        where:   { idBooth: { in: boothIds }, typeInfo: 10 },
        select:  { when: true },
        orderBy: { when: 'asc' },
      }),
    ]);

    const byDay: Record<string, number> = {};
    byDayRaw.forEach(r => {
      const key = r.when.toISOString().slice(0, 10);
      byDay[key] = (byDay[key] || 0) + 1;
    });

    res.json({
      photos,
      shares,
      errors,
      byDay: Object.entries(byDay).map(([date, count]) => ({ date, count })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching event stats' });
  }
};