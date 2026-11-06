import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { A11yModule } from '@angular/cdk/a11y';
import { MotionPreferencesService } from '../game/motion-preferences.service';
import { TablePreferencesService } from '../game/table-preferences.service';

@Component({
  selector: 'app-settings-drawer',
  imports: [MatIconModule, A11yModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="settings-drawer" role="dialog" aria-modal="true" aria-label="Game settings" cdkTrapFocus [cdkTrapFocusAutoCapture]="true">
      <div class="settings-heading"><div><span>YOUR TABLE</span><h2>Settings</h2></div>
        <button type="button" (click)="dismiss.emit()" aria-label="Close settings"><mat-icon>close</mat-icon></button>
      </div>
      <div class="settings-items">
        <div class="setting-row">
          <mat-icon>{{ motion.reduced() ? 'motion_photos_off' : 'animation' }}</mat-icon>
          <div><strong>Motion</strong><p>Card movements and celebrations.</p></div>
          <button type="button" class="setting-switch" role="switch" [attr.aria-checked]="!motion.reduced()" aria-label="Motion" (click)="motion.toggle()"><span></span></button>
        </div>
        <div class="setting-row">
          <mat-icon>{{ soundEnabled() ? 'volume_up' : 'volume_off' }}</mat-icon>
          <div><strong>Sound</strong><p>Paper textures and game sounds.</p></div>
          <button type="button" class="setting-switch" role="switch" [attr.aria-checked]="soundEnabled()" aria-label="Sound" (click)="toggleSound.emit()"><span></span></button>
        </div>
        <div class="setting-row">
          <mat-icon>vertical_align_top</mat-icon>
          <div><strong>Show my hand at top</strong><p>Keep your mat first in online games.</p></div>
          <button type="button" class="setting-switch" role="switch" [attr.aria-checked]="preferences.ownHandFirst()" aria-label="Show my hand at top" (click)="preferences.ownHandFirst.set(!preferences.ownHandFirst())"><span></span></button>
        </div>
        <div class="setting-row">
          <mat-icon>vibration</mat-icon>
          <div><strong>Vibration</strong><p>Gentle cues for your turn, busts and round endings on supported devices.</p></div>
          <button type="button" class="setting-switch" role="switch" [attr.aria-checked]="preferences.vibration()" aria-label="Vibration" (click)="preferences.vibration.set(!preferences.vibration())"><span></span></button>
        </div>
      </div>
    </aside>
  `,
})
export class SettingsDrawer {
  readonly motion = inject(MotionPreferencesService);
  readonly preferences = inject(TablePreferencesService);
  soundEnabled = input(true);
  toggleSound = output<void>();
  dismiss = output<void>();
}
