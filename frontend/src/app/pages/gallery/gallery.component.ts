// src/app/pages/gallery/gallery.component.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';

@Component({
  selector: 'app-gallery',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div style="min-height:100vh; background:#0A0B0F; display:flex; align-items:center; justify-content:center; flex-direction:column; gap:20px; color:#F0F4FF; font-family:'Inter',sans-serif;">
      <div style="font-size:0.75rem; letter-spacing:0.15em; color:#4FC3F7; text-transform:uppercase;">Galería</div>
      <h1 style="font-family:'Syne',sans-serif; font-size:3rem; font-weight:800; letter-spacing:-0.03em;">{{ code }}</h1>
      <p style="color:rgba(240,244,255,0.45);">Próximamente — conectando con la API...</p>
      <button (click)="back()" style="margin-top:20px; background:transparent; border:1px solid rgba(255,255,255,0.1); border-radius:10px; padding:12px 24px; color:rgba(240,244,255,0.6); cursor:pointer; font-size:0.875rem;">
        ← Volver
      </button>
    </div>
  `
})
export class GalleryComponent implements OnInit {
  code = '';

  constructor(private route: ActivatedRoute, private router: Router) {}

  ngOnInit() {
    this.code = this.route.snapshot.paramMap.get('code') ?? '';
  }

  back() {
    this.router.navigate(['/']);
  }
}
