import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  output,
  signal,
} from '@angular/core';
import { PlayerHistoryResponse } from '@flip7/shared';
import { AuthService } from '../core/auth/auth.service';
import { MatIconModule } from '@angular/material/icon';
import { I18nService } from '../core/i18n/i18n.service';

@Component({
  selector: 'app-lifetime-stats-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed inset-0 z-50 bg-[#1e1b18]/60 backdrop-blur-sm flex items-center justify-center p-4 select-none font-body tabular-nums">
      <div class="w-full max-w-2xl bg-[#fff8f4] border border-[#e2bfb9] rounded-2xl shadow-[0_20px_50px_rgba(30,27,24,0.3)] overflow-hidden flex flex-col max-h-[88vh]">
        <!-- Header -->
        <div class="px-6 py-4 border-b border-[#e2bfb9] bg-[#faf2ed] flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-[#1d3557] text-white flex items-center justify-center shadow-sm">
              <mat-icon class="text-2xl">military_tech</mat-icon>
            </div>
            <div>
              <h2 class="text-lg font-display font-black text-[#1e1b18] tracking-tight">
                {{ i18n.t('stats.title') }}
              </h2>
            </div>
          </div>
          <button
            type="button"
            (click)="dismiss.emit()"
            class="p-2 rounded-xl text-[#8e706b] hover:text-[#1e1b18] hover:bg-[#eee7e1] transition cursor-pointer"
            aria-label="Close stats"
          >
            <mat-icon class="text-lg">close</mat-icon>
          </button>
        </div>

        <div class="p-6 overflow-y-auto space-y-6 flex-1 bg-[#fff8f4]">
          @if (loading()) {
            <div class="py-16 text-center text-xs font-stamp text-[#8e706b] flex flex-col items-center gap-2">
              <mat-icon class="text-2xl animate-spin text-[#ae291b]">sync</mat-icon>
              <span>{{ i18n.t('stats.loading') }}</span>
            </div>
          } @else if (data(); as d) {
            <!-- KPI Grid -->
            @if (d.profile; as prof) {
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div class="p-3.5 rounded-xl bg-[#fffdf8] border border-[#e2bfb9]">
                  <div class="text-[10px] font-stamp uppercase tracking-wider text-[#8e706b]">{{ i18n.t('stats.gamesPlayed') }}</div>
                  <div class="text-2xl font-display font-black text-[#1e1b18] mt-1">{{ prof.gamesPlayed }}</div>
                </div>
                <div class="p-3.5 rounded-xl bg-[#fffdf8] border border-[#e2bfb9]">
                  <div class="text-[10px] font-stamp uppercase tracking-wider text-[#8e706b]">{{ i18n.t('stats.matchesWon') }}</div>
                  <div class="text-2xl font-display font-black text-[#2a9d8f] mt-1">{{ prof.gamesWon }}</div>
                </div>
                <div class="p-3.5 rounded-xl bg-[#fffdf8] border border-[#e2bfb9]">
                  <div class="text-[10px] font-stamp uppercase tracking-wider text-[#8e706b]">{{ i18n.t('stats.bestRound') }}</div>
                  <div class="text-2xl font-display font-black text-[#ae291b] mt-1">{{ prof.highestRoundScore }} {{ i18n.t('tile.pts') }}</div>
                </div>
                <div class="p-3.5 rounded-xl bg-[#fffdf8] border border-[#e2bfb9]">
                  <div class="text-[10px] font-stamp uppercase tracking-wider text-[#8e706b]">{{ i18n.t('stats.flip7Bonuses') }}</div>
                  <div class="text-2xl font-display font-black text-[#8b4c11] mt-1">{{ prof.flip7BonusesAchieved }}</div>
                </div>
              </div>
            }

            <!-- Recent Matches Table -->
            <div class="space-y-2.5">
              <h3 class="text-xs font-stamp font-bold uppercase tracking-wider text-[#5a413d] border-b border-[#e2bfb9] pb-1.5">
                {{ i18n.t('stats.recentMatches') }}
              </h3>

              @if (d.recentMatches.length === 0) {
                <div class="p-8 rounded-xl border border-dashed border-[#e2bfb9] text-center text-xs text-[#8e706b] font-stamp">
                  {{ i18n.t('stats.noMatches') }}
                </div>
              } @else {
                <div class="space-y-2">
                  @for (match of d.recentMatches; track match.id) {
                    <div class="p-3.5 rounded-xl bg-[#fffdf8] border border-[#e2bfb9] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div class="text-xs font-display font-bold text-[#1e1b18]">
                          {{ i18n.t('nav.room', { id: match.roomCode }) }}
                          <span class="text-[#8e706b] font-stamp font-normal">
                            · {{ match.targetPoints }} Pts · {{ match.roundsPlayed }} Rounds
                          </span>
                        </div>
                        <div class="text-[11px] text-[#5a413d] mt-1 flex flex-wrap items-center gap-2">
                          @for (st of match.finalStandings; track st.uid; let idx = $index) {
                            <span>
                              {{ idx + 1 }}. <strong class="text-[#1e1b18]">{{ st.displayName }}</strong> ({{ st.totalScore }})
                            </span>
                          }
                        </div>
                      </div>
                      <div class="text-[10px] font-stamp text-[#8e706b] shrink-0">
                        {{ formatDate(match.completedAt) }}
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          }
        </div>

        <div class="px-6 py-4 border-t border-[#e2bfb9] bg-[#faf2ed] flex justify-end">
          <button
            type="button"
            (click)="dismiss.emit()"
            class="px-5 py-2 rounded-xl bg-[#1e1b18] text-white font-display font-bold text-xs uppercase tracking-wider cursor-pointer transition"
          >
            {{ i18n.t('stats.close') }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class LifetimeStatsModal implements OnInit {
  readonly i18n = inject(I18nService);
  private authService = inject(AuthService);
  dismiss = output<void>();

  loading = signal<boolean>(true);
  data = signal<PlayerHistoryResponse | null>(null);

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    const res = await this.authService.fetchMyLifetimeHistory();
    this.data.set(res);
    this.loading.set(false);
  }

  formatDate(iso: string): string {
    try {
      return new Date(iso).toLocaleDateString(this.i18n.locale(), {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  }
}
