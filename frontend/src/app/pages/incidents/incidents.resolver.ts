import { environment } from '../../../environments/environment';
import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, of } from 'rxjs';
const apiBase = environment.apiUrl;

export const incidentsResolver: ResolveFn<any> = () => {
  const http    = inject(HttpClient);
  const token   = localStorage.getItem('mpc_token') || '';
  const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

  return http.get<any>(`${apiBase}/incidents?page=1&limit=50`, { headers }).pipe(
    catchError(() => of({ data: [], total: 0, pages: 1, error: true }))
  );
};
