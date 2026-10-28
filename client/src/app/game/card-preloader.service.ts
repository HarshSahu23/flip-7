import { Injectable, signal } from '@angular/core';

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

@Injectable({ providedIn: 'root' })
export class CardPreloaderService {
  private preloadedStarted = false;
  private readonly blobUrlMap = signal<Record<string, string>>({});
  private readonly decodedImages: HTMLImageElement[] = [];

  /**
   * Preloads all 23 mini-resolution cards (`cards/mini/*.png`) and all 23 full-resolution cards (`cards/*.png`)
   * once when the website opens, storing in-memory Blob URLs and decoded Image references so subsequent
   * card renders never trigger redundant network requests or decode flicker.
   */
  public preloadAllCardSets(): void {
    if (this.preloadedStarted || typeof window === 'undefined') return;
    this.preloadedStarted = true;

    const miniPaths = CARD_FILENAMES.map((name) => `cards/mini/${name}`);
    const fullPaths = CARD_FILENAMES.map((name) => `cards/${name}`);

    // Prioritize mini-res set first (small & fast for player mats), then full-res set
    void this.preloadBatch(miniPaths).then(() => {
      void this.preloadBatch(fullPaths);
    });
  }

  public resolveUrl(relativePath: string): string {
    if (!relativePath) return '';
    return this.blobUrlMap()[relativePath] || relativePath;
  }

  private async preloadBatch(paths: string[]): Promise<void> {
    await Promise.allSettled(
      paths.map(async (path) => {
        try {
          const response = await fetch(path, { cache: 'force-cache' });
          if (!response.ok) return;
          const blob = await response.blob();
          const objectUrl = URL.createObjectURL(blob);

          const img = new Image();
          img.decoding = 'async';
          img.src = objectUrl;
          this.decodedImages.push(img);
          if (typeof img.decode === 'function') {
            await img.decode().catch(() => undefined);
          }

          this.blobUrlMap.update((prev) => ({
            ...prev,
            [path]: objectUrl,
          }));
        } catch {
          // Fallback to static path if fetch fails
        }
      })
    );
  }
}
