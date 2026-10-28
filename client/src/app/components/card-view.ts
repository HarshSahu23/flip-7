import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Card } from '@flip7/shared';
import { MatIconModule } from '@angular/material/icon';
import { CardPreloaderService } from '../game/card-preloader.service';

// Set of card keys that have pre-rendered PNG files in /public/cards and /public/cards/mini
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
        class="relative select-none rounded-lg sm:rounded-xl transition-all duration-200 overflow-hidden shrink-0 bg-[#fffdf8]"
        [class]="containerClasses()"
      >
        @if (imageSrc() && failedSrc() !== rawImagePath()) {
          <img
            [src]="imageSrc()"
            [alt]="cardAlt()"
            referrerpolicy="no-referrer"
            (error)="failedSrc.set(rawImagePath())"
            class="w-full h-full object-cover rounded-lg sm:rounded-xl"
            [class.grayscale]="isBusted() && !isBustingCard()"
            [class.opacity-45]="isBusted() && !isBustingCard()"
            loading="eager"
            decoding="async"
          />
        } @else if (card(); as c) {
          <!-- Fallback face if an image is unavailable -->
          <div
            class="w-full h-full flex flex-col justify-between p-1.5 sm:p-2 rounded-lg sm:rounded-xl select-none"
            [class]="vectorCardBg(c)"
            [class.grayscale]="isBusted() && !isBustingCard()"
            [class.opacity-45]="isBusted() && !isBustingCard()"
          >
            <div class="flex items-center justify-between leading-none">
              <span class="font-display font-black" [class]="cornerTextClass()">
                {{ c.label }}
              </span>
              <span class="font-stamp uppercase opacity-60 text-[7px]">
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
              @if (size() !== 'small' && size() !== 'xs') {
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
        <div class="absolute inset-0 rounded-lg sm:rounded-xl pointer-events-none card-inset"></div>

        <!-- Busting Card Highlight Ring & Badge -->
        @if (isBustingCard()) {
          <div class="absolute inset-0 rounded-lg sm:rounded-xl ring-2 ring-[#ae291b] bg-[#ae291b]/15 pointer-events-none flex items-end justify-center pb-1">
            <span class="bg-[#ae291b] text-white px-1.5 py-0.2 rounded font-stamp font-black text-[8px] uppercase tracking-wider shadow-sm">
              BUST!
            </span>
          </div>
        } @else if (isBusted()) {
          <div class="absolute inset-0 flex items-center justify-center bg-[#ae291b]/15 pointer-events-none"></div>
        }
      </div>
    } @else {
      <!-- Placeholder card slot -->
      <div
        class="relative select-none rounded-lg sm:rounded-xl border-2 border-dashed border-[#8e706b]/40 bg-[#faf2ed] flex items-center justify-center text-[#8e706b]"
        [class]="containerDimensions()"
      >
        <mat-icon class="text-xl opacity-60">style</mat-icon>
      </div>
    }
  `,
})
export class CardView {
  private preloader = inject(CardPreloaderService);

  card = input<Card | null>(null);
  size = input<'xs' | 'small' | 'medium' | 'large'>('medium');
  isBusted = input<boolean>(false);
  isBustingCard = input<boolean>(false);
  isBack = input<boolean>(false);

  failedSrc = signal('');

  private isMiniSize = computed(() => {
    const s = this.size();
    return s === 'xs' || s === 'small';
  });

  rawImagePath = computed(() => {
    const prefix = this.isMiniSize() ? 'cards/mini/' : 'cards/';

    if (this.isBack()) {
      return `${prefix}card_back.png`;
    }
    const c = this.card();
    if (!c) return '';

    if (!PNG_AVAILABLE_KEYS.has(c.key)) {
      return '';
    }

    if (c.category === 'NUMBER' && typeof c.numberValue === 'number') {
      return `${prefix}num_${c.numberValue}.png`;
    }

    if (c.category === 'ACTION') {
      if (c.actionType === 'SECOND_CHANCE') return `${prefix}action_second_chance.png`;
      if (c.actionType === 'FREEZE') return `${prefix}action_freeze.png`;
      if (c.actionType === 'FLIP_THREE') return `${prefix}action_flip_three.png`;
    }

    if (c.category === 'MODIFIER') {
      if (c.modifierType === '+2') return `${prefix}mod_plus_2.png`;
      if (c.modifierType === '+4') return `${prefix}mod_plus_4.png`;
      if (c.modifierType === '+6') return `${prefix}mod_plus_6.png`;
      if (c.modifierType === '+8') return `${prefix}mod_plus_8.png`;
      if (c.modifierType === '+10') return `${prefix}mod_plus_10.png`;
      if (c.modifierType === 'x2') return `${prefix}mod_times_2.png`;
    }

    return '';
  });

  imageSrc = computed(() => {
    const raw = this.rawImagePath();
    if (!raw) return '';
    return this.preloader.resolveUrl(raw);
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
    if (s === 'xs') return 'w-[42px] h-[65px] sm:w-[46px] sm:h-[71px]';
    if (s === 'small') return 'w-[48px] h-[74px] sm:w-[52px] sm:h-[81px]';
    if (s === 'large') return 'w-[140px] h-[217px] sm:w-[175px] sm:h-[272px] md:w-[185px] md:h-[287px]';
    return 'w-[76px] h-[118px] sm:w-[84px] sm:h-[130px]';
  });

  containerClasses = computed(() => {
    const dims = this.containerDimensions();
    const s = this.size();
    const baseShadow =
      s === 'large'
        ? 'shadow-[0_8px_24px_rgba(30,27,24,0.2),0_2px_6px_rgba(30,27,24,0.1)]'
        : 'shadow-[0_2px_6px_rgba(30,27,24,0.14)]';

    if (this.isBustingCard()) {
      return `${dims} shadow-[0_10px_24px_rgba(174,41,27,0.45)] ring-2 ring-[#ae291b]`;
    }

    if (this.isBusted()) {
      return `${dims} ${baseShadow} opacity-65`;
    }

    return `${dims} ${baseShadow} cursor-default`;
  });

  cornerTextClass(): string {
    const s = this.size();
    if (s === 'xs') return 'text-[8px]';
    if (s === 'small') return 'text-[10px]';
    if (s === 'large') return 'text-xl';
    return 'text-xs';
  }

  centerOrbClass(): string {
    const s = this.size();
    if (s === 'xs') return 'w-6 h-6';
    if (s === 'small') return 'w-8 h-8';
    if (s === 'large') return 'w-20 h-20 sm:w-24 sm:h-24';
    return 'w-12 h-12';
  }

  centerNumeralClass(): string {
    const s = this.size();
    if (s === 'xs') return 'text-xs';
    if (s === 'small') return 'text-sm';
    if (s === 'large') return 'text-3xl sm:text-4xl';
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
