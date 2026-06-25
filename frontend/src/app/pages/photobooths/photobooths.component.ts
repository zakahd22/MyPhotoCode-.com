// src/app/pages/photobooths/photobooths.component.ts
import { Component, OnInit, ChangeDetectorRef, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { HttpClient, HttpHeaders } from "@angular/common/http";
import { ActivatedRoute } from "@angular/router";
import { LangService } from "../../services/lang.service";
import { PhotoBoothsResolvedData } from "./photobooths.resolver";
import { environment } from "../../../environments/environment";

interface SortState { column: string; direction: 'asc' | 'desc'; }

interface DongleResult {
  id: number;
  dongle: string;
  reference: string;
  randString: string;
  string: string;
  currentBooth: { idBooth: number; name: string } | null;
}

@Component({
  selector: "app-photobooths",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./photobooths.component.html",
  styleUrls: ["./photobooths.component.scss"],
})
export class PhotoBoothsComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);

  booths:  any[] = [];
  total = 0; page = 1; limit = 50; pages = 1;
  search = ""; status = "all";
  loading = false; errorMsg = "";
  searchTimer: any;

  selected:     any = null;
  detailLoading = false;

  dongleSearch       = '';
  dongleResults:     DongleResult[] = [];
  dongleSearching    = false;
  dongleSearchTimer: any;
  selectedDongle:    DongleResult | null = null;
  assigning          = false;
  assignMsg          = '';
  assignError        = '';
  unassigning        = false;

  stringFilter = '';
  stringFilterTimer: any;

  private api = environment.apiUrl;

  sortState: SortState = { column: '', direction: 'asc' };
  columns = [
    { key: 'idBooth',  label: 'ID',       sortable: true,  type: 'number' as const },
    { key: 'name',     label: 'Name',      sortable: true },
    { key: 'location', label: 'Location',  sortable: true },
    { key: 'owner',    label: 'Owner',     sortable: true },
    { key: 'version',  label: 'Version',   sortable: true },
    { key: 'lastConn', label: 'Last conn', sortable: true,  type: 'date' as const },
    { key: 'status',   label: 'Status',    sortable: true,  type: 'status' as const },
    { key: 'dongle',   label: 'Dongle',    sortable: false },
    { key: 'string',   label: 'String',    sortable: false },
  ];

  constructor(
    private http: HttpClient,
    private route: ActivatedRoute,
    public lang: LangService,
  ) {}

  ngOnInit() {
    const resolved = this.route.snapshot.data['initial'] as PhotoBoothsResolvedData | undefined;
    if (resolved) {
      this.booths = resolved.data ?? [];
      this.total  = resolved.total ?? 0;
      this.pages  = resolved.pages ?? 1;
      if (resolved.error) this.errorMsg = 'Error loading booths';
      this.cdr.markForCheck();
    } else {
      this.fetch();
    }
  }

  get headers() {
    return new HttpHeaders({ Authorization: 'Bearer ' + (localStorage.getItem('mpc_token') || '') });
  }

  fetch() {
    this.loading = true;
    let p = `?page=${this.page}&limit=${this.limit}&search=${encodeURIComponent(this.search)}&status=${this.status}`;
    
    if (this.stringFilter.trim()) {
      p += `&dongle=${encodeURIComponent(this.stringFilter.trim())}`;
    }
    
    this.http.get<any>(this.api + '/photobooths' + p, { headers: this.headers }).subscribe({
      next: res => {
        this.booths  = res.data ?? [];
        this.total   = res.total ?? 0;
        this.pages   = res.pages ?? 1;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.errorMsg = 'Error loading booths';
        this.loading  = false;
        this.cdr.markForCheck();
      }
    });
  }

  onStringFilter() {
    clearTimeout(this.stringFilterTimer);
    this.stringFilterTimer = setTimeout(() => {
      this.page = 1;
      this.fetch();
    }, 400);
  }

  clearStringFilter() {
    this.stringFilter = '';
    this.page = 1;
    this.fetch();
  }

  onDongleSearch() {
    clearTimeout(this.dongleSearchTimer);
    this.dongleResults  = [];
    this.selectedDongle = null;
    this.assignMsg      = '';
    this.assignError    = '';

    const q = this.dongleSearch.trim();
    if (!q) return;

    this.dongleSearchTimer = setTimeout(() => {
      this.dongleSearching = true;
      this.cdr.markForCheck();

      this.http
        .get<any>(`${this.api}/dongles/search?q=${encodeURIComponent(q)}`, { headers: this.headers })
        .subscribe({
          next: res => {
            this.dongleResults  = res.data ?? [];
            this.dongleSearching = false;
            this.cdr.markForCheck();
          },
          error: () => {
            this.dongleSearching = false;
            this.cdr.markForCheck();
          },
        });
    }, 350);
  }

  selectDongle(d: DongleResult) {
    this.selectedDongle = d;
    this.dongleSearch   = d.dongle;
    this.dongleResults  = [];
    this.assignMsg      = '';
    this.assignError    = '';
    this.cdr.markForCheck();
  }

  assignDongle() {
    if (!this.selectedDongle || !this.selected) return;

    this.assigning   = true;
    this.assignMsg   = '';
    this.assignError = '';
    this.cdr.markForCheck();

    this.http
      .post<any>(
        `${this.api}/dongles/${this.selectedDongle.id}/assign`,
        { idBooth: this.selected.idBooth },
        { headers: this.headers }
      )
      .subscribe({
        next: (res) => {
          this.assignMsg      = res.message;
          this.assigning      = false;
          this.selectedDongle = null;
          this.dongleSearch   = '';
          this.cdr.markForCheck();
          this.refreshDetail();
        },
        error: (err) => {
          this.assignError = err.error?.error?.message || 'Error al asignar el dongle';
          this.assigning   = false;
          this.cdr.markForCheck();
        },
      });
  }

  unassignDongle(dongleId: number) {
    if (!confirm('¿Desvincular este dongle de la cabina?')) return;

    this.unassigning = true;
    this.assignMsg   = '';
    this.assignError = '';
    this.cdr.markForCheck();

    this.http
      .delete<any>(`${this.api}/dongles/${dongleId}/unassign`, { headers: this.headers })
      .subscribe({
        next: (res) => {
          this.assignMsg   = res.message;
          this.unassigning = false;
          this.cdr.markForCheck();
          this.refreshDetail();
        },
        error: (err) => {
          this.assignError = err.error?.error?.message || 'Error al desvincular';
          this.unassigning = false;
          this.cdr.markForCheck();
        },
      });
  }

  private refreshDetail() {
    if (!this.selected) return;
    this.http
      .get<any>(`${this.api}/photobooths/${this.selected.idBooth}`, { headers: this.headers })
      .subscribe({
        next: res => { this.selected = res.data; this.cdr.markForCheck(); },
      });
  }

  toggleSort(columnKey: string) {
    this.sortState = this.sortState.column === columnKey
      ? { column: columnKey, direction: this.sortState.direction === 'asc' ? 'desc' : 'asc' }
      : { column: columnKey, direction: 'asc' };
    this.applySort();
    this.cdr.markForCheck();
  }

  applySort() {
    const { column, direction } = this.sortState;
    if (!column) return;
    const colDef = this.columns.find(c => c.key === column);
    this.booths = [...this.booths].sort((a, b) => {
      let valA = this.getSortValue(a, column);
      let valB = this.getSortValue(b, column);
      if (valA == null && valB == null) return 0;
      if (valA == null) return direction === 'asc' ? -1 : 1;
      if (valB == null) return direction === 'asc' ? 1 : -1;
      if (colDef?.type === 'date') {
        return direction === 'asc'
          ? new Date(valA).getTime() - new Date(valB).getTime()
          : new Date(valB).getTime() - new Date(valA).getTime();
      }
      if (colDef?.type === 'number') {
        return direction === 'asc' ? Number(valA) - Number(valB) : Number(valB) - Number(valA);
      }
      const sa = String(valA).toLowerCase(), sb = String(valB).toLowerCase();
      return direction === 'asc' ? sa.localeCompare(sb) : sb.localeCompare(sa);
    });
  }

  getSortValue(item: any, column: string): any {
    if (column === 'owner')  return item.owner?.name || '';
    if (column === 'status') return item.online ? 'Online' : 'Offline';
    if (column === 'dongle') return item.dongle?.code || '';
    if (column === 'string') return item.dongle?.string || '';
    return item[column];
  }

  onSearch()    { clearTimeout(this.searchTimer); this.searchTimer = setTimeout(() => { this.page = 1; this.fetch(); }, 400); }
  setStatus(s: string) { this.status = s; this.page = 1; this.fetch(); }
  prevPage()    { if (this.page > 1)          { this.page--; this.fetch(); } }
  nextPage()    { if (this.page < this.pages) { this.page++; this.fetch(); } }

  openBooth(b: any) {
    this.selected       = null;
    this.detailLoading  = true;
    this.dongleSearch   = '';
    this.dongleResults  = [];
    this.selectedDongle = null;
    this.assignMsg      = '';
    this.assignError    = '';
    this.cdr.markForCheck();

    this.http.get<any>(this.api + '/photobooths/' + b.idBooth, { headers: this.headers }).subscribe({
      next: res => { this.selected = res.data; this.detailLoading = false; this.cdr.markForCheck(); },
      error: ()  => { this.detailLoading = false; this.cdr.markForCheck(); },
    });
  }

  closeDetail() { this.selected = null; this.cdr.markForCheck(); }

  minutesAgo(lastConn: string | null): string {
    if (!lastConn) return 'Never';
    const mins = Math.floor((Date.now() - new Date(lastConn).getTime()) / 60000);
    if (mins < 1)    return 'Just now';
    if (mins < 60)   return mins + ' min ago';
    if (mins < 1440) return Math.floor(mins / 60) + 'h ago';
    return Math.floor(mins / 1440) + 'd ago';
  }

  eventLabel(typeInfo: number): string {
    const map: Record<number, string> = { 10: 'Play', 40: 'Error', 50: 'Start', 60: 'Stop' };
    return map[typeInfo] ?? String(typeInfo);
  }
}