import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { PendingActionInterrupt, PlayerState } from '@flip7/shared';
import { CardView } from './card-view';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-action-target-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CardView, MatIconModule],
  template: `
    @if (interrupt(); as p) {
      <div class="fixed inset-0 z-50 bg-[#1e1b18]/65 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 select-none font-body">
        <div class="w-full max-w-xl max-h-[92dvh] bg-[#fff8f4] border border-[#e2bfb9] rounded-2xl shadow-[0_20px_50px_rgba(30,27,24,0.3)] overflow-hidden flex flex-col">
          <!-- Header with Authentic Card Reveal -->
          <div class="action-modal-header p-4 sm:p-6 shrink-0 border-b border-[#e2bfb9] text-center bg-[#faf2ed]">
            <div class="flex justify-center mb-3">
              <app-card-view [card]="p.actionCard" size="medium" />
            </div>
            <h2 class="text-xl font-display font-black text-[#1e1b18] tracking-tight uppercase">
              {{ title() }}
            </h2>
            <p class="text-xs text-[#5a413d] max-w-md mx-auto mt-1 leading-relaxed">
              {{ subtitle() }}
            </p>
          </div>

          @if (canChooseTarget()) {
            <!-- Target Player Selection Grid -->
            <div class="p-4 sm:p-6 space-y-3 min-h-0 overflow-y-auto bg-[#fff8f4]">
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
                          <span>{{ player.displayName }}</span>
                          @if (player.id === p.sourcePlayerId) {
                            <span class="text-[10px] font-stamp font-bold text-[#ae291b]">· Self</span>
                          }
                        </div>
                        <div class="text-[11px] text-[#5a413d] font-stamp tabular-nums">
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
          } @else {
            <!-- Waiting for Source Player in Online Mode -->
            <div class="p-5 sm:p-8 overflow-y-auto text-center bg-[#fff8f4] space-y-2">
              <mat-icon class="text-3xl text-[#ae291b] animate-spin">sync</mat-icon>
              <div class="font-display font-bold text-sm text-[#1e1b18]">
                Waiting for {{ sourcePlayerName() }} to choose a target...
              </div>
              <p class="text-xs text-[#5a413d]">
                {{ sourcePlayerName() }} drew {{ p.actionCard.label }} and is selecting an active player.
              </p>
            </div>
          }
        </div>
      </div>
    }
  `,
})
export class ActionTargetModal {
  interrupt = input<PendingActionInterrupt | null>(null);
  allPlayers = input.required<PlayerState[]>();
  myPlayerId = input<string | null>(null);
  selectTarget = output<string>();

  canChooseTarget = computed(() => {
    const p = this.interrupt();
    const myId = this.myPlayerId();
    if (!p || !myId) return false;
    return p.sourcePlayerId === myId;
  });

  sourcePlayerName = computed(() => {
    const p = this.interrupt();
    if (!p) return 'Player';
    return (
      this.allPlayers().find((pl) => pl.id === p.sourcePlayerId)?.displayName || 'Player'
    );
  });

  targetablePlayers(): PlayerState[] {
    const p = this.interrupt();
    if (!p) return [];
    return this.allPlayers().filter((pl) => p.eligibleTargetIds.includes(pl.id));
  }

  title(): string {
    const p = this.interrupt();
    if (!p) return 'Action Card';
    if (p.actionType === 'FREEZE') return 'Freeze Action';
    if (p.actionType === 'FLIP_THREE') return 'Flip Three Action';
    return 'Pass Second Chance';
  }

  subtitle(): string {
    const p = this.interrupt();
    if (!p) return '';
    if (p.actionType === 'FREEZE') {
      return 'Freeze forces any active player (including yourself) to immediately bank all current round points and sit out the rest of the round.';
    }
    if (p.actionType === 'FLIP_THREE') {
      return 'Automatically deals three consecutive cards one-by-one to the selected active player. If they bust on any card without Second Chance, dealing stops immediately and they score zero!';
    }
    return 'Already holding a Second Chance shield! Select another active player without a shield to receive this card.';
  }
}
