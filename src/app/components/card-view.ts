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
        class="relative select-none rounded-xl transition-all duration-300 overflow-hidden shrink-0 group"
        [class]="containerClasses()"
      >
        <!-- Authentic Extracted Card Face Image -->
        <img
          [src]="src"
          [alt]="cardAlt()"
          referrerpolicy="no-referrer"
          class="w-full h-full object-cover rounded-xl transition-transform duration-300 group-hover:scale-[1.02]"
          [class.grayscale]="isBusted()"
          [class.opacity-40]="isBusted()"
          loading="eager"
        />

        <!-- Physical Card Tooth & Die-Cut Edge Overlay (inset shadow) -->
        <div class="absolute inset-0 rounded-xl pointer-events-none card-inset"></div>

        <!-- Subtle Paper Grain Overlay -->
        <div class="absolute inset-0 rounded-xl pointer-events-none opacity-[0.04] mix-blend-multiply bg-repeat"
          style="background-image: radial-gradient(#1e1b18 1px, transparent 1px); background-size: 8px 8px;">
        </div>

        <!-- Busted Strike-through Badge Overlay -->
        @if (isBusted()) {
          <div class="absolute inset-0 flex items-center justify-center bg-[#E04D3A]/20 pointer-events-none">
            <div class="bg-[#E04D3A] text-white px-3 py-1 rounded font-display font-black text-xs uppercase tracking-widest shadow-lg rotate-[-12deg]">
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

    // Level 2 card elevation with thick cotton bevel
    const baseShadow = s === 'large'
      ? 'shadow-[0_20px_35px_-8px_rgba(30,27,24,0.22),0_4px_10px_rgba(30,27,24,0.12)]'
      : s === 'medium'
      ? 'shadow-[0_4px_12px_rgba(30,27,24,0.18),0_1px_2px_rgba(30,27,24,0.1)]'
      : 'shadow-[0_2px_6px_rgba(30,27,24,0.14)]';

    if (this.isBusted()) {
      return `${dims} ${baseShadow} opacity-60`;
    }

    // Level 3 hover lift
    const hoverEffect = s === 'large'
      ? 'hover:-translate-y-3 hover:rotate-1 hover:scale-[1.03] hover:shadow-[0_24px_38px_-8px_rgba(30,27,24,0.22),0_12px_18px_-4px_rgba(30,27,24,0.12)]'
      : 'hover:-translate-y-1.5 hover:shadow-[0_10px_20px_rgba(30,27,24,0.22)]';

    return `${dims} ${baseShadow} ${hoverEffect} cursor-default`;
  });
}
