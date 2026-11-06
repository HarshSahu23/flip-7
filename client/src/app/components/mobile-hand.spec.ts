import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MobileHand } from './mobile-hand';

@Component({
  imports: [MobileHand],
  template: `<section [appMobileHand]="count()" [handCardWidth]="cardWidth()" #hand="mobileHand">
    <div class="near-hand">Hand</div>
    <div data-hand-viewport (scroll)="hand.onScroll($event)"></div>
  </section>`,
})
class HandHost { count = signal(7); cardWidth = signal(42); }

describe('mobile hand exploration', () => {
  let mediaChange: (event: { matches: boolean }) => void;
  let desktop = false;

  beforeEach(() => {
    vi.useFakeTimers();
    desktop = false;
    vi.stubGlobal('ResizeObserver', undefined);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(156);
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: !desktop,
      addEventListener: (_event: string, callback: typeof mediaChange) => { mediaChange = callback; },
      removeEventListener: vi.fn(),
    })));
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function setup() {
    const view = TestBed.createComponent(HandHost);
    view.detectChanges();
    const hand = view.debugElement.query(By.directive(MobileHand)).injector.get(MobileHand);
    const viewport = view.nativeElement.querySelector('[data-hand-viewport]') as HTMLElement;
    const near = view.nativeElement.querySelector('.near-hand') as HTMLElement;
    Object.defineProperty(viewport, 'scrollWidth', { get: () => view.componentInstance.cardWidth() + (view.componentInstance.count() - 1) * hand.step() + 6 });
    const pointer = (type: string) => {
      const event = new Event(type, { bubbles: true });
      Object.assign(event, { pointerId: 1, pointerType: 'touch' });
      near.dispatchEvent(event);
      view.detectChanges();
    };
    const tap = () => { pointer('pointerdown'); pointer('pointerup'); };
    const scroll = (left: number) => {
      viewport.scrollLeft = left;
      viewport.dispatchEvent(new Event('scroll'));
      view.detectChanges();
    };
    return { view, hand, viewport, pointer, tap, scroll };
  }

  it('caps overlap at 20% and opens a tap near the row for three seconds', () => {
    const { hand, tap } = setup();
    expect(hand.step()).toBeCloseTo(42 * .8);
    tap();
    expect(hand.expanded()).toBe(true);
    expect(hand.step()).toBe(48);
    vi.advanceTimersByTime(2999);
    expect(hand.expanded()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(hand.expanded()).toBe(false);
    expect(hand.step()).toBeCloseTo(42 * .8);
  });

  it('only overlaps as needed as the card count grows', () => {
    const { view, hand } = setup();
    view.componentInstance.count.set(2);
    view.detectChanges();
    expect(hand.step()).toBe(48);
    view.componentInstance.count.set(4);
    view.detectChanges();
    expect(hand.step()).toBe(36);
    view.componentInstance.count.set(20);
    view.detectChanges();
    expect(hand.step()).toBeCloseTo(33.6);
    expect(42 + 19 * hand.step()).toBeGreaterThan(156);
  });

  it('never folds under a held finger and resets the tap timeout after another touch', () => {
    const { hand, pointer, tap } = setup();
    pointer('pointerdown');
    vi.advanceTimersByTime(10_000);
    expect(hand.expanded()).toBe(true);
    pointer('pointerup');
    vi.advanceTimersByTime(2500);
    tap();
    vi.advanceTimersByTime(2999);
    expect(hand.expanded()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(hand.expanded()).toBe(false);
  });

  it('uses 4.5 seconds after the latest scroll, including momentum', () => {
    const { hand, tap, scroll } = setup();
    tap(); scroll(60);
    vi.advanceTimersByTime(4000);
    scroll(100);
    vi.advanceTimersByTime(4499);
    expect(hand.expanded()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(hand.expanded()).toBe(false);
  });

  it('keeps a partial return expanded for 4.5 seconds', () => {
    const { hand, tap, scroll } = setup();
    tap(); scroll(100); scroll(30);
    vi.advanceTimersByTime(4499);
    expect(hand.expanded()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(hand.expanded()).toBe(false);
  });

  it('shortens the timeout to two seconds on reaching the start', () => {
    const { hand, tap, scroll } = setup();
    tap(); scroll(100);
    vi.advanceTimersByTime(1000);
    scroll(0);
    vi.advanceTimersByTime(1999);
    expect(hand.expanded()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(hand.expanded()).toBe(false);
  });

  it('ignores scroll clamping caused by folding instead of opening itself again', () => {
    const { hand, tap, scroll } = setup();
    tap(); scroll(100);
    vi.advanceTimersByTime(4500);
    scroll(60);
    expect(hand.expanded()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(hand.expanded()).toBe(false);
  });

  it('ignores layout scrolls when a new card arrives in a resting hand', () => {
    const { view, hand, scroll } = setup();
    vi.advanceTimersByTime(300);
    view.componentInstance.count.set(8);
    view.detectChanges();
    scroll(10);
    expect(hand.expanded()).toBe(false);
  });

  it('keeps using two seconds for leftward wheel input at the start', () => {
    const { view, hand, viewport, tap, scroll } = setup();
    tap(); scroll(100); scroll(0);
    vi.advanceTimersByTime(1000);
    viewport.dispatchEvent(new WheelEvent('wheel', { deltaX: -25, bubbles: true }));
    view.detectChanges();
    vi.advanceTimersByTime(1999);
    expect(hand.expanded()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(hand.expanded()).toBe(false);
  });

  it('keeps the same leading card when opening an already-scrolled hand', () => {
    const { hand, viewport, tap } = setup();
    viewport.scrollLeft = 50;
    tap();
    expect(viewport.scrollLeft).toBeCloseTo(50 / 33.6 * 48);
    expect(hand.expanded()).toBe(true);
  });

  it('cleans up on resize or destruction and leaves desktop hands alone', () => {
    const { view, hand, tap, scroll } = setup();
    tap();
    mediaChange({ matches: false });
    expect(hand.expanded()).toBe(false);
    tap(); scroll(60);
    expect(hand.expanded()).toBe(false);
    view.destroy();
    expect(vi.getTimerCount()).toBe(0);
    desktop = true;
    const next = setup();
    next.tap();
    expect(next.hand.expanded()).toBe(false);
  });
});
