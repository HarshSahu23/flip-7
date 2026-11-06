import { signal } from '@angular/core';
import { ActionFeedEntry, calculateRoundPoints, Card, PublicRoomState, ROUND_END_HOLD_MS } from '@flip7/shared';

// Keep the CSS durations on the board tied to this sequence as well.
export const TABLE_TIMING = { flip: 640, hand: 400, beat: 100, bust: 760, save: 620, settle: 160 } as const;
export const CARD_PREPARE_TIMEOUT_MS = 2000;

/** Serializes authoritative updates so a hand, turn, or dialog never outruns its card. */
export class TablePresentation {
  readonly state = signal<PublicRoomState | null>(null);
  readonly reveal = signal<ActionFeedEntry | null>(null);
  readonly busy = signal(false);
  readonly dealingPlayerId = signal<string | null>(null);
  readonly secondChanceExit = signal<{ playerId: string; cardIds: string[] } | null>(null);
  readonly timingScale = signal(1);

  private lastEventId: string | null = null;
  private roundId: string | null = null;
  private queue: { state: PublicRoomState; events: ActionFeedEntry[] }[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private generation = 0;

  constructor(
    private readonly reducedMotion = () => false,
    private readonly prepareCard?: (card: Card) => Promise<void>,
    private readonly onEvent?: (entry: ActionFeedEntry) => void,
  ) {}

  update(next: PublicRoomState | null): void {
    if (!next || next.status === 'WAITING_FOR_PLAYERS') {
      this.dispose();
      this.state.set(next);
      this.lastEventId = next?.actionFeed[0]?.id ?? null;
      this.roundId = null;
      return;
    }

    const marker = next.actionFeed.find((e) => e.type === 'DEAL' && !e.card);
    const prefix = `${next.roomId}:${next.roundNumber}:`;
    const roundId = marker ? `${prefix}${marker.id}`
      : this.roundId?.startsWith(prefix) ? this.roundId : prefix;
    const firstSnapshot = !this.state() || this.state()?.status === 'WAITING_FOR_PLAYERS';
    const previousIndex = next.actionFeed.findIndex((e) => e.id === this.lastEventId);
    let events = next.actionFeed.slice(0, previousIndex < 0 ? undefined : previousIndex).reverse();

    if (this.roundId !== roundId) {
      this.dispose();
      this.roundId = roundId;
      const markerIndex = events.findIndex((e) => e.id === marker?.id);
      events = events.slice(markerIndex + 1);
      // A reconnect hydrates the current table instead of replaying an old match.
      const canAnimateOpening = marker && events.some((e) => e.draw) &&
        (next.status === 'IN_PROGRESS' || next.status === 'AWAITING_ACTION_TARGET') &&
        events.every((e) => !['BANK', 'BUST', 'ROUND_END'].includes(e.type) && (!e.draw || e.draw.initialDeal));
      if (firstSnapshot && !canAnimateOpening) {
        this.state.set(next);
        this.lastEventId = next.actionFeed[0]?.id ?? null;
        return;
      }
      this.state.set({
        ...next, status: 'DEALING', activeCard: null, pendingInterrupt: null,
        flipThreeActive: null, winnerId: null, turnDeadlineAt: null,
        drawPileCount: next.drawPileCount + events.filter((e) => e.draw).length,
        players: next.players.map((p) => ({ ...p, status: 'ACTIVE', roundScore: 0,
          roundCards: [], numberCards: [], modifierCards: [], hasSecondChance: false, hasFlipSevenBonus: false })),
      });
    } else if (this.lastEventId && previousIndex < 0) {
      // More than the retained feed was missed: snap to the authoritative state.
      this.dispose();
      this.state.set(next);
      this.lastEventId = next.actionFeed[0]?.id ?? null;
      return;
    }

    this.lastEventId = next.actionFeed[0]?.id ?? null;
    this.queue.push({ state: next, events });
    if (!this.busy()) this.playNextBatch();
  }

  dispose(): void {
    this.generation++;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.queue = [];
    this.busy.set(false);
    this.reveal.set(null);
    this.dealingPlayerId.set(null);
    this.secondChanceExit.set(null);
    this.timingScale.set(1);
  }

  private wait(ms: number, callback: () => void, readingTime = false): void {
    if (this.reducedMotion() && !readingTime) { callback(); return; }
    this.timer = setTimeout(() => { this.timer = null; callback(); }, ms);
  }

  private playNextBatch(): void {
    const batch = this.queue.shift();
    if (!batch) {
      this.busy.set(false);
      this.dealingPlayerId.set(null);
      return;
    }
    this.busy.set(true);
    const playEvent = (index: number): void => {
      const entry = batch.events[index];
      if (!entry) {
        const wasFinished = ['ROUND_SUMMARY', 'GAME_OVER'].includes(this.state()?.status ?? '');
        this.state.set(batch.state);
        this.reveal.set(null);
        this.dealingPlayerId.set(null);
        if (!wasFinished && ['ROUND_SUMMARY', 'GAME_OVER'].includes(batch.state.status)) {
          this.wait(ROUND_END_HOLD_MS, () => this.playNextBatch(), true);
        } else this.playNextBatch();
        return;
      }
      if (!entry.draw || !entry.card) {
        // Target resolution can precede another group of opening draws in the same packet.
        // Apply it to the visible hand rather than borrowing that packet's future hand.
        if (entry.targetId && entry.card) {
          const card = entry.card;
          const visible = this.state()!;
          this.state.set({ ...visible, pendingInterrupt: null,
            players: visible.players.map((p) => {
              if (p.id !== entry.targetId) return p;
              if (card.actionType === 'FREEZE') {
                const points = calculateRoundPoints(p.roundCards).totalPoints;
                return { ...p, status: 'FROZEN', roundScore: points, totalScore: p.totalScore + points };
              }
              if (card.actionType === 'SECOND_CHANCE') {
                return { ...p, hasSecondChance: true, roundCards: [...p.roundCards, card] };
              }
              return p;
            }),
          });
        }
        this.onEvent?.(entry);
        playEvent(index + 1);
        return;
      }

      const before = this.state()!;
      const draw = entry.draw;
      // Bound large opening deals so online clocks do not expire during playback.
      const scale = draw.initialDeal && draw.flipThreeRemaining === null
        ? Math.min(1, 8 / before.players.length) : 1;
      this.timingScale.set(scale);
      const drawerId = entry.actorId ?? draw.player.id;
      this.dealingPlayerId.set(draw.initialDeal ? drawerId : null);
      this.state.set({ ...before, status: draw.initialDeal ? 'DEALING' : 'IN_PROGRESS',
        pendingInterrupt: null, currentTurnPlayerId: drawerId });
      const generation = this.generation;
      let revealed = false;
      const reveal = () => {
        if (generation !== this.generation || revealed) return;
        revealed = true;
        if (this.timer !== null) clearTimeout(this.timer);
        this.timer = null;
        this.reveal.set(entry);
        this.wait(TABLE_TIMING.flip * scale, () => {
          const visible = this.state()!;
          const previousPlayer = visible.players.find((p) => p.id === draw.player.id);
          const shield = previousPlayer?.roundCards.find((c) => c.actionType === 'SECOND_CHANCE');
          const saved = shield && previousPlayer?.hasSecondChance && !draw.player.hasSecondChance &&
            entry.card!.category === 'NUMBER' && entry.type === 'ACTION_TRIGGER';
          // Retain both physical cards through arrival and the paired discard animation.
          const presentedPlayer = saved ? { ...draw.player, hasSecondChance: true,
            roundCards: [...previousPlayer!.roundCards, entry.card!] } : draw.player;
          this.secondChanceExit.set(saved ? { playerId: draw.player.id, cardIds: [shield.id, entry.card!.id] } : null);
          this.state.set({ ...visible, activeCard: entry.card!,
            players: visible.players.map((p) => p.id === draw.player.id ? presentedPlayer : p),
            drawPileCount: Math.max(0, visible.drawPileCount - 1),
            flipThreeActive: draw.flipThreeRemaining !== null
              ? { targetPlayerId: drawerId, remainingDraws: draw.flipThreeRemaining } : null,
          });
          this.reveal.set(null);
          this.onEvent?.(entry);
          const hold = TABLE_TIMING.hand * scale + (saved ? TABLE_TIMING.save + TABLE_TIMING.beat :
            entry.type === 'BUST' ? TABLE_TIMING.bust + TABLE_TIMING.settle : TABLE_TIMING.beat * scale);
          this.wait(hold, () => {
            if (saved) {
              this.state.update((state) => state && ({ ...state,
                players: state.players.map((p) => p.id === draw.player.id ? draw.player : p) }));
              this.secondChanceExit.set(null);
            }
            playEvent(index + 1);
          });
        });
      };
      // A cold/slow mobile connection must not produce a blank flipping card.
      if (this.prepareCard) {
        // A stalled image request must never stall an authoritative online draw.
        // CardView can render its built-in face while the image finishes loading.
        this.timer = setTimeout(reveal, CARD_PREPARE_TIMEOUT_MS);
        void this.prepareCard(entry.card).then(reveal, reveal);
      } else reveal();
    };
    playEvent(0);
  }
}
