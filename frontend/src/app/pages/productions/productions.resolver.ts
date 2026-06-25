// src/app/pages/productions/productions.resolver.ts
import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, of } from 'rxjs';
import { environment } from '../../../environments/environment';

export const productionsResolver: ResolveFn<any> = () => {
  const http    = inject(HttpClient);
  const token   = localStorage.getItem('mpc_token') || '';
  const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

  return http
    .get<any>(`${environment.apiUrl}/productions?page=1&limit=20`, { headers })
    .pipe(catchError(() => of({ data: [], total: 0, pages: 1, error: true })));
};