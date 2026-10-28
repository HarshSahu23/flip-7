import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RuntimeConfigService, normalizeServerOrigin } from './runtime-config.service';

describe('trusted server endpoints', () => {
  beforeEach(() => {
    localStorage.clear();
    history.replaceState({}, '', '/');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('rejects credentials, paths, non-local HTTP, and deceptive hosts', () => {
    expect(normalizeServerOrigin('https://user@trusted.example')).toBeNull();
    expect(normalizeServerOrigin('https://trusted.example/path')).toBeNull();
    expect(normalizeServerOrigin('http://trusted.example')).toBeNull();
    expect(normalizeServerOrigin('http://localhost:3000')).toBe('http://localhost:3000');
  });

  it('ignores untrusted invite and stored servers while accepting explicit trusted origins', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({
      serverUrl: 'https://trusted.example',
      trustedServerUrls: ['https://second.example'],
      features: { allowServerUrlOverride: true },
    }) }));
    localStorage.setItem('flip7_server_endpoint_override', 'https://attacker.example');
    history.replaceState({}, '', '/?server=https%3A%2F%2Fattacker.example&room=ABCDEF');
    const config = new RuntimeConfigService();
    await config.loadConfig();
    expect(config.serverEndpoint()).toBe('https://trusted.example');
    expect(config.inviteRoomCode()).toBe('ABCDEF');
    expect(config.setServerEndpoint('https://attacker.example')).toBe(false);
    expect(config.setServerEndpoint('https://trusted.example.attacker.example')).toBe(false);
    expect(config.setServerEndpoint('https://second.example/')).toBe(true);
    expect(config.serverEndpoint()).toBe('https://second.example');
    expect(config.setServerEndpoint('')).toBe(true);
    expect(config.serverEndpoint()).toBe('https://trusted.example');
  });
});
