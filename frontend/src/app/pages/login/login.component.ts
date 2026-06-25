// src/app/pages/login/login.component.ts
import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

type Lang = 'en' | 'es';

const TRANSLATIONS: Record<Lang, Record<string, string>> = {
  en: {
    panel:               'Panel',
    welcome:             'Welcome back',
    subtitle:            'Sign in to your management panel',
    username:            'Username',
    usernamePlaceholder: 'Your username',
    password:            'Password',
    passwordPlaceholder: 'Your password',
    togglePass:          'Toggle password visibility',
    submit:              'Sign in',
    verifying:           'Verifying...',
    emptyFields:         'Please enter your username and password',
    loginError:          'Login failed', // Mantener este
    goHome:              'Back to home',
  },
  es: {
    panel:               'Panel',
    welcome:             'Bienvenido',
    subtitle:            'Accede a tu panel de gestión',
    username:            'Usuario',
    usernamePlaceholder: 'Tu usuario',
    password:            'Contraseña',
    passwordPlaceholder: 'Tu contraseña',
    togglePass:          'Mostrar u ocultar contraseña',
    submit:              'Entrar al panel',
    verifying:           'Verificando...',
    emptyFields:         'Introduce usuario y contraseña',
    loginError:          'Error al iniciar sesión', // Mantener este
    goHome:              'Volver al inicio',
  },
};

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
})
export class LoginComponent {
  username  = '';
  password  = '';
  showPass  = false;
  isLoading = signal(false);
  error     = signal('');
  lang: Lang = 'en';

  constructor(private auth: AuthService, private router: Router) {}

  t(key: string): string {
    return TRANSLATIONS[this.lang][key] ?? key;
  }

  setLang(l: Lang) {
    this.lang = l;
    this.error.set('');
  }

  goHome() {
    this.router.navigate(['/']);
  }

  async onSubmit() {
    if (!this.username.trim() || !this.password) {
      this.error.set(this.t('emptyFields'));
      return;
    }

    this.isLoading.set(true);
    this.error.set('');

    try {
      await this.auth.login(this.username.trim(), this.password);
      this.router.navigate(['/dashboard']);
    } catch (err: any) {
      this.error.set(err.message ?? this.t('loginError'));
    } finally {
      this.isLoading.set(false);
    }
  }
}