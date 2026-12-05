import { Chess, Move } from 'chess.js';
import { Difficulty, DuckMood, PieceType } from '../types/chess';

const PIECE_VALUES: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at index 0, rank 1 at index 7)
const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 27, 27, 10, 5, 5],
  [0, 0, 0, 24, 24, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -22, -22, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 10, 10, 5, 0, -10],
  [-10, 5, 5, 10, 10, 5, 5, -10],
  [-10, 0, 10, 10, 10, 10, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 5, 0, 0, 0, 0, 5, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 10, 10, 10, 10, 10, 10, 5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 0, 5, 5, 0, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-5, 0, 5, 5, 5, 5, 0, -5],
  [0, 0, 5, 5, 5, 5, 0, -5],
  [-10, 5, 5, 5, 5, 5, 0, -10],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_MID_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

function getPstValue(type: PieceType, row: number, col: number, color: 'w' | 'b'): number {
  const r = color === 'w' ? row : 7 - row;
  switch (type) {
    case 'p':
      return PAWN_PST[r][col];
    case 'n':
      return KNIGHT_PST[r][col];
    case 'b':
      return BISHOP_PST[r][col];
    case 'r':
      return ROOK_PST[r][col];
    case 'q':
      return QUEEN_PST[r][col];
    case 'k':
      return KING_MID_PST[r][col];
  }
}

/**
 * Evaluates board from Black's (AI) perspective: positive = good for AI, negative = good for Player (White).
 */
export function evaluateBoardForBlack(chess: Chess): number {
  if (chess.isCheckmate()) {
    // Side to move is checkmated
    return chess.turn() === 'w' ? 100000 : -100000;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const sq = board[row][col];
      if (!sq) continue;
      const val = PIECE_VALUES[sq.type] + getPstValue(sq.type, row, col, sq.color);
      if (sq.color === 'b') {
        score += val;
      } else {
        score -= val;
      }
    }
  }

  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) => {
    const scoreA = moveHeuristic(a);
    const scoreB = moveHeuristic(b);
    return scoreB - scoreA;
  });
}

function moveHeuristic(move: Move): number {
  let score = 0;
  if (move.captured) {
    // MVV-LVA
    score += 10 * PIECE_VALUES[move.captured] - PIECE_VALUES[move.piece];
  }
  if (move.promotion) {
    score += PIECE_VALUES[move.promotion];
  }
  if (move.san.includes('+')) {
    score += 45;
  }
  if (move.san.includes('#')) {
    score += 10000;
  }
  return score;
}

function quiescence(
  chess: Chess,
  alpha: number,
  beta: number,
  maximizingBlack: boolean,
  qDepth: number,
): number {
  const standPat = evaluateBoardForBlack(chess);
  if (qDepth <= 0) return standPat;

  if (maximizingBlack) {
    if (standPat >= beta) return beta;
    if (alpha < standPat) alpha = standPat;

    const captures = orderMoves(
      chess.moves({ verbose: true }).filter((m) => m.captured || m.promotion),
    );
    for (const move of captures) {
      chess.move(move);
      const score = quiescence(chess, alpha, beta, false, qDepth - 1);
      chess.undo();
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  } else {
    if (standPat <= alpha) return alpha;
    if (beta > standPat) beta = standPat;

    const captures = orderMoves(
      chess.moves({ verbose: true }).filter((m) => m.captured || m.promotion),
    );
    for (const move of captures) {
      chess.move(move);
      const score = quiescence(chess, alpha, beta, true, qDepth - 1);
      chess.undo();
      if (score <= alpha) return alpha;
      if (score < beta) beta = score;
    }
    return beta;
  }
}

function alphabeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingBlack: boolean,
  useQuiescence: boolean,
  deadline: number,
): number {
  if (chess.isGameOver()) {
    return evaluateBoardForBlack(chess);
  }
  if (depth <= 0 || performance.now() > deadline) {
    return useQuiescence
      ? quiescence(chess, alpha, beta, maximizingBlack, 2)
      : evaluateBoardForBlack(chess);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));

  if (maximizingBlack) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = alphabeta(chess, depth - 1, alpha, beta, false, useQuiescence, deadline);
      chess.undo();
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha || performance.now() > deadline) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = alphabeta(chess, depth - 1, alpha, beta, true, useQuiescence, deadline);
      chess.undo();
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha || performance.now() > deadline) break;
    }
    return minEval;
  }
}

export function chooseAIMove(fen: string, difficulty: Difficulty): Move | null {
  const chess = new Chess(fen);
  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const depthMap: Record<Difficulty, number> = {
    easy: 1,
    medium: 2,
    hard: 3,
    master: 4,
  };

  const depth = depthMap[difficulty];
  const useQuiescence = difficulty === 'hard' || difficulty === 'master';
  const timeBudgetMs = difficulty === 'master' ? 850 : 500;
  const deadline = performance.now() + timeBudgetMs;

  const scoredMoves: { move: Move; score: number }[] = [];

  for (const move of moves) {
    chess.move(move);
    const score = alphabeta(
      chess,
      depth - 1,
      -Infinity,
      Infinity,
      false,
      useQuiescence,
      deadline,
    );
    chess.undo();
    scoredMoves.push({ move, score });
  }

  scoredMoves.sort((a, b) => b.score - a.score);

  if (difficulty === 'easy') {
    // Pick randomly from top 3 moves (or blunder occasionally unless immediate mate)
    if (scoredMoves[0].score > 90000) return scoredMoves[0].move;
    const poolSize = Math.min(4, scoredMoves.length);
    const idx = Math.floor(Math.random() * poolSize);
    return scoredMoves[idx].move;
  }

  if (difficulty === 'medium') {
    // Mostly best move, slight variety among nearly-equal top 2
    if (
      scoredMoves.length > 1 &&
      Math.abs(scoredMoves[0].score - scoredMoves[1].score) < 35 &&
      Math.random() < 0.3
    ) {
      return scoredMoves[1].move;
    }
    return scoredMoves[0].move;
  }

  // Hard & Master: pick strictly best (random tiebreak among identical scores)
  const bestScore = scoredMoves[0].score;
  const tied = scoredMoves.filter((s) => s.score === bestScore);
  return tied[Math.floor(Math.random() * tied.length)].move;
}

const PIECE_PT_NAMES: Record<PieceType, string> = {
  p: 'Peão',
  n: 'Cavalo',
  b: 'Bispo',
  r: 'Torre',
  q: 'Rainha',
  k: 'Rei',
};

export interface DuckReaction {
  mood: DuckMood;
  message: string;
}

export function evaluateDuckReaction(
  chess: Chess,
  lastMove: Move | null,
  mover: 'player' | 'ai',
): DuckReaction {
  const isGameOver = chess.isGameOver();
  const inCheck = chess.inCheck();

  if (isGameOver) {
    if (chess.isCheckmate()) {
      if (chess.turn() === 'w') {
        return { mood: 'happy', message: 'Xeque-mate! Vitória do pato!' };
      }
      return { mood: 'sad', message: 'Xeque-mate... Você me venceu!' };
    }
    return { mood: 'neutral', message: 'Empate! Boa partida.' };
  }

  if (mover === 'player') {
    // Player just moved; now it's AI's turn (Black)
    if (inCheck) {
      return {
        mood: 'scared',
        message: 'Ai! Estou em xeque! Que susto!',
      };
    }
    if (lastMove?.captured) {
      const lostPiece = PIECE_PT_NAMES[lastMove.captured];
      return {
        mood: 'sad',
        message: `Quack... você capturou meu ${lostPiece}!`,
      };
    }
    const evalScore = evaluateBoardForBlack(chess);
    if (evalScore >= 300) {
      return { mood: 'confident', message: 'Estou em vantagem! Minha vez...' };
    }
    if (evalScore <= -450) {
      return { mood: 'scared', message: 'Essa posição está perigosa...' };
    }
    return { mood: 'thinking', message: 'Hmm, pensando no próximo lance...' };
  }

  // AI just moved; now it's Player's turn (White)
  if (inCheck) {
    return {
      mood: 'confident',
      message: 'Xeque! Cuidado com o seu Rei!',
    };
  }
  if (lastMove?.captured) {
    const wonPiece = PIECE_PT_NAMES[lastMove.captured];
    return {
      mood: 'happy',
      message: `Quack! Peguei seu ${wonPiece}!`,
    };
  }

  const evalScore = evaluateBoardForBlack(chess);
  if (evalScore >= 250) {
    return { mood: 'confident', message: 'Ótimo lance! Sua vez.' };
  }
  if (evalScore <= -400) {
    return { mood: 'sad', message: 'Preciso me defender melhor...' };
  }
  return { mood: 'neutral', message: 'Lance feito! Sua vez de jogar.' };
}
