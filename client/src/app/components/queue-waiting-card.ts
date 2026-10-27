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
    <div class="w-full max-w-lg mx-auto bg-[#fffdf8] border border-[#ae291b]/50 rounded-2xl p-6 shadow-[0_12px_32px_rgba(30,27,24,0.12)] flex flex-col gap-5 tabular-nums">
      <div class="flex items-start justify-between gap-4">
        <div class="flex items-center gap-3">
          <div class="w-11 h-11 rounded-xl bg-[#ae291b] text-white flex items-center justify-center shadow-sm shrink-0">
            <mat-icon class="text-2xl animate-spin">autorenew</mat-icon>
          </div>
          <div>
            <h3 class="font-display font-black text-base text-[#1e1b18] tracking-tight">
              Searching for Matchmaking Table
            </h3>
            <p class="text-xs text-[#5a413d] font-stamp mt-0.5">
              Target Points: <strong class="text-[#1e1b18]">{{ status().targetPoints }}</strong>
              <span aria-hidden="true"> · </span>
              Room Size: <strong class="text-[#1e1b18]">{{ status().maxPlayers }} Players</strong>
            </p>
          </div>
        </div>

        <div class="text-right shrink-0">
          <div class="text-[10px] font-stamp uppercase tracking-wider text-[#8e706b]">Elapsed</div>
          <div class="font-stamp font-bold text-base text-[#1e1b18]">{{ formattedElapsed() }}</div>
        </div>
      </div>

      <!-- Live Players Found Progress -->
      <div class="p-4 rounded-xl bg-[#faf2ed] border border-[#e2bfb9]">
        <div class="flex items-center justify-between text-xs mb-2">
          <span class="font-stamp font-bold uppercase tracking-wider text-[#5a413d]">
            Players Found
          </span>
          <span class="font-display font-black text-base text-[#ae291b]">
            {{ status().currentCount }} / {{ status().requiredCount }}
          </span>
        </div>

        <!-- Seat Slots -->
        <div class="grid gap-2" [style.gridTemplateColumns]="'repeat(' + status().requiredCount + ', minmax(0, 1fr))'">
          @for (slot of seatArray(); track slot) {
            <div
              class="h-2.5 rounded-full transition-all duration-200"
              [class]="slot < status().currentCount ? 'bg-[#ae291b]' : 'bg-[#e0d9d3]'"
            ></div>
          }
        </div>

        <p class="text-[11px] text-[#5a413d] mt-2.5 leading-relaxed">
          Match starts automatically as soon as all {{ status().requiredCount }} seats are filled in bucket
          <span class="font-stamp font-bold text-[#1e1b18]">{{ status().bucketKey }}</span>.
        </p>
      </div>

      <div class="flex items-center justify-end">
        <button
          type="button"
          (click)="leaveQueue.emit()"
          class="px-4 py-2 rounded-xl bg-[#faf2ed] hover:bg-[#ffdad6] border border-[#e2bfb9] hover:border-[#ba1a1a]/40 text-[#ba1a1a] font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
        >
          <mat-icon class="text-sm">close</mat-icon>
          <span>Leave Queue</span>
        </button>
      </div>
    </div>
  `,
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
