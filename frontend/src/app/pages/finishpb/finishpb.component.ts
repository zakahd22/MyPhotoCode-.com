// src/app/pages/finishpb/finishpb.component.ts
import { Component, ChangeDetectorRef, inject } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { HttpClient, HttpHeaders } from "@angular/common/http";

interface ComponentType {
  id: number;
  name: string;
  marca: string;
  model: string;
}

interface AssignedComponent {
  serialnumber: string;
  status: number;
  type: ComponentType;
}

interface BoothForFinish {
  idBooth: number;
  name: string;
  serialnumber: string;
  type: string;
  cldStatus: number;
  startProduction: string | null;
  controlQuality: string | null;
  components: AssignedComponent[];
}

@Component({
  selector: "app-finishpb",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./finishpb.component.html",
  styleUrls: ["./finishpb.component.scss"],
})
export class FinishPbComponent {
  private cdr = inject(ChangeDetectorRef);
  private api = "http://localhost:3000/api/v2";

  // ── Search ─────────────────────────────────────────────────────────────
  searchSerial = "";
  searching = false;
  searchError = "";
  booth: BoothForFinish | null = null;

  // ── Add component ─────────────────────────────────────────────────────
  newComponentSn = "";
  assigning = false;
  assignError = "";
  assignMsg = "";

  // ── Finish product ────────────────────────────────────────────────────
  selectedQuality: "JS" | "JT" | "" = "";
  finishing = false;
  finishError = "";
  finishMsg = "";

  constructor(private http: HttpClient) {}

  get headers() {
    return new HttpHeaders({
      Authorization: "Bearer " + (localStorage.getItem("mpc_token") || ""),
    });
  }

  // ── Search booth by serial — only shows if Status 0 (production) ──────
  search() {
    const sn = this.searchSerial.trim();
    if (!sn) return;

    this.searching = true;
    this.searchError = "";
    this.booth = null;
    this.finishMsg = "";
    this.assignMsg = "";
    this.cdr.markForCheck();

    this.http
      .get<any>(`${this.api}/finishpb/search?serialnumber=${encodeURIComponent(sn)}`, {
        headers: this.headers,
      })
      .subscribe({
        next: (res) => {
          this.booth = res.data;
          this.searching = false;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.searchError =
            err.error?.error?.message ||
            "No se encontró ninguna máquina en producción con ese número de serie";
          this.searching = false;
          this.cdr.markForCheck();
        },
      });
  }

  onSearchKeydown(ev: KeyboardEvent) {
    // El manual indica que Enter NO funciona en esta búsqueda — solo el botón
    ev.preventDefault();
  }

  // ── Assign a component by serial number ────────────────────────────────
  assignComponent() {
    const sn = this.newComponentSn.trim();
    if (!sn || !this.booth) return;

    this.assigning = true;
    this.assignError = "";
    this.assignMsg = "";
    this.cdr.markForCheck();

    this.http
      .post<any>(
        `${this.api}/finishpb/${this.booth.idBooth}/assign-component`,
        { serialnumber: sn },
        { headers: this.headers }
      )
      .subscribe({
        next: () => {
          this.assignMsg = `Componente ${sn} añadido correctamente`;
          this.newComponentSn = "";
          this.assigning = false;
          this.cdr.markForCheck();
          this.refreshBooth();
        },
        error: (err) => {
          this.assignError = err.error?.error?.message || "Error al asignar el componente";
          this.assigning = false;
          this.cdr.markForCheck();
        },
      });
  }

  onComponentKeydown(ev: KeyboardEvent) {
    // El manual indica que aquí SÍ funciona Enter para confirmar el componente
    if (ev.key === "Enter") {
      ev.preventDefault();
      this.assignComponent();
    }
  }

  // ── Remove a wrongly-added component ───────────────────────────────────
  removeComponent(sn: string) {
    if (!this.booth) return;

    this.http
      .delete<any>(`${this.api}/finishpb/${this.booth.idBooth}/component/${encodeURIComponent(sn)}`, {
        headers: this.headers,
      })
      .subscribe({
        next: () => this.refreshBooth(),
      });
  }

  private refreshBooth() {
    if (!this.booth) return;
    const sn = this.booth.serialnumber;
    this.http
      .get<any>(`${this.api}/finishpb/search?serialnumber=${encodeURIComponent(sn)}`, {
        headers: this.headers,
      })
      .subscribe({
        next: (res) => {
          this.booth = res.data;
          this.cdr.markForCheck();
        },
      });
  }

  // ── Factory Finish Product ──────────────────────────────────────────────
  selectQuality(q: "JS" | "JT") {
    this.selectedQuality = q;
    this.cdr.markForCheck();
  }

  finishProduct() {
    if (!this.booth || !this.selectedQuality) return;

    this.finishing = true;
    this.finishError = "";
    this.finishMsg = "";
    this.cdr.markForCheck();

    this.http
      .post<any>(
        `${this.api}/finishpb/${this.booth.idBooth}/finish`,
        { controlQuality: this.selectedQuality },
        { headers: this.headers }
      )
      .subscribe({
        next: () => {
          this.finishMsg = `Máquina ${this.booth?.serialnumber} finalizada correctamente (${this.selectedQuality})`;
          this.finishing = false;
          this.booth = null;
          this.searchSerial = "";
          this.selectedQuality = "";
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.finishError = err.error?.error?.message || "Error al finalizar el producto";
          this.finishing = false;
          this.cdr.markForCheck();
        },
      });
  }

  get canFinish(): boolean {
    return !!this.booth && this.booth.components.length > 0 && !!this.selectedQuality;
  }

  resetSearch() {
    this.booth = null;
    this.searchSerial = "";
    this.searchError = "";
    this.assignMsg = "";
    this.finishMsg = "";
    this.selectedQuality = "";
    this.cdr.markForCheck();
  }
}