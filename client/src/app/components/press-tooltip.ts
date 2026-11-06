import { Directive, ElementRef, OnDestroy, inject, input } from '@angular/core';

let nextTooltipId = 0;

/** Touch labels reveal on a deliberate hold, without activating the button. */
@Directive({
  selector: '[appPressTooltip]',
  host: {
    '(pointerdown)': 'start($event)',
    '(pointerup)': 'release()',
    '(pointercancel)': 'hide()',
    '(pointermove)': 'move($event)',
    '(contextmenu)': 'contextMenu($event)',
    '(window:scroll)': 'hide()',
    '(window:resize)': 'hide()',
  },
})
export class PressTooltip implements OnDestroy {
  appPressTooltip = input.required<string>();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private tooltip: HTMLElement | null = null;
  private origin = { x: 0, y: 0 };
  private held = false;
  private suppressUntil = 0;
  private previousDescription: string | null = null;
  private readonly interceptClick = (event: Event) => {
    if (Date.now() < this.suppressUntil) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.suppressUntil = 0;
    }
  };

  constructor() {
    this.element.addEventListener('click', this.interceptClick, true);
  }

  start(event: PointerEvent): void {
    if (window.innerWidth >= 768 || (event.pointerType !== 'touch' && event.pointerType !== 'pen')) return;
    this.hide();
    this.held = false;
    this.origin = { x: event.clientX, y: event.clientY };
    this.timer = setTimeout(() => {
      this.timer = null;
      this.held = true;
      this.suppressUntil = Date.now() + 2000;
      const tooltip = document.createElement('div');
      tooltip.id = `table-tooltip-${++nextTooltipId}`;
      tooltip.className = 'table-press-tooltip';
      tooltip.role = 'tooltip';
      tooltip.textContent = this.appPressTooltip();
      document.body.appendChild(tooltip);
      this.tooltip = tooltip;
      this.previousDescription = this.element.getAttribute('aria-describedby');
      this.element.setAttribute('aria-describedby', [this.previousDescription, tooltip.id].filter(Boolean).join(' '));
      const rect = this.element.getBoundingClientRect();
      const width = tooltip.getBoundingClientRect().width;
      tooltip.style.left = `${Math.max(8, Math.min(window.innerWidth - width - 8, rect.x + rect.width / 2 - width / 2))}px`;
      tooltip.style.top = `${rect.bottom + 9}px`;
    }, 500);
  }

  release(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    if (this.held) {
      this.suppressUntil = Date.now() + 800;
      this.timer = setTimeout(() => this.hide(), 1500);
    }
  }

  move(event: PointerEvent): void {
    if (Math.hypot(event.clientX - this.origin.x, event.clientY - this.origin.y) > 10) this.hide();
  }

  contextMenu(event: Event): void {
    if (window.innerWidth < 768) event.preventDefault();
  }

  hide(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    if (this.tooltip) {
      this.tooltip.remove();
      this.tooltip = null;
      if (this.previousDescription) this.element.setAttribute('aria-describedby', this.previousDescription);
      else this.element.removeAttribute('aria-describedby');
    }
    this.held = false;
  }

  ngOnDestroy(): void {
    this.hide();
    this.element.removeEventListener('click', this.interceptClick, true);
  }
}
