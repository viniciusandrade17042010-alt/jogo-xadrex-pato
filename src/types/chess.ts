export type Difficulty = 'easy' | 'medium' | 'hard' | 'master';

export type DuckColor = 'yellow' | 'white' | 'black';

export type DuckMood = 'neutral' | 'thinking' | 'happy' | 'sad' | 'scared' | 'confident';

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PieceColor = 'w' | 'b';

export interface DifficultyInfo {
  id: Difficulty;
  label: string;
  subtitle: string;
  depth: number;
}

export const DIFFICULTIES: DifficultyInfo[] = [
  { id: 'easy', label: 'Patinho', subtitle: 'Iniciante', depth: 1 },
  { id: 'medium', label: 'Lagoa', subtitle: 'Intermediário', depth: 2 },
  { id: 'hard', label: 'Grão-Pato', subtitle: 'Avançado', depth: 3 },
  { id: 'master', label: 'Mestre Pato', subtitle: 'Desafiador', depth: 4 },
];

export const DUCK_COLORS: { id: DuckColor; label: string; hex: string; borderHex: string }[] = [
  { id: 'yellow', label: 'Pato Amarelo', hex: '#FACC15', borderHex: '#CA8A04' },
  { id: 'white', label: 'Pato Branco', hex: '#FAF8F5', borderHex: '#A8A29E' },
  { id: 'black', label: 'Pato Preto', hex: '#26282E', borderHex: '#0F1014' },
];

export const MOOD_LABELS: Record<DuckMood, { label: string; color: string }> = {
  neutral: { label: 'Observando', color: '#57534E' },
  thinking: { label: 'Pensando...', color: '#B45309' },
  happy: { label: 'Feliz', color: '#15803D' },
  sad: { label: 'Triste', color: '#1D4ED8' },
  scared: { label: 'Com medo', color: '#B91C1C' },
  confident: { label: 'Confiante', color: '#9333EA' },
};

export interface DifficultyStats {
  games: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface MatchRecord {
  id: string;
  dateISO: string;
  result: 'win' | 'loss' | 'draw';
  reason: string;
  difficulty: Difficulty;
  duckColor: DuckColor;
  movesCount: number;
  durationSec: number;
  playerCaptures: number;
  aiCaptures: number;
}

export interface GameStats {
  totalGames: number;
  wins: number;
  losses: number;
  draws: number;
  currentStreak: number;
  bestStreak: number;
  totalPlayerCaptures: number;
  totalAiCaptures: number;
  totalChecksDelivered: number;
  totalMovesInWins: number;
  byDifficulty: Record<Difficulty, DifficultyStats>;
  recentMatches: MatchRecord[];
}
