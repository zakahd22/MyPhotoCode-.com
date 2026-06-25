// src/controllers/booth.controller.ts
import { Request, Response, NextFunction } from "express";
import * as boothService from "../services/booth.service";

function parseNum(v: any): number | undefined {
  const n = Number(v);
  return isNaN(n) ? undefined : n;
}

export async function start(req: Request, res: Response, next: NextFunction) {
  try {
    const q = { ...req.query, ...req.body } as any;
    if (!q.dongle || !q.idmaq) { res.status(400).send("Error - code 04"); return; }
    const result = await boothService.boothStart({
      dongle: q.dongle, idmaq: q.idmaq, t: q.t, vr: q.vr,
      nwlt: q.nwlt, c: q.c, str1: q.str1, str2: q.str2, ccsn: q.ccsn,
      i2: parseNum(q.i2), i3: parseNum(q.i3), i4: parseNum(q.i4),
      pb: parseNum(q.pb),
    });
    res.send(result);
  } catch (err: any) {
    if (err.message?.startsWith("Error")) { res.status(400).send(err.message); return; }
    next(err);
  }
}

export async function play(req: Request, res: Response, next: NextFunction) {
  try {
    const q = { ...req.query, ...req.body } as any;
    if (!q.dongle || !q.idmaq) { res.status(400).send("Error - code 04"); return; }
    const result = await boothService.boothPlay({
      dongle: q.dongle, idmaq: q.idmaq, t: q.t,
      m: parseNum(q.m), m2: parseNum(q.m2), c: q.c, s: parseNum(q.s),
      i1: parseNum(q.i1), i2: parseNum(q.i2), i3: parseNum(q.i3),
      i4: parseNum(q.i4), i5: parseNum(q.i5), i6: parseNum(q.i6),
      str1: q.str1, str2: q.str2,
      in1: parseNum(q.in1), in2: parseNum(q.in2), in3: parseNum(q.in3),
      in4: parseNum(q.in4), in5: parseNum(q.in5), in6: parseNum(q.in6),
      in7: parseNum(q.in7), in8: parseNum(q.in8),
      pb: parseNum(q.pb),
    });
    res.send(result);
  } catch (err: any) {
    if (err.message?.startsWith("Error")) { res.status(400).send(err.message); return; }
    next(err);
  }
}

export async function alive(req: Request, res: Response, next: NextFunction) {
  try {
    const q = { ...req.query, ...req.body } as any;
    if (!q.dongle || !q.idmaq) { res.status(400).send("Error - code 04"); return; }
    const result = await boothService.boothAlive({ dongle: q.dongle, idmaq: q.idmaq, t: q.t });
    res.send(result);
  } catch (err: any) {
    if (err.message?.startsWith("Error")) { res.status(400).send(err.message); return; }
    next(err);
  }
}

export async function error(req: Request, res: Response, next: NextFunction) {
  try {
    const q = { ...req.query, ...req.body } as any;
    if (!q.dongle || !q.idmaq) { res.status(400).send("Error - code 04"); return; }
    if (!q.i1) { res.status(400).send("Error - type not found - code 01.1"); return; }
    
    const parsedI1 = parseNum(q.i1);
    const result = await boothService.boothError({
      dongle: q.dongle, 
      idmaq: q.idmaq, 
      t: q.t,
      i1: parsedI1 !== undefined ? parsedI1 : 0,
      pb: parseNum(q.pb),
    });
    res.send(result);
  } catch (err: any) {
    if (err.message?.startsWith("Error")) { res.status(400).send(err.message); return; }
    next(err);
  }
}

export async function share(req: Request, res: Response, next: NextFunction) {
  try {
    const q = { ...req.query, ...req.body } as any;
    if (!q.dongle || !q.idmaq) { res.status(400).send("Error - code 04"); return; }
    if (!q.code || !q.mtd || !q.dt) { res.status(400).send("Error - missing params"); return; }
    
    const parsedMtd = parseNum(q.mtd);
    const result = await boothService.boothShare({
      dongle: q.dongle, 
      idmaq: q.idmaq, 
      idb: parseNum(q.idb),
      pb: q.pb, 
      code: q.code, 
      mtd: parsedMtd !== undefined ? parsedMtd : 0,
      dt: q.dt,
    });
    res.send(result);
  } catch (err: any) {
    if (err.message?.startsWith("Error")) { res.status(400).send(err.message); return; }
    next(err);
  }
}