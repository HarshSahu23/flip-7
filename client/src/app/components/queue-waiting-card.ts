import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  OnInit,
  computed,
  input,
  output,
  signal,
} from '@angular/core';
import { QueueStatusUpdatePayload } from '@flip7/shared';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-queue-waiting-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <section class="queue-card" aria-label="Matchmaking queue">
      <div class="queue-heading">
        <span class="queue-search" aria-hidden="true"><mat-icon class="animate-spin">autorenew</mat-icon></span>
        <div><span class="queue-kicker">Matchmaking</span><h1>Finding your table</h1></div>
        <div class="queue-elapsed"><span>Elapsed</span><strong>{{ formattedElapsed() }}</strong></div>
      </div>
      <p>Looking for players to join your match.</p>
      <div class="queue-preset"><mat-icon>outlined_flag</mat-icon><span>{{ status().targetPoints }} points · {{ status().maxPlayers }} players</span></div>
      <div class="queue-progress">
        <div class="queue-progress-label" aria-live="polite"><span>Players found</span><strong>{{ status().currentCount }} / {{ status().requiredCount }}</strong></div>
        <div class="queue-seats" [style.gridTemplateColumns]="'repeat(' + seatColumns() + ', minmax(0, 1fr))'"
          role="progressbar" aria-label="Players found" [attr.aria-valuenow]="status().currentCount" [attr.aria-valuemin]="0" [attr.aria-valuemax]="status().requiredCount">
          @for (slot of seatArray(); track slot) { <span [class.filled]="slot < status().currentCount"></span> }
        </div>
        <p>Your match starts automatically when all {{ status().requiredCount }} seats are filled.</p>
      </div>
      <button type="button" class="queue-leave" (click)="leaveQueue.emit()"><mat-icon>close</mat-icon>Leave queue</button>
    </section>
  `,
  styles: [`
    :host { display: block; width: 100%; }
    .queue-card { width: 100%; max-width: 650px; margin: 0 auto; padding: 24px; border-radius: 18px; background: #fff; box-shadow: 0 3px 0 #e3dcd6, 0 5px 12px #1e1b180a; }
    .queue-heading { display: flex; align-items: center; gap: 10px; }
    .queue-heading > div:not(.queue-elapsed) { flex: 1; min-width: 0; }
    .queue-search { flex-shrink: 0; display: grid; place-items: center; width: 40px; height: 44px; border-radius: 12px; background: #d8eee9; color: #268d80; }
    .queue-kicker { font: 700 9px 'Space Grotesk', sans-serif; color: #268d80; text-transform: uppercase; letter-spacing: .1em; }
    h1 { margin-top: 4px; font: 800 21px/1.25 'Epilogue', sans-serif; letter-spacing: -.03em; }
    .queue-elapsed { display: flex; flex-direction: column; gap: 4px; flex-shrink: 0; text-align: right; color: #5a413d; font: 500 9px 'Space Grotesk', sans-serif; }
    .queue-elapsed strong { font-size: 14px; font-variant-numeric: tabular-nums; }
    p { color: #5a413d; font-size: 13px; line-height: 1.6; margin-top: 18px; }
    .queue-preset { display: flex; align-items: center; gap: 8px; padding: 12px; border-radius: 10px; background: #faf2ed; color: #5a413d; margin-top: 16px; font: 700 11px 'Space Grotesk', sans-serif; }
    .queue-preset mat-icon { width: 18px; height: 18px; font-size: 18px; flex-shrink: 0; }
    .queue-progress { margin-top: 24px; }
    .queue-progress-label { display: flex; align-items: center; justify-content: space-between; gap: 10px; font: 700 11px 'Space Grotesk', sans-serif; text-transform: uppercase; }
    .queue-progress-label strong { color: #268d80; font-size: 20px; }
    .queue-seats { display: grid; gap: 6px; margin-top: 12px; }
    .queue-seats span { height: 8px; border-radius: 6px; background: #e0d9d3; }
    .queue-seats .filled { background: #268d80; }
    .queue-progress p { font-size: 12px; margin-top: 12px; }
    .queue-leave { display: flex; justify-content: center; align-items: center; gap: 8px; width: 100%; min-height: 48px; padding: 12px; border-radius: 12px; margin-top: 24px; color: #ae291b; background: #faf2ed; font: 700 12px 'Space Grotesk', sans-serif; cursor: pointer; }
    .queue-leave:hover { background: #ffdad6; }
    .queue-leave mat-icon { font-size: 18px; height: 18px; width: 18px; }
    @media (max-width: 420px) { .queue-card { padding: 18px; } h1 { font-size: 18px; } .queue-heading { gap: 8px; } .queue-search { width: 32px; height: 38px; } }
  `],
})
export class QueueWaitingCard implements OnInit, OnDestroy {
  status = input.required<QueueStatusUpdatePayload>();
  leaveQueue = output<void>();

  elapsedSeconds = signal<number>(0);
  private timer: ReturnType<typeof setInterval> | null = null;

  seatArray = computed(() => {
    const req = this.status().requiredCount || 2;
    return Array.from({ length: req }, (_, i) => i);
  });

  seatColumns = computed(() => Math.min(8, this.seatArray().length));

  formattedElapsed = computed(() => {
    const total = this.elapsedSeconds();
    const mins = Math.floor(total / 60)
      .toString()
      .padStart(2, '0');
    const secs = (total % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  });

  ngOnInit(): void {
    this.timer = setInterval(() => {
      this.elapsedSeconds.update((s) => s + 1);
    }, 1000);
  }

  ngOnDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
