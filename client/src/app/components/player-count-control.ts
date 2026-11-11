import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { clampPlayerCount, MIN_PLAYERS } from '@flip7/shared';
import { I18nService } from '../core/i18n/i18n.service';

@Component({
  selector: 'app-player-count-control',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="player-count-stepper">
      <button type="button" (click)="change(value() - 1)" [disabled]="value() <= minimum" [attr.aria-label]="i18n.t('setupModal.fewerPlayers')">−</button>
      <label>
        <span class="sr-only">{{ i18n.t('setupModal.numPlayers') }}</span>
        <input type="number" inputmode="numeric" [value]="value()" [min]="minimum" [max]="maximum()"
          (change)="changeFromInput($event)" />
      </label>
      <button type="button" (click)="change(value() + 1)" [disabled]="value() >= maximum()" [attr.aria-label]="i18n.t('setupModal.morePlayers')">+</button>
      <span class="player-count-limit">{{ i18n.t('setupModal.playerRange', { min: minimum, max: maximum() }) }}</span>
    </div>
    <div class="player-count-presets">
      @for (count of presets(); track count) {
        <button type="button" (click)="change(count)" [class.selected]="value() === count" [attr.aria-pressed]="value() === count">{{ count }}</button>
      }
    </div>
  `,
})
export class PlayerCountControl {
  readonly i18n = inject(I18nService);
  readonly minimum = MIN_PLAYERS;
  value = input.required<number>();
  maximum = input.required<number>();
  presets = input([2, 3, 4, 5, 6, 7, 8]);
  valueChange = output<number>();

  change(value: number): void {
    this.valueChange.emit(clampPlayerCount(value, this.maximum()));
  }

  changeFromInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const count = clampPlayerCount(input.valueAsNumber, this.maximum());
    input.value = String(count);
    this.valueChange.emit(count);
  }
}
