// src/app/services/manuals.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Observable } from 'rxjs';

export interface Manual {
  id: number;
  name: string | null;
  version: string | null;
  items: ManualItem[];
  booths: ManualBooth[];
  boothCount: number;
  itemCount: number;
}

export interface ManualItem {
  id: number;
  type: 'pdf' | 'video' | 'youtube';
  data: string;
  desc: string | null;
  url: string;
}

export interface ManualBooth {
  id: number;
  dongle: string;
  reference: string;
}

export interface CreateManualPayload {
  name: string;
  version?: string;
  boothIds?: number[];
}

@Injectable({ providedIn: 'root' })
export class ManualsService {
  private http = inject(HttpClient);
  private api = environment.apiUrl + '/manuals';

  private get headers() {
    return new HttpHeaders({
      Authorization: 'Bearer ' + (localStorage.getItem('mpc_token') || '')
    });
  }

  // ── CRUD Manuals ──────────────────────────────────────────────────────
  getAll(): Observable<{ success: boolean; manuals: Manual[] }> {
    return this.http.get<{ success: boolean; manuals: Manual[] }>(this.api, { headers: this.headers });
  }

  getById(id: number): Observable<{ success: boolean; manual: Manual }> {
    return this.http.get<{ success: boolean; manual: Manual }>(`${this.api}/${id}`, { headers: this.headers });
  }

  create(payload: CreateManualPayload): Observable<{ success: boolean; manual: any }> {
    return this.http.post<{ success: boolean; manual: any }>(this.api, payload, { headers: this.headers });
  }

  update(id: number, payload: Partial<CreateManualPayload>): Observable<{ success: boolean; manual: any }> {
    return this.http.put<{ success: boolean; manual: any }>(`${this.api}/${id}`, payload, { headers: this.headers });
  }

  delete(id: number): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(`${this.api}/${id}`, { headers: this.headers });
  }

  // ── Items (archivos) ──────────────────────────────────────────────────
  uploadItem(manualId: number, file: File, type: 'pdf' | 'video', desc?: string): Observable<{ success: boolean; item: ManualItem }> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', type);
    if (desc) formData.append('desc', desc);
    return this.http.post<{ success: boolean; item: ManualItem }>(
      `${this.api}/${manualId}/items`, formData, { headers: this.headers }
    );
  }

  deleteItem(itemId: number): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(`${this.api}/items/${itemId}`, { headers: this.headers });
  }

  // ── Booths asignados ───────────────────────────────────────────────────
  getBooths(manualId: number): Observable<{ success: boolean; booths: ManualBooth[] }> {
    return this.http.get<{ success: boolean; booths: ManualBooth[] }>(`${this.api}/${manualId}/booths`, { headers: this.headers });
  }

  assignBooths(manualId: number, boothIds: number[]): Observable<{ success: boolean; message: string }> {
    return this.http.post<{ success: boolean; message: string }>(`${this.api}/${manualId}/booths`, { boothIds }, { headers: this.headers });
  }

  removeBooth(manualId: number, boothId: number): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(`${this.api}/${manualId}/booths/${boothId}`, { headers: this.headers });
  }
}