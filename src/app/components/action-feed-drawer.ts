import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { GameEventLog } from '../game/rules';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-action-feed-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  template: `
    <div class="fixed top-16 bottom-0 right-0 w-80 max-w-[85vw] drawer-panel z-40 flex flex-col select-none font-body animate-slide-in">
      <!-- Header -->
      <div class="p-4 border-b border-[#e2bfb9]/60 flex items-center justify-between bg-[#faf2ed]">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 rounded-lg bg-[#1d3557] text-white flex items-center justify-center shadow-sm">
            <mat-icon class="text-lg">history</mat-icon>
          </div>
          <div>
            <h2 class="font-display font-black text-sm text-[#1e1b18] tracking-tight">Live Action Feed</h2>
            <p class="typo-label-stamp text-[#5a413d]">Chronological tabletop logs</p>
          </div>
        </div>
        <button
          type="button"
          (click)="dismiss.emit()"
          class="w-8 h-8 rounded-full bg-[#eee7e1] hover:bg-[#e0d9d3] flex items-center justify-center text-[#5a413d] hover:text-[#1e1b18] transition cursor-pointer"
          aria-label="Close feed"
        >
          <mat-icon class="text-lg">close</mat-icon>
        </button>
      </div>

      <!-- Feed List -->
      <div class="flex-1 overflow-y-auto p-3 space-y-2 bg-[#fffdf8]">
        @if (events().length === 0) {
          <div class="text-center py-12 text-[#8e706b] typo-body-sm flex flex-col items-center gap-2">
            <mat-icon class="text-3xl text-[#e2bfb9]">inbox</mat-icon>
            <span>No events yet. Start flipping cards!</span>
          </div>
        } @else {
          @for (item of events(); track item.id) {
            <div
              class="p-3 rounded-xl border text-xs transition flex items-start gap-2.5 shadow-[0_1px_2px_rgba(30,27,24,0.06)]"
              [class]="eventBadgeColor(item.type)"
            >
              <div class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5" [class]="eventIconBg(item.type)">
                <mat-icon class="text-sm">{{ eventIcon(item.type) }}</mat-icon>
              </div>
              <div class="flex-1 leading-snug">
                <div class="font-bold font-body text-[13px]">{{ item.text }}</div>
                <div class="typo-label-stamp opacity-60 mt-0.5">{{ formatTime(item.timestamp) }}</div>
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
      case 'bust': return 'cancel';
      case 'flip7': return 'emoji_events';
      case 'saved': return 'shield';
      case 'bank': return 'payments';
      case 'freeze': return 'ac_unit';
      case 'flip3': return 'filter_3';
      case 'win': return 'military_tech';
      default: return 'style';
    }
  }

  eventIconBg(type: GameEventLog['type']): string {
    switch (type) {
      case 'bust': return 'bg-[#ffdad6] text-[#ba1a1a]';
      case 'flip7': return 'bg-[#ffdcc4] text-[#8b4c11]';
      case 'saved': return 'bg-[#d5e3ff] text-[#1d3557]';
      case 'bank': return 'bg-[#2a9d8f]/15 text-[#2a9d8f]';
      case 'freeze': return 'bg-[#1d3557]/15 text-[#1d3557]';
      case 'flip3': return 'bg-[#7209b7]/15 text-[#7209b7]';
      case 'win': return 'bg-[#ae291b] text-white';
      default: return 'bg-[#f4ece7] text-[#5a413d]';
    }
  }

  eventBadgeColor(type: GameEventLog['type']): string {
    switch (type) {
      case 'bust': return 'bg-[#fffdf8] border-[#ba1a1a]/30 text-[#ba1a1a]';
      case 'flip7': return 'bg-[#fffdf8] border-[#a96428]/50 text-[#8b4c11] font-bold';
      case 'saved': return 'bg-[#fffdf8] border-[#485f84]/30 text-[#1d3557]';
      case 'bank': return 'bg-[#fffdf8] border-[#2a9d8f]/30 text-[#2a9d8f]';
      case 'freeze': return 'bg-[#fffdf8] border-[#1d3557]/30 text-[#1d3557]';
      case 'flip3': return 'bg-[#fffdf8] border-[#7209b7]/30 text-[#7209b7]';
      case 'win': return 'bg-[#ae291b]/10 border-[#ae291b] text-[#ae291b] font-black';
      default: return 'bg-[#fffdf8] border-[#e2bfb9] text-[#1e1b18]';
    }
  }

  formatTime(ts: number): string {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
}
