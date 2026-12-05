import React from 'react';
import { BarChart3, RotateCcw, ShieldAlert } from 'lucide-react';
import { DuckColor, DUCK_COLORS } from '../types/chess';

interface GameOverModalProps {
  result: 'win' | 'loss' | 'draw';
  reason: string;
  duckColor: DuckColor;
  duckMessage: string;
  movesCount: number;
  arrested?: boolean;
  onNewGame: () => void;
  onOpenStats: () => void;
  onDismiss: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  result,
  reason,
  duckColor,
  duckMessage,
  movesCount,
  arrested = false,
  onNewGame,
  onOpenStats,
  onDismiss,
}) => {
  const duckLabel = DUCK_COLORS.find((d) => d.id === duckColor)?.label ?? 'Pato';

  const heading = arrested
    ? 'Você Venceu... Mas Foi Preso!'
    : result === 'win'
      ? 'Você Venceu!'
      : result === 'loss'
        ? `${duckLabel} Venceu!`
        : 'Empate!';

  const accentColor = arrested
    ? 'text-[#7F1D1D]'
    : result === 'win'
      ? 'text-[#2F523B]'
      : result === 'loss'
        ? 'text-[#991B1B]'
        : 'text-[#7C5338]';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#19241B]/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
      onClick={onDismiss}
    >
      <div
        className={`relative overflow-hidden bg-[#F2ECE1] border rounded-2xl shadow-2xl p-6 sm:p-7 max-w-sm w-full text-center ${
          arrested ? 'border-[#52525B]' : 'border-[#C9B9A3]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {arrested && (
          <div className="mb-4 -mx-6 -mt-6 px-6 py-3 bg-[#1E242B] text-[#F2ECE1] flex items-center justify-center gap-2 border-b border-[#3F4854]">
            <ShieldAlert className="w-4 h-4 text-[#F87171]" />
            <span className="text-xs font-semibold tracking-wide uppercase">
              Ocorrência Policial no Bar · Cela 04
            </span>
          </div>
        )}

        <p className="text-xs text-[#6E5F51] mb-1">
          {reason} · <span className="font-mono-tabular">{movesCount} lances</span>
        </p>
        <h2
          id="gameover-title"
          className={`font-display text-2xl sm:text-3xl font-bold mb-2 ${accentColor}`}
        >
          {heading}
        </h2>
        <p className="text-sm text-[#4A3D32] mb-6 leading-relaxed">
          {arrested
            ? `Após 100 socos, o ${duckLabel.toLowerCase()} foi nocauteado e você levou a vitória — mas a polícia fechou o bar e você acabou atrás das grades.`
            : `${duckLabel}: "${duckMessage}"`}
        </p>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onNewGame}
            className={`w-full min-h-[44px] px-4 py-2.5 text-[#FAF7F2] text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              arrested
                ? 'bg-[#7C5338] hover:bg-[#66432D]'
                : 'bg-[#2F523B] hover:bg-[#24402E]'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            {arrested ? 'Pagar Fiança e Jogar de Novo' : 'Jogar Novamente'}
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenStats}
              className="min-h-[44px] px-3 py-2 bg-[#E9E0D0] hover:bg-[#DFD4C1] text-[#2A211B] text-sm font-medium rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <BarChart3 className="w-4 h-4" />
              Estatísticas
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[44px] px-3 py-2 border border-[#C9B9A3] hover:bg-[#EAE1D2] text-[#5E5247] text-sm font-medium rounded-xl transition-colors cursor-pointer"
            >
              {arrested ? 'Ver Cela' : 'Ver Tabuleiro'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
