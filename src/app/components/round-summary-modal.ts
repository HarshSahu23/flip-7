import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Player } from '../game/deck';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-round-summary-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none">
      <div class="w-full max-w-lg bg-neutral-900 border border-neutral-750 rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <!-- Header -->
        <div class="p-6 border-b border-neutral-800 text-center bg-gradient-to-b from-neutral-850 to-neutral-900">
          <div class="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center mx-auto mb-2">
            <mat-icon class="text-2xl">emoji_events</mat-icon>
          </div>
          <h2 class="text-2xl font-black text-white tracking-tight uppercase">
            Round {{ roundNumber() }} Complete
          </h2>
          @if (flipSevenPlayer()) {
            <p class="text-xs text-amber-300 font-extrabold mt-1 flex items-center justify-center gap-1">
              <mat-icon class="text-sm">stars</mat-icon>
              <span>{{ flipSevenPlayer()?.name }} triggered FLIP 7 (+15 Bonus)!</span>
            </p>
          } @else {
            <p class="text-xs text-neutral-400 mt-1">Round banked. Points added to player totals.</p>
          }
        </div>

        <!-- Standings Table -->
        <div class="p-6 overflow-y-auto space-y-2 max-h-72">
          <div class="text-[11px] font-extrabold uppercase tracking-wider text-neutral-400 px-1 flex items-center justify-between">
            <span>Player</span>
            <div class="flex items-center gap-6">
              <span>This Round</span>
              <span class="w-16 text-right">Total Score</span>
            </div>
          </div>

          <div class="space-y-1.5">
            @for (player of sortedPlayers(); track player.id; let idx = $index) {
              <div
                class="flex items-center justify-between p-3 rounded-2xl border text-sm transition"
                [class]="idx === 0 
                  ? 'bg-amber-950/30 border-amber-500/40 text-neutral-100' 
                  : 'bg-neutral-850/60 border-neutral-800 text-neutral-300'"
              >
                <div class="flex items-center gap-3">
                  <div
                    class="w-8 h-8 rounded-xl flex items-center justify-center font-black text-white text-xs shadow-md border border-white/20"
                    [style.backgroundColor]="player.color"
                  >
                    {{ idx + 1 }}
                  </div>
                  <div>
                    <div class="font-bold text-white flex items-center gap-1.5">
                      <span>{{ player.name }}</span>
                      @if (player.hasFlipSevenBonus) {
                        <span class="text-[9px] px-1.5 rounded bg-amber-400 text-neutral-950 font-black">
                          FLIP 7
                        </span>
                      }
                    </div>
                    <span class="text-[10px] text-neutral-400 capitalize">{{ player.status }}</span>
                  </div>
                </div>

                <div class="flex items-center gap-6">
                  <span
                    class="font-black text-sm"
                    [class.text-emerald-400]="player.roundScore > 0"
                    [class.text-rose-400]="player.status === 'busted'"
                  >
                    {{ player.status === 'busted' ? '0 (Bust)' : '+' + player.roundScore }}
                  </span>
                  <span class="w-16 text-right font-black text-lg text-white">
                    {{ player.totalScore }}
                  </span>
                </div>
              </div>
            }
          </div>
        </div>

        <!-- Footer / Start Next Round -->
        <div class="p-5 border-t border-neutral-800 bg-neutral-950/80 flex items-center justify-between">
          <span class="text-xs text-neutral-400">Target to win: <strong class="text-white">{{ targetScore() }} pts</strong></span>
          <button
            type="button"
            (click)="nextRound.emit()"
            class="px-6 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-neutral-950 font-black text-sm tracking-wide shadow-lg shadow-amber-500/25 flex items-center gap-2 cursor-pointer transition active:scale-95"
          >
            <span>DEAL NEXT ROUND</span>
            <mat-icon class="text-base">play_arrow</mat-icon>
          </button>
        </div>
      </div>
    </div>
  `,
})
export class RoundSummaryModal {
  roundNumber = input.required<number>();
  targetScore = input.required<number>();
  players = input.required<Player[]>();
  nextRound = output<void>();

  flipSevenPlayer(): Player | undefined {
    return this.players().find((p) => p.hasFlipSevenBonus);
  }

  sortedPlayers(): Player[] {
    return [...this.players()].sort((a, b) => b.totalScore - a.totalScore);
  }
}
