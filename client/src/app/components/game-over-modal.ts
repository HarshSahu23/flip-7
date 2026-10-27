import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { PlayerState } from '@flip7/shared';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-game-over-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @if (winner(); as w) {
      <div class="fixed inset-0 z-50 bg-[#1e1b18]/65 backdrop-blur-sm flex items-center justify-center p-4 select-none font-body tabular-nums">
        <div class="w-full max-w-lg bg-[#fff8f4] border-2 border-[#ae291b] rounded-2xl shadow-[0_25px_60px_rgba(30,27,24,0.35)] overflow-hidden flex flex-col">
          <!-- Crown & Banner -->
          <div class="p-8 text-center bg-[#faf2ed] border-b border-[#e2bfb9] relative">
            <div class="w-20 h-20 rounded-2xl bg-[#ae291b] text-white flex items-center justify-center mx-auto mb-3 shadow-lg">
              <mat-icon class="text-5xl">military_tech</mat-icon>
            </div>
            <div class="text-xs font-stamp font-bold uppercase tracking-widest text-[#8b4c11]">
              Tabletop Champion
            </div>
            <h1 class="text-4xl font-display font-black text-[#1e1b18] tracking-tight mt-2">
              {{ w.displayName }}
            </h1>
            <div class="flex items-center justify-center gap-2 mt-2">
              <span class="text-3xl font-display font-black text-[#ae291b]">{{ w.totalScore }}</span>
              <span class="text-xs font-stamp uppercase font-bold text-[#8e706b]">Total Points</span>
            </div>
            <p class="text-xs text-[#5a413d] font-stamp mt-2">Target of {{ targetScore() }} points conquered!</p>
          </div>

          <!-- Final Scoreboard -->
          <div class="px-6 py-4 overflow-y-auto space-y-2 max-h-56 bg-[#fff8f4]">
            <div class="text-[10px] font-stamp font-bold uppercase tracking-wider text-[#8e706b] px-1 border-b border-[#e2bfb9] pb-1">
              Final Standings
            </div>
            <div class="space-y-1.5">
              @for (player of sortedPlayers(); track player.id; let idx = $index) {
                <div
                  class="flex items-center justify-between p-2.5 rounded-xl border text-xs shadow-xs"
                  [class]="idx === 0 ? 'bg-[#ffdcc4]/50 border-[#a96428] font-bold text-[#1e1b18]' : 'bg-[#fffdf8] border-[#e2bfb9] text-[#1e1b18]'"
                >
                  <div class="flex items-center gap-2.5">
                    <span class="w-5 font-stamp font-bold text-[#8e706b]">{{ idx + 1 }}</span>
                    <div class="w-3.5 h-3.5 rounded-full" [style.backgroundColor]="player.color"></div>
                    <span class="font-display font-bold">{{ player.displayName }}</span>
                  </div>
                  <span class="font-display font-black text-sm">{{ player.totalScore }} pts</span>
                </div>
              }
            </div>
          </div>

          <!-- Footer -->
          <div class="p-6 border-t border-[#e2bfb9] bg-[#faf2ed] flex items-center justify-between gap-3">
            <span class="text-xs text-[#5a413d] font-stamp">Total Rounds: <strong class="text-[#1e1b18]">{{ totalRounds() }}</strong></span>
            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="leave.emit()"
                class="px-4 py-3 rounded-xl bg-[#faf2ed] hover:bg-[#eee7e1] border border-[#e2bfb9] text-[#1e1b18] font-display font-bold text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
              >
                <mat-icon class="text-sm">home</mat-icon>
                <span>Exit to Lobby</span>
              </button>
              <button
                type="button"
                (click)="restart.emit()"
                class="px-6 py-3 rounded-xl bg-[#ae291b] hover:bg-[#d14230] text-white font-display font-black text-sm tracking-wider uppercase shadow-[0_4px_0_rgba(143,16,7,1),0_8px_16px_rgba(174,41,27,0.3)] hover:brightness-105 active:translate-y-1 flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap shrink-0"
              >
                <mat-icon class="text-base">refresh</mat-icon>
                <span>Play Again</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class GameOverModal {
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
