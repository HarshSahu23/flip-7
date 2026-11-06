import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { TableDensity, tableDevice } from './table-layout';

const STORAGE_KEY = 'flip7_table_preferences_v1';

@Injectable({ providedIn: 'root' })
export class TablePreferencesService {
  readonly density = signal<TableDensity>('compact');
  readonly ownHandFirst = signal(true);
  readonly vibration = signal(true);
  readonly width = signal(typeof window === 'undefined' ? 1200 : window.innerWidth);
  readonly device = computed(() => tableDevice(this.width()));
  readonly densityOptions = computed<TableDensity[]>(() => this.device() === 'phone' ? ['relaxed', 'compact'] : ['stretched', 'relaxed', 'compact']);
  readonly effectiveDensity = computed(() => this.device() === 'phone' && this.density() === 'stretched' ? 'relaxed' : this.density());

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
        if (['compact', 'relaxed', 'stretched'].includes(saved.density)) this.density.set(saved.density);
        if (typeof saved.ownHandFirst === 'boolean') this.ownHandFirst.set(saved.ownHandFirst);
        if (typeof saved.vibration === 'boolean') this.vibration.set(saved.vibration);
      } catch { /* Use defaults if storage is unavailable. */ }
      const resize = () => this.width.set(window.innerWidth);
      window.addEventListener('resize', resize);
      inject(DestroyRef).onDestroy(() => window.removeEventListener('resize', resize));
    }
    effect(() => {
      const saved = { density: this.density(), ownHandFirst: this.ownHandFirst(), vibration: this.vibration() };
      try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch { /* Memory-only preferences. */ }
    });
  }

  cycleDensity(): void {
    const options = this.densityOptions();
    this.density.set(options[(options.indexOf(this.effectiveDensity()) + 1) % options.length]);
  }
}
