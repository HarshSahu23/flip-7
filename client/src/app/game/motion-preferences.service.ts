import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

type MotionPreference = 'system' | 'full' | 'reduced';
const STORAGE_KEY = 'flip7_motion_preference_v1';

@Injectable({ providedIn: 'root' })
export class MotionPreferencesService {
  readonly preference = signal<MotionPreference>('system');
  private readonly systemReduced = signal(false);
  readonly reduced = computed(() => this.preference() === 'reduced' ||
    (this.preference() === 'system' && this.systemReduced()));

  constructor() {
    const destroyRef = inject(DestroyRef);
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'full' || saved === 'reduced') this.preference.set(saved);
    } catch { /* Continue with the system preference if storage is unavailable. */ }
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.systemReduced.set(query.matches);
    const changed = (event: MediaQueryListEvent) => this.systemReduced.set(event.matches);
    query.addEventListener('change', changed);
    destroyRef.onDestroy(() => query.removeEventListener('change', changed));
  }

  toggle(): void {
    const preference = this.reduced() ? 'full' : 'reduced';
    this.preference.set(preference);
    try { localStorage.setItem(STORAGE_KEY, preference); } catch { /* Memory-only preference. */ }
  }
}
