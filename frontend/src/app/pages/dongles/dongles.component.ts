// src/app/pages/dongles/dongles.component.ts
import { Component, OnInit, OnDestroy, ChangeDetectorRef, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { HttpClient, HttpHeaders } from "@angular/common/http";
import { ActivatedRoute } from "@angular/router";
import { Subscription } from "rxjs";
import { LangService } from "../../services/lang.service";

// === INTERFACES ===
interface SortState {
  column: string;
  direction: 'asc' | 'desc';
}

@Component({
  selector: "app-dongles",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./dongles.component.html",
  styleUrls: ["./dongles.component.scss"],
})
export class DonglesComponent implements OnInit, OnDestroy {
  private cdr = inject(ChangeDetectorRef);

  dongles: any[] = [];
  total = 0; page = 1; limit = 50; pages = 1;
  search = ""; loading = false; errorMsg = "";
  searchTimer: any;
  selected: any = null;
  detailLoading = false;
  private sub = new Subscription();
  private api = "http://localhost:3000/api/v2";

  // === ORDENACIÓN ===
  sortState: SortState = { column: '', direction: 'asc' };

  columns: { key: string; label: string; sortable: boolean; type?: 'text' | 'date' | 'number' | 'status' }[] = [
    { key: 'id', label: 'ID', sortable: true, type: 'number' },
    { key: 'dongle', label: 'Dongle', sortable: true },
    { key: 'reference', label: 'Reference', sortable: true },
    { key: 'randString', label: 'String', sortable: true },
    { key: 'booth', label: 'Booth', sortable: true },
    { key: 'status', label: 'Status', sortable: true, type: 'status' },
    { key: 'assignedSince', label: 'Assigned since', sortable: true, type: 'date' },
  ];

  constructor(
    private http: HttpClient,
    private route: ActivatedRoute,
    public lang: LangService
  ) {}

  ngOnInit() {
    const resolved = this.route.snapshot.data['initial'];
    if (resolved && !resolved.error && resolved.data?.length) {
      this.dongles = resolved.data;
      this.total   = resolved.total;
      this.pages   = resolved.pages;
      this.cdr.markForCheck();
    } else {
      this.fetch();
    }
  }

  // Añadir al inicio de la clase
boothSearch = '';
boothSearchTimer: any;

// Añadir el método
onBoothSearch() {
  clearTimeout(this.boothSearchTimer);
  this.boothSearchTimer = setTimeout(() => {
    this.page = 1;
    this.fetchByBooth();
  }, 400);
}

fetchByBooth() {
  if (!this.boothSearch.trim()) {
    this.fetch(); // Volver a búsqueda normal
    return;
  }

  this.loading = true;
  this.errorMsg = '';
  
  // Buscar dongles asignados a esta booth
  this.http.get<any>(`${this.api}/dongles?booth=${encodeURIComponent(this.boothSearch)}`, { headers: this.headers }).subscribe({
    next: res => {
      this.dongles = res.data ?? [];
      this.total = res.total ?? 0;
      this.pages = res.pages ?? 1;
      this.loading = false;
      this.cdr.markForCheck();
    },
    error: err => {
      this.errorMsg = 'Error loading dongles (' + (err.status || 'network') + ')';
      this.loading = false;
      this.cdr.markForCheck();
    }
  });
}


  ngOnDestroy() { this.sub.unsubscribe(); }

  get headers() {
    return new HttpHeaders({
      Authorization: "Bearer " + (localStorage.getItem("mpc_token") || "")
    });
  }

  fetch() {
    this.loading = true;
    this.errorMsg = "";
    const p = `?page=${this.page}&limit=${this.limit}&search=${encodeURIComponent(this.search)}`;
    this.http.get<any>(this.api + "/dongles" + p, { headers: this.headers }).subscribe({
      next: res => {
        this.dongles = res.data  ?? [];
        this.total   = res.total ?? 0;
        this.pages   = res.pages ?? 1;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.errorMsg = "Error loading dongles (" + (err.status || "network") + ")";
        this.loading  = false;
        this.cdr.markForCheck();
      }
    });
  }

  // ========== ORDENACIÓN ==========

  toggleSort(columnKey: string) {
    if (this.sortState.column === columnKey) {
      this.sortState.direction = this.sortState.direction === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortState = { column: columnKey, direction: 'asc' };
    }
    this.applySort();
    this.cdr.markForCheck();
  }

  applySort() {
    const { column, direction } = this.sortState;
    if (!column) return;

    const colDef = this.columns.find(c => c.key === column);

    this.dongles = [...this.dongles].sort((a, b) => {
      let valA = this.getSortValue(a, column);
      let valB = this.getSortValue(b, column);

      if (valA == null && valB == null) return 0;
      if (valA == null) return direction === 'asc' ? -1 : 1;
      if (valB == null) return direction === 'asc' ? 1 : -1;

      // Fecha
      if (colDef?.type === 'date') {
        const dateA = new Date(valA).getTime();
        const dateB = new Date(valB).getTime();
        return direction === 'asc' ? dateA - dateB : dateB - dateA;
      }

      // Número
      if (colDef?.type === 'number') {
        const numA = Number(valA) || 0;
        const numB = Number(valB) || 0;
        return direction === 'asc' ? numA - numB : numB - numA;
      }

      // String
      const strA = String(valA).toLowerCase();
      const strB = String(valB).toLowerCase();
      if (strA < strB) return direction === 'asc' ? -1 : 1;
      if (strA > strB) return direction === 'asc' ? 1 : -1;
      return 0;
    });
  }

  getSortValue(item: any, column: string): any {
    switch (column) {
      case 'booth': return item.booth?.name || '';
      case 'status': return item.booth?.online ? 'Online' : (item.booth ? 'Offline' : '');
      default: return item[column];
    }
  }

  // ========== BÚSQUEDA / PAGINACIÓN ==========

  onSearch() {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => { this.page = 1; this.fetch(); }, 400);
  }

  prevPage() { if (this.page > 1)          { this.page--; this.fetch(); } }
  nextPage() { if (this.page < this.pages) { this.page++; this.fetch(); } }

  openDongle(d: any) {
    this.selected      = null;
    this.detailLoading = true;
    this.cdr.markForCheck();

    this.http.get<any>(this.api + "/dongles/" + d.id, { headers: this.headers }).subscribe({
      next: res => {
        this.selected      = res.data;
        this.detailLoading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.errorMsg      = "Error loading dongle (" + (err.status || "network") + ")";
        this.detailLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  closeDetail() {
    this.selected = null;
    this.cdr.markForCheck();
  }

  minutesAgo(lastConn: string | null): string {
    if (!lastConn) return "Never";
    const mins = Math.floor((Date.now() - new Date(lastConn).getTime()) / 60000);
    if (mins < 1)    return "Just now";
    if (mins < 60)   return mins + "min ago";
    if (mins < 1440) return Math.floor(mins / 60) + "h ago";
    return Math.floor(mins / 1440) + "d ago";
  }
}