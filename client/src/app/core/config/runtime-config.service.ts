// /client/src/app/core/config/runtime-config.service.ts
import { Injectable, signal } from '@angular/core';

export interface RuntimeConfig {
  serverUrl: string;
  firebase?: {
    apiKey?: string;
    authDomain?: string;
    projectId?: string;
  };
}

const STORAGE_SERVER_URL_KEY = 'flip7_server_endpoint_override';

@Injectable({ providedIn: 'root' })
export class RuntimeConfigService {
  private readonly _serverEndpoint = signal<string>('');
  private defaultServerEndpoint = '';
  private readonly _inviteRoomCode = signal<string | null>(null);
  private readonly _firebaseConfig = signal<RuntimeConfig['firebase']>({});

  public readonly serverEndpoint = this._serverEndpoint.asReadonly();
  public readonly inviteRoomCode = this._inviteRoomCode.asReadonly();
  public readonly firebaseConfig = this._firebaseConfig.asReadonly();

  public async loadConfig(): Promise<void> {
    if (typeof window === 'undefined') return;

    // 1. Check URL query parameters for ?server= and ?room=
    const params = new URLSearchParams(window.location.search);
    const serverParam = params.get('server')?.trim();
    const roomParam = params.get('room')?.trim().toUpperCase();

    if (roomParam && roomParam.length === 6) {
      this._inviteRoomCode.set(roomParam);
    }

    if (serverParam && /^https?:\/\//i.test(serverParam)) {
      const normalized = serverParam.replace(/\/+$/, '');
      localStorage.setItem(STORAGE_SERVER_URL_KEY, normalized);
      this._serverEndpoint.set(normalized);
    } else {
      const saved = localStorage.getItem(STORAGE_SERVER_URL_KEY);
      if (saved) {
        this._serverEndpoint.set(saved);
      }
    }

    // 2. Load the runtime configuration relative to the application base URL
    try {
      const res = await fetch(new URL('assets/runtime-config.json', document.baseURI), { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as RuntimeConfig;
        if (data.firebase) {
          this._firebaseConfig.set(data.firebase);
        }
        this.defaultServerEndpoint = data.serverUrl?.replace(/\/+$/, '') || '';
        if (!this._serverEndpoint() && data.serverUrl) {
          this._serverEndpoint.set(this.defaultServerEndpoint);
        }
      }
    } catch {
      // Fallback to origin
    }

    if (!this._serverEndpoint()) {
      this._serverEndpoint.set(this.defaultServerEndpoint || window.location.origin);
    }
  }

  public setServerEndpoint(url: string): void {
    if (typeof window === 'undefined') return;
    const trimmed = url.trim().replace(/\/+$/, '');
    if (!trimmed) {
      localStorage.removeItem(STORAGE_SERVER_URL_KEY);
      this._serverEndpoint.set(this.defaultServerEndpoint || window.location.origin);
      return;
    }
    localStorage.setItem(STORAGE_SERVER_URL_KEY, trimmed);
    this._serverEndpoint.set(trimmed);
  }

  public clearInviteRoomCode(): void {
    this._inviteRoomCode.set(null);
  }

  public buildInviteLink(roomCode: string): string {
    if (typeof window === 'undefined') return '';
    const base = `${window.location.origin}${window.location.pathname}`;
    const server = this._serverEndpoint() || window.location.origin;
    const params = new URLSearchParams();
    params.set('server', server);
    params.set('room', roomCode.toUpperCase());
    return `${base}?${params.toString()}`;
  }
}
