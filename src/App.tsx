import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Move, Square } from 'chess.js';
import { Hand, Pause, RotateCcw, ShieldAlert } from 'lucide-react';
import { ChessViewport3D } from './components/ChessViewport3D';
import { StatsModal } from './components/StatsModal';
import { PromotionModal } from './components/PromotionModal';
import { GameOverModal } from './components/GameOverModal';
import { StartMenuModal } from './components/StartMenuModal';
import { chooseAIMove, evaluateDuckReaction } from './engine/chessAI';
import {
  Difficulty,
  DuckColor,
  DuckMood,
  GameStats,
  PieceType,
} from './types/chess';
import { loadStats, recordMatchResult, resetStats } from './utils/statsStorage';
import { soundFX } from './utils/soundEffects';

interface GameOutcome {
  result: 'win' | 'loss' | 'draw';
  reason: string;
}

function getKingSquare(chess: Chess, color: 'w' | 'b'): Square | null {
  const board = chess.board();
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell && cell.type === 'k' && cell.color === color) {
        return `${files[c]}${8 - r}` as Square;
      }
    }
  }
  return null;
}

function determineOutcome(chess: Chess): GameOutcome | null {
  if (!chess.isGameOver()) return null;
  if (chess.isCheckmate()) {
    if (chess.turn() === 'b') {
      return { result: 'win', reason: 'Xeque-mate' };
    }
    return { result: 'loss', reason: 'Xeque-mate' };
  }
  if (chess.isStalemate()) {
    return { result: 'draw', reason: 'Afogamento' };
  }
  if (chess.isThreefoldRepetition()) {
    return { result: 'draw', reason: 'Repetição tripla' };
  }
  if (chess.isInsufficientMaterial()) {
    return { result: 'draw', reason: 'Material insuficiente' };
  }
  return { result: 'draw', reason: 'Empate' };
}

const MAX_DUCK_PUNCHES = 100;

export default function App() {
  const chessRef = useRef<Chess>(new Chess());
  const aiTimerRef = useRef<number | null>(null);
  const blockedTimerRef = useRef<number | null>(null);
  const arrestTimerRef = useRef<number | null>(null);
  const koModalTimerRef = useRef<number | null>(null);
  const matchStartRef = useRef<number>(Date.now());
  const slapCountRef = useRef<number>(0);

  const [isBoardFlipped, setIsBoardFlipped] = useState(false);
  const [flipSignal, setFlipSignal] = useState(0);
  const [duckHitCount, setDuckHitCount] = useState(0);
  const [isDuckDead, setIsDuckDead] = useState(false);
  const [isArrested, setIsArrested] = useState(false);

  const [fen, setFen] = useState<string>(() => chessRef.current.fen());
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [duckColor, setDuckColor] = useState<DuckColor>('yellow');
  const [duckMood, setDuckMood] = useState<DuckMood>('neutral');
  const [duckMessage, setDuckMessage] = useState<string>(
    'Toque ou arraste uma peça branca para jogar.',
  );
  const [duckQuackSignal, setDuckQuackSignal] = useState(0);
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);

  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
  } | null>(null);

  const [hasStarted, setHasStarted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [statsOpen, setStatsOpen] = useState(false);
  const [stats, setStats] = useState<GameStats>(() => loadStats());

  const [playerCaptures, setPlayerCaptures] = useState(0);
  const [aiCaptures, setAiCaptures] = useState(0);
  const [checksDelivered, setChecksDelivered] = useState(0);

  const [gameOutcome, setGameOutcome] = useState<GameOutcome | null>(null);
  const [showGameOverModal, setShowGameOverModal] = useState(false);
  const matchRecordedRef = useRef(false);

  const liveMetaRef = useRef({
    difficulty,
    duckColor,
    playerCaptures,
    aiCaptures,
    checksDelivered,
  });
  liveMetaRef.current = {
    difficulty,
    duckColor,
    playerCaptures,
    aiCaptures,
    checksDelivered,
  };

  const turn = chessRef.current.turn();
  const moveCount = Math.ceil(chessRef.current.history().length / 2);

  const checkedKingSquare = useMemo(() => {
    const c = new Chess(fen);
    if (!c.inCheck()) return null;
    return getKingSquare(c, c.turn());
  }, [fen]);

  const legalMovesFromSquare = useCallback((sq: Square): Move[] => {
    return chessRef.current.moves({ square: sq, verbose: true });
  }, []);

  const finalizeIfOver = useCallback(
    (
      chess: Chess,
      pCap: number,
      aCap: number,
      chkCount: number,
      diff: Difficulty,
      dColor: DuckColor,
    ) => {
      const outcome = determineOutcome(chess);
      if (!outcome) return false;

      setGameOutcome(outcome);
      setShowGameOverModal(true);

      if (!matchRecordedRef.current) {
        matchRecordedRef.current = true;
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - matchStartRef.current) / 1000),
        );
        const totalMoves = Math.ceil(chess.history().length / 2);
        setStats((prev) =>
          recordMatchResult(prev, {
            result: outcome.result,
            reason: outcome.reason,
            difficulty: diff,
            duckColor: dColor,
            movesCount: totalMoves,
            durationSec,
            playerCaptures: pCap,
            aiCaptures: aCap,
            checksDelivered: chkCount,
          }),
        );
      }
      return true;
    },
    [],
  );

  const triggerAiTurn = useCallback(
    (
      activeDiff: Difficulty,
      activeDuckColor: DuckColor,
      currentPlayerCaps: number,
      currentAiCaps: number,
      currentChecks: number,
    ) => {
      if (aiTimerRef.current) {
        window.clearTimeout(aiTimerRef.current);
      }

      setIsAiThinking(true);
      const thinkDelay = activeDiff === 'easy' ? 460 : 560;

      aiTimerRef.current = window.setTimeout(() => {
        const chess = chessRef.current;
        if (chess.isGameOver() || chess.turn() !== 'b') {
          setIsAiThinking(false);
          return;
        }

        const aiMove = chooseAIMove(chess.fen(), activeDiff);
        if (!aiMove) {
          setIsAiThinking(false);
          return;
        }

        const executed = chess.move(aiMove);
        const nextAiCaps = currentAiCaps + (executed.captured ? 1 : 0);
        if (executed.captured) {
          setAiCaptures(nextAiCaps);
        }

        setLastMove({ from: executed.from as Square, to: executed.to as Square });
        setFen(chess.fen());
        setIsAiThinking(false);

        const reaction = evaluateDuckReaction(chess, executed, 'ai');
        setDuckMood(reaction.mood);
        setDuckMessage(reaction.message);
        setDuckQuackSignal((s) => s + 1);

        if (chess.inCheck()) {
          soundFX.playCheck();
          soundFX.playDuckQuack(reaction.mood);
        } else if (executed.captured) {
          soundFX.playCapture();
          soundFX.playDuckQuack(reaction.mood);
        } else {
          soundFX.playMove();
          soundFX.playDuckQuack(reaction.mood);
        }

        finalizeIfOver(
          chess,
          currentPlayerCaps,
          nextAiCaps,
          currentChecks,
          activeDiff,
          activeDuckColor,
        );
      }, thinkDelay);
    },
    [finalizeIfOver],
  );

  const executePlayerMove = useCallback(
    (from: Square, to: Square, promotion?: Exclude<PieceType, 'p' | 'k'>) => {
      const chess = chessRef.current;
      if (chess.isGameOver() || chess.turn() !== 'w') return;

      const moveResult = chess.move({ from, to, promotion: promotion ?? 'q' });
      if (!moveResult) return;

      const nextPlayerCaps = playerCaptures + (moveResult.captured ? 1 : 0);
      const nextChecks = checksDelivered + (chess.inCheck() ? 1 : 0);

      if (moveResult.captured) setPlayerCaptures(nextPlayerCaps);
      if (chess.inCheck()) setChecksDelivered(nextChecks);

      setLastMove({ from: moveResult.from as Square, to: moveResult.to as Square });
      setFen(chess.fen());

      const reaction = evaluateDuckReaction(chess, moveResult, 'player');
      setDuckMood(reaction.mood);
      setDuckMessage(reaction.message);

      if (chess.inCheck()) {
        soundFX.playCheck();
        soundFX.playDuckQuack(reaction.mood);
      } else if (moveResult.captured) {
        soundFX.playCapture();
        soundFX.playDuckQuack(reaction.mood);
      } else {
        soundFX.playMove();
      }

      const ended = finalizeIfOver(
        chess,
        nextPlayerCaps,
        aiCaptures,
        nextChecks,
        difficulty,
        duckColor,
      );

      if (!ended) {
        triggerAiTurn(
          difficulty,
          duckColor,
          nextPlayerCaps,
          aiCaptures,
          nextChecks,
        );
      }
    },
    [
      aiCaptures,
      checksDelivered,
      difficulty,
      duckColor,
      finalizeIfOver,
      playerCaptures,
      triggerAiTurn,
    ],
  );

  const showBlockedFeedback = useCallback((msg: string) => {
    setBlockedNotice(msg);
    soundFX.playBlocked();
    if (blockedTimerRef.current) {
      window.clearTimeout(blockedTimerRef.current);
    }
    blockedTimerRef.current = window.setTimeout(() => {
      setBlockedNotice(null);
    }, 2600);
  }, []);

  const handleBlockedMoveAttempt = useCallback(
    (from: Square, to: Square) => {
      const chess = chessRef.current;
      if (chess.isGameOver() || chess.turn() !== 'w') return;

      const piece = chess.get(from);
      if (!piece || piece.color !== 'w') return;

      const targetPiece = chess.get(to);
      if (targetPiece && targetPiece.color === 'w') return;

      const files = 'abcdefgh';
      const df = files.indexOf(to[0]) - files.indexOf(from[0]);
      const dr = parseInt(to[1], 10) - parseInt(from[1], 10);
      const absF = Math.abs(df);
      const absR = Math.abs(dr);

      let matchesPattern = false;
      if (piece.type === 'p') {
        matchesPattern =
          (df === 0 && !targetPiece && (dr === 1 || (from[1] === '2' && dr === 2))) ||
          (absF === 1 && dr === 1 && Boolean(targetPiece));
      } else if (piece.type === 'n') {
        matchesPattern = (absF === 2 && absR === 1) || (absF === 1 && absR === 2);
      } else if (piece.type === 'b') {
        matchesPattern = absF === absR && absF > 0;
      } else if (piece.type === 'r') {
        matchesPattern = (absF === 0 || absR === 0) && absF + absR > 0;
      } else if (piece.type === 'q') {
        matchesPattern = (absF === absR || absF === 0 || absR === 0) && absF + absR > 0;
      } else if (piece.type === 'k') {
        matchesPattern = (absF <= 1 && absR <= 1 && absF + absR > 0) || (absR === 0 && absF === 2);
      }

      if (!matchesPattern) return;

      if (chess.inCheck()) {
        showBlockedFeedback('Jogada bloqueada: seu Rei já está em xeque!');
      } else {
        showBlockedFeedback('Jogada bloqueada: esse movimento deixaria seu Rei em xeque!');
      }
    },
    [showBlockedFeedback],
  );

  const handleMoveAttempt = useCallback(
    (from: Square, to: Square) => {
      const chess = chessRef.current;
      if (
        chess.isGameOver() ||
        chess.turn() !== 'w' ||
        isAiThinking ||
        menuOpen ||
        isBoardFlipped ||
        isDuckDead ||
        isArrested
      ) {
        return;
      }

      const legalMoves = chess.moves({ square: from, verbose: true });
      const matching = legalMoves.filter((m) => m.to === to);
      if (matching.length === 0) {
        handleBlockedMoveAttempt(from, to);
        return;
      }

      setBlockedNotice(null);
      if (matching.some((m) => m.promotion)) {
        setPendingPromotion({ from, to });
        return;
      }

      executePlayerMove(from, to);
    },
    [
      executePlayerMove,
      handleBlockedMoveAttempt,
      isAiThinking,
      isArrested,
      isBoardFlipped,
      isDuckDead,
      menuOpen,
    ],
  );

  const handleDuckTap = useCallback(() => {
    if (isDuckDead || isArrested) return;
    soundFX.unlock();

    slapCountRef.current += 1;
    const nextHits = Math.min(MAX_DUCK_PUNCHES, slapCountRef.current);
    setDuckHitCount(nextHits);

    if (nextHits >= MAX_DUCK_PUNCHES) {
      if (aiTimerRef.current) {
        window.clearTimeout(aiTimerRef.current);
        aiTimerRef.current = null;
      }
      setIsAiThinking(false);
      setPendingPromotion(null);
      setBlockedNotice(null);
      setIsDuckDead(true);
      setDuckMood('sad');
      setDuckMessage('...');
      soundFX.playDuckKO();

      const reason = 'Vitória por nocaute (100 socos)';
      setGameOutcome({ result: 'win', reason });

      if (!matchRecordedRef.current) {
        matchRecordedRef.current = true;
        const meta = liveMetaRef.current;
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - matchStartRef.current) / 1000),
        );
        const totalMoves = Math.ceil(chessRef.current.history().length / 2);
        setStats((prev) =>
          recordMatchResult(prev, {
            result: 'win',
            reason,
            difficulty: meta.difficulty,
            duckColor: meta.duckColor,
            movesCount: totalMoves,
            durationSec,
            playerCaptures: meta.playerCaptures,
            aiCaptures: meta.aiCaptures,
            checksDelivered: meta.checksDelivered,
          }),
        );
      }

      arrestTimerRef.current = window.setTimeout(() => {
        setIsArrested(true);
        soundFX.playArrested();
      }, 380);

      koModalTimerRef.current = window.setTimeout(() => {
        setShowGameOverModal(true);
      }, 1350);
      return;
    }

    soundFX.playDuckSlap(nextHits);

    let msg = 'Ai! Sem bater no pato!';
    if (nextHits >= 85) {
      msg = 'SOCORRO!! Chama a polícia, não aguento mais!!';
    } else if (nextHits >= 60) {
      msg = 'Para com isso! Eu tô vendo estrelas!!';
    } else if (nextHits >= 30) {
      msg = 'Ei, calma aí! É só xadrez no bar!!';
    } else {
      const earlyMsgs = [
        'Ai! Sem bater no pato!',
        'Quack!! Minha cabeça!',
        'Ei, calma aí! É só um jogo entre amigos!',
        'Poxa, não precisa apelar no bar!',
      ];
      msg = earlyMsgs[(nextHits - 1) % earlyMsgs.length];
    }

    setDuckMood(nextHits % 2 === 0 ? 'sad' : 'scared');
    setDuckMessage(msg);
  }, [isArrested, isDuckDead]);

  const handleFlipBoard = useCallback(() => {
    if (isArrested || isDuckDead) return;
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    soundFX.unlock();
    soundFX.playTableFlip();
    setIsAiThinking(false);
    setPendingPromotion(null);
    setBlockedNotice(null);
    setShowGameOverModal(false);
    setIsBoardFlipped(true);
    setFlipSignal((s) => s + 1);
    setDuckMood('scared');
    setDuckMessage('Ei!! O tabuleiro todo! Calma, amigo!');
  }, [isArrested, isDuckDead]);

  const handleNewGame = useCallback(() => {
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (arrestTimerRef.current) {
      window.clearTimeout(arrestTimerRef.current);
      arrestTimerRef.current = null;
    }
    if (koModalTimerRef.current) {
      window.clearTimeout(koModalTimerRef.current);
      koModalTimerRef.current = null;
    }
    chessRef.current = new Chess();
    matchStartRef.current = Date.now();
    matchRecordedRef.current = false;
    slapCountRef.current = 0;

    setFen(chessRef.current.fen());
    setLastMove(null);
    setPendingPromotion(null);
    setIsAiThinking(false);
    setPlayerCaptures(0);
    setAiCaptures(0);
    setChecksDelivered(0);
    setGameOutcome(null);
    setShowGameOverModal(false);
    setBlockedNotice(null);
    setIsBoardFlipped(false);
    setFlipSignal(0);
    setDuckHitCount(0);
    setIsDuckDead(false);
    setIsArrested(false);
    setDuckMood('neutral');
    setDuckMessage('Nova partida! Faça seu primeiro lance.');
    setHasStarted(true);
    setMenuOpen(false);
  }, []);

  const handleStartOrResume = useCallback(() => {
    soundFX.unlock();
    if (!hasStarted) {
      matchStartRef.current = Date.now();
      setHasStarted(true);
      soundFX.playDuckQuack('neutral');
      setDuckQuackSignal((s) => s + 1);
    }
    setMenuOpen(false);
  }, [hasStarted]);

  const handleUndo = useCallback(() => {
    const chess = chessRef.current;
    if (isAiThinking || gameOutcome || isBoardFlipped) return;
    const historyLen = chess.history().length;
    if (historyLen < 2) return;

    const undoneAi = chess.undo();
    const undonePlayer = chess.undo();
    if (undoneAi?.captured) setAiCaptures((c) => Math.max(0, c - 1));
    if (undonePlayer?.captured) setPlayerCaptures((c) => Math.max(0, c - 1));

    const hist = chess.history({ verbose: true });
    const prev = hist.length > 0 ? hist[hist.length - 1] : null;
    setLastMove(prev ? { from: prev.from as Square, to: prev.to as Square } : null);
    setFen(chess.fen());
    setDuckMood('neutral');
    setDuckMessage('Lance desfeito. Sua vez novamente.');
    setMenuOpen(false);
  }, [gameOutcome, isAiThinking, isBoardFlipped]);

  const handleToggleSound = () => {
    const next = !soundEnabled;
    soundFX.enabled = next;
    setSoundEnabled(next);
    if (next) {
      soundFX.unlock();
      soundFX.playDuckQuack(duckMood);
    }
  };

  useEffect(() => {
    return () => {
      if (aiTimerRef.current) {
        window.clearTimeout(aiTimerRef.current);
      }
      if (blockedTimerRef.current) {
        window.clearTimeout(blockedTimerRef.current);
      }
      if (arrestTimerRef.current) {
        window.clearTimeout(arrestTimerRef.current);
      }
      if (koModalTimerRef.current) {
        window.clearTimeout(koModalTimerRef.current);
      }
    };
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#253829]">
      {/* Full-Viewport 3D Chess & Duck Canvas */}
      <ChessViewport3D
        fen={fen}
        turn={turn}
        isGameOver={Boolean(gameOutcome)}
        isAiThinking={isAiThinking}
        isPaused={menuOpen || statsOpen || Boolean(pendingPromotion)}
        isBoardFlipped={isBoardFlipped}
        flipSignal={flipSignal}
        isDuckDead={isDuckDead}
        isArrested={isArrested}
        duckColor={duckColor}
        duckMood={duckMood}
        duckQuackSignal={duckQuackSignal}
        lastMove={lastMove}
        checkedKingSquare={checkedKingSquare}
        legalMovesFromSquare={legalMovesFromSquare}
        onMoveAttempt={handleMoveAttempt}
        onBlockedMoveAttempt={handleBlockedMoveAttempt}
        onDuckTap={handleDuckTap}
      />

      {/* Clean Top-Right Pause / Menu Button Only */}
      {hasStarted && (
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Pausar e abrir menu"
          className="fixed top-4 right-4 z-20 min-h-[44px] px-4 py-2.5 bg-[#F2ECE1]/95 hover:bg-[#E7DDD0] border border-[#C9B9A3] text-[#2A211B] rounded-xl shadow-sm text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Pause className="w-4 h-4 text-[#2F523B]" />
          <span>Menu</span>
        </button>
      )}

      {/* Bottom-Left Flip / Reset Board Button */}
      {hasStarted && !menuOpen && !isArrested && (
        <button
          type="button"
          onClick={isBoardFlipped ? handleNewGame : handleFlipBoard}
          className="fixed bottom-4 left-4 z-20 min-h-[44px] px-4 py-2.5 bg-[#F2ECE1]/95 hover:bg-[#E7DDD0] border border-[#C9B9A3] text-[#2A211B] rounded-xl shadow-sm text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isBoardFlipped ? (
            <>
              <RotateCcw className="w-4 h-4 text-[#2F523B]" />
              <span>Arrumar tabuleiro</span>
            </>
          ) : (
            <>
              <Hand className="w-4 h-4 text-[#7C5338]" />
              <span>Virar tabuleiro</span>
            </>
          )}
        </button>
      )}

      {/* Bottom-Right Duck Punch Counter (only appears once player punches the duck) */}
      {hasStarted && !menuOpen && duckHitCount > 0 && !isDuckDead && (
        <div className="pointer-events-none fixed bottom-4 right-4 z-20 bg-[#F2ECE1]/95 border border-[#C9B9A3] text-[#2A211B] rounded-xl shadow-sm px-3.5 py-2 min-w-[148px]">
          <div className="flex items-center justify-between gap-3 text-xs font-semibold">
            <span className="text-[#5E5247]">Socos no pato</span>
            <span className="font-mono-tabular text-[#8E2A23]">
              {duckHitCount}/{MAX_DUCK_PUNCHES}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#DFD4C3] overflow-hidden">
            <div
              className="h-full bg-[#991B1B] transition-[width] duration-150"
              style={{ width: `${Math.min(100, (duckHitCount / MAX_DUCK_PUNCHES) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Bottom-Left / Right Jail Bailout Action when viewing cell after arrest */}
      {hasStarted && !menuOpen && isArrested && !showGameOverModal && (
        <button
          type="button"
          onClick={handleNewGame}
          className="fixed bottom-4 left-4 z-20 min-h-[44px] px-4 py-2.5 bg-[#7C5338] hover:bg-[#66432D] border border-[#5C3D28] text-[#FAF7F2] rounded-xl shadow-md text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShieldAlert className="w-4 h-4 text-[#FCA5A5]" />
          <span>Pagar fiança e jogar de novo</span>
        </button>
      )}

      {/* Non-intrusive bottom notice when a move is blocked due to check */}
      {hasStarted && blockedNotice && (
        <div className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 z-20 max-w-[92vw] bg-[#F9ECEA] border border-[#D9ABA4] text-[#8E2A23] rounded-xl px-4 py-2 text-xs sm:text-sm font-medium text-center shadow-md">
          {blockedNotice}
        </div>
      )}

      {/* Start / Pause Menu Overlay */}
      {menuOpen && !statsOpen && (
        <StartMenuModal
          hasStarted={hasStarted}
          isGameOver={Boolean(gameOutcome)}
          isAiThinking={isAiThinking}
          moveCount={moveCount}
          canUndo={
            chessRef.current.history().length >= 2 &&
            !isAiThinking &&
            !isBoardFlipped &&
            !isArrested &&
            !isDuckDead
          }
          difficulty={difficulty}
          duckColor={duckColor}
          duckMood={duckMood}
          duckMessage={duckMessage}
          soundEnabled={soundEnabled}
          onSelectDifficulty={setDifficulty}
          onSelectDuckColor={(c) => {
            setDuckColor(c);
            soundFX.unlock();
            soundFX.playDuckQuack(duckMood);
            setDuckQuackSignal((s) => s + 1);
          }}
          onToggleSound={handleToggleSound}
          onStartOrResume={handleStartOrResume}
          onNewGame={handleNewGame}
          onUndo={handleUndo}
          onOpenStats={() => setStatsOpen(true)}
        />
      )}

      {/* Pawn Promotion Modal */}
      {pendingPromotion && (
        <PromotionModal
          onSelect={(promoPiece) => {
            const { from, to } = pendingPromotion;
            setPendingPromotion(null);
            executePlayerMove(from, to, promoPiece);
          }}
          onCancel={() => setPendingPromotion(null)}
        />
      )}

      {/* Game Over Modal */}
      {gameOutcome && showGameOverModal && !menuOpen && (
        <GameOverModal
          result={gameOutcome.result}
          reason={gameOutcome.reason}
          duckColor={duckColor}
          duckMessage={duckMessage}
          movesCount={moveCount}
          arrested={isArrested}
          onNewGame={handleNewGame}
          onOpenStats={() => {
            setShowGameOverModal(false);
            setStatsOpen(true);
          }}
          onDismiss={() => setShowGameOverModal(false)}
        />
      )}

      {/* Statistics Modal */}
      {statsOpen && (
        <StatsModal
          stats={stats}
          onClose={() => setStatsOpen(false)}
          onReset={() => setStats(resetStats())}
        />
      )}
    </div>
  );
}
