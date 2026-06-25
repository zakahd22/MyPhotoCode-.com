// src/app/pages/photos/photos.component.ts
import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-photos',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './photos.component.html',
  styleUrls: ['./photos.component.scss'],
})
export class PhotosComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);

  // ── Views ──────────────────────────────────────────────────────────────
  view: 'stats' | 'list' | 'search' | 'detail' = 'stats';

  // ── Stats ──────────────────────────────────────────────────────────────
  stats:        any    = null;
  statsLoading  = false;

  // ── List ───────────────────────────────────────────────────────────────
  photos:       any[]  = [];
  total         = 0;
  page          = 1;
  limit         = 50;
  pages         = 1;
  listLoading   = false;
  listError     = '';

  // Filters
  filterCode    = '';
  filterDateFrom= '';
  filterDateTo  = '';
  filterDeleted = false;
  searchTimer:  any;

  // ── Search by PhotoCode ────────────────────────────────────────────────
  searchCode    = '';
  searchResults: any[] = [];
  searchLoading = false;
  searchDone    = false;

  // ── Detail ─────────────────────────────────────────────────────────────
  selected:     any    = null;
  detailLoading = false;

  // ── Delete confirm ─────────────────────────────────────────────────────
  showDeleteConfirm = false;
  deleteLoading     = false;
  deleteMsg         = '';

  private api = environment.apiUrl;

  constructor(private http: HttpClient, private route: ActivatedRoute) {}

  ngOnInit() {
    this.loadStats();
  }

  get headers() {
    return new HttpHeaders({ Authorization: 'Bearer ' + (localStorage.getItem('mpc_token') || '') });
  }

  // ── STATS ──────────────────────────────────────────────────────────────
  loadStats() {
    this.statsLoading = true;
    this.http.get<any>(`${this.api}/photos/stats`, { headers: this.headers }).subscribe({
      next: res => {
        this.stats = res.data;
        this.statsLoading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.statsLoading = false; this.cdr.markForCheck(); }
    });
  }

  // ── LIST ───────────────────────────────────────────────────────────────
  fetchPhotos() {
    this.listLoading = true;
    this.listError   = '';
    const params = new URLSearchParams({
      page:     String(this.page),
      limit:    String(this.limit),
      search:   this.filterCode,
      dateFrom: this.filterDateFrom,
      dateTo:   this.filterDateTo,
      deleted:  this.filterDeleted ? 'true' : 'false',
    });
    this.http.get<any>(`${this.api}/photos?${params}`, { headers: this.headers }).subscribe({
      next: res => {
        this.photos      = res.data ?? [];
        this.total       = res.total ?? 0;
        this.pages       = res.pages ?? 1;
        this.listLoading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.listError = 'Error loading photos'; this.listLoading = false; this.cdr.markForCheck(); }
    });
  }

  goToList() {
    this.view = 'list';
    this.page = 1;
    this.fetchPhotos();
  }

  applyFilters() {
    this.page = 1;
    this.fetchPhotos();
  }

  onFilterInput() {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.applyFilters(), 400);
  }

  prevPage() { if (this.page > 1) { this.page--; this.fetchPhotos(); } }
  nextPage() { if (this.page < this.pages) { this.page++; this.fetchPhotos(); } }

  // ── SEARCH BY CODE ─────────────────────────────────────────────────────
  goToSearch() {
    this.view = 'search';
    this.searchCode    = '';
    this.searchResults = [];
    this.searchDone    = false;
    this.cdr.markForCheck();
  }

  doSearch() {
    if (!this.searchCode.trim()) return;
    this.searchLoading = true;
    this.searchDone    = false;
    this.searchResults = [];
    this.http.get<any>(`${this.api}/photos/search?code=${encodeURIComponent(this.searchCode.trim())}`, { headers: this.headers }).subscribe({
      next: res => {
        this.searchResults = res.results ?? [];
        this.searchLoading = false;
        this.searchDone    = true;
        this.cdr.markForCheck();
      },
      error: () => { this.searchLoading = false; this.searchDone = true; this.cdr.markForCheck(); }
    });
  }

  // ── DETAIL ─────────────────────────────────────────────────────────────
  openPhoto(photo: any) {
    this.selected      = null;
    this.detailLoading = true;
    this.showDeleteConfirm = false;
    this.deleteMsg     = '';
    this.view          = 'detail';
    this.cdr.markForCheck();

    this.http.get<any>(`${this.api}/photos/${photo.id}`, { headers: this.headers }).subscribe({
      next: res => {
        this.selected      = res.data;
        this.detailLoading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.detailLoading = false; this.cdr.markForCheck(); }
    });
  }

  closeDetail() {
    this.view = this.searchResults.length ? 'search' : 'list';
    this.cdr.markForCheck();
  }

  // ── DELETE (GDPR soft delete) ──────────────────────────────────────────
  confirmDelete() {
    this.showDeleteConfirm = true;
    this.cdr.markForCheck();
  }

  cancelDelete() {
    this.showDeleteConfirm = false;
    this.cdr.markForCheck();
  }

  executeDelete() {
    this.deleteLoading = true;
    this.http.delete<any>(`${this.api}/photos/${this.selected.id}`, { headers: this.headers }).subscribe({
      next: () => {
        this.selected.deleted  = true;
        this.deleteLoading     = false;
        this.showDeleteConfirm = false;
        this.deleteMsg         = '✅ Photo marked as deleted (GDPR)';
        this.cdr.markForCheck();
        setTimeout(() => { this.deleteMsg = ''; this.cdr.markForCheck(); }, 3000);
      },
      error: () => { this.deleteLoading = false; this.cdr.markForCheck(); }
    });
  }

  restorePhoto() {
    this.http.patch<any>(`${this.api}/photos/${this.selected.id}/restore`, {}, { headers: this.headers }).subscribe({
      next: () => {
        this.selected.deleted = false;
        this.deleteMsg = '✅ Photo restored';
        this.cdr.markForCheck();
        setTimeout(() => { this.deleteMsg = ''; this.cdr.markForCheck(); }, 3000);
      }
    });
  }

  // ── HELPERS ────────────────────────────────────────────────────────────
  formatDate(d: string | null): string {
    if (!d) return '—';
    return new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  shareMethodIcon(method: string): string {
    const map: Record<string, string> = { SMS: '📱', WhatsApp: '💬', Email: '✉️', Facebook: '📘' };
    return map[method] ?? '📤';
  }

  get maxMonthCount(): number {
    return Math.max(...(this.stats?.byMonth?.map((m: any) => m.count) ?? [1]));
  }

  barPct(count: number): number {
    return Math.round((count / this.maxMonthCount) * 100);
  }
}