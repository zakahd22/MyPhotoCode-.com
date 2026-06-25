// src/app/pages/templates/templates.resolver.ts
import { ResolveFn } from '@angular/router';
import { inject } from '@angular/core';
import { TemplatesService } from '../../services/templates.service';

export const templatesResolver: ResolveFn<any> = () => {
  return inject(TemplatesService).getFrames();
};