import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { GameEventLog } from '../game/rules';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-action-feed-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed top-14 bottom-0 right-0 w-80 max-w-[85vw] bg-neutral-900/95 backdrop-blur-xl border-l border-neutral-700/80 shadow-2xl z-40 flex flex-col select-none">
      <!-- Header -->
      <div class="p-4 border-b border-neutral-800 flex items-center justify-between bg-neutral-950/70">
        <div class="flex items-center gap-2">
          <div class="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-300 flex items-center justify-center">
            <mat-icon class="text-lg">history</mat-icon>
          </div>
          <div>
            <h2 class="font-black text-sm text-neutral-100 tracking-tight">Live Action Feed</h2>
            <p class="text-[11px] text-neutral-400">Play-by-play event history</p>
          </div>
        </div>
        <button
          type="button"
          (click)="dismiss.emit()"
          class="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition"
          aria-label="Close feed"
        >
          <mat-icon class="text-lg">close</mat-icon>
        </button>
      </div>

      <!-- Feed List -->
      <div class="flex-1 overflow-y-auto p-3 space-y-2">
        @if (events().length === 0) {
          <div class="text-center py-12 text-neutral-500 text-xs">
            No events yet. Start flipping cards!
          </div>
        } @else {
          @for (item of events(); track item.id) {
            <div
              class="p-2.5 rounded-xl border text-xs transition flex items-start gap-2.5"
              [class]="eventBadgeColor(item.type)"
            >
              <mat-icon class="text-base shrink-0 mt-0.5">{{ eventIcon(item.type) }}</mat-icon>
              <div class="flex-1 leading-snug">
                <div class="font-semibold">{{ item.text }}</div>
                <div class="text-[9px] opacity-60 mt-0.5">{{ formatTime(item.timestamp) }}</div>
              </div>
            </div>
          }
        }
      </div>
    </div>
  `,
})
export class ActionFeedDrawer {
  events = input.required<GameEventLog[]>();
  dismiss = output<void>();

  eventIcon(type: GameEventLog['type']): string {
    switch (type) {
      case 'bust':
        return 'cancel';
      case 'flip7':
        return 'emoji_events';
      case 'saved':
        return 'shield';
      case 'bank':
        return 'payments';
      case 'freeze':
        return 'ac_unit';
      case 'flip3':
        return 'filter_3';
      case 'win':
        return 'military_tech';
      default:
        return 'style';
    }
  }

  eventBadgeColor(type: GameEventLog['type']): string {
    switch (type) {
      case 'bust':
        return 'bg-rose-950/40 border-rose-800/60 text-rose-200';
      case 'flip7':
        return 'bg-amber-950/40 border-amber-500/80 text-amber-200 font-bold';
      case 'saved':
        return 'bg-cyan-950/40 border-cyan-800/60 text-cyan-200';
      case 'bank':
        return 'bg-emerald-950/40 border-emerald-800/60 text-emerald-200';
      case 'freeze':
        return 'bg-blue-950/40 border-blue-800/60 text-blue-200';
      case 'flip3':
        return 'bg-purple-950/40 border-purple-800/60 text-purple-200';
      case 'win':
        return 'bg-amber-900/60 border-amber-400 text-amber-100 font-extrabold';
      default:
        return 'bg-neutral-800/40 border-neutral-800 text-neutral-300';
    }
  }

  formatTime(ts: number): string {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
}
