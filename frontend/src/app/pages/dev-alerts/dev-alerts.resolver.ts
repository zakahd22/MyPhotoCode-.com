// src/app/pages/dev-alerts/dev-alerts.resolver.ts
import { environment } from '../../../environments/environment';
import { inject } from '@angular/core';
import { ResolveFn } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { catchError, of } from 'rxjs';

const apiBase = environment.apiUrl;

export const devAlertsResolver: ResolveFn<any> = () => {
  const http    = inject(HttpClient);
  const token   = localStorage.getItem('mpc_token') || '';
  const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

  return http.get<any>(`${apiBase}/dev-alerts`, { headers }).pipe(
    catchError(() => of({ summary: null, activeAlerts: [], recentErrors: [], error: true }))
  );
};