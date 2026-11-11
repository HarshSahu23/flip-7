import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { MatIconModule } from '@angular/material/icon';
import { PlayerState } from '@flip7/shared';
import { I18nService } from '../core/i18n/i18n.service';

@Component({
  selector: 'app-leaderboard-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, A11yModule],
  template: `
    <section class="fixed top-14 sm:top-16 bottom-0 right-0 w-96 max-w-[94vw] bg-[#fff8f4] border-l border-[#e2bfb9] shadow-xl z-40 flex flex-col font-body tabular-nums"
      role="dialog" aria-modal="true" aria-labelledby="leaderboard-title" cdkTrapFocus [cdkTrapFocusAutoCapture]="true"
      (keydown.escape)="dismiss.emit(); $event.stopPropagation()">
      <div class="p-4 border-b border-[#e2bfb9] flex items-center justify-between bg-[#faf2ed]">
        <div>
          <h2 id="leaderboard-title" class="font-display font-black text-base">{{ i18n.t('leaderboard.title') }}</h2>
          <p class="text-[11px] text-[#8e706b] mt-1">{{ i18n.t('leaderboard.subtitle', { round: roundNumber(), target: targetPoints() }) }}</p>
        </div>
        <button type="button" (click)="dismiss.emit()" aria-label="Close leaderboard" class="p-2 rounded-lg hover:bg-[#eee7e1] cursor-pointer">
          <mat-icon>close</mat-icon>
        </button>
      </div>
      <div class="p-4 overflow-y-auto space-y-3">
        <p class="text-[11px] text-[#8e706b]">{{ i18n.t('leaderboard.note') }}</p>
        <ol class="space-y-2">
          @for (entry of standings(); track entry.player.id) {
            <li class="flex items-center gap-3 rounded-xl border border-[#e2bfb9]/70 bg-[#fffdf8] p-3" [class.bg-[#fff0da]]="entry.rank === 1">
              <span class="w-6 shrink-0 font-display font-black text-[#8b4c11] text-center">{{ entry.rank }}</span>
              <span class="w-2 h-8 rounded-full shrink-0" [style.backgroundColor]="entry.player.color"></span>
              <div class="flex-1 min-w-0">
                <strong class="block truncate text-sm">{{ entry.player.displayName }}</strong>
                <span class="text-[10px] text-[#8e706b]">
                  {{ entry.player.status === 'ACTIVE' ? i18n.t('leaderboard.inHand', { score: entry.player.roundScore }) : entry.player.status === 'FROZEN' ? i18n.t('tile.frozen') : entry.player.status === 'BUSTED' ? 'Busted' : i18n.t('tile.banked') }}
                </span>
              </div>
              <div class="text-right shrink-0"><strong class="font-display font-black text-xl">{{ entry.player.totalScore }}</strong><span class="ml-1 text-[10px] text-[#8e706b]">{{ i18n.t('tile.pts') }}</span></div>
            </li>
          }
        </ol>
      </div>
    </section>
  `,
})
export class LeaderboardDrawer {
  readonly i18n = inject(I18nService);
  players = input.required<PlayerState[]>();
  targetPoints = input(200);
  roundNumber = input(1);
  dismiss = output<void>();
  standings = computed(() => {
    const players = [...this.players()].sort((a, b) => b.totalScore - a.totalScore);
    return players.map((player) => ({ player, rank: players.findIndex((p) => p.totalScore === player.totalScore) + 1 }));
  });
}
