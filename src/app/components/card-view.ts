import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Card } from '../game/deck';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-card-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @if (card(); as c) {
      <div
        class="relative select-none rounded-xl transition-all duration-300 shadow-md border overflow-hidden"
        [class]="containerClasses()"
      >
        <!-- Card Background & Glow Accents -->
        <div class="absolute inset-0 bg-gradient-to-br from-white/10 via-transparent to-black/30 pointer-events-none"></div>

        <!-- Top Header / Corner Pip -->
        <div class="flex items-center justify-between px-2 pt-1.5 pb-0.5">
          <div class="flex items-center gap-1">
            <span class="font-extrabold tracking-tight" [class]="cornerTextSize()">{{ c.label }}</span>
            @if (c.type === 'action') {
              <mat-icon class="text-xs scale-75 opacity-80">{{ getActionIcon(c.actionKind) }}</mat-icon>
            } @else if (c.type === 'modifier') {
              <mat-icon class="text-xs scale-75 opacity-80">{{ c.modifierKind === 'multiplier' ? 'close' : 'add_circle' }}</mat-icon>
            }
          </div>
          <span class="text-[9px] uppercase tracking-wider font-semibold opacity-75">{{ cardTypeLabel(c) }}</span>
        </div>

        <!-- Center Emblem / Graphic -->
        <div class="flex flex-col items-center justify-center py-1 px-1">
          @if (c.type === 'number') {
            <div class="relative flex items-center justify-center">
              <span class="font-black leading-none tracking-tighter" [class]="centerNumberSize()">
                {{ c.numberValue }}
              </span>
              @if (c.numberValue === 7) {
                <div class="absolute -top-1 -right-2 text-amber-300 animate-pulse">
                  <mat-icon class="text-xs scale-75">stars</mat-icon>
                </div>
              }
            </div>
            @if (size() === 'large') {
              <div class="text-[11px] font-bold text-center tracking-wide uppercase mt-1 opacity-90">
                {{ c.numberValue === 7 ? '★ FLIP 7 SPECIAL ★' : 'Number Card' }}
              </div>
            }
          } @else if (c.type === 'action') {
            <div class="flex flex-col items-center justify-center text-center">
              <div class="w-8 h-8 rounded-full flex items-center justify-center bg-white/15 mb-1" [class.w-12]="size() === 'large'" [class.h-12]="size() === 'large'">
                <mat-icon [class.text-2xl]="size() === 'large'" class="text-lg">{{ getActionIcon(c.actionKind) }}</mat-icon>
              </div>
              <span class="font-black uppercase tracking-tight text-center" [class]="size() === 'large' ? 'text-lg' : 'text-[11px]'">
                {{ c.label }}
              </span>
              @if (size() === 'large') {
                <span class="text-[10px] text-neutral-300 text-center max-w-[140px] mt-0.5 leading-tight">
                  {{ c.subLabel }}
                </span>
              }
            </div>
          } @else if (c.type === 'modifier') {
            <div class="flex flex-col items-center justify-center text-center">
              <div class="w-8 h-8 rounded-full flex items-center justify-center bg-amber-400/20 text-amber-300 mb-0.5" [class.w-12]="size() === 'large'" [class.h-12]="size() === 'large'">
                <mat-icon [class.text-2xl]="size() === 'large'" class="text-lg">{{ c.modifierKind === 'multiplier' ? 'auto_awesome' : 'bolt' }}</mat-icon>
              </div>
              <span class="font-black uppercase tracking-tight text-amber-300" [class]="size() === 'large' ? 'text-2xl' : 'text-sm'">
                {{ c.label }}
              </span>
              @if (size() === 'large') {
                <span class="text-[10px] text-amber-200/90 text-center max-w-[140px] mt-0.5 leading-tight">
                  {{ c.subLabel }}
                </span>
              }
            </div>
          }
        </div>

        <!-- Bottom Inverted Pip -->
        <div class="flex items-center justify-between px-2 pb-1.5 pt-0.5 rotate-180">
          <span class="font-extrabold tracking-tight" [class]="cornerTextSize()">{{ c.label }}</span>
          <span class="text-[8px] uppercase tracking-wider font-semibold opacity-60">{{ c.colorTheme }}</span>
        </div>
      </div>
    }
  `,
})
export class CardView {
  card = input<Card | null>(null);
  size = input<'small' | 'medium' | 'large'>('medium');
  isBusted = input<boolean>(false);

  containerClasses(): string {
    const s = this.size();
    const c = this.card();
    const busted = this.isBusted();

    let dims = 'w-20 h-28';
    if (s === 'small') dims = 'w-14 h-20 text-[10px]';
    if (s === 'large') dims = 'w-44 h-64 text-base shadow-2xl';

    if (busted) {
      return `${dims} grayscale opacity-50 bg-neutral-900 border-neutral-700 text-neutral-400 line-through`;
    }

    if (!c) return `${dims} bg-neutral-800 border-neutral-700`;

    // Themed gradients based on card color and type
    switch (c.colorTheme) {
      case 'gold':
        return `${dims} bg-gradient-to-b from-amber-600 via-amber-700 to-amber-950 border-amber-300/60 text-amber-100 shadow-amber-900/40`;
      case 'emerald':
        return `${dims} bg-gradient-to-b from-emerald-600 via-emerald-800 to-emerald-950 border-emerald-300/50 text-emerald-100 shadow-emerald-900/40`;
      case 'cyan':
        return `${dims} bg-gradient-to-b from-cyan-600 via-cyan-800 to-cyan-950 border-cyan-300/50 text-cyan-100 shadow-cyan-900/40`;
      case 'purple':
        return `${dims} bg-gradient-to-b from-purple-600 via-purple-800 to-purple-950 border-purple-300/50 text-purple-100 shadow-purple-900/40`;
      case 'rose':
        return `${dims} bg-gradient-to-b from-rose-600 via-rose-800 to-rose-950 border-rose-300/50 text-rose-100 shadow-rose-900/40`;
      case 'amber':
        return `${dims} bg-gradient-to-b from-amber-700 via-amber-850 to-amber-950 border-amber-400/50 text-amber-100 shadow-amber-900/40`;
      case 'blue':
      default:
        return `${dims} bg-gradient-to-b from-blue-600 via-blue-800 to-blue-950 border-blue-300/50 text-blue-100 shadow-blue-900/40`;
    }
  }

  cornerTextSize(): string {
    const s = this.size();
    if (s === 'small') return 'text-[11px]';
    if (s === 'large') return 'text-xl';
    return 'text-sm';
  }

  centerNumberSize(): string {
    const s = this.size();
    if (s === 'small') return 'text-xl';
    if (s === 'large') return 'text-6xl';
    return 'text-3xl';
  }

  cardTypeLabel(card: Card): string {
    if (card.type === 'number') return 'Card';
    if (card.type === 'action') return 'Action';
    return 'Mod';
  }

  getActionIcon(kind?: string): string {
    switch (kind) {
      case 'second-chance':
        return 'shield';
      case 'freeze':
        return 'ac_unit';
      case 'flip-three':
        return 'filter_3';
      default:
        return 'style';
    }
  }
}
