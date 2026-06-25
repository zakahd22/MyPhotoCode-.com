// src/app/services/templates.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { Observable } from 'rxjs';

export interface Frame {
  id: number;
  title: string;
  img1: string | null;
  img2: string | null;
  img3: string | null;
  img4: string | null;
  ord: number;
  numPacks: number;
}

export interface EventBackground {
  id: number;
  title: string;
  imageUrl: string | null;
  alignX: string;
  alignY: string;
  color: string;
  repeat: string;
  rentalId: number;
}

export interface EventFrame {
  id: number;
  eventId: string;
  frame: string | null;
  collage: string | null;
}

@Injectable({ providedIn: 'root' })
export class TemplatesService {
  private http = inject(HttpClient);
  private api = environment.apiUrl + '/templates';

  private get headers() {
    return new HttpHeaders({
      Authorization: 'Bearer ' + (localStorage.getItem('mpc_token') || '')
    });
  }

  // FRAMES (Catalogo)
  getFrames(): Observable<{ success: boolean; frames: Frame[] }> {
    return this.http.get<{ success: boolean; frames: Frame[] }>(`${this.api}/frames`, { headers: this.headers });
  }

  getFrame(id: number): Observable<{ success: boolean; frame: Frame }> {
    return this.http.get<{ success: boolean; frame: Frame }>(`${this.api}/frames/${id}`, { headers: this.headers });
  }

  createFrame(payload: { title: string; ord?: number; numPacks?: number }): Observable<any> {
    return this.http.post(`${this.api}/frames`, payload, { headers: this.headers });
  }

  updateFrame(id: number, payload: Partial<{ title: string; ord: number; numPacks: number }>): Observable<any> {
    return this.http.put(`${this.api}/frames/${id}`, payload, { headers: this.headers });
  }

  deleteFrame(id: number): Observable<any> {
    return this.http.delete(`${this.api}/frames/${id}`, { headers: this.headers });
  }

  uploadFrameImage(id: number, imgNum: number, file: File): Observable<{ success: boolean; url: string }> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<{ success: boolean; url: string }>(
      `${this.api}/frames/${id}/image/${imgNum}`, formData, { headers: this.headers }
    );
  }

  // EVENT BACKGROUNDS
  getBackgrounds(): Observable<{ success: boolean; backgrounds: EventBackground[] }> {
    return this.http.get<{ success: boolean; backgrounds: EventBackground[] }>(`${this.api}/backgrounds`, { headers: this.headers });
  }

  getBackground(id: number): Observable<{ success: boolean; background: EventBackground }> {
    return this.http.get<{ success: boolean; background: EventBackground }>(`${this.api}/backgrounds/${id}`, { headers: this.headers });
  }

  createBackground(payload: Partial<EventBackground>): Observable<any> {
    return this.http.post(`${this.api}/backgrounds`, payload, { headers: this.headers });
  }

  updateBackground(id: number, payload: Partial<EventBackground>): Observable<any> {
    return this.http.put(`${this.api}/backgrounds/${id}`, payload, { headers: this.headers });
  }

  deleteBackground(id: number): Observable<any> {
    return this.http.delete(`${this.api}/backgrounds/${id}`, { headers: this.headers });
  }

  uploadBackgroundImage(id: number, file: File): Observable<{ success: boolean; url: string }> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<{ success: boolean; url: string }>(
      `${this.api}/backgrounds/${id}/image`, formData, { headers: this.headers }
    );
  }

  // EVENT FRAMES
  getEventFrames(eventId: string): Observable<{ success: boolean; eventFrame: EventFrame | null }> {
    return this.http.get<{ success: boolean; eventFrame: EventFrame | null }>(
      `${this.api}/event-frames/${eventId}`, { headers: this.headers }
    );
  }

  uploadEventFrame(eventId: string, frameFile?: File, collageFile?: File): Observable<any> {
    const formData = new FormData();
    if (frameFile) formData.append('frame', frameFile);
    if (collageFile) formData.append('collage', collageFile);
    return this.http.post(`${this.api}/event-frames/${eventId}`, formData, { headers: this.headers });
  }

  deleteEventFrame(id: number): Observable<any> {
    return this.http.delete(`${this.api}/event-frames/${id}`, { headers: this.headers });
  }
}