import { environment } from '../../../environments/environment';
// src/app/pages/dongles/dongles.resolver.ts
import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, of } from 'rxjs';
const apiBase = environment.apiUrl;

export interface DonglesResolvedData {
  data: any[];
  total: number;
  pages: number;
  error: boolean;
}

export const donglesResolver: ResolveFn<DonglesResolvedData> = () => {
  const http    = inject(HttpClient);
  const token   = localStorage.getItem('mpc_token') || '';
  const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

  return http.get<any>(`${apiBase}/dongles?page=1&limit=50&search=`, { headers }).pipe(
    catchError(() => of({ data: [], total: 0, pages: 1, error: true }))
  );
};
