// src/app/pages/home/home.component.ts
// Dashboard interior — stats widgets
// This will be filled with real data from GET /api/v2/home/stats
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';

interface HomeStats {
  totalBooths:    number;
  onlineBooths:   number;
  photosToday:    number;
  revenueToday:   number;
  openIncidents:  number;
  weeklyChart:    { day: string; photos: number }[];
}

@Component({
  selector: 'app-home-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.scss'],
})
export class HomeDashboardComponent implements OnInit {
  stats   = signal<HomeStats | null>(null);
  loading = signal(true);
  error   = signal('');

  constructor(private http: HttpClient) {}

  ngOnInit() {
    this.loadStats();
  }

  loadStats() {
    const token = localStorage.getItem('mpc_token');
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });

    this.http.get<{ success: boolean; data: HomeStats }>('http://localhost:3000/api/v2/home/stats', { headers })
      .subscribe({
        next: res => {
          this.stats.set(res.data);
          this.loading.set(false);
          this.error.set('');
        },
        error: err => {
          console.error('Stats error:', err);
          this.error.set('Could not load stats');
          this.loading.set(false);
        }
      });
  }

  get fleetHealth(): number {
    const s = this.stats();
    if (!s || s.totalBooths === 0) return 0;
    return Math.round((s.onlineBooths / s.totalBooths) * 100);
  }

  get maxPhotos(): number {
    return Math.max(...(this.stats()?.weeklyChart.map(d => d.photos) ?? [1]));
  }

  barHeight(photos: number): number {
    return Math.round((photos / this.maxPhotos) * 100);
  }
}