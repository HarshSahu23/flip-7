// /client/src/app/core/config/runtime-config.service.ts
import { Injectable, signal } from '@angular/core';

export interface RuntimeConfig {
  serverUrl: string;
  trustedServerUrls?: string[];
  allowServerUrlOverride?: boolean;
  features?: {
    allowServerUrlOverride?: boolean;
  };
}

const STORAGE_SERVER_URL_KEY = 'flip7_server_endpoint_override';

/** Only accept complete origins, never credentials, paths, queries or fragments. */
export function normalizeServerOrigin(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl.trim());
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    if (url.protocol === 'https:' ||
        (url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1'))) {
      return url.origin;
    }
  } catch { /* Invalid URL. */ }
  return null;
}

@Injectable({ providedIn: 'root' })
export class RuntimeConfigService {
  private readonly _serverEndpoint = signal<string>('');
  private defaultServerEndpoint = '';
  private readonly trustedOrigins = new Set<string>();
  private readonly _inviteRoomCode = signal<string | null>(null);
  private readonly _allowServerUrlOverride = signal<boolean>(false);

  public readonly serverEndpoint = this._serverEndpoint.asReadonly();
  public readonly inviteRoomCode = this._inviteRoomCode.asReadonly();
  public readonly allowServerUrlOverride = this._allowServerUrlOverride.asReadonly();

  /**
   * Only explicitly configured servers may receive authentication tokens.
   */
  public isAllowedEndpointUrl(rawUrl: string): boolean {
    const origin = normalizeServerOrigin(rawUrl);
    return origin !== null && this.trustedOrigins.has(origin);
  }

  public async loadConfig(): Promise<void> {
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const serverParam = params.get('server')?.trim();
    const roomParam = params.get('room')?.trim().toUpperCase();

    if (roomParam && roomParam.length === 6) {
      this._inviteRoomCode.set(roomParam);
    }

    // 1. Load runtime-config.json first to determine default serverUrl and feature flags
    let featureFlagEnabled = false;
    try {
      const res = await fetch(new URL('assets/runtime-config.json', document.baseURI), {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as RuntimeConfig;
        featureFlagEnabled = Boolean(
          data.features?.allowServerUrlOverride ?? data.allowServerUrlOverride ?? false
        );
        const candidate = typeof data.serverUrl === 'string' ? normalizeServerOrigin(data.serverUrl) : null;
        if (candidate) {
          this.defaultServerEndpoint = candidate;
          this.trustedOrigins.add(candidate);
        }
        if (Array.isArray(data.trustedServerUrls)) {
          for (const value of data.trustedServerUrls) {
            const origin = typeof value === 'string' ? normalizeServerOrigin(value) : null;
            if (origin) this.trustedOrigins.add(origin);
          }
        }
      }
    } catch {
      // Fallback to origin if runtime-config.json cannot be loaded
    }

    this._allowServerUrlOverride.set(featureFlagEnabled);

    // 2. Only honor ?server= query parameter or localStorage override if the feature flag is enabled
    if (featureFlagEnabled) {
      if (serverParam && this.isAllowedEndpointUrl(serverParam)) {
        const normalized = normalizeServerOrigin(serverParam)!;
        localStorage.setItem(STORAGE_SERVER_URL_KEY, normalized);
        this._serverEndpoint.set(normalized);
      } else {
        const saved = localStorage.getItem(STORAGE_SERVER_URL_KEY);
        if (saved && this.isAllowedEndpointUrl(saved)) {
          this._serverEndpoint.set(normalizeServerOrigin(saved)!);
        }
      }
    } else {
      // Clear any stale override when the feature flag is disabled
      localStorage.removeItem(STORAGE_SERVER_URL_KEY);
    }

    // 3. Fallback to defaultServerEndpoint from runtime-config.json (or window.location.origin)
    if (!this._serverEndpoint()) {
      this._serverEndpoint.set(this.defaultServerEndpoint || window.location.origin);
    }
  }

  public setServerEndpoint(url: string): boolean {
    if (typeof window === 'undefined' || !this._allowServerUrlOverride()) return false;
    const trimmed = url.trim().replace(/\/+$/, '');
    if (!trimmed) {
      localStorage.removeItem(STORAGE_SERVER_URL_KEY);
      this._serverEndpoint.set(this.defaultServerEndpoint || window.location.origin);
      return true;
    }
    if (!this.isAllowedEndpointUrl(trimmed)) {
      return false;
    }
    const origin = normalizeServerOrigin(trimmed)!;
    localStorage.setItem(STORAGE_SERVER_URL_KEY, origin);
    this._serverEndpoint.set(origin);
    return true;
  }

  public clearInviteRoomCode(): void {
    this._inviteRoomCode.set(null);
  }

  /**
   * Builds a shareable invite link.
   * Excludes the `server` parameter unless the `allowServerUrlOverride` feature flag is enabled.
   */
  public buildInviteLink(roomCode: string): string {
    if (typeof window === 'undefined') return '';
    const base = `${window.location.origin}${window.location.pathname}`;
    const params = new URLSearchParams();
    if (this._allowServerUrlOverride()) {
      const server = this._serverEndpoint() || window.location.origin;
      params.set('server', server);
    }
    params.set('room', roomCode.toUpperCase());
    return `${base}?${params.toString()}`;
  }
}


