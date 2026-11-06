import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SetupModal } from './setup-modal';

describe('offline table setup', () => {
  it('preserves identities as seats are added and enforces capacity', () => {
    const setup = TestBed.runInInjectionContext(() => new SetupModal());
    setup.playersArray.at(0).patchValue({ name: 'My name', color: '#123456' });
    setup.setPlayerCount(255);
    expect(setup.playersArray.length).toBe(255);
    expect(setup.playersArray.at(0).value).toMatchObject({ name: 'My name', color: '#123456' });
    setup.setPlayerCount(256);
    expect(setup.playerCount()).toBe(255);
    setup.setPlayerCount(1);
    expect(setup.playersArray.length).toBe(2);
    expect(setup.playersArray.at(0).value.name).toBe('My name');
  });

  it('switches or closes the single active color palette', () => {
    const setup = TestBed.runInInjectionContext(() => new SetupModal());
    setup.toggleColorPicker(0);
    expect(setup.activeColorPicker()).toBe(0);
    setup.toggleColorPicker(1);
    expect(setup.activeColorPicker()).toBe(1);
    setup.toggleColorPicker(1);
    expect(setup.activeColorPicker()).toBeNull();
  });
});
