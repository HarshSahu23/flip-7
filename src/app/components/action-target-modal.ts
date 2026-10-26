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
      <div class="fixed inset-0 z-50 bg-[#1e1b18]/65 backdrop-blur-sm flex items-center justify-center p-4 select-none font-body">
        <div class="w-full max-w-xl bg-[#fff8f4] border border-[#e2bfb9] rounded-2xl shadow-[0_20px_50px_rgba(30,27,24,0.3)] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200">
          <!-- Header with Authentic Card Reveal -->
          <div class="p-6 border-b border-[#e2bfb9] text-center bg-[#faf2ed]">
            <div class="flex justify-center mb-3">
              <app-card-view [card]="p.card" size="medium" />
            </div>
            <h2 class="text-xl font-display font-black text-[#1e1b18] tracking-tight uppercase">
              {{ title() }}
            </h2>
            <p class="text-xs text-[#5a413d] max-w-md mx-auto mt-1 leading-relaxed">
              {{ subtitle() }}
            </p>
          </div>

          <!-- Target Player Selection Grid -->
          <div class="p-6 space-y-3 max-h-72 overflow-y-auto bg-[#fff8f4]">
            <div class="text-[10px] font-stamp font-bold uppercase tracking-wider text-[#8e706b] px-1 border-b border-[#e2bfb9] pb-1">
              Select Target Player:
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              @for (player of targetablePlayers(); track player.id) {
                <button
                  type="button"
                  (click)="selectTarget.emit(player.id)"
                  class="flex items-center justify-between p-3.5 rounded-xl border text-left transition-all hover:-translate-y-0.5 active:translate-y-0.5 group cursor-pointer shadow-xs"
                  [class]="player.id === p.sourcePlayerId 
                    ? 'bg-[#ffdcc4]/40 border-[#a96428]/60 hover:border-[#ae291b]' 
                    : 'bg-[#fffdf8] border-[#e2bfb9] hover:border-[#8e706b] hover:bg-[#faf2ed]'"
                >
                  <div class="flex items-center gap-3 min-w-0">
                    <div
                      class="w-9 h-9 rounded-full flex items-center justify-center font-display font-bold text-white shadow-xs shrink-0 border border-white"
                      [style.backgroundColor]="player.color"
                    >
                      <mat-icon class="text-lg">person</mat-icon>
                    </div>
                    <div class="min-w-0">
                      <div class="font-display font-bold text-sm text-[#1e1b18] truncate flex items-center gap-1.5">
                        <span>{{ player.name }}</span>
                        @if (player.id === p.sourcePlayerId) {
                          <span class="text-[9px] px-1.5 py-0.2 rounded bg-[#ae291b] text-white font-stamp font-bold uppercase">
                            You
                          </span>
                        }
                      </div>
                      <div class="text-[11px] text-[#5a413d] font-stamp">
                        Hand: <strong class="text-[#1e1b18] font-bold">{{ player.roundScore }} pts</strong> ({{ player.roundCards.length }} cards)
                      </div>
                    </div>
                  </div>
                  <mat-icon class="text-[#8e706b] group-hover:text-[#ae291b] transition-colors">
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
