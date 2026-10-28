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
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../core/auth/auth.service';
import { RuntimeConfigService } from '../core/config/runtime-config.service';
import { OnlineSocketSessionService } from '../core/sessions/online-socket-session.service';
import { QueueWaitingCard } from './queue-waiting-card';

@Component({
  selector: 'app-online-lobby',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatIconModule, QueueWaitingCard],
  template: `
    <div class="w-full h-full overflow-y-auto p-3 sm:p-6 md:p-8 flex flex-col items-center select-none font-body">
      <div class="w-full max-w-5xl space-y-5 sm:space-y-6 my-auto">
        <!-- Top Lobby Bar -->
        <div class="flex flex-wrap items-center justify-between gap-3 bg-[#fffdf8] border border-[#e2bfb9] rounded-2xl px-4 sm:px-5 py-3 sm:py-3.5 shadow-xs">
          <div class="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              (click)="backToHome.emit()"
              class="px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#faf2ed] hover:bg-[#eee7e1] border border-[#e2bfb9] text-xs font-stamp font-bold text-[#1e1b18] flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
            >
              <mat-icon class="text-sm">arrow_back</mat-icon>
              <span>Home</span>
            </button>
            <div>
              <h1 class="font-display font-black text-base sm:text-lg text-[#1e1b18] tracking-tight">
                Flip 7 Online Salon
              </h1>
              <p class="text-[10px] sm:text-[11px] text-[#5a413d] font-stamp">
                Private Rooms · Play With Friends · Find a Table
              </p>
            </div>
          </div>

          <!-- Right Actions: User Identity, Lifetime Stats & Tunnel Endpoint Override Gear -->
          <div class="flex flex-wrap items-center gap-2">
            @if (authService.currentUser(); as user) {
              <div class="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#faf2ed] border border-[#e2bfb9] text-xs">
                <mat-icon class="text-sm text-[#ae291b]">{{ user.isGuest ? 'person_outline' : 'verified_user' }}</mat-icon>
                <span class="font-display font-bold text-[#1e1b18] truncate max-w-[120px] sm:max-w-none">{{ user.displayName }}</span>
                <span class="text-[#8e706b] font-stamp text-[10px] hidden xs:inline">
                  · {{ user.isGuest ? 'Guest' : 'Google Linked' }}
                </span>
              </div>

              @if (user.isGuest) {
                <button
                  type="button"
                  (click)="onLinkGoogle()"
                  class="px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#1d3557] hover:bg-[#152843] text-white text-xs font-stamp font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap shrink-0"
                  title="Link your Guest account to Google so you never lose progress"
                >
                  <mat-icon class="text-sm">link</mat-icon>
                  <span>Link Google</span>
                </button>
              }

              <button
                type="button"
                (click)="openLifetimeStats.emit()"
                class="px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#faf2ed] hover:bg-[#eee7e1] border border-[#e2bfb9] text-xs font-stamp font-bold text-[#1e1b18] flex items-center gap-1 cursor-pointer transition whitespace-nowrap shrink-0"
              >
                <mat-icon class="text-sm text-[#2a9d8f]">military_tech</mat-icon>
                <span>Career Stats</span>
              </button>

              <button
                type="button"
                (click)="onSignOut()"
                class="p-1.5 rounded-lg bg-[#faf2ed] hover:bg-[#ffdad6] border border-[#e2bfb9] text-[#8e706b] hover:text-[#ba1a1a] cursor-pointer transition"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <mat-icon class="text-base">logout</mat-icon>
              </button>
            }

            @if (runtimeConfig.allowServerUrlOverride()) {
              <!-- Server Endpoint Override (Quick Tunnel) Button -->
              <button
                type="button"
                (click)="showEndpointConfig.set(!showEndpointConfig())"
                class="p-2 rounded-lg border text-xs transition cursor-pointer flex items-center gap-1"
                [class]="showEndpointConfig() ? 'bg-[#1e1b18] text-white border-[#1e1b18]' : 'bg-[#faf2ed] hover:bg-[#eee7e1] border-[#e2bfb9] text-[#5a413d]'"
                title="Server Endpoint Override (Cloudflare Quick Tunnel URL)"
                aria-label="Server Endpoint Override"
              >
                <mat-icon class="text-base">dns</mat-icon>
              </button>
            }
          </div>
        </div>

        <!-- Server Endpoint Override Collapsible Bar (Only available when feature flag is enabled) -->
        @if (runtimeConfig.allowServerUrlOverride() && showEndpointConfig()) {
          <div class="bg-[#fffdf8] border border-[#e2bfb9] rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div class="space-y-0.5">
              <div class="text-xs font-display font-bold text-[#1e1b18] flex items-center gap-1.5">
                <mat-icon class="text-sm text-[#ae291b]">cloud_sync</mat-icon>
                <span>Cloudflare Quick Tunnel / Server Endpoint Override</span>
              </div>
              <p class="text-[11px] text-[#5a413d] break-all">
                Active Socket.io Backend: <strong class="font-stamp text-[#1e1b18]">{{ runtimeConfig.serverEndpoint() }}</strong>
              </p>
              @if (endpointValidationError(); as epErr) {
                <p class="text-[11px] font-stamp font-bold text-[#ba1a1a]">
                  {{ epErr }}
                </p>
              }
            </div>
            <div class="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <input
                type="url"
                [formControl]="endpointControl"
                placeholder="https://xyz.trycloudflare.com"
                class="w-full sm:w-72 bg-[#faf2ed] border border-[#e2bfb9] rounded-xl px-3 py-2 text-xs font-stamp text-[#1e1b18] focus:outline-none focus:border-[#ae291b]"
              />
              <button
                type="button"
                (click)="saveEndpointOverride()"
                class="px-3.5 py-2 rounded-xl bg-[#ae291b] text-white font-display font-bold text-xs uppercase cursor-pointer whitespace-nowrap shrink-0"
              >
                Save URL
              </button>
              <button
                type="button"
                (click)="resetEndpointOverride()"
                class="px-3 py-2 rounded-xl bg-[#faf2ed] border border-[#e2bfb9] text-[#5a413d] font-stamp font-bold text-xs cursor-pointer whitespace-nowrap shrink-0"
              >
                Default
              </button>
            </div>
          </div>
        }

        <!-- Error Banner -->
        @if (authService.authError(); as err) {
          <div role="alert" class="p-3.5 rounded-xl bg-[#ffdad6] border border-[#ba1a1a]/40 text-[#93000a] text-xs">
            {{ err }}
          </div>
        }
        @if (onlineSession.serverError(); as err) {
          <div class="p-3.5 rounded-xl bg-[#ffdad6] border border-[#ba1a1a]/40 text-[#93000a] text-xs flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 font-medium">
              <mat-icon class="text-base shrink-0">error_outline</mat-icon>
              <span>{{ err }}</span>
            </div>
            <button
              type="button"
              (click)="onlineSession.clearError()"
              class="text-xs font-stamp font-bold underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        }

        <!-- STEP 1: AUTHENTICATION GATE (If not signed in) -->
        @if (!authService.isAuthenticated()) {
          <div class="max-w-xl mx-auto bg-[#fffdf8] border border-[#e2bfb9] rounded-2xl p-5 sm:p-8 shadow-sm space-y-6">
            <div class="text-center space-y-1.5">
              <div class="w-12 h-12 rounded-2xl bg-[#ae291b] text-white flex items-center justify-center mx-auto shadow-sm mb-2">
                <mat-icon class="text-2xl">public</mat-icon>
              </div>
              <h2 class="text-xl sm:text-2xl font-display font-black text-[#1e1b18] tracking-tight">
                Choose Your Table Identity
              </h2>
              <p class="text-xs text-[#5a413d] max-w-md mx-auto leading-relaxed">
                Play immediately as an anonymous guest, or sign in with Google to persist your lifetime statistics, win record, and Flip 7 jackpots in PostgreSQL.
              </p>
            </div>

            <div class="space-y-4">
              <div>
                <label for="guest-nickname-input" class="block text-[11px] font-stamp font-bold uppercase tracking-wider text-[#5a413d] mb-1.5">
                  Table Display Nickname
                </label>
                <input
                  id="guest-nickname-input"
                  type="text"
                  [formControl]="nicknameControl"
                  placeholder="e.g. Ace Hunter"
                  maxlength="24"
                  class="w-full bg-[#faf2ed] border border-[#e2bfb9] rounded-xl px-4 py-2.5 text-sm font-display font-bold text-[#1e1b18] focus:outline-none focus:border-[#ae291b]"
                />
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  (click)="onContinueAsGuest()"
                  class="py-3 px-4 rounded-xl bg-[#faf2ed] hover:bg-[#eee7e1] border border-[#e2bfb9] text-[#1e1b18] font-display font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition whitespace-nowrap shrink-0"
                >
                  <mat-icon class="text-base text-[#5a413d]">person_outline</mat-icon>
                  <span>Continue as Guest</span>
                </button>

                <button
                  type="button"
                  (click)="onSignInWithGoogle()"
                  class="py-3 px-4 rounded-xl bg-[#ae291b] hover:bg-[#d14230] text-white font-display font-black text-xs uppercase tracking-wider shadow-sm flex items-center justify-center gap-2 cursor-pointer transition whitespace-nowrap shrink-0"
                >
                  <mat-icon class="text-base">verified_user</mat-icon>
                  <span>Sign in with Google</span>
                </button>
              </div>
            </div>
          </div>
        } @else if (onlineSession.queueStatus(); as qStatus) {
          <!-- STEP 2A: WAITING IN MATCHMAKING QUEUE CARD -->
          <app-queue-waiting-card
            [status]="qStatus"
            (leaveQueue)="onlineSession.leaveMatchmakingQueue()"
          />
        } @else if (waitingRoomState(); as room) {
          <!-- STEP 2B: PRIVATE ROOM WAITING LOBBY -->
          <div class="max-w-2xl mx-auto bg-[#fffdf8] border border-[#e2bfb9] rounded-2xl p-4 sm:p-6 md:p-8 shadow-sm space-y-5 sm:space-y-6 tabular-nums">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e2bfb9] pb-4 sm:pb-5">
              <div>
                <div class="text-xs font-stamp font-bold uppercase tracking-wider text-[#8e706b]">
                  Private Room Lobby · Target {{ room.config.targetPoints }} Pts
                </div>
                <div class="flex flex-wrap items-baseline gap-2 sm:gap-3 mt-1">
                  <span class="text-3xl sm:text-4xl font-stamp font-black tracking-widest text-[#ae291b]">
                    {{ room.roomId }}
                  </span>
                  <span class="text-xs font-stamp text-[#5a413d]">
                    ({{ room.players.length }} / {{ room.config.maxPlayers }} Players Seated)
                  </span>
                </div>
              </div>

              <div class="flex items-center gap-2">
                <button
                  type="button"
                  (click)="copyInviteLink(room.roomId)"
                  class="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#faf2ed] hover:bg-[#eee7e1] border border-[#e2bfb9] text-[#1e1b18] font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
                >
                  <mat-icon class="text-sm text-[#ae291b]">{{ copiedInvite() ? 'check' : 'content_copy' }}</mat-icon>
                  <span>{{ copiedInvite() ? 'Invite Link Copied!' : 'Copy Invite Link' }}</span>
                </button>
              </div>
            </div>

            <!-- Seated Players List -->
            <div class="space-y-2.5">
              <div class="text-xs font-stamp font-bold uppercase tracking-wider text-[#5a413d]">
                Seated Players
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                @for (p of room.players; track p.id; let idx = $index) {
                  <div class="p-3 rounded-xl bg-[#faf2ed] border border-[#e2bfb9] flex items-center justify-between">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <div
                        class="w-8 h-8 rounded-full flex items-center justify-center text-white font-display font-black text-xs shrink-0"
                        [style.backgroundColor]="p.color"
                      >
                        {{ idx + 1 }}
                      </div>
                      <div class="min-w-0">
                        <div class="font-display font-bold text-sm text-[#1e1b18] truncate">
                          {{ p.displayName }}
                          @if (p.id === room.hostPlayerId) {
                            <span class="text-[10px] font-stamp font-bold text-[#8b4c11]">· Host</span>
                          }
                        </div>
                        <div class="text-[10px] font-stamp text-[#8e706b]">
                          {{ p.isGuest ? 'Guest Seat' : 'Registered Account' }}
                        </div>
                      </div>
                    </div>
                    <mat-icon class="text-base text-[#2a9d8f] shrink-0">check_circle</mat-icon>
                  </div>
                }
              </div>
            </div>

            <!-- Lobby Footer Controls -->
            <div class="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4">
              <button
                type="button"
                (click)="onlineSession.leaveSession()"
                class="px-4 py-2.5 rounded-xl bg-[#faf2ed] hover:bg-[#ffdad6] border border-[#e2bfb9] text-[#ba1a1a] font-display font-bold text-xs uppercase tracking-wider cursor-pointer transition whitespace-nowrap shrink-0"
              >
                Leave Room
              </button>

              @if (isRoomHost()) {
                <button
                  type="button"
                  [disabled]="room.players.length < 2"
                  (click)="onlineSession.startPrivateRoomMatch()"
                  class="px-6 py-3 rounded-xl bg-[#ae291b] hover:bg-[#d14230] text-white font-display font-black text-xs uppercase tracking-wider shadow-sm flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <mat-icon class="text-base">play_arrow</mat-icon>
                  <span>{{ room.players.length < 2 ? 'Waiting for 2nd Player...' : 'Start Match Now' }}</span>
                </button>
              } @else {
                <span class="text-xs font-stamp text-[#5a413d] text-center sm:text-right">
                  Waiting for room host to start the match...
                </span>
              }
            </div>
          </div>
        } @else {
          <!-- STEP 2C: MAIN ONLINE LOBBY (CREATE ROOM vs JOIN BY CODE vs MATCHMAKING QUEUE) -->
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 tabular-nums">
            <!-- Left Card: Create a Private Room -->
            <div class="bg-[#fffdf8] border border-[#e2bfb9] rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col justify-between space-y-5 sm:space-y-6">
              <div class="space-y-4">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-xl bg-[#ae291b] text-white flex items-center justify-center shadow-xs shrink-0">
                    <mat-icon class="text-xl">meeting_room</mat-icon>
                  </div>
                  <div>
                    <h2 class="font-display font-black text-base sm:text-lg text-[#1e1b18] tracking-tight">
                      Create a Private Room
                    </h2>
                    <p class="text-xs text-[#5a413d]">
                      Generate a 6-character room code and invite link for friends
                    </p>
                  </div>
                </div>

                <!-- Target Points Selector -->
                <div class="space-y-1.5">
                  <div class="text-[11px] font-stamp font-bold uppercase tracking-wider text-[#5a413d]">
                    Target Winning Points
                  </div>
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    @for (pts of [100, 150, 200, 300]; track pts) {
                      <button
                        type="button"
                        (click)="selectedTargetPoints.set(pts)"
                        class="py-2 rounded-xl border text-xs font-display font-extrabold cursor-pointer transition"
                        [class]="selectedTargetPoints() === pts 
                          ? 'bg-[#ae291b] text-white border-[#ae291b]' 
                          : 'bg-[#faf2ed] text-[#1e1b18] border-[#e2bfb9] hover:bg-[#eee7e1]'"
                      >
                        {{ pts }} Pts
                      </button>
                    }
                  </div>
                </div>

                <!-- Max Players Selector -->
                <div class="space-y-1.5">
                  <div class="text-[11px] font-stamp font-bold uppercase tracking-wider text-[#5a413d]">
                    Room Size (Max Players)
                  </div>
                  <div class="grid grid-cols-5 gap-2">
                    @for (cnt of [2, 3, 4, 5, 6]; track cnt) {
                      <button
                        type="button"
                        (click)="selectedMaxPlayers.set(cnt)"
                        class="py-2 rounded-xl border text-xs font-display font-extrabold cursor-pointer transition"
                        [class]="selectedMaxPlayers() === cnt 
                          ? 'bg-[#1d3557] text-white border-[#1d3557]' 
                          : 'bg-[#faf2ed] text-[#1e1b18] border-[#e2bfb9] hover:bg-[#eee7e1]'"
                      >
                        {{ cnt }}P
                      </button>
                    }
                  </div>
                </div>
              </div>

              <button
                type="button"
                (click)="onCreateRoom()"
                class="w-full py-3.5 px-4 sm:px-5 rounded-xl bg-[#ae291b] hover:bg-[#d14230] text-white font-display font-black text-xs uppercase tracking-wider shadow-sm flex items-center justify-center gap-2 cursor-pointer transition whitespace-nowrap"
              >
                <mat-icon class="text-base">add_circle</mat-icon>
                <span>Create Private Room ({{ selectedTargetPoints() }} Pts · {{ selectedMaxPlayers() }}P)</span>
              </button>
            </div>

            <!-- Right Card: Join a Match (By Code OR Matchmaking Queue) -->
            <div class="bg-[#fffdf8] border border-[#e2bfb9] rounded-2xl p-4 sm:p-6 shadow-xs flex flex-col justify-between space-y-5 sm:space-y-6">
              <!-- Option A: Enter 6-Character Room Code -->
              <div class="space-y-3">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-xl bg-[#1d3557] text-white flex items-center justify-center shadow-xs shrink-0">
                    <mat-icon class="text-xl">vpn_key</mat-icon>
                  </div>
                  <div>
                    <h2 class="font-display font-black text-base sm:text-lg text-[#1e1b18] tracking-tight">
                      Join by Room Code
                    </h2>
                    <p class="text-xs text-[#5a413d]">
                      Enter a friend's 6-character private table code
                    </p>
                  </div>
                </div>

                <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    [formControl]="roomCodeControl"
                    placeholder="6-CHAR CODE (e.g. K7M9P2)"
                    maxlength="6"
                    class="flex-1 bg-[#faf2ed] border border-[#e2bfb9] rounded-xl px-4 py-2.5 text-sm font-stamp font-bold uppercase tracking-widest text-[#1e1b18] focus:outline-none focus:border-[#1d3557]"
                  />
                  <button
                    type="button"
                    (click)="onJoinRoomByCode()"
                    [disabled]="roomCodeControl.invalid"
                    class="px-5 py-2.5 rounded-xl bg-[#1d3557] hover:bg-[#152843] text-white font-display font-bold text-xs uppercase tracking-wider cursor-pointer transition disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    Join Room
                  </button>
                </div>
              </div>

              <div class="h-px bg-[#e2bfb9]"></div>

              <!-- Option B: Find Match (Bucket Matchmaking Queue) -->
              <div class="space-y-3">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded-xl bg-[#2a9d8f] text-white flex items-center justify-center shadow-xs shrink-0">
                    <mat-icon class="text-xl">groups</mat-icon>
                  </div>
                  <div>
                    <h2 class="font-display font-black text-base sm:text-lg text-[#1e1b18] tracking-tight">
                      Find Match (Matchmaking Queue)
                    </h2>
                    <p class="text-xs text-[#5a413d]">
                      Auto-match into bucket <strong class="font-stamp text-[#1e1b18]">{{ selectedTargetPoints() }}_{{ selectedMaxPlayers() }}</strong> ({{ selectedTargetPoints() }} Pts · {{ selectedMaxPlayers() }} Players)
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  (click)="onJoinQueue()"
                  class="w-full py-3.5 px-4 sm:px-5 rounded-xl bg-[#2a9d8f] hover:bg-[#238579] text-white font-display font-black text-xs uppercase tracking-wider shadow-sm flex items-center justify-center gap-2 cursor-pointer transition whitespace-nowrap"
                >
                  <mat-icon class="text-base">search</mat-icon>
                  <span>Join Matchmaking Queue ({{ selectedTargetPoints() }} Pts · {{ selectedMaxPlayers() }}P)</span>
                </button>
              </div>
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class OnlineLobby implements OnInit {
  public authService = inject(AuthService);
  public runtimeConfig = inject(RuntimeConfigService);
  public onlineSession = inject(OnlineSocketSessionService);

  backToHome = output<void>();
  openLifetimeStats = output<void>();

  showEndpointConfig = signal<boolean>(false);
  endpointValidationError = signal<string | null>(null);
  copiedInvite = signal<boolean>(false);

  selectedTargetPoints = signal<number>(200);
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
