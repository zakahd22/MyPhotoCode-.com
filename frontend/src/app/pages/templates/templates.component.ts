// src/app/pages/templates/templates.component.ts
import { Component, OnInit, ChangeDetectorRef, inject, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TemplatesService, Frame, EventBackground } from '../../services/templates.service';

@Component({
  selector: 'app-templates',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './templates.component.html',
  styleUrls: ['./templates.component.scss'],
})
export class TemplatesComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);
  private templatesService = inject(TemplatesService);

  view: 'frames' | 'backgrounds' = 'frames';
  subView: 'list' | 'form' = 'list';

  frames: Frame[] = [];
  selectedFrame: Frame | null = null;
  frameForm = { title: '', ord: -1, numPacks: 1 };
  editingFrameId: number | null = null;

  backgrounds: EventBackground[] = [];
  selectedBg: EventBackground | null = null;
  bgForm = { title: '', alignX: 'center', alignY: 'center', color: 'ffffff', repeat: 'no-repeat', rentalId: 0 };
  editingBgId: number | null = null;

  @ViewChild('frameImgInput') frameImgInput!: ElementRef<HTMLInputElement>;
  @ViewChild('bgImgInput') bgImgInput!: ElementRef<HTMLInputElement>;
  
  uploadFrameId: number | null = null;
  uploadImgNum: number = 1;
  uploadBgId: number | null = null;
  
  eventFrameUpload = { eventId: '', frame: null as File | null, collage: null as File | null };
  eventFramePreview: { frame: string | null; collage: string | null } = { frame: null, collage: null };

  loading = false;
  errorMsg = '';
  deleteConfirmId: number | null = null;
  deleteConfirmType: 'frame' | 'bg' = 'frame';

  ngOnInit() {
    this.loadFrames();
    this.loadBackgrounds();
  }

  loadFrames() {
    this.loading = true;
    this.templatesService.getFrames().subscribe({
      next: res => { this.frames = res.frames ?? []; this.loading = false; this.cdr.markForCheck(); },
      error: () => { this.errorMsg = 'Error cargando frames'; this.loading = false; this.cdr.markForCheck(); }
    });
  }

  loadBackgrounds() {
    this.templatesService.getBackgrounds().subscribe({
      next: res => { this.backgrounds = res.backgrounds ?? []; this.cdr.markForCheck(); },
      error: () => { this.errorMsg = 'Error cargando backgrounds'; this.cdr.markForCheck(); }
    });
  }

  switchView(v: 'frames' | 'backgrounds') {
    this.view = v;
    this.subView = 'list';
    this.cdr.markForCheck();
  }

  goBack() {
    this.subView = 'list';
    this.selectedFrame = null;
    this.selectedBg = null;
    this.editingFrameId = null;
    this.editingBgId = null;
    this.cdr.markForCheck();
  }

  goCreateFrame() {
    this.editingFrameId = null;
    this.frameForm = { title: '', ord: -1, numPacks: 1 };
    this.subView = 'form';
    this.cdr.markForCheck();
  }

  goEditFrame(frame: Frame) {
    this.editingFrameId = frame.id;
    this.frameForm = { title: frame.title, ord: frame.ord, numPacks: frame.numPacks };
    this.subView = 'form';
    this.cdr.markForCheck();
  }

  saveFrame() {
    if (!this.frameForm.title.trim()) return;
    
    const payload = {
      title: this.frameForm.title.trim(),
      ord: this.frameForm.ord,
      numPacks: this.frameForm.numPacks,
    };

    if (this.editingFrameId) {
      this.templatesService.updateFrame(this.editingFrameId, payload).subscribe({
        next: () => { this.loadFrames(); this.goBack(); }
      });
    } else {
      this.templatesService.createFrame(payload).subscribe({
        next: () => { this.loadFrames(); this.goBack(); }
      });
    }
  }

  confirmDeleteFrame(id: number) {
    this.deleteConfirmId = id;
    this.deleteConfirmType = 'frame';
    this.cdr.markForCheck();
  }

  doDelete() {
    if (this.deleteConfirmType === 'frame' && this.deleteConfirmId) {
      this.templatesService.deleteFrame(this.deleteConfirmId).subscribe({
        next: () => { this.frames = this.frames.filter(f => f.id !== this.deleteConfirmId); this.deleteConfirmId = null; this.cdr.markForCheck(); }
      });
    } else if (this.deleteConfirmType === 'bg' && this.deleteConfirmId) {
      this.templatesService.deleteBackground(this.deleteConfirmId).subscribe({
        next: () => { this.backgrounds = this.backgrounds.filter(b => b.id !== this.deleteConfirmId); this.deleteConfirmId = null; this.cdr.markForCheck(); }
      });
    }
  }

  cancelDelete() {
    this.deleteConfirmId = null;
    this.cdr.markForCheck();
  }

  triggerFrameUpload(frameId: number, imgNum: number) {
    this.uploadFrameId = frameId;
    this.uploadImgNum = imgNum;
    if (this.frameImgInput) this.frameImgInput.nativeElement.click();
  }

  onFrameImageSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0 && this.uploadFrameId) {
      this.templatesService.uploadFrameImage(this.uploadFrameId, this.uploadImgNum, input.files[0]).subscribe({
        next: () => { this.loadFrames(); if (this.frameImgInput) this.frameImgInput.nativeElement.value = ''; }
      });
    }
  }

  goCreateBg() {
    this.editingBgId = null;
    this.bgForm = { title: '', alignX: 'center', alignY: 'center', color: 'ffffff', repeat: 'no-repeat', rentalId: 0 };
    this.subView = 'form';
    this.cdr.markForCheck();
  }

  goEditBg(bg: EventBackground) {
    this.editingBgId = bg.id;
    this.bgForm = { 
      title: bg.title, 
      alignX: bg.alignX, 
      alignY: bg.alignY, 
      color: bg.color, 
      repeat: bg.repeat, 
      rentalId: bg.rentalId 
    };
    this.subView = 'form';
    this.cdr.markForCheck();
  }

  saveBackground() {
    if (!this.bgForm.title.trim()) return;
    
    const payload = { ...this.bgForm, title: this.bgForm.title.trim() };

    if (this.editingBgId) {
      this.templatesService.updateBackground(this.editingBgId, payload).subscribe({
        next: () => { this.loadBackgrounds(); this.goBack(); }
      });
    } else {
      this.templatesService.createBackground(payload).subscribe({
        next: () => { this.loadBackgrounds(); this.goBack(); }
      });
    }
  }

  confirmDeleteBg(id: number) {
    this.deleteConfirmId = id;
    this.deleteConfirmType = 'bg';
    this.cdr.markForCheck();
  }

  triggerBgUpload(bgId: number) {
    this.uploadBgId = bgId;
    if (this.bgImgInput) this.bgImgInput.nativeElement.click();
  }

  onBgImageSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0 && this.uploadBgId) {
      this.templatesService.uploadBackgroundImage(this.uploadBgId, input.files[0]).subscribe({
        next: () => { this.loadBackgrounds(); if (this.bgImgInput) this.bgImgInput.nativeElement.value = ''; }
      });
    }
  }

  loadEventFrame(eventId: string) {
    this.templatesService.getEventFrames(eventId).subscribe({
      next: res => {
        if (res.eventFrame) {
          this.eventFramePreview = {
            frame: res.eventFrame.frame,
            collage: res.eventFrame.collage,
          };
        }
        this.cdr.markForCheck();
      }
    });
  }

  onEventFrameDrop(event: DragEvent, type: 'frame' | 'collage') {
    event.preventDefault();
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      if (type === 'frame') this.eventFrameUpload.frame = files[0];
      else this.eventFrameUpload.collage = files[0];
      this.cdr.markForCheck();
    }
  }

  uploadEventFrames() {
    if (!this.eventFrameUpload.eventId) return;
    this.templatesService.uploadEventFrame(
      this.eventFrameUpload.eventId,
      this.eventFrameUpload.frame || undefined,
      this.eventFrameUpload.collage || undefined
    ).subscribe({
      next: res => {
        this.eventFramePreview = { frame: res.frame || null, collage: res.collage || null };
        this.eventFrameUpload = { eventId: '', frame: null, collage: null };
        this.cdr.markForCheck();
      }
    });
  }
}