import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { Card } from '@flip7/shared';
import { MatIconModule } from '@angular/material/icon';

// Set of card keys that have pre-rendered PNG files in /public/cards
const PNG_AVAILABLE_KEYS = new Set<string>([
  'NUM_0',
  'NUM_1',
  'NUM_2',
  'NUM_3',
  'NUM_4',
  'NUM_5',
  'NUM_6',
  'NUM_7',
  'NUM_8',
  'NUM_9',
  'NUM_10',
  'NUM_11',
  'NUM_12',
  'ACT_SECOND_CHANCE',
  'ACT_FREEZE',
  'ACT_FLIP_THREE',
  'MOD_PLUS_2',
  'MOD_PLUS_4',
  'MOD_PLUS_6',
  'MOD_PLUS_8',
  'MOD_PLUS_10',
  'MOD_X2',
]);

@Component({
  selector: 'app-card-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    @if (card() || isBack()) {
      <div
        class="relative select-none rounded-xl transition-all duration-200 overflow-hidden shrink-0 group bg-[#fffdf8]"
        [class]="containerClasses()"
      >
        @if (imageSrc() && failedSrc() !== imageSrc()) {
          <img
            [src]="imageSrc()"
            [alt]="cardAlt()"
            referrerpolicy="no-referrer"
            (error)="failedSrc.set(imageSrc())"
            class="w-full h-full object-cover rounded-xl transition-transform duration-200 group-hover:scale-[1.02]"
            [class.grayscale]="isBusted()"
            [class.opacity-40]="isBusted()"
            loading="eager"
          />
        } @else if (card(); as c) {
          <!-- Fallback face if an image is unavailable -->
          <div
            class="w-full h-full flex flex-col justify-between p-2 rounded-xl select-none"
            [class]="vectorCardBg(c)"
            [class.grayscale]="isBusted()"
            [class.opacity-40]="isBusted()"
          >
            <div class="flex items-center justify-between leading-none">
              <span class="font-display font-black" [class]="cornerTextClass()">
                {{ c.label }}
              </span>
              <span class="font-stamp uppercase opacity-60 text-[8px]">
                {{ c.category === 'MODIFIER' ? 'MOD' : 'NO.' }}
              </span>
            </div>

            <div class="my-auto flex flex-col items-center justify-center text-center">
              <div
                class="rounded-full flex items-center justify-center border border-current/25 bg-white/70 shadow-xs"
                [class]="centerOrbClass()"
              >
                <span class="font-display font-black tracking-tighter leading-none" [class]="centerNumeralClass()">
                  {{ c.label }}
                </span>
              </div>
              @if (size() !== 'small') {
                <span class="font-stamp font-bold uppercase tracking-wider mt-1 text-[9px] opacity-80">
                  {{ c.modifierType === 'x2' ? 'Double Numbers' : (c.category === 'MODIFIER' ? 'Bonus Points' : 'Flip 7') }}
                </span>
              }
            </div>

            <div class="flex items-center justify-between leading-none">
              <span class="font-stamp text-[7px] uppercase opacity-50">RISO</span>
              <span class="font-display font-black rotate-180" [class]="cornerTextClass()">
                {{ c.label }}
              </span>
            </div>
          </div>
        }

        <!-- Physical Card Tooth & Border Inset Overlay -->
        <div class="absolute inset-0 rounded-xl pointer-events-none card-inset"></div>

        <!-- Busted Strike-through Stamp Overlay -->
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

  failedSrc = signal('');

  imageSrc = computed(() => {
    if (this.isBack()) {
      return 'cards/card_back.png';
    }
    const c = this.card();
    if (!c) return '';

    if (!PNG_AVAILABLE_KEYS.has(c.key)) {
      return '';
    }

    if (c.category === 'NUMBER' && typeof c.numberValue === 'number') {
      return `cards/num_${c.numberValue}.png`;
    }

    if (c.category === 'ACTION') {
      if (c.actionType === 'SECOND_CHANCE') return 'cards/action_second_chance.png';
      if (c.actionType === 'FREEZE') return 'cards/action_freeze.png';
      if (c.actionType === 'FLIP_THREE') return 'cards/action_flip_three.png';
    }

    if (c.category === 'MODIFIER') {
      if (c.modifierType === '+2') return 'cards/mod_plus_2.png';
      if (c.modifierType === '+4') return 'cards/mod_plus_4.png';
      if (c.modifierType === '+6') return 'cards/mod_plus_6.png';
      if (c.modifierType === '+8') return 'cards/mod_plus_8.png';
      if (c.modifierType === '+10') return 'cards/mod_plus_10.png';
      if (c.modifierType === 'x2') return 'cards/mod_times_2.png';
    }

    return '';
  });

  cardAlt = computed(() => {
    if (this.isBack()) return 'Flip 7 Card Back';
    const c = this.card();
    if (!c) return 'Empty Card Slot';
    if (c.category === 'NUMBER') return `Flip 7 Number ${c.numberValue} Card`;
    if (c.category === 'ACTION') return `Flip 7 Action ${c.label} Card`;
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
    const baseShadow =
      s === 'large'
        ? 'shadow-[0_8px_24px_rgba(30,27,24,0.2),0_2px_6px_rgba(30,27,24,0.1)]'
        : 'shadow-[0_2px_6px_rgba(30,27,24,0.14)]';

    if (this.isBusted()) {
      return `${dims} ${baseShadow} opacity-60`;
    }

    return `${dims} ${baseShadow} hover:-translate-y-1 hover:shadow-[0_10px_20px_rgba(30,27,24,0.22)] cursor-default`;
  });

  cornerTextClass(): string {
    const s = this.size();
    if (s === 'small') return 'text-[10px]';
    if (s === 'large') return 'text-xl';
    return 'text-xs';
  }

  centerOrbClass(): string {
    const s = this.size();
    if (s === 'small') return 'w-8 h-8';
    if (s === 'large') return 'w-24 h-24';
    return 'w-12 h-12';
  }

  centerNumeralClass(): string {
    const s = this.size();
    if (s === 'small') return 'text-sm';
    if (s === 'large') return 'text-4xl';
    return 'text-xl';
  }

  vectorCardBg(c: Card): string {
    if (c.modifierType === 'x2') {
      return 'bg-gradient-to-br from-[#fff5db] to-[#ffdcc4] text-[#ae291b]';
    }
    if (c.category === 'MODIFIER') {
      return 'bg-gradient-to-br from-[#e8f6f3] to-[#d0ece7] text-[#175d54]';
    }
    return 'bg-gradient-to-br from-[#f3e8ff] to-[#e9d5ff] text-[#581c87]';
  }
}
