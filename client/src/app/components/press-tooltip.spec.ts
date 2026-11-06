import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PressTooltip } from './press-tooltip';

@Component({ imports: [PressTooltip], template: '<button appPressTooltip="Official rules" (click)="clicks = clicks + 1">Rules</button>' })
class TooltipHost { clicks = 0; }

describe('mobile press tooltips', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('innerWidth', 390);
  });
  afterEach(() => { TestBed.resetTestingModule(); vi.useRealTimers(); vi.unstubAllGlobals(); });

  function fixture() {
    const view = TestBed.createComponent(TooltipHost);
    view.detectChanges();
    const button = view.nativeElement.querySelector('button') as HTMLButtonElement;
    const pointer = (type: string, pointerType = 'touch') => {
      const event = new Event(type);
      Object.assign(event, { pointerType, clientX: 10, clientY: 10 });
      button.dispatchEvent(event);
    };
    return { view, button, pointer };
  }

  it('keeps short taps immediate and reveals only after a long press', () => {
    const { view, button, pointer } = fixture();
    pointer('pointerdown'); vi.advanceTimersByTime(100); pointer('pointerup'); button.click();
    expect(view.componentInstance.clicks).toBe(1);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    pointer('pointerdown'); vi.advanceTimersByTime(499);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    vi.advanceTimersByTime(1);
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe('Official rules');
    pointer('pointerup'); button.click();
    expect(view.componentInstance.clicks).toBe(1);
    vi.advanceTimersByTime(1500);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    expect(button.hasAttribute('aria-describedby')).toBe(false);
  });

  it('does not show on mouse hover, desktop press, or a cancelled touch', () => {
    const { pointer } = fixture();
    pointer('pointerdown', 'mouse'); vi.advanceTimersByTime(600);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    pointer('pointerdown'); pointer('pointercancel'); vi.advanceTimersByTime(600);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    vi.stubGlobal('innerWidth', 1280);
    pointer('pointerdown'); vi.advanceTimersByTime(600);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });
});
