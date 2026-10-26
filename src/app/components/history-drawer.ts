import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RoundHistoryEntry } from '../game/rules';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-history-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed top-14 bottom-0 right-0 w-96 max-w-[90vw] bg-neutral-900/95 backdrop-blur-xl border-l border-neutral-700/80 shadow-2xl z-40 flex flex-col select-none">
      <!-- Header -->
      <div class="p-4 border-b border-neutral-800 flex items-center justify-between bg-neutral-950/70">
        <div class="flex items-center gap-2">
          <div class="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
            <mat-icon class="text-lg">leaderboard</mat-icon>
          </div>
          <div>
            <h2 class="font-black text-sm text-neutral-100 tracking-tight">Match History</h2>
            <p class="text-[11px] text-neutral-400">Round-by-round breakdown</p>
          </div>
        </div>
        <button
          type="button"
          (click)="dismiss.emit()"
          class="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition"
          aria-label="Close history"
        >
          <mat-icon class="text-lg">close</mat-icon>
        </button>
      </div>

      <!-- History List -->
      <div class="flex-1 overflow-y-auto p-4 space-y-4">
        @if (history().length === 0) {
          <div class="text-center py-16 text-neutral-500 text-xs">
            No rounds completed yet.
          </div>
        } @else {
          @for (round of history(); track round.roundNumber) {
            <div class="rounded-xl border border-neutral-800 bg-neutral-950/50 p-3 space-y-2">
              <div class="flex items-center justify-between text-xs font-bold border-b border-neutral-800/80 pb-1.5">
                <span class="text-amber-400">Round {{ round.roundNumber }}</span>
                @if (round.flipSevenTriggeredBy) {
                  <span class="text-[10px] text-amber-300 flex items-center gap-1">
                    <mat-icon class="text-xs">stars</mat-icon> Flip 7 by {{ round.flipSevenTriggeredBy }}
                  </span>
                } @else if (round.winnerName) {
                  <span class="text-[10px] text-neutral-400">
                    Leader: <strong class="text-white">{{ round.winnerName }}</strong>
                  </span>
                }
              </div>

              <!-- Score table for this round -->
              <div class="space-y-1">
                @for (entry of round.scores; track entry.playerId) {
                  <div class="flex items-center justify-between text-xs py-0.5">
                    <div class="flex items-center gap-2">
                      <span class="font-medium text-neutral-300">{{ entry.playerName }}</span>
                      <span
                        class="text-[9px] px-1 rounded uppercase font-bold"
                        [class]="entry.status === 'banked' ? 'bg-emerald-950 text-emerald-300' : (entry.status === 'busted' ? 'bg-rose-950 text-rose-300' : 'bg-blue-950 text-blue-300')"
                      >
                        {{ entry.status }}
                      </span>
                    </div>
                    <div class="flex items-center gap-2">
                      <span class="font-bold" [class.text-emerald-400]="entry.roundPoints > 0" [class.text-neutral-500]="entry.roundPoints === 0">
                        +{{ entry.roundPoints }}
                      </span>
                      <span class="text-[10px] text-neutral-400 font-mono w-10 text-right">
                        ({{ entry.totalAfterRound }})
                      </span>
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        }
      </div>
    </div>
  `,
})
export class HistoryDrawer {
  history = input.required<RoundHistoryEntry[]>();
  dismiss = output<void>();
}
