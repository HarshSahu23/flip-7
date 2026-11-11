import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { PlayerState } from '@flip7/shared';
import { MatIconModule } from '@angular/material/icon';
import { I18nService } from '../core/i18n/i18n.service';

@Component({
  selector: 'app-round-summary-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 bg-[#1e1b18]/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 select-none font-body tabular-nums">
      <div class="w-full max-w-lg max-h-[92dvh] bg-[#fff8f4] border border-[#e2bfb9] rounded-2xl shadow-[0_20px_50px_rgba(30,27,24,0.3)] overflow-hidden flex flex-col">
        <!-- Header -->
        <div class="p-4 sm:p-6 border-b border-[#e2bfb9] text-center bg-[#faf2ed]">
          <div class="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#ae291b] text-white flex items-center justify-center mx-auto mb-2 shadow-sm">
            <mat-icon class="text-xl sm:text-2xl">emoji_events</mat-icon>
          </div>
          <h2 class="text-xl sm:text-2xl font-display font-black text-[#1e1b18] tracking-tight uppercase">
            {{ i18n.t('roundSummary.title', { round: roundNumber() }) }}
          </h2>
          @if (flipSevenPlayer()) {
            <p class="text-xs text-[#8b4c11] font-stamp font-bold mt-1 flex items-center justify-center gap-1">
              <mat-icon class="text-sm text-[#f4a261]">stars</mat-icon>
              <span>{{ i18n.t('roundSummary.flip7Triggered', { player: flipSevenPlayer()?.displayName || '' }) }}</span>
            </p>
          } @else {
            <p class="text-xs text-[#5a413d] mt-1 font-stamp">{{ i18n.t('roundSummary.bankedNote') }}</p>
          }
        </div>

        <!-- Standings Table -->
        <div class="p-4 sm:p-6 overflow-y-auto space-y-2 flex-1 max-h-72 bg-[#fff8f4]">
          <div class="text-[10px] font-stamp font-bold uppercase tracking-wider text-[#8e706b] px-1 flex items-center justify-between border-b border-[#e2bfb9] pb-1">
            <span>{{ i18n.t('roundSummary.player') }}</span>
            <div class="flex items-center gap-4 sm:gap-6">
              <span>{{ i18n.t('roundSummary.thisRound') }}</span>
              <span class="w-14 sm:w-16 text-right">{{ i18n.t('roundSummary.totalScore') }}</span>
            </div>
          </div>

          <div class="space-y-1.5">
            @for (player of sortedPlayers(); track player.id; let idx = $index) {
              <div
                class="flex items-center justify-between p-2.5 sm:p-3 rounded-xl border text-sm transition shadow-xs"
                [class]="idx === 0 
                  ? 'bg-[#ffdcc4]/40 border-[#a96428]/50 text-[#1e1b18]' 
                  : 'bg-[#fffdf8] border-[#e2bfb9] text-[#1e1b18]'"
              >
                <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div
                    class="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center font-display font-black text-white text-xs shadow-xs border border-white shrink-0"
                    [style.backgroundColor]="player.color"
                  >
                    {{ idx + 1 }}
                  </div>
                  <div class="min-w-0">
                    <div class="font-display font-bold text-[#1e1b18] flex items-center gap-1.5 truncate">
                      <span class="truncate">{{ player.displayName }}</span>
                      @if (player.hasFlipSevenBonus || player.status === 'FLIP_7_WINNER') {
                        <span class="text-[10px] font-stamp font-bold text-[#ae291b] shrink-0">
                          · FLIP 7
                        </span>
                      }
                    </div>
                    <span class="text-[10px] text-[#8e706b] font-stamp uppercase">{{ player.status }}</span>
                  </div>
                </div>

                <div class="flex items-center gap-4 sm:gap-6 shrink-0">
                  <span
                    class="font-display font-black text-xs sm:text-sm"
                    [class.text-[#2a9d8f]]="player.roundScore > 0"
                    [class.text-[#ba1a1a]]="player.status === 'BUSTED'"
                  >
                    {{ player.status === 'BUSTED' ? i18n.t('roundSummary.zeroBust') : '+' + player.roundScore }}
                  </span>
                  <span class="w-14 sm:w-16 text-right font-display font-black text-base sm:text-lg text-[#1e1b18]">
                    {{ player.totalScore }}
                  </span>
                </div>
              </div>
            }
          </div>
        </div>

        <!-- Footer / Start Next Round -->
        <div class="p-4 sm:p-5 border-t border-[#e2bfb9] bg-[#faf2ed] flex items-center justify-between gap-3">
          <span class="text-xs text-[#5a413d] font-stamp">{{ i18n.t('roundSummary.target') }} <strong class="text-[#1e1b18]">{{ targetScore() }} PTS</strong></span>
          <button
            type="button"
            (click)="nextRound.emit()"
            class="px-4 sm:px-6 py-2.5 rounded-xl bg-[#ae291b] hover:bg-[#d14230] text-white font-display font-black text-xs sm:text-sm tracking-wider uppercase shadow-[0_4px_0_rgba(143,16,7,1),0_8px_16px_rgba(174,41,27,0.3)] hover:brightness-105 active:translate-y-1 flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap shrink-0"
          >
            <span>{{ i18n.t('roundSummary.dealNextRound') }}</span>
            <mat-icon class="text-base">play_arrow</mat-icon>
          </button>
        </div>
      </div>
    </div>
  `,
})
export class RoundSummaryModal {
  readonly i18n = inject(I18nService);
  roundNumber = input.required<number>();
  targetScore = input.required<number>();
  players = input.required<PlayerState[]>();
  nextRound = output<void>();

  flipSevenPlayer(): PlayerState | undefined {
    return this.players().find((p) => p.hasFlipSevenBonus || p.status === 'FLIP_7_WINNER');
  }

  sortedPlayers(): PlayerState[] {
    return [...this.players()].sort((a, b) => b.totalScore - a.totalScore);
  }
}
