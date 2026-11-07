import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  output,
  signal,
} from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../core/auth/auth.service';
import { RuntimeConfigService } from '../core/config/runtime-config.service';
import { OnlineSocketSessionService } from '../core/sessions/online-socket-session.service';
import { QueueWaitingCard } from './queue-waiting-card';
import { MAX_ONLINE_PLAYERS } from '@flip7/shared';
import { PlayerCountControl } from './player-count-control';

@Component({
  selector: 'app-online-lobby',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ReactiveFormsModule, MatIconModule, QueueWaitingCard, PlayerCountControl],
  templateUrl: './online-lobby.html',
  styleUrl: './online-lobby.css',
})
export class OnlineLobby implements OnInit {
  public authService = inject(AuthService);
  public runtimeConfig = inject(RuntimeConfigService);
  public onlineSession = inject(OnlineSocketSessionService);

  backToHome = output<void>();
  openLifetimeStats = output<void>();

  lobbyView = signal<'hub' | 'create' | 'join'>('hub');

  showEndpointConfig = signal<boolean>(false);
  endpointValidationError = signal<string | null>(null);
  copiedInvite = signal<boolean>(false);

  selectedTargetPoints = signal<number>(200);
  readonly maxPlayers = MAX_ONLINE_PLAYERS;
  selectedMaxPlayers = signal<number>(2);

  nicknameControl = new FormControl<string>('Ace Hunter', { nonNullable: true });
  roomCodeControl = new FormControl<string>('', {
    nonNullable: true,
    validators: [Validators.required, Validators.minLength(6), Validators.maxLength(6)],
  });
  endpointControl = new FormControl<string>('', { nonNullable: true });

  constructor() {
    effect(() => {
      if (this.authService.isAuthenticated()) {
        this.onlineSession.connect();
        this.checkPendingInviteJoin();
      }
    });
  }

  waitingRoomState = computed(() => {
    const s = this.onlineSession.roomState();
    return s && s.status === 'WAITING_FOR_PLAYERS' ? s : null;
  });

  isRoomHost = computed(() => {
    const r = this.waitingRoomState();
    const myId = this.authService.currentUser()?.uid;
    return Boolean(r && myId && r.hostPlayerId === myId);
  });

  ngOnInit(): void {
    this.endpointControl.setValue(this.runtimeConfig.serverEndpoint());

    const inviteRoom = this.runtimeConfig.inviteRoomCode();
    if (inviteRoom) {
      this.roomCodeControl.setValue(inviteRoom);
    }

  }

  async onContinueAsGuest(): Promise<void> {
    try {
      await this.authService.continueAsGuest(this.nicknameControl.value);
      this.onlineSession.connect();
      this.checkPendingInviteJoin();
    } catch { /* AuthService exposes the error in the lobby. */ }
  }

  async onSignInWithGoogle(): Promise<void> {
    try {
      await this.authService.signInOrLinkWithGoogle(this.nicknameControl.value);
      this.onlineSession.connect();
      this.checkPendingInviteJoin();
    } catch { /* AuthService exposes the error in the lobby. */ }
  }

  async onLinkGoogle(): Promise<void> {
    const currentName = this.authService.currentUser()?.displayName;
    try {
      await this.authService.signInOrLinkWithGoogle(currentName);
    } catch { /* AuthService exposes the error in the lobby. */ }
  }

  async onSignOut(): Promise<void> {
    this.onlineSession.leaveSession();
    this.onlineSession.disconnectSocketOnly();
    await this.authService.signOut();
  }

  async onCreateRoom(): Promise<void> {
    await this.onlineSession.createPrivateRoom(
      this.selectedTargetPoints(),
      this.selectedMaxPlayers()
    );
  }

  async onJoinRoomByCode(): Promise<void> {
    const code = this.roomCodeControl.value.trim().toUpperCase();
    if (code.length !== 6) return;
    await this.onlineSession.joinPrivateRoom(code);
  }

  onJoinQueue(): void {
    this.onlineSession.joinMatchmakingQueue(
      this.selectedTargetPoints(),
      this.selectedMaxPlayers()
    );
  }

  saveEndpointOverride(): void {
    this.endpointValidationError.set(null);
    const ok = this.runtimeConfig.setServerEndpoint(this.endpointControl.value);
    if (!ok) {
      this.endpointValidationError.set(
        'This server is not in the configured trusted server list.'
      );
      return;
    }
    this.onlineSession.disconnectSocketOnly();
    if (this.authService.isAuthenticated()) {
      this.onlineSession.connect();
    }
    this.showEndpointConfig.set(false);
  }

  resetEndpointOverride(): void {
    this.endpointValidationError.set(null);
    this.runtimeConfig.setServerEndpoint('');
    this.endpointControl.setValue(this.runtimeConfig.serverEndpoint());
    this.onlineSession.disconnectSocketOnly();
    if (this.authService.isAuthenticated()) {
      this.onlineSession.connect();
    }
  }

  copyInviteLink(roomCode: string): void {
    const link = this.runtimeConfig.buildInviteLink(roomCode);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(link);
      this.copiedInvite.set(true);
      setTimeout(() => this.copiedInvite.set(false), 2000);
    }
  }

  private checkPendingInviteJoin(): void {
    const inviteRoom = this.runtimeConfig.inviteRoomCode();
    if (inviteRoom) {
      this.runtimeConfig.clearInviteRoomCode();
      void this.onlineSession.joinPrivateRoom(inviteRoom);
    }
  }
}
