import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ActionTargetPrompt } from '../game/rules';
import { Player } from '../game/deck';
import { CardView } from './card-view';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-action-target-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardView, MatIconModule],
  template: `
    @if (prompt(); as p) {
      <div class="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 select-none">
        <div class="w-full max-w-xl bg-neutral-900 border border-neutral-750 rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
          <!-- Header -->
          <div class="p-6 border-b border-neutral-800 text-center bg-gradient-to-b from-neutral-850 to-neutral-900">
            <div class="flex justify-center mb-3">
              <app-card-view [card]="p.card" size="medium" />
            </div>
            <h2 class="text-xl font-black text-white tracking-tight uppercase">
              {{ title() }}
            </h2>
            <p class="text-xs text-neutral-300 max-w-md mx-auto mt-1 leading-relaxed">
              {{ subtitle() }}
            </p>
          </div>

          <!-- Target Player Selection Grid -->
          <div class="p-6 space-y-3 max-h-72 overflow-y-auto">
            <div class="text-[11px] font-extrabold uppercase tracking-wider text-neutral-400 px-1">
              Select Target Player:
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              @for (player of targetablePlayers(); track player.id) {
                <button
                  type="button"
                  (click)="selectTarget.emit(player.id)"
                  class="flex items-center justify-between p-3.5 rounded-2xl border text-left transition-all hover:scale-[1.02] active:scale-95 group cursor-pointer"
                  [class]="player.id === p.sourcePlayerId 
                    ? 'bg-neutral-800/80 border-amber-500/40 hover:border-amber-400 hover:bg-neutral-800' 
                    : 'bg-neutral-850/80 border-neutral-700 hover:border-neutral-500 hover:bg-neutral-800'"
                >
                  <div class="flex items-center gap-3 min-w-0">
                    <div
                      class="w-10 h-10 rounded-xl flex items-center justify-center font-black text-white shadow-md shrink-0 border border-white/20"
                      [style.backgroundColor]="player.color"
                    >
                      <mat-icon class="text-lg">person</mat-icon>
                    </div>
                    <div class="min-w-0">
                      <div class="font-bold text-sm text-white truncate flex items-center gap-1.5">
                        <span>{{ player.name }}</span>
                        @if (player.id === p.sourcePlayerId) {
                          <span class="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-extrabold border border-amber-500/40 uppercase">
                            You
                          </span>
                        }
                      </div>
                      <div class="text-[11px] text-neutral-400">
                        Hand: <strong class="text-neutral-200">{{ player.roundScore }} pts</strong> ({{ player.roundCards.length }} cards)
                      </div>
                    </div>
                  </div>

                  <mat-icon class="text-neutral-500 group-hover:text-amber-400 transition-colors">
                    arrow_forward
                  </mat-icon>
                </button>
              }
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class ActionTargetModal {
  prompt = input<ActionTargetPrompt | null>(null);
  allPlayers = input.required<Player[]>();
  selectTarget = output<string>();

  targetablePlayers(): Player[] {
    const p = this.prompt();
    if (!p) return [];
    return this.allPlayers().filter((pl) => p.validTargetIds.includes(pl.id));
  }

  title(): string {
    const p = this.prompt();
    if (!p) return 'Action Card';
    if (p.kind === 'freeze') return 'FREEZE ACTION!';
    if (p.kind === 'flip-three') return 'FLIP THREE ACTION!';
    return 'GIVE SECOND CHANCE';
  }

  subtitle(): string {
    const p = this.prompt();
    if (!p) return '';
    if (p.kind === 'freeze') {
      return 'Freeze forces any player (including yourself) to immediately bank all current round points and sit out the rest of the round.';
    }
    if (p.kind === 'flip-three') {
      return 'Forces the selected player to flip three consecutive cards one-by-one. If they bust on any card, they lose everything!';
    }
    return 'You already hold a Second Chance shield! Select another active player to receive this shield.';
  }
}
