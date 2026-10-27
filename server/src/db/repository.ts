// /server/src/db/repository.ts
import pg from 'pg';
import {
  PastMatchRecord,
  PlayerHistoryResponse,
  PublicRoomState,
  UserProfileStats,
} from '@flip7/shared';

const { Pool } = pg;

export class PostgresRepository {
  private pool: pg.Pool | null = null;
  private inMemoryUsers = new Map<string, UserProfileStats>();
  private inMemoryMatches: PastMatchRecord[] = [];

  constructor() {
    const dbUrl = process.env['DATABASE_URL'];
    if (dbUrl) {
      try {
        this.pool = new Pool({
          connectionString: dbUrl,
          connectionTimeoutMillis: 3000,
        });
        this.pool.on('error', () => {
          // Handled per query with fallback
        });
      } catch {
        this.pool = null;
      }
    }
  }

  /**
   * Persists match results when a room reaches GAME_OVER.
   * Only persists user profile rows for non-guest (Google-authenticated) users.
   */
  public async recordCompletedMatch(
    state: PublicRoomState,
    playerEmails: Map<string, string | null>
  ): Promise<void> {
    const hasRegisteredPlayer = state.players.some((p) => !p.isGuest);
    const finalStandings = [...state.players]
      .sort((a, b) => b.totalScore - a.totalScore)
      .map((p) => ({
        uid: p.id,
        displayName: p.displayName,
        totalScore: p.totalScore,
        isGuest: p.isGuest,
      }));

    const matchRecord: PastMatchRecord = {
      id: `match_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      roomCode: state.roomId,
      mode: state.mode,
      targetPoints: state.config.targetPoints,
      winnerUid: state.winnerId,
      roundsPlayed: state.roundHistory.length,
      finalStandings,
      roundLog: state.roundHistory,
      completedAt: new Date().toISOString(),
    };

    // Update in-memory store for immediate preview availability
    if (hasRegisteredPlayer || state.mode !== 'OFFLINE') {
      this.inMemoryMatches.unshift(matchRecord);
      if (this.inMemoryMatches.length > 100) {
        this.inMemoryMatches.pop();
      }
    }

    for (const player of state.players) {
      if (player.isGuest) continue;

      const isWinner = state.winnerId === player.id;
      let highestRound = 0;
      let flip7Count = 0;

      for (const round of state.roundHistory) {
        const pr = round.playerResults.find((r) => r.playerId === player.id);
        if (pr) {
          if (pr.roundPoints > highestRound) {
            highestRound = pr.roundPoints;
          }
          if (pr.status === 'FLIP_7_WINNER') {
            flip7Count += 1;
          }
        }
      }

      const existing = this.inMemoryUsers.get(player.id) || {
        uid: player.id,
        displayName: player.displayName,
        email: playerEmails.get(player.id) || null,
        gamesPlayed: 0,
        gamesWon: 0,
        highestRoundScore: 0,
        flip7BonusesAchieved: 0,
      };

      existing.displayName = player.displayName;
      existing.gamesPlayed += 1;
      if (isWinner) existing.gamesWon += 1;
      if (highestRound > existing.highestRoundScore) {
        existing.highestRoundScore = highestRound;
      }
      existing.flip7BonusesAchieved += flip7Count;
      this.inMemoryUsers.set(player.id, existing);

      if (this.pool) {
        try {
          await this.pool.query(
            `INSERT INTO users (uid, display_name, email, games_played, games_won, highest_round_score, flip7_bonuses_achieved, updated_at)
             VALUES ($1, $2, $3, 1, $4, $5, $6, NOW())
             ON CONFLICT (uid) DO UPDATE SET
               display_name = EXCLUDED.display_name,
               email = COALESCE(EXCLUDED.email, users.email),
               games_played = users.games_played + 1,
               games_won = users.games_won + $4,
               highest_round_score = GREATEST(users.highest_round_score, $5),
               flip7_bonuses_achieved = users.flip7_bonuses_achieved + $6,
               updated_at = NOW()`,
            [
              player.id,
              player.displayName,
              playerEmails.get(player.id) || null,
              isWinner ? 1 : 0,
              highestRound,
              flip7Count,
            ]
          );
        } catch {
          // Graceful fallback if Postgres is offline in dev environment
        }
      }
    }

    if (this.pool && hasRegisteredPlayer) {
      try {
        await this.pool.query(
          `INSERT INTO match_history (room_code, mode, target_points, winner_uid, rounds_played, final_standings, round_log)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb)`,
          [
            state.roomId,
            state.mode,
            state.config.targetPoints,
            state.winnerId,
            state.roundHistory.length,
            JSON.stringify(finalStandings),
            JSON.stringify(state.roundHistory),
          ]
        );
      } catch {
        // Fallback to in-memory matches
      }
    }
  }

  public async getPlayerHistory(
    uid: string,
    defaultDisplayName = 'Player',
    email: string | null = null
  ): Promise<PlayerHistoryResponse> {
    if (this.pool) {
      try {
        const userRes = await this.pool.query(
          `SELECT uid, display_name, email, games_played, games_won, highest_round_score, flip7_bonuses_achieved
           FROM users WHERE uid = $1`,
          [uid]
        );

        const matchesRes = await this.pool.query(
          `SELECT id, room_code, mode, target_points, winner_uid, rounds_played, final_standings, round_log, completed_at
           FROM match_history
           WHERE final_standings @> $1::jsonb
           ORDER BY completed_at DESC
           LIMIT 20`,
          [JSON.stringify([{ uid }])]
        );

        const row = userRes.rows[0];
        const profile: UserProfileStats = row
          ? {
              uid: row.uid,
              displayName: row.display_name,
              email: row.email,
              gamesPlayed: row.games_played,
              gamesWon: row.games_won,
              highestRoundScore: row.highest_round_score,
              flip7BonusesAchieved: row.flip7_bonuses_achieved,
            }
          : {
              uid,
              displayName: defaultDisplayName,
              email,
              gamesPlayed: 0,
              gamesWon: 0,
              highestRoundScore: 0,
              flip7BonusesAchieved: 0,
            };

        const recentMatches: PastMatchRecord[] = matchesRes.rows.map((m) => ({
          id: m.id,
          roomCode: m.room_code,
          mode: m.mode,
          targetPoints: m.target_points,
          winnerUid: m.winner_uid,
          roundsPlayed: m.rounds_played,
          finalStandings: m.final_standings,
          roundLog: m.round_log,
          completedAt: new Date(m.completed_at).toISOString(),
        }));

        return { profile, recentMatches };
      } catch {
        // Fall through to in-memory store
      }
    }

    const profile = this.inMemoryUsers.get(uid) || {
      uid,
      displayName: defaultDisplayName,
      email,
      gamesPlayed: 0,
      gamesWon: 0,
      highestRoundScore: 0,
      flip7BonusesAchieved: 0,
    };

    const recentMatches = this.inMemoryMatches
      .filter((m) => m.finalStandings.some((s) => s.uid === uid))
      .slice(0, 20);

    return { profile, recentMatches };
  }
}
