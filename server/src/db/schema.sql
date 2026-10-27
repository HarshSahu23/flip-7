CREATE TABLE IF NOT EXISTS users (
  uid VARCHAR(128) PRIMARY KEY,          -- Firebase UID
  display_name VARCHAR(64) NOT NULL,
  email VARCHAR(255),
  games_played INT DEFAULT 0,
  games_won INT DEFAULT 0,
  highest_round_score INT DEFAULT 0,
  flip7_bonuses_achieved INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS match_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code VARCHAR(6) NOT NULL,
  mode VARCHAR(32) NOT NULL,
  target_points INT NOT NULL,
  winner_uid VARCHAR(128),
  rounds_played INT NOT NULL,
  final_standings JSONB NOT NULL,        -- Array of { uid, displayName, totalScore, isGuest }
  round_log JSONB NOT NULL,              -- Serialized RoundHistoryEntry[]
  completed_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_match_history_completed_at ON match_history(completed_at DESC);
