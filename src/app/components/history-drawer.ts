import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RoundHistoryEntry } from '../game/rules';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-history-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed top-16 bottom-0 right-0 w-96 max-w-[90vw] drawer-panel z-40 flex flex-col select-none font-body animate-slide-in">
      <!-- Header -->
      <div class="p-4 border-b border-[#e2bfb9]/60 flex items-center justify-between bg-[#faf2ed]">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 rounded-lg bg-[#2a9d8f] text-white flex items-center justify-center shadow-sm">
            <mat-icon class="text-lg">leaderboard</mat-icon>
          </div>
          <div>
            <h2 class="font-display font-black text-sm text-[#1e1b18] tracking-tight">Match History</h2>
            <p class="typo-label-stamp text-[#5a413d]">Round-by-round scoreboard ledger</p>
          </div>
        </div>
        <button
          type="button"
          (click)="dismiss.emit()"
          class="w-8 h-8 rounded-full bg-[#eee7e1] hover:bg-[#e0d9d3] flex items-center justify-center text-[#5a413d] hover:text-[#1e1b18] transition cursor-pointer"
          aria-label="Close history"
        >
          <mat-icon class="text-lg">close</mat-icon>
        </button>
      </div>

      <!-- History List -->
      <div class="flex-1 overflow-y-auto p-4 space-y-4 bg-[#fffdf8]">
        @if (history().length === 0) {
          <div class="text-center py-16 text-[#8e706b] typo-body-sm flex flex-col items-center gap-2">
            <mat-icon class="text-3xl text-[#e2bfb9]">history_edu</mat-icon>
            <span>No rounds completed yet.</span>
          </div>
        } @else {
          @for (round of history(); track round.roundNumber) {
            <div class="rounded-xl border border-[#e2bfb9]/60 bg-[#fffdf8] p-4 space-y-2.5 shadow-[0_1px_2px_rgba(30,27,24,0.06)]">
              <div class="flex items-center justify-between typo-body-sm font-bold border-b border-[#e2bfb9]/40 pb-2 font-display">
                <div class="flex items-center gap-2">
                  <div class="score-token text-[#E04D3A]">R{{ round.roundNumber }}</div>
                  <span class="text-[#1e1b18]">Round {{ round.roundNumber }}</span>
                </div>
                @if (round.flipSevenTriggeredBy) {
                  <span class="typo-label-stamp text-[#8b4c11] font-bold flex items-center gap-1 bg-[#ffdcc4] px-2 py-0.5 rounded">
                    <mat-icon class="text-xs text-[#F4A261]">stars</mat-icon> Flip 7: {{ round.flipSevenTriggeredBy }}
                  </span>
                } @else if (round.winnerName) {
                  <span class="typo-label-stamp text-[#5a413d]">
                    Leader: <strong class="text-[#1e1b18]">{{ round.winnerName }}</strong>
                  </span>
                }
              </div>

              <!-- Score table for this round -->
              <div class="space-y-1">
                @for (entry of round.scores; track entry.playerId) {
                  <div class="flex items-center justify-between text-xs py-1.5">
                    <div class="flex items-center gap-2">
                      <span class="font-display font-bold text-[#1e1b18]">{{ entry.playerName }}</span>
                      <span
                        class="typo-label-stamp px-1.5 py-0.5 rounded uppercase font-bold"
                        [class]="entry.status === 'banked' ? 'bg-[#2a9d8f]/15 text-[#2a9d8f]' : (entry.status === 'busted' ? 'bg-[#ffdad6] text-[#ba1a1a]' : 'bg-[#1d3557]/15 text-[#1d3557]')"
                      >
                        {{ entry.status }}
                      </span>
                    </div>
                    <div class="flex items-center gap-3">
                      <span class="font-display font-bold" [class.text-[#2a9d8f]]="entry.roundPoints > 0" [class.text-[#8e706b]]="entry.roundPoints === 0">
                        +{{ entry.roundPoints }}
                      </span>
                      <span class="typo-label-stamp text-[#8e706b] w-14 text-right">
                        ({{ entry.totalAfterRound }} pts)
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
