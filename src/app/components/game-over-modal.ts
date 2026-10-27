import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Player } from '../game/deck';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-game-over-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @if (winner(); as w) {
      <div class="fixed inset-0 z-50 bg-[#1e1b18]/55 backdrop-blur-sm flex items-center justify-center p-4 select-none font-body animate-modal-in">
        <div class="w-full max-w-lg bg-[#fffdf8] border-2 border-[#E04D3A]/60 rounded-2xl shadow-[0_32px_64px_-12px_rgba(30,27,24,0.4)] overflow-hidden flex flex-col">

          <!-- Crown & Banner -->
          <div class="p-8 text-center bg-[#faf2ed] border-b border-[#e2bfb9]/60 relative overflow-hidden">
            <!-- Risograph sunburst background -->
            <div class="absolute inset-0 opacity-[0.04] pointer-events-none"
              style="background: repeating-conic-gradient(#E04D3A 0deg 10deg, transparent 10deg 20deg) center/100% 100%;">
            </div>

            <div class="relative z-10">
              <div class="w-20 h-20 rounded-2xl bg-[#ae291b] text-white flex items-center justify-center mx-auto mb-3 shadow-lg">
                <mat-icon class="text-5xl">military_tech</mat-icon>
              </div>
              <span class="typo-label-stamp font-bold uppercase tracking-widest text-[#8b4c11] bg-[#ffdcc4] px-3 py-1 rounded-full border border-[#F4A261]/50 inline-block">
                TABLETOP CHAMPION
              </span>
              <h1 class="text-4xl font-display font-black text-[#1e1b18] tracking-tight mt-3 deboss">
                {{ w.name }}
              </h1>
              <div class="flex items-center justify-center gap-2 mt-2">
                <span class="text-3xl font-display font-black text-[#E04D3A] deboss">{{ w.totalScore }}</span>
                <span class="typo-label-md uppercase font-bold text-[#8e706b]">Total Points</span>
              </div>
              <p class="typo-body-sm text-[#5a413d] mt-2">Target of {{ targetScore() }} points conquered!</p>
            </div>
          </div>

          <!-- Final Scoreboard -->
          <div class="px-6 py-4 overflow-y-auto space-y-2 max-h-56 bg-[#fffdf8]">
            <div class="typo-label-stamp font-bold uppercase tracking-wider text-[#8e706b] px-1 border-b border-[#e2bfb9]/40 pb-1.5">
              Final Standings
            </div>
            <div class="space-y-1.5">
              @for (player of sortedPlayers(); track player.id; let idx = $index) {
                <div
                  class="flex items-center justify-between p-3 rounded-xl border text-xs shadow-[0_1px_2px_rgba(30,27,24,0.06)]"
                  [class]="idx === 0 ? 'bg-[#ffdcc4]/30 border-[#a96428]/40 font-bold text-[#1e1b18]' : 'bg-[#fffdf8] border-[#e2bfb9]/60 text-[#1e1b18]'"
                >
                  <div class="flex items-center gap-2.5">
                    <span class="w-6 typo-label-md font-bold text-[#8e706b]">{{ idx + 1 }}</span>
                    <div class="w-4 h-4 rounded-full border border-white shadow-xs" [style.backgroundColor]="player.color"></div>
                    <span class="font-display font-bold">{{ player.name }}</span>
                  </div>
                  <span class="font-display font-black text-sm deboss">{{ player.totalScore }} pts</span>
                </div>
              }
            </div>
          </div>

          <!-- Footer -->
          <div class="p-6 border-t border-[#e2bfb9]/60 bg-[#faf2ed] flex items-center justify-between">
            <span class="typo-body-sm text-[#5a413d]">Total Rounds: <strong class="text-[#1e1b18]">{{ totalRounds() }}</strong></span>
            <button
              type="button"
              (click)="restart.emit()"
              class="btn-desk-primary px-6 py-3.5 flex items-center gap-2"
            >
              <mat-icon class="text-base">refresh</mat-icon>
              <span class="font-display font-black tracking-wide">PLAY AGAIN</span>
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class GameOverModal {
  winner = input<Player | null>(null);
  allPlayers = input.required<Player[]>();
  targetScore = input.required<number>();
  totalRounds = input.required<number>();
  restart = output<void>();

  sortedPlayers(): Player[] {
    return [...this.allPlayers()].sort((a, b) => b.totalScore - a.totalScore);
  }
}
