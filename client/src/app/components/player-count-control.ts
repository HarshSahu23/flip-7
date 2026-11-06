import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { clampPlayerCount, MIN_PLAYERS } from '@flip7/shared';

@Component({
  selector: 'app-player-count-control',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="player-count-stepper">
      <button type="button" (click)="change(value() - 1)" [disabled]="value() <= minimum" aria-label="Fewer players">−</button>
      <label>
        <span class="sr-only">Number of players</span>
        <input type="number" inputmode="numeric" [value]="value()" [min]="minimum" [max]="maximum()"
          (change)="changeFromInput($event)" />
      </label>
      <button type="button" (click)="change(value() + 1)" [disabled]="value() >= maximum()" aria-label="More players">+</button>
      <span class="player-count-limit">{{ minimum }}–{{ maximum() }} players</span>
    </div>
    <div class="player-count-presets">
      @for (count of presets(); track count) {
        <button type="button" (click)="change(count)" [class.selected]="value() === count" [attr.aria-pressed]="value() === count">{{ count }}</button>
      }
    </div>
  `,
})
export class PlayerCountControl {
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
