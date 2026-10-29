import { Injectable } from '@angular/core';
import { Card } from '@flip7/shared';

const CARD_FILENAMES = [
  'card_back.png',
  'num_0.png',
  'num_1.png',
  'num_2.png',
  'num_3.png',
  'num_4.png',
  'num_5.png',
  'num_6.png',
  'num_7.png',
  'num_8.png',
  'num_9.png',
  'num_10.png',
  'num_11.png',
  'num_12.png',
  'action_second_chance.png',
  'action_freeze.png',
  'action_flip_three.png',
  'mod_plus_2.png',
  'mod_plus_4.png',
  'mod_plus_6.png',
  'mod_plus_8.png',
  'mod_plus_10.png',
  'mod_times_2.png',
];

export function cardImagePath(card: Card, mini = false): string {
  const filename = `${card.key.toLowerCase().replace(/^act_/, 'action_').replace('mod_x2', 'mod_times_2')}.png`;
  return CARD_FILENAMES.includes(filename) ? `cards/${mini ? 'mini/' : ''}${filename}` : '';
}

@Injectable({ providedIn: 'root' })
export class CardPreloaderService {
  private preloadedStarted = false;
  private readonly decodedImages: HTMLImageElement[] = [];
  private readonly loads = new Map<string, Promise<void>>();

  /**
   * Preloads all 23 mini-resolution cards (`cards/mini/*.png`) and all 23 full-resolution cards (`cards/*.png`)
   * once when the website opens. Keep stable, cacheable URLs and decoded image references:
   * replacing a live card's src with a Blob URL can flash during a flip.
   */
  public preloadAllCardSets(): void {
    if (this.preloadedStarted || typeof window === 'undefined') return;
    this.preloadedStarted = true;

    const miniPaths = CARD_FILENAMES.map((name) => `cards/mini/${name}`);
    const fullPaths = CARD_FILENAMES.map((name) => `cards/${name}`);

    // Limit concurrency so preloading doesn't saturate a mobile connection.
    void this.preloadBatch(miniPaths).then(() => {
      void this.preloadBatch(fullPaths);
    });
  }

  public resolveUrl(relativePath: string): string {
    if (!relativePath) return '';
    return relativePath;
  }

  public async prepareForDraw(card: Card): Promise<void> {
    if (typeof Image === 'undefined') return;
    await Promise.all([cardImagePath(card), cardImagePath(card, true), 'cards/card_back.png']
      .filter(Boolean).map((path) => this.loadImage(path)));
  }

  private loadImage(path: string): Promise<void> {
    const existing = this.loads.get(path);
    if (existing) return existing;
    const img = new Image();
    img.decoding = 'async';
    const loaded = new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = path;
    }).then(async () => {
      if (typeof img.decode === 'function') await img.decode().catch(() => undefined);
      this.decodedImages.push(img);
    });
    this.loads.set(path, loaded);
    return loaded;
  }

  private async preloadBatch(paths: string[]): Promise<void> {
    const remaining = [...paths];
    await Promise.all(Array.from({ length: 4 }, async () => {
      let path: string | undefined;
      while ((path = remaining.shift())) {
        await this.loadImage(path);
      }
    }));
  }
}
