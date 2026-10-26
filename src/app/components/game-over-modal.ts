import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Player } from '../game/deck';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-game-over-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @if (winner(); as w) {
      <div class="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 select-none">
        <div class="w-full max-w-lg bg-neutral-900 border-2 border-amber-400/80 rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-90 duration-300">
          <!-- Crown & Banner -->
          <div class="p-8 text-center bg-gradient-to-b from-amber-500/30 via-neutral-900 to-neutral-900 relative">
            <div class="w-20 h-20 rounded-3xl bg-amber-400 text-neutral-950 flex items-center justify-center mx-auto mb-3 shadow-xl shadow-amber-400/30">
              <mat-icon class="text-5xl">military_tech</mat-icon>
            </div>

            <span class="text-xs font-black uppercase tracking-widest text-amber-400 bg-amber-400/20 px-3 py-1 rounded-full border border-amber-400/40">
              MATCH CHAMPION
            </span>

            <h1 class="text-4xl font-black text-white tracking-tight mt-3">
              {{ w.name }}
            </h1>

            <div class="flex items-center justify-center gap-2 mt-2">
              <span class="text-3xl font-black text-amber-400">{{ w.totalScore }}</span>
              <span class="text-sm uppercase font-extrabold text-neutral-300">Total Points</span>
            </div>

            <p class="text-xs text-neutral-400 mt-2">Target of {{ targetScore() }} points conquered!</p>
          </div>

          <!-- Final Scoreboard -->
          <div class="px-6 py-4 overflow-y-auto space-y-2 max-h-56">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-neutral-400 px-1">
              Final Standings
            </div>

            <div class="space-y-1.5">
              @for (player of sortedPlayers(); track player.id; let idx = $index) {
                <div
                  class="flex items-center justify-between p-2.5 rounded-xl border text-xs"
                  [class]="idx === 0 ? 'bg-amber-500/20 border-amber-400/60 font-bold text-white' : 'bg-neutral-850 border-neutral-800 text-neutral-300'"
                >
                  <div class="flex items-center gap-2.5">
                    <span class="w-5 font-black text-neutral-400">{{ idx + 1 }}</span>
                    <div class="w-3 h-3 rounded-full" [style.backgroundColor]="player.color"></div>
                    <span>{{ player.name }}</span>
                  </div>
                  <span class="font-black text-sm">{{ player.totalScore }} pts</span>
                </div>
              }
            </div>
          </div>

          <!-- Footer -->
          <div class="p-6 border-t border-neutral-800 bg-neutral-950 flex items-center justify-between">
            <span class="text-xs text-neutral-400">Total Rounds: <strong class="text-white">{{ totalRounds() }}</strong></span>
            <button
              type="button"
              (click)="restart.emit()"
              class="px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black text-sm tracking-wide shadow-lg shadow-amber-500/25 flex items-center gap-2 cursor-pointer transition active:scale-95"
            >
              <mat-icon class="text-base">refresh</mat-icon>
              <span>PLAY AGAIN</span>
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
