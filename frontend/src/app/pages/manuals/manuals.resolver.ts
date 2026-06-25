// src/app/pages/manuals/manuals.resolver.ts
import { ResolveFn } from '@angular/router';
import { inject } from '@angular/core';
import { ManualsService } from '../../services/manuals.service';

export const manualsResolver: ResolveFn<any> = () => {
  return inject(ManualsService).getAll();
};