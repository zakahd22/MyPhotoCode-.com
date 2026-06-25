// src/app/pages/photobooths/photobooths.resolver.ts
import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, of } from 'rxjs';

export interface PhotoBoothsResolvedData {
  data: any[];
  total: number;
  pages: number;
  error: boolean;
}

export const photoboothsResolver: ResolveFn<PhotoBoothsResolvedData> = () => {
  const http = inject(HttpClient);
  const api = 'http://localhost:3000/api/v2';

  const token = localStorage.getItem('mpc_token') || '';
  const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

  const params = `?page=1&limit=50&search=&status=all`;

  return http.get<any>(`${api}/photobooths${params}`, { headers }).pipe(
    catchError(() =>
      of({ data: [], total: 0, pages: 1, error: true })
    )
  );
};
