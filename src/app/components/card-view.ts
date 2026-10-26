import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Card } from '../game/deck';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-card-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @if (imageSrc(); as src) {
      <div
        class="relative select-none rounded-xl transition-all duration-200 overflow-hidden shrink-0 group"
        [class]="containerClasses()"
      >
        <!-- Authentic Extracted Card Face Image -->
        <img
          [src]="src"
          [alt]="cardAlt()"
          referrerpolicy="no-referrer"
          class="w-full h-full object-cover rounded-xl transition-transform duration-200 group-hover:scale-[1.02]"
          [class.grayscale]="isBusted()"
          [class.opacity-40]="isBusted()"
          loading="eager"
        />

        <!-- Physical Card Tooth & Border Inset Overlay -->
        <div class="absolute inset-0 rounded-xl pointer-events-none border border-[#1e1b18]/15 shadow-inner"></div>

        <!-- Busted Strike-through Badge Overlay -->
        @if (isBusted()) {
          <div class="absolute inset-0 flex items-center justify-center bg-[#ae291b]/20 pointer-events-none">
            <div class="bg-[#ae291b] text-white px-2 py-0.5 rounded font-stamp font-bold text-[9px] uppercase tracking-wider shadow rotate-[-12deg]">
              BUST
            </div>
          </div>
        }
      </div>
    } @else {
      <!-- Placeholder card slot -->
      <div
        class="relative select-none rounded-xl border-2 border-dashed border-[#8e706b]/40 bg-[#faf2ed] flex items-center justify-center text-[#8e706b]"
        [class]="containerDimensions()"
      >
        <mat-icon class="text-xl opacity-60">style</mat-icon>
      </div>
    }
  `,
})
export class CardView {
  card = input<Card | null>(null);
  size = input<'small' | 'medium' | 'large'>('medium');
  isBusted = input<boolean>(false);
  isBack = input<boolean>(false);

  imageSrc = computed(() => {
    if (this.isBack()) {
      return '/cards/card_back.png';
    }
    const c = this.card();
    if (!c) return '';

    if (c.type === 'number' && typeof c.numberValue === 'number') {
      return `/cards/num_${c.numberValue}.png`;
    }

    if (c.type === 'action') {
      if (c.actionKind === 'second-chance') return '/cards/action_second_chance.png';
      if (c.actionKind === 'freeze') return '/cards/action_freeze.png';
      if (c.actionKind === 'flip-three') return '/cards/action_flip_three.png';
    }

    if (c.type === 'modifier') {
      if (c.modifierKind === 'multiplier') return '/cards/mod_times_2.png';
      if (c.modifierKind === 'bonus') return `/cards/mod_plus_${c.modifierValue}.png`;
    }

    return '/cards/card_back.png';
  });

  cardAlt = computed(() => {
    if (this.isBack()) return 'Flip 7 Card Back';
    const c = this.card();
    if (!c) return 'Empty Card Slot';
    if (c.type === 'number') return `Flip 7 Number ${c.numberValue} Card`;
    if (c.type === 'action') return `Flip 7 Action ${c.label} Card`;
    return `Flip 7 Modifier ${c.label} Card`;
  });

  containerDimensions = computed(() => {
    const s = this.size();
    if (s === 'small') return 'w-[52px] h-[81px]';
    if (s === 'large') return 'w-[185px] h-[287px]';
    return 'w-[84px] h-[130px]';
  });

  containerClasses = computed(() => {
    const dims = this.containerDimensions();
    const s = this.size();
    const baseShadow = s === 'large'
      ? 'shadow-[0_8px_24px_rgba(30,27,24,0.2),0_2px_6px_rgba(30,27,24,0.1)]'
      : 'shadow-[0_2px_6px_rgba(30,27,24,0.14)]';

    if (this.isBusted()) {
      return `${dims} ${baseShadow} opacity-60`;
    }

    return `${dims} ${baseShadow} hover:-translate-y-1 hover:shadow-[0_10px_20px_rgba(30,27,24,0.22)] cursor-default`;
  });
}
