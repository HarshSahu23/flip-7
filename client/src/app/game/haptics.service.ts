import { Injectable, inject } from '@angular/core';
import { TablePreferencesService } from './table-preferences.service';

@Injectable({ providedIn: 'root' })
export class HapticsService {
  private readonly preferences = inject(TablePreferencesService);

  cue(event: 'turn' | 'bust' | 'round'): void {
    if (!this.preferences.vibration() || typeof navigator === 'undefined' || !navigator.vibrate) return;
    try {
      navigator.vibrate(event === 'bust' ? [18, 35, 18] : event === 'round' ? [22, 45, 22] : 15);
    } catch { /* Unsupported devices stay silent. */ }
  }
}
