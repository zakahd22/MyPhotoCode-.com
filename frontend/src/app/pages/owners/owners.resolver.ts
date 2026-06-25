import { environment } from '../../../environments/environment';
// src/app/pages/owners/owners.resolver.ts
import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, of } from 'rxjs';
const apiBase = environment.apiUrl;

export interface OwnersResolvedData {
  data: any[];
  total: number;
  pages: number;
  error: boolean;
}

export const ownersResolver: ResolveFn<OwnersResolvedData> = () => {
  const http = inject(HttpClient);

  const token = localStorage.getItem('mpc_token') || '';
  const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

  const params = `?page=1&limit=20&search=`;

  return http.get<any>(`${apiBase}/owners${params}`, { headers }).pipe(
    catchError(() =>
      of({ data: [], total: 0, pages: 1, error: true })
    )
  );
};
