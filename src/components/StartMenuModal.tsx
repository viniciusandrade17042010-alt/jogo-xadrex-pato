import React from 'react';
import {
  BarChart3,
  Play,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  Difficulty,
  DIFFICULTIES,
  DuckColor,
  DUCK_COLORS,
  DuckMood,
  MOOD_LABELS,
} from '../types/chess';

interface StartMenuModalProps {
  hasStarted: boolean;
  isGameOver: boolean;
  isAiThinking: boolean;
  moveCount: number;
  canUndo: boolean;
  difficulty: Difficulty;
  duckColor: DuckColor;
  duckMood: DuckMood;
  duckMessage: string;
  soundEnabled: boolean;
  onSelectDifficulty: (d: Difficulty) => void;
  onSelectDuckColor: (c: DuckColor) => void;
  onToggleSound: () => void;
  onStartOrResume: () => void;
  onNewGame: () => void;
  onUndo: () => void;
  onOpenStats: () => void;
}

export const StartMenuModal: React.FC<StartMenuModalProps> = ({
  hasStarted,
  isGameOver,
  isAiThinking,
  moveCount,
  canUndo,
  difficulty,
  duckColor,
  duckMood,
  duckMessage,
  soundEnabled,
  onSelectDifficulty,
  onSelectDuckColor,
  onToggleSound,
  onStartOrResume,
  onNewGame,
  onUndo,
  onOpenStats,
}) => {
  const activeDuckLabel =
    DUCK_COLORS.find((c) => c.id === duckColor)?.label ?? 'Pato Amarelo';
  const moodInfo = MOOD_LABELS[duckMood];

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#19241B]/72 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="menu-title"
    >
      <div className="w-full max-w-md bg-[#F2ECE1] text-[#2A211B] border border-[#C9B9A3] rounded-2xl shadow-2xl p-6 sm:p-8 max-h-[92vh] overflow-y-auto">
        {/* Title & Match / Duck Status */}
        <div className="text-center pb-5 border-b border-[#DFD4C3]">
          <p className="text-xs font-medium text-[#6B5B4B] mb-1.5">
            {hasStarted ? (
              <>
                <span className="font-mono-tabular">Lance {moveCount}</span>
                <span className="mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>
                  {isGameOver
                    ? 'Partida encerrada'
                    : isAiThinking
                      ? 'Vez do pato'
                      : 'Sua vez'}
                </span>
              </>
            ) : (
              'Uma partida tranquila'
            )}
          </p>
          <h1
            id="menu-title"
            className="font-display text-3xl sm:text-4xl font-bold text-[#2A211B] tracking-tight"
          >
            Xadrez da Tarde
          </h1>
          <p className="text-xs sm:text-sm text-[#5E5247] mt-2.5 leading-relaxed">
            <span className="font-semibold text-[#3A2E25]">{activeDuckLabel}</span>
            <span className="mx-1.5 text-[#A89B8B]" aria-hidden="true">
              ·
            </span>
            <span className="font-semibold" style={{ color: moodInfo.color }}>
              {moodInfo.label}
            </span>
            <span className="mx-1.5 text-[#A89B8B]" aria-hidden="true">
              —
            </span>
            <span>{duckMessage}</span>
          </p>
        </div>

        {/* Settings Section */}
        <div className="py-5 space-y-5 border-b border-[#DFD4C3]">
          {/* Duck Opponent Color */}
          <div>
            <label className="block text-xs font-semibold text-[#5E5247] mb-2.5">
              Companheiro de Mesa
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {DUCK_COLORS.map((c) => {
                const active = duckColor === c.id;
                const shortName = c.label.replace('Pato ', '');
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectDuckColor(c.id)}
                    aria-pressed={active}
                    className={`min-h-[48px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2F523B] text-[#F7F4EE] border-[#2F523B] shadow-xs'
                        : 'bg-[#E9E0D0] text-[#3A2E25] border-[#D3C5B0] hover:bg-[#E1D5C1]'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border shrink-0"
                      style={{
                        backgroundColor: c.hex,
                        borderColor: active ? '#F7F4EE' : c.borderHex,
                      }}
                    />
                    <span className="truncate">{shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* AI Difficulty */}
          <div>
            <label className="block text-xs font-semibold text-[#5E5247] mb-2.5">
              Nível de Dificuldade
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {DIFFICULTIES.map((d) => {
                const active = difficulty === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onSelectDifficulty(d.id)}
                    aria-pressed={active}
                    className={`min-h-[52px] px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2F523B] text-[#F7F4EE] border-[#2F523B] shadow-xs'
                        : 'bg-[#E9E0D0] text-[#2A211B] border-[#D3C5B0] hover:bg-[#E1D5C1]'
                    }`}
                  >
                    <div className="text-sm font-semibold leading-tight">{d.label}</div>
                    <div
                      className={`text-xs mt-0.5 ${
                        active ? 'text-[#D6E6D9]' : 'text-[#6E5F51]'
                      }`}
                    >
                      {d.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sound & Stats Row */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onToggleSound}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D3C5B0] bg-[#E9E0D0] hover:bg-[#E1D5C1] text-[#2A211B] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-4 h-4 text-[#2F523B]" />
                  <span>Som: Ligado</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-4 h-4 text-[#78685A]" />
                  <span>Som: Mudo</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenStats}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#D3C5B0] bg-[#E9E0D0] hover:bg-[#E1D5C1] text-[#2A211B] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <BarChart3 className="w-4 h-4 text-[#7C5338]" />
              <span>Estatísticas</span>
            </button>
          </div>
        </div>

        {/* Primary Actions */}
        <div className="pt-5 space-y-2.5">
          <button
            type="button"
            onClick={onStartOrResume}
            className="w-full min-h-[48px] px-5 py-3 bg-[#2F523B] hover:bg-[#24402E] text-[#FAF7F2] text-sm sm:text-base font-semibold rounded-xl flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{hasStarted ? 'Continuar Partida' : 'Iniciar Partida'}</span>
          </button>

          {hasStarted && (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo || isGameOver}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-[#D3C5B0] bg-[#EAE1D2] hover:bg-[#E0D4C0] disabled:opacity-40 disabled:pointer-events-none text-[#2A211B] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
                <span>Desfazer</span>
              </button>

              <button
                type="button"
                onClick={onNewGame}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#7C5338] hover:bg-[#66432D] text-[#FAF7F2] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Nova Partida</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
