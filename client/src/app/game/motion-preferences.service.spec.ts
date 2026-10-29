import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MotionPreferencesService } from './motion-preferences.service';

describe('game animation preferences', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    })));
    TestBed.configureTestingModule({});
  });
  afterEach(() => { TestBed.resetTestingModule(); vi.unstubAllGlobals(); localStorage.clear(); });

  it('honors reduced motion until the player explicitly enables full animations', () => {
    const motion = TestBed.inject(MotionPreferencesService);
    expect(motion.preference()).toBe('system');
    expect(motion.reduced()).toBe(true);
    motion.toggle();
    expect(motion.preference()).toBe('full');
    expect(motion.reduced()).toBe(false);
  });

  it('remembers full animations on reload even when the browser requests reduced motion', () => {
    TestBed.inject(MotionPreferencesService).toggle();
    TestBed.resetTestingModule();
    const restored = TestBed.inject(MotionPreferencesService);
    expect(restored.preference()).toBe('full');
    expect(restored.reduced()).toBe(false);
  });

  it('allows the player to switch back to reduced motion', () => {
    const motion = TestBed.inject(MotionPreferencesService);
    motion.toggle(); motion.toggle();
    expect(motion.preference()).toBe('reduced');
    expect(motion.reduced()).toBe(true);
    expect(localStorage.getItem('flip7_motion_preference_v1')).toBe('reduced');
  });
});
