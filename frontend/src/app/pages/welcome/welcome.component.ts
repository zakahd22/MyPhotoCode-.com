import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';

type Lang = 'en' | 'es';

const TRANSLATIONS: Record<Lang, Record<string, string>> = {
  en: {
    eyebrow: 'Your photos are waiting',
    title1:  'Reveal your',
    title2:  'moment',
    sub:     'Enter the code shown on your photo and access your memories.',
    btn:     'View my photos',
    login:   'Admin Login',
  },
  es: {
    eyebrow: 'Tus fotos te esperan',
    title1:  'Revela tu',
    title2:  'momento',
    sub:     'Introduce el código de tu foto y accede a tus recuerdos.',
    btn:     'Ver mis fotos',
    login:   'Acceso Panel',
  }
};

@Component({
  selector: 'app-welcome',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './welcome.component.html',
  styleUrls: ['./welcome.component.scss']
})
export class WelcomeComponent {
  private router = inject(Router);
  lang: Lang = 'en';

  t(key: string): string {
    return TRANSLATIONS[this.lang][key] ?? key;
  }

  photoCode = '';
  isFocused = false;
  hasError = false;
  errorMsg  = '';
  isLoading = false;

  onInput() { this.hasError = false; }
  clearCode() { this.photoCode = ''; }

  goToGallery() {
    const code = this.photoCode.trim().toUpperCase();
    if (!code) {
      this.hasError = true;
      this.errorMsg = this.lang === 'es' ? 'Introduce un código' : 'Please enter a code';
      return;
    }
    this.router.navigate(['/gallery', code]);
  }

  goToLogin() {
    this.router.navigate(['/login']);
  }
}