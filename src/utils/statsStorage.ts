import { Difficulty, DuckColor, GameStats, MatchRecord } from '../types/chess';

const STORAGE_KEY = 'xadrez_do_pato_stats_v1';

export function createEmptyStats(): GameStats {
  return {
    totalGames: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    currentStreak: 0,
    bestStreak: 0,
    totalPlayerCaptures: 0,
    totalAiCaptures: 0,
    totalChecksDelivered: 0,
    totalMovesInWins: 0,
    byDifficulty: {
      easy: { games: 0, wins: 0, losses: 0, draws: 0 },
      medium: { games: 0, wins: 0, losses: 0, draws: 0 },
      hard: { games: 0, wins: 0, losses: 0, draws: 0 },
      master: { games: 0, wins: 0, losses: 0, draws: 0 },
    },
    recentMatches: [],
  };
}

export function loadStats(): GameStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyStats();
    const parsed = JSON.parse(raw) as Partial<GameStats>;
    const base = createEmptyStats();
    return {
      ...base,
      ...parsed,
      byDifficulty: {
        ...base.byDifficulty,
        ...(parsed.byDifficulty ?? {}),
      },
      recentMatches: Array.isArray(parsed.recentMatches) ? parsed.recentMatches : [],
    };
  } catch {
    return createEmptyStats();
  }
}

export function saveStats(stats: GameStats): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore quota errors
  }
}

export function resetStats(): GameStats {
  const empty = createEmptyStats();
  saveStats(empty);
  return empty;
}

export function recordMatchResult(
  current: GameStats,
  payload: {
    result: 'win' | 'loss' | 'draw';
    reason: string;
    difficulty: Difficulty;
    duckColor: DuckColor;
    movesCount: number;
    durationSec: number;
    playerCaptures: number;
    aiCaptures: number;
    checksDelivered: number;
  },
): GameStats {
  const next: GameStats = structuredClone(current);
  next.totalGames += 1;
  next.totalPlayerCaptures += payload.playerCaptures;
  next.totalAiCaptures += payload.aiCaptures;
  next.totalChecksDelivered += payload.checksDelivered;

  const diffStats = next.byDifficulty[payload.difficulty];
  diffStats.games += 1;

  if (payload.result === 'win') {
    next.wins += 1;
    diffStats.wins += 1;
    next.currentStreak += 1;
    next.bestStreak = Math.max(next.bestStreak, next.currentStreak);
    next.totalMovesInWins += payload.movesCount;
  } else if (payload.result === 'loss') {
    next.losses += 1;
    diffStats.losses += 1;
    next.currentStreak = 0;
  } else {
    next.draws += 1;
    diffStats.draws += 1;
    next.currentStreak = 0;
  }

  const record: MatchRecord = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dateISO: new Date().toISOString(),
    result: payload.result,
    reason: payload.reason,
    difficulty: payload.difficulty,
    duckColor: payload.duckColor,
    movesCount: payload.movesCount,
    durationSec: payload.durationSec,
    playerCaptures: payload.playerCaptures,
    aiCaptures: payload.aiCaptures,
  };

  next.recentMatches = [record, ...next.recentMatches].slice(0, 15);
  saveStats(next);
  return next;
}
