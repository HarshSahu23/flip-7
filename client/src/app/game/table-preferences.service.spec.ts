import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TablePreferencesService } from './table-preferences.service';
import { HapticsService } from './haptics.service';

describe('table preferences and haptics', () => {
  beforeEach(() => { localStorage.clear(); vi.stubGlobal('innerWidth', 390); });
  afterEach(() => { TestBed.resetTestingModule(); vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); });

  it('defaults to compact and offers two phone modes or three larger-screen modes', () => {
    const settings = TestBed.inject(TablePreferencesService);
    expect(settings.effectiveDensity()).toBe('compact'); expect(settings.ownHandFirst()).toBe(true);
    settings.cycleDensity(); expect(settings.effectiveDensity()).toBe('relaxed');
    settings.cycleDensity(); expect(settings.effectiveDensity()).toBe('compact');
    settings.width.set(900); expect(settings.densityOptions()).toEqual(['stretched', 'relaxed', 'compact']);
    settings.cycleDensity(); expect(settings.effectiveDensity()).toBe('stretched');
    settings.width.set(390); expect(settings.effectiveDensity()).toBe('relaxed');
  });
  it('persists preferences between games and reloads', () => {
    const settings = TestBed.inject(TablePreferencesService);
    settings.density.set('relaxed'); settings.ownHandFirst.set(false); settings.vibration.set(false); TestBed.tick();
    TestBed.resetTestingModule();
    const restored = TestBed.inject(TablePreferencesService);
    expect(restored.density()).toBe('relaxed'); expect(restored.ownHandFirst()).toBe(false); expect(restored.vibration()).toBe(false);
  });
  it('uses brief cues and obeys the vibration switch', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: vibrate });
    const haptics = TestBed.inject(HapticsService);
    haptics.cue('turn'); expect(vibrate).toHaveBeenLastCalledWith(15);
    haptics.cue('bust'); expect(vibrate).toHaveBeenLastCalledWith([18, 35, 18]);
    TestBed.inject(TablePreferencesService).vibration.set(false);
    haptics.cue('round'); expect(vibrate).toHaveBeenCalledTimes(2);
    delete (navigator as { vibrate?: unknown }).vibrate;
  });
});
