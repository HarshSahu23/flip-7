import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Card } from '../game/deck';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-card-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @if (isBack()) {
      <!-- Official Flip 7 Shared Back Face -->
      <div
        class="relative select-none rounded-2xl transition-all duration-300 shadow-xl border-2 border-amber-400/50 overflow-hidden bg-gradient-to-br from-indigo-950 via-slate-900 to-neutral-950 flex flex-col items-center justify-center text-center"
        [class]="containerDimensions()"
      >
        <div class="absolute inset-1 rounded-xl border border-amber-400/30 flex flex-col items-center justify-center bg-black/40 p-2">
          <div class="w-8 h-8 rounded-full border border-amber-400/40 flex items-center justify-center text-amber-400 mb-1">
            <mat-icon class="text-base">style</mat-icon>
          </div>
          <span class="text-[10px] font-black tracking-widest text-amber-300 uppercase">FLIP 7</span>
          <span class="text-[8px] text-neutral-400 font-semibold tracking-wider">OFFICIAL</span>
        </div>
      </div>
    } @else if (card(); as c) {
      <!-- Official Front Face -->
      <div
        class="relative select-none rounded-2xl transition-all duration-300 shadow-lg border-2 overflow-hidden flex flex-col justify-between"
        [class]="containerClasses()"
      >
        <!-- Card Gloss / Texture Overlay -->
        <div class="absolute inset-0 bg-gradient-to-br from-white/15 via-transparent to-black/35 pointer-events-none"></div>

        <!-- Top Header / Corner Pip -->
        <div class="flex items-center justify-between px-2 pt-1.5 pb-0.5 relative z-10">
          <div class="flex items-center gap-1 font-black">
            <span [class]="cornerTextSize()">{{ c.label }}</span>
            @if (c.type === 'action') {
              <mat-icon class="text-xs scale-75 opacity-90">{{ getActionIcon(c.actionKind) }}</mat-icon>
            } @else if (c.type === 'modifier') {
              <mat-icon class="text-xs scale-75 opacity-90">{{ c.modifierKind === 'multiplier' ? 'close' : 'add_circle' }}</mat-icon>
            }
          </div>
          <span class="text-[8px] uppercase tracking-widest font-extrabold opacity-80 px-1 py-0.2 rounded bg-black/20">
            {{ cardTypeBadge(c) }}
          </span>
        </div>

        <!-- Center Emblem / Graphic -->
        <div class="flex-1 flex flex-col items-center justify-center py-0.5 px-2 text-center relative z-10">
          @if (c.type === 'number') {
            <div class="relative flex items-center justify-center">
              <span class="font-black leading-none tracking-tighter" [class]="centerNumberSize()">
                {{ c.numberValue }}
              </span>
              @if (c.numberValue === 7) {
                <div class="absolute -top-1.5 -right-3 text-amber-300 animate-bounce">
                  <mat-icon class="text-xs">stars</mat-icon>
                </div>
              }
            </div>
            @if (size() === 'large') {
              <div class="text-[10px] font-extrabold tracking-wider uppercase mt-1 px-2 py-0.5 rounded-full"
                   [class]="c.numberValue === 7 ? 'bg-amber-400 text-neutral-950 font-black' : 'bg-black/30 text-white/90'">
                {{ c.numberValue === 7 ? '★ FLIP 7 KEY CARD ★' : 'NUMBER ' + c.numberValue }}
              </div>
            }
          } @else if (c.type === 'action') {
            <div class="flex flex-col items-center justify-center">
              <div
                class="rounded-2xl flex items-center justify-center bg-white/20 shadow-md mb-1 text-white"
                [class]="size() === 'large' ? 'w-12 h-12' : (size() === 'medium' ? 'w-9 h-9' : 'w-6 h-6')"
              >
                <mat-icon [class.text-2xl]="size() === 'large'" [class.text-base]="size() === 'medium'" class="text-xs">
                  {{ getActionIcon(c.actionKind) }}
                </mat-icon>
              </div>
              <span class="font-black uppercase tracking-tight text-white leading-tight" [class]="size() === 'large' ? 'text-base' : 'text-[11px]'">
                {{ c.label }}
              </span>
              @if (size() === 'large') {
                <span class="text-[9px] text-neutral-200 text-center max-w-[130px] mt-1 leading-snug font-medium">
                  {{ c.subLabel }}
                </span>
              }
            </div>
          } @else if (c.type === 'modifier') {
            <div class="flex flex-col items-center justify-center">
              <div
                class="rounded-2xl flex items-center justify-center shadow-md mb-0.5"
                [class]="c.modifierKind === 'multiplier' ? 'bg-amber-400 text-neutral-950 w-10 h-10' : 'bg-white/20 text-emerald-200 w-10 h-10'"
                [class.w-12]="size() === 'large'"
                [class.h-12]="size() === 'large'"
              >
                <mat-icon [class.text-2xl]="size() === 'large'" class="text-lg">
                  {{ c.modifierKind === 'multiplier' ? 'auto_awesome' : 'bolt' }}
                </mat-icon>
              </div>
              <span class="font-black uppercase tracking-tight" [class]="size() === 'large' ? 'text-2xl' : 'text-sm'"
                    [class.text-amber-300]="c.modifierKind === 'multiplier'" [class.text-emerald-100]="c.modifierKind === 'bonus'">
                {{ c.label }}
              </span>
              @if (size() === 'large') {
                <span class="text-[9px] text-center max-w-[130px] mt-0.5 leading-snug font-medium"
                      [class.text-amber-200]="c.modifierKind === 'multiplier'" [class.text-emerald-200]="c.modifierKind === 'bonus'">
                  {{ c.subLabel }}
                </span>
              }
            </div>
          }
        </div>

        <!-- Bottom Inverted Pip -->
        <div class="flex items-center justify-between px-2 pb-1.5 pt-0.5 rotate-180 relative z-10">
          <span class="font-black" [class]="cornerTextSize()">{{ c.label }}</span>
          <span class="text-[7px] uppercase tracking-wider font-extrabold opacity-60">{{ c.colorTheme }}</span>
        </div>
      </div>
    }
  `,
})
export class CardView {
  card = input<Card | null>(null);
  size = input<'small' | 'medium' | 'large'>('medium');
  isBusted = input<boolean>(false);
  isBack = input<boolean>(false);

  containerDimensions(): string {
    const s = this.size();
    if (s === 'small') return 'w-14 h-20 text-[10px]';
    if (s === 'large') return 'w-44 h-64 text-base shadow-2xl';
    return 'w-20 h-28';
  }

  containerClasses(): string {
    const dims = this.containerDimensions();
    const c = this.card();
    const busted = this.isBusted();

    if (busted) {
      return `${dims} grayscale opacity-50 bg-neutral-900 border-neutral-700 text-neutral-400 line-through`;
    }

    if (!c) return `${dims} bg-neutral-800 border-neutral-700`;

    // Design System Card Color Gradients
    switch (c.colorTheme) {
      case 'gold':
        return `${dims} bg-gradient-to-b from-amber-600 via-amber-700 to-amber-950 border-amber-300/80 text-amber-100 shadow-amber-900/50`;
      case 'emerald':
        return `${dims} bg-gradient-to-b from-emerald-600 via-emerald-800 to-emerald-950 border-emerald-300/80 text-emerald-100 shadow-emerald-900/50`;
      case 'cyan':
        return `${dims} bg-gradient-to-b from-cyan-600 via-cyan-800 to-cyan-950 border-cyan-300/80 text-cyan-100 shadow-cyan-900/50`;
      case 'purple':
        return `${dims} bg-gradient-to-b from-purple-600 via-purple-800 to-purple-950 border-purple-300/80 text-purple-100 shadow-purple-900/50`;
      case 'rose':
        return `${dims} bg-gradient-to-b from-rose-600 via-rose-800 to-rose-950 border-rose-300/80 text-rose-100 shadow-rose-900/50`;
      case 'amber':
        return `${dims} bg-gradient-to-b from-amber-700 via-amber-850 to-amber-950 border-amber-400/80 text-amber-100 shadow-amber-900/50`;
      case 'blue':
      default:
        return `${dims} bg-gradient-to-b from-blue-600 via-blue-800 to-blue-950 border-blue-300/80 text-blue-100 shadow-blue-900/50`;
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

  cardTypeBadge(card: Card): string {
    if (card.type === 'number') return 'Card';
    if (card.type === 'action') return 'Action';
    return card.modifierKind === 'multiplier' ? 'Mult' : 'Bonus';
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
