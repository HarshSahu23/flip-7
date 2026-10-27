import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Player } from '../game/deck';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-round-summary-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 bg-[#1e1b18]/50 backdrop-blur-sm flex items-center justify-center p-4 select-none font-body animate-modal-in">
      <div class="w-full max-w-lg bg-[#fffdf8] border border-[#e2bfb9]/60 rounded-2xl shadow-[0_32px_64px_-12px_rgba(30,27,24,0.35)] overflow-hidden flex flex-col">

        <!-- Brass Grommet -->
        <div class="absolute -top-3 left-1/2 transform -translate-x-1/2 w-6 h-6 rounded-full bg-[#eee7e1] shadow-inner flex items-center justify-center z-10">
          <div class="w-3 h-3 rounded-full bg-[#8b4c11]"></div>
        </div>

        <!-- Header -->
        <div class="p-6 border-b border-[#e2bfb9]/60 text-center bg-[#faf2ed]">
          <div class="w-12 h-12 rounded-xl bg-[#ae291b] text-white flex items-center justify-center mx-auto mb-3 shadow-md">
            <mat-icon class="text-2xl">emoji_events</mat-icon>
          </div>
          <h2 class="text-2xl font-display font-black text-[#1e1b18] tracking-tight uppercase">
            Round {{ roundNumber() }} Complete
          </h2>
          @if (flipSevenPlayer()) {
            <p class="typo-label-stamp text-[#8b4c11] font-bold mt-2 flex items-center justify-center gap-1">
              <mat-icon class="text-sm text-[#F4A261]">stars</mat-icon>
              <span>{{ flipSevenPlayer()?.name }} triggered FLIP 7 (+15 Bonus)!</span>
            </p>
          } @else {
            <p class="typo-body-sm text-[#5a413d] mt-1.5">Round banked. Points added to player ledger.</p>
          }
        </div>

        <!-- Standings Table -->
        <div class="p-6 overflow-y-auto space-y-2 max-h-72 bg-[#fffdf8]">
          <div class="typo-label-stamp font-bold uppercase tracking-wider text-[#8e706b] px-1 flex items-center justify-between border-b border-[#e2bfb9]/40 pb-1.5">
            <span>Player</span>
            <div class="flex items-center gap-6">
              <span>This Round</span>
              <span class="w-16 text-right">Total Score</span>
            </div>
          </div>

          <div class="space-y-1.5">
            @for (player of sortedPlayers(); track player.id; let idx = $index) {
              <div
                class="flex items-center justify-between p-3.5 rounded-xl border text-sm transition shadow-[0_1px_2px_rgba(30,27,24,0.06)]"
                [class]="idx === 0
                  ? 'bg-[#ffdcc4]/30 border-[#a96428]/40 text-[#1e1b18]'
                  : 'bg-[#fffdf8] border-[#e2bfb9]/60 text-[#1e1b18]'"
              >
                <div class="flex items-center gap-3">
                  <div
                    class="w-9 h-9 rounded-full flex items-center justify-center font-display font-black text-white text-xs shadow-sm border-2 border-white"
                    [style.backgroundColor]="player.color"
                  >
                    {{ idx + 1 }}
                  </div>
                  <div>
                    <div class="font-display font-bold text-[#1e1b18] flex items-center gap-1.5">
                      <span>{{ player.name }}</span>
                      @if (player.hasFlipSevenBonus) {
                        <span class="typo-label-stamp px-1.5 py-0.5 rounded bg-[#E04D3A] text-white font-bold">
                          FLIP 7
                        </span>
                      }
                    </div>
                    <span class="typo-label-stamp text-[#8e706b] uppercase">{{ player.status }}</span>
                  </div>
                </div>

                <div class="flex items-center gap-6">
                  <span
                    class="font-display font-black text-sm"
                    [class.text-[#2a9d8f]]="player.roundScore > 0"
                    [class.text-[#ba1a1a]]="player.status === 'busted'"
                  >
                    {{ player.status === 'busted' ? '0 (Bust)' : '+' + player.roundScore }}
                  </span>
                  <span class="w-16 text-right font-display font-black text-lg text-[#1e1b18] deboss">
                    {{ player.totalScore }}
                  </span>
                </div>
              </div>
            }
          </div>
        </div>

        <!-- Footer -->
        <div class="p-5 border-t border-[#e2bfb9]/60 bg-[#faf2ed] flex items-center justify-between">
          <span class="typo-body-sm text-[#5a413d]">Target: <strong class="text-[#1e1b18]">{{ targetScore() }} PTS</strong></span>
          <button
            type="button"
            (click)="nextRound.emit()"
            class="btn-desk-primary px-6 py-3 flex items-center gap-2"
          >
            <span class="font-display font-black tracking-wide">DEAL NEXT ROUND</span>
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
