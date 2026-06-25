// src/app/pages/manuals/manuals.component.ts
import { Component, OnInit, ChangeDetectorRef, inject, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { ManualsService, Manual, ManualItem, ManualBooth } from '../../services/manuals.service';

@Component({
  selector: 'app-manuals',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './manuals.component.html',
  styleUrls: ['./manuals.component.scss'],
})
export class ManualsComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);
  private api = environment.apiUrl;
  private manualsService = inject(ManualsService);

  // ── Views ──────────────────────────────────────────────────────────────
  view: 'list' | 'form' | 'detail' = 'list';

  // ── List ─────────────────────────────────────────────────────────────────
  manuals: Manual[] = [];
  loading = false;
  errorMsg = '';

  // ── Form (Create / Edit) ────────────────────────────────────────────────
  editingManual: Manual | null = null;
  formName = '';
  formVersion = '';
  formBoothIds: number[] = [];

  // ── Detail ──────────────────────────────────────────────────────────────
  selectedManual: Manual | null = null;
  detailLoading = false;

  // ── Upload ───────────────────────────────────────────────────────────────
  @ViewChild('fileInput') fileInput!: ElementRef<HTMLInputElement>;
  uploadFile: File | null = null;
  uploadType: 'pdf' | 'video' = 'pdf';
  uploadDesc = '';
  uploadManualId: number | null = null;
  uploading = false;
  dragOver = false;

  // ── Booths available ──────────────────────────────────────────────────
  allBooths: any[] = [];
  boothsLoading = false;

  // ── Delete confirmation ───────────────────────────────────────────────
  deleteConfirmId: number | null = null;

  constructor(private http: HttpClient) {}

  ngOnInit() {
    this.loadManuals();
    this.loadAllBooths();
  }

  get headers() {
    return new HttpHeaders({
      Authorization: 'Bearer ' + (localStorage.getItem('mpc_token') || '')
    });
  }

  // ── Load all manuals ───────────────────────────────────────────────────
  loadManuals() {
    this.loading = true;
    this.errorMsg = '';
    this.manualsService.getAll().subscribe({
      next: res => {
        this.manuals = res.manuals ?? [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.errorMsg = 'Error loading manuals (' + (err.status || 'network') + ')';
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  // ── Load all booths for assignment ─────────────────────────────────────
  loadAllBooths() {
    this.boothsLoading = true;
    this.http.get<any>(`${this.api}/photobooths`, { headers: this.headers }).subscribe({
      next: res => {
        this.allBooths = res.booths ?? res.data ?? [];
        this.boothsLoading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.boothsLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  // ── Go to create form ──────────────────────────────────────────────────
  goCreate() {
    this.editingManual = null;
    this.formName = '';
    this.formVersion = '';
    this.formBoothIds = [];
    this.view = 'form';
    this.cdr.markForCheck();
  }

  // ── Go to edit form ────────────────────────────────────────────────────
  goEdit(manual: Manual) {
    this.editingManual = manual;
    this.formName = manual.name ?? '';
    this.formVersion = manual.version ?? '';
    this.formBoothIds = manual.booths.map(b => b.id);
    this.view = 'form';
    this.cdr.markForCheck();
  }

  // ── Save manual (create or update) ───────────────────────────────────────
  saveManual() {
    if (!this.formName.trim()) return;

    const payload = {
      name: this.formName.trim(),
      version: this.formVersion.trim() || undefined,
      boothIds: this.formBoothIds.length > 0 ? this.formBoothIds : undefined,
    };

    if (this.editingManual) {
      this.manualsService.update(this.editingManual.id, payload).subscribe({
        next: () => {
          this.loadManuals();
          this.view = 'list';
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMsg = 'Error updating manual';
          this.cdr.markForCheck();
        }
      });
    } else {
      this.manualsService.create(payload).subscribe({
        next: () => {
          this.loadManuals();
          this.view = 'list';
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMsg = 'Error creating manual';
          this.cdr.markForCheck();
        }
      });
    }
  }

  // ── Delete manual ──────────────────────────────────────────────────────
  confirmDelete(id: number) {
    this.deleteConfirmId = id;
    this.cdr.markForCheck();
  }

  cancelDelete() {
    this.deleteConfirmId = null;
    this.cdr.markForCheck();
  }

  doDelete(id: number) {
    this.manualsService.delete(id).subscribe({
      next: () => {
        this.manuals = this.manuals.filter(m => m.id !== id);
        this.deleteConfirmId = null;
        this.cdr.markForCheck();
      },
      error: () => { // TODO: Handle error message for delete
        this.errorMsg = 'Error deleting manual';
        this.deleteConfirmId = null;
        this.cdr.markForCheck();
      }
    });
  }

  // ── View detail ─────────────────────────────────────────────────────────
  viewDetail(manual: Manual) {
    this.selectedManual = manual;
    this.view = 'detail';
    this.cdr.markForCheck();
  }

  // ── Go back ─────────────────────────────────────────────────────────────
  goBack() {
    this.view = 'list';
    this.selectedManual = null;
    this.editingManual = null;
    this.uploadFile = null;
    this.cdr.markForCheck();
  }

  // ── Toggle booth selection ───────────────────────────────────────────────
  toggleBooth(boothId: number) {
    const idx = this.formBoothIds.indexOf(boothId);
    if (idx >= 0) {
      this.formBoothIds.splice(idx, 1);
    } else {
      this.formBoothIds.push(boothId);
    }
    this.cdr.markForCheck();
  }

  isBoothSelected(boothId: number): boolean {
    return this.formBoothIds.includes(boothId);
  }

  // ── Drag & Drop Upload ──────────────────────────────────────────────────
  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.dragOver = true;
    this.cdr.markForCheck();
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.dragOver = false;
    this.cdr.markForCheck();
  }

  onDrop(event: DragEvent, manualId: number) {
    event.preventDefault();
    event.stopPropagation();
    this.dragOver = false;

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      this.uploadFile = files[0];
      this.uploadManualId = manualId;
      this.uploadType = files[0].type.startsWith('video/') ? 'video' : 'pdf';
      this.doUpload();
    }
    this.cdr.markForCheck();
  }

  onFileSelected(event: Event, manualId: number) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.uploadFile = input.files[0];
      this.uploadManualId = manualId;
      this.uploadType = this.uploadFile.type.startsWith('video/') ? 'video' : 'pdf';
      this.doUpload();
    }
  }

  triggerFileInput(manualId: number) {
    this.uploadManualId = manualId;
    if (this.fileInput) {
      this.fileInput.nativeElement.click();
    }
  }

  doUpload() {
    if (!this.uploadFile || !this.uploadManualId) return;

    this.uploading = true;
    this.manualsService.uploadItem(
      this.uploadManualId,
      this.uploadFile,
      this.uploadType,
      this.uploadDesc || undefined
    ).subscribe({
      next: res => {
        this.uploading = false;
        this.uploadFile = null;
        this.uploadDesc = '';
        if (this.fileInput) this.fileInput.nativeElement.value = '';
        this.loadManuals();
        if (this.selectedManual && this.selectedManual.id === this.uploadManualId) {
          this.manualsService.getById(this.selectedManual.id).subscribe(r => {
            this.selectedManual = r.manual;
            this.cdr.markForCheck();
          });
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.uploading = false;
        this.errorMsg = 'Error uploading file';
        this.cdr.markForCheck();
      }
    });
  }

  // ── Delete item ─────────────────────────────────────────────────────────
  deleteItem(itemId: number) {
    if (!confirm('Are you sure you want to delete this file?')) return;
    this.manualsService.deleteItem(itemId).subscribe({
      next: () => {
        this.loadManuals();
        if (this.selectedManual) {
          this.selectedManual.items = this.selectedManual.items.filter(i => i.id !== itemId);
        }
        this.cdr.markForCheck();
      },
      error: () => {
        this.errorMsg = 'Error deleting file';
        this.cdr.markForCheck();
      }
    });
  }

  // ── Assign/remove booth from detail view ────────────────────────────────
  assignBoothToManual(manualId: number, boothId: number) {
    this.manualsService.assignBooths(manualId, [boothId]).subscribe({
      next: () => {
        this.loadManuals();
        if (this.selectedManual && this.selectedManual.id === manualId) {
          const booth = this.allBooths.find((b: any) => b.id === boothId || b.idBooth === boothId);
          if (booth) {
            this.selectedManual.booths.push({
              id: booth.id || booth.idBooth,
              dongle: booth.dongle,
              reference: booth.reference,
            });
          }
        }
        this.cdr.markForCheck();
      }
    });
  }

  removeBoothFromManual(manualId: number, boothId: number) {
    this.manualsService.removeBooth(manualId, boothId).subscribe({
      next: () => {
        this.loadManuals();
        if (this.selectedManual && this.selectedManual.id === manualId) {
          this.selectedManual.booths = this.selectedManual.booths.filter(b => b.id !== boothId);
        }
        this.cdr.markForCheck();
      }
    });
  }

  // ── Helpers ────────────────────────────────────────────────────────────
  getItemIcon(type: string): string {
    switch (type) {
      case 'pdf': return '📄';
      case 'video': return '🎬';
      case 'youtube': return '▶️';
      default: return '📎';
    }
  }

  formatDate(d: string | null): string {
    if (!d) return '—';
    return new Date(d).toLocaleString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }
}