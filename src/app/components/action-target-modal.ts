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
      <div class="fixed inset-0 z-50 bg-[#1e1b18]/50 backdrop-blur-sm flex items-center justify-center p-4 select-none font-body animate-modal-in">
        <div class="w-full max-w-xl bg-[#fffdf8] border border-[#e2bfb9]/60 rounded-2xl shadow-[0_32px_64px_-12px_rgba(30,27,24,0.35)] overflow-hidden flex flex-col">
          <!-- Header with Card Reveal -->
          <div class="p-6 border-b border-[#e2bfb9]/60 text-center bg-[#faf2ed]">
            <div class="flex justify-center mb-3">
              <app-card-view [card]="p.card" size="medium" />
            </div>
            <h2 class="text-xl font-display font-black text-[#1e1b18] tracking-tight uppercase">
              {{ title() }}
            </h2>
            <p class="typo-body-sm text-[#5a413d] max-w-md mx-auto mt-1.5 leading-relaxed">
              {{ subtitle() }}
            </p>
          </div>

          <!-- Target Player Selection Grid -->
          <div class="p-6 space-y-3 max-h-72 overflow-y-auto bg-[#fffdf8]">
            <div class="typo-label-stamp font-bold uppercase tracking-wider text-[#8e706b] px-1 border-b border-[#e2bfb9]/40 pb-1.5">
              Select Target Player:
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              @for (player of targetablePlayers(); track player.id) {
                <button
                  type="button"
                  (click)="selectTarget.emit(player.id)"
                  class="flex items-center justify-between p-4 rounded-xl border transition-all hover:-translate-y-0.5 active:translate-y-0.5 group cursor-pointer"
                  [class]="player.id === p.sourcePlayerId
                    ? 'bg-[#ffdcc4]/30 border-[#a96428]/50 hover:border-[#E04D3A] shadow-md'
                    : 'bg-[#fffdf8] border-[#e2bfb9]/60 hover:border-[#8e706b] hover:bg-[#faf2ed] shadow-[0_1px_2px_rgba(30,27,24,0.06)]'"
                >
                  <div class="flex items-center gap-3 min-w-0">
                    <div
                      class="w-10 h-10 rounded-full flex items-center justify-center font-display font-bold text-sm text-white shadow-sm shrink-0 border-2 border-white"
                      [style.backgroundColor]="player.color"
                    >
                      {{ player.name.charAt(0).toUpperCase() }}
                    </div>
                    <div class="min-w-0">
                      <div class="font-display font-bold text-sm text-[#1e1b18] truncate flex items-center gap-1.5">
                        <span>{{ player.name }}</span>
                        @if (player.id === p.sourcePlayerId) {
                          <span class="typo-label-stamp px-1.5 py-0.5 rounded bg-[#E04D3A] text-white font-bold uppercase">
                            You
                          </span>
                        }
                      </div>
                      <div class="typo-label-stamp text-[#5a413d]">
                        Hand: <strong class="text-[#1e1b18] font-bold">{{ player.roundScore }} pts</strong> ({{ player.roundCards.length }} cards)
                      </div>
                    </div>
                  </div>
                  <mat-icon class="text-[#8e706b] group-hover:text-[#E04D3A] transition-colors text-lg">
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
