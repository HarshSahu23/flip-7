import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { RoundHistoryEntry } from '@flip7/shared';
import { MatIconModule } from '@angular/material/icon';
import { I18nService } from '../core/i18n/i18n.service';

@Component({
  selector: 'app-history-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed top-14 bottom-0 right-0 w-96 max-w-[90vw] bg-[#fff8f4] border-l border-[#e2bfb9] shadow-[0_16px_40px_rgba(30,27,24,0.2)] z-40 flex flex-col select-none font-body tabular-nums">
      <!-- Header -->
      <div class="p-4 border-b border-[#e2bfb9] flex items-center justify-between bg-[#faf2ed]">
        <div class="flex items-center gap-2">
          <div class="w-8 h-8 rounded-lg bg-[#2a9d8f] text-white flex items-center justify-center shadow-sm">
            <mat-icon class="text-lg">leaderboard</mat-icon>
          </div>
          <div>
            <h2 class="font-display font-black text-sm text-[#1e1b18] tracking-tight">{{ i18n.t('history.title') }}</h2>
            <p class="text-[11px] text-[#5a413d] font-stamp">{{ i18n.t('history.subtitle') }}</p>
          </div>
        </div>
        <button
          type="button"
          (click)="dismiss.emit()"
          class="p-1.5 rounded-lg text-[#8e706b] hover:text-[#1e1b18] hover:bg-[#eee7e1] transition cursor-pointer"
          aria-label="Close history"
        >
          <mat-icon class="text-lg">close</mat-icon>
        </button>
      </div>

      @if (showLifetimeButton()) {
        <div class="px-4 py-2.5 bg-[#faf2ed] border-b border-[#e2bfb9] flex items-center justify-between">
          <span class="text-xs text-[#5a413d] font-medium">{{ i18n.t('history.careerLedger') }}</span>
          <button
            type="button"
            (click)="openLifetimeStats.emit()"
            class="px-3 py-1.5 rounded-lg bg-[#1d3557] hover:bg-[#152843] text-white text-xs font-stamp font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
          >
            <mat-icon class="text-sm">military_tech</mat-icon>
            <span>{{ i18n.t('history.lifetimeStats') }}</span>
          </button>
        </div>
      }

      <!-- History List -->
      <div class="flex-1 overflow-y-auto p-4 space-y-4 bg-[#fff8f4]">
        @if (history().length === 0) {
          <div class="text-center py-16 text-[#8e706b] text-xs font-stamp">
            {{ i18n.t('history.empty') }}
          </div>
        } @else {
          @for (round of history(); track round.roundNumber) {
            <div class="rounded-xl border border-[#e2bfb9] bg-[#fffdf8] p-3 space-y-2 shadow-xs">
              <div class="flex items-center justify-between text-xs font-bold border-b border-[#e2bfb9] pb-1.5 font-display">
                <span class="text-[#ae291b]">{{ i18n.t('history.round', { round: round.roundNumber }) }}</span>
                @if (round.reason === 'FLIP_7_ACHIEVED' || round.flipSevenTriggeredBy) {
                  <span class="text-[10px] text-[#8b4c11] font-stamp font-bold flex items-center gap-1">
                    <mat-icon class="text-xs text-[#f4a261]">stars</mat-icon>
                    Flip 7: {{ round.flipSevenTriggeredBy || 'Achieved' }}
                  </span>
                } @else if (round.winnerName) {
                  <span class="text-[10px] text-[#5a413d] font-stamp">
                    {{ i18n.t('history.top') }} <strong class="text-[#1e1b18]">{{ round.winnerName }}</strong>
                  </span>
                }
              </div>

              <!-- Score table for this round -->
              <div class="space-y-1">
                @for (entry of round.playerResults; track entry.playerId) {
                  <div class="flex items-center justify-between text-xs py-1">
                    <div class="flex items-center gap-2">
                      <span class="font-bold text-[#1e1b18]">{{ entry.displayName }}</span>
                      <span class="text-[10px] text-[#8e706b] font-stamp">
                        · {{ entry.status }}
                      </span>
                    </div>
                    <div class="flex items-center gap-2">
                      <span
                        class="font-display font-bold"
                        [class.text-[#2a9d8f]]="entry.roundPoints > 0"
                        [class.text-[#8e706b]]="entry.roundPoints === 0"
                      >
                        +{{ entry.roundPoints }}
                      </span>
                      <span class="text-[10px] text-[#8e706b] font-stamp w-14 text-right">
                        ({{ entry.totalScoreAfterRound }} {{ i18n.t('tile.pts') }})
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
  readonly i18n = inject(I18nService);
  history = input.required<RoundHistoryEntry[]>();
  showLifetimeButton = input<boolean>(false);
  dismiss = output<void>();
  openLifetimeStats = output<void>();
}
