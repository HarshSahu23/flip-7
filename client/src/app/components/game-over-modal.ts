import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { PlayerState } from '@flip7/shared';
import { MatIconModule } from '@angular/material/icon';
import { I18nService } from '../core/i18n/i18n.service';

@Component({
  selector: 'app-game-over-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @if (winner(); as w) {
      <div class="fixed inset-0 z-50 bg-[#1e1b18]/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 select-none font-body tabular-nums">
        <div class="w-full max-w-lg max-h-[92dvh] bg-[#fff8f4] border-2 border-[#ae291b] rounded-2xl shadow-[0_25px_60px_rgba(30,27,24,0.35)] overflow-hidden flex flex-col">
          <!-- Crown & Banner -->
          <div class="p-5 sm:p-8 text-center bg-[#faf2ed] border-b border-[#e2bfb9] relative">
            <div class="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#ae291b] text-white flex items-center justify-center mx-auto mb-2.5 sm:mb-3 shadow-lg">
              <mat-icon class="text-4xl sm:text-5xl">military_tech</mat-icon>
            </div>
            <div class="text-xs font-stamp font-bold uppercase tracking-widest text-[#8b4c11]">
              {{ i18n.t('gameOver.champion') }}
            </div>
            <h1 class="text-2xl sm:text-4xl font-display font-black text-[#1e1b18] tracking-tight mt-1.5 sm:mt-2 truncate">
              {{ w.displayName }}
            </h1>
            <div class="flex items-center justify-center gap-2 mt-1.5 sm:mt-2">
              <span class="text-2xl sm:text-3xl font-display font-black text-[#ae291b]">{{ w.totalScore }}</span>
              <span class="text-xs font-stamp uppercase font-bold text-[#8e706b]">{{ i18n.t('gameOver.totalPoints') }}</span>
            </div>
            <p class="text-xs text-[#5a413d] font-stamp mt-1.5 sm:mt-2">{{ i18n.t('gameOver.targetConquered', { target: targetScore() }) }}</p>
          </div>

          <!-- Final Scoreboard -->
          <div class="px-4 sm:px-6 py-4 overflow-y-auto space-y-2 flex-1 max-h-56 bg-[#fff8f4]">
            <div class="text-[10px] font-stamp font-bold uppercase tracking-wider text-[#8e706b] px-1 border-b border-[#e2bfb9] pb-1">
              {{ i18n.t('gameOver.finalStandings') }}
            </div>
            <div class="space-y-1.5">
              @for (player of sortedPlayers(); track player.id; let idx = $index) {
                <div
                  class="flex items-center justify-between p-2.5 rounded-xl border text-xs shadow-xs"
                  [class]="idx === 0 ? 'bg-[#ffdcc4]/50 border-[#a96428] font-bold text-[#1e1b18]' : 'bg-[#fffdf8] border-[#e2bfb9] text-[#1e1b18]'"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-5 font-stamp font-bold text-[#8e706b] shrink-0">{{ idx + 1 }}</span>
                    <div class="w-3.5 h-3.5 rounded-full shrink-0" [style.backgroundColor]="player.color"></div>
                    <span class="font-display font-bold truncate">{{ player.displayName }}</span>
                  </div>
                  <span class="font-display font-black text-sm shrink-0">{{ player.totalScore }} {{ i18n.t('tile.pts') }}</span>
                </div>
              }
            </div>
          </div>

          <!-- Footer -->
          <div class="p-4 sm:p-6 border-t border-[#e2bfb9] bg-[#faf2ed] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span class="text-xs text-[#5a413d] font-stamp">{{ i18n.t('gameOver.totalRounds') }} <strong class="text-[#1e1b18]">{{ totalRounds() }}</strong></span>
            <div class="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                (click)="leave.emit()"
                class="flex-1 sm:flex-initial px-4 py-2.5 sm:py-3 rounded-xl bg-[#faf2ed] hover:bg-[#eee7e1] border border-[#e2bfb9] text-[#1e1b18] font-display font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
              >
                <mat-icon class="text-sm">home</mat-icon>
                <span>{{ i18n.t('gameOver.exitToLobby') }}</span>
              </button>
              <button
                type="button"
                (click)="restart.emit()"
                class="flex-1 sm:flex-initial px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-[#ae291b] hover:bg-[#d14230] text-white font-display font-black text-xs sm:text-sm tracking-wider uppercase shadow-[0_4px_0_rgba(143,16,7,1),0_8px_16px_rgba(174,41,27,0.3)] hover:brightness-105 active:translate-y-1 flex items-center justify-center gap-2 cursor-pointer transition-all whitespace-nowrap shrink-0"
              >
                <mat-icon class="text-base">refresh</mat-icon>
                <span>{{ i18n.t('gameOver.playAgain') }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class GameOverModal {
  readonly i18n = inject(I18nService);
  winner = input<PlayerState | null>(null);
  allPlayers = input.required<PlayerState[]>();
  targetScore = input.required<number>();
  totalRounds = input.required<number>();
  restart = output<void>();
  leave = output<void>();

  sortedPlayers(): PlayerState[] {
    return [...this.allPlayers()].sort((a, b) => b.totalScore - a.totalScore);
  }
}
