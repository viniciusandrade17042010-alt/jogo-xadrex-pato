import React, { useState } from 'react';
import { X, Trophy, RotateCcw } from 'lucide-react';
import { DIFFICULTIES, DUCK_COLORS, GameStats } from '../types/chess';

interface StatsModalProps {
  stats: GameStats;
  onClose: () => void;
  onReset: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const StatsModal: React.FC<StatsModalProps> = ({ stats, onClose, onReset }) => {
  const [confirmReset, setConfirmReset] = useState(false);

  const winRate =
    stats.totalGames > 0 ? Math.round((stats.wins / stats.totalGames) * 100) : 0;
  const avgMovesWin =
    stats.wins > 0 ? Math.round(stats.totalMovesInWins / stats.wins) : 0;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#19241B]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stats-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-[#F2ECE1] text-[#2A211B] border border-[#C9B9A3] rounded-2xl shadow-2xl p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-[#DFD4C3]">
          <div className="flex items-center gap-3">
            <Trophy className="w-5 h-5 text-[#7C5338] shrink-0" />
            <h2 id="stats-title" className="font-display text-2xl font-semibold">
              Estatísticas das Partidas
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#5E5247] hover:text-[#2A211B] hover:bg-[#E5DCCD] transition-colors cursor-pointer"
            aria-label="Fechar estatísticas"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Primary KPI Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-6 border-b border-[#DFD4C3]">
          <div>
            <p className="text-xs text-[#6E5F51] mb-1">Partidas</p>
            <p className="font-mono-tabular text-2xl font-semibold">{stats.totalGames}</p>
          </div>
          <div>
            <p className="text-xs text-[#6E5F51] mb-1">Vitórias</p>
            <p className="font-mono-tabular text-2xl font-semibold text-[#2F523B]">
              {stats.wins}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#6E5F51] mb-1">Taxa de Vitória</p>
            <p className="font-mono-tabular text-2xl font-semibold">{winRate}%</p>
          </div>
          <div>
            <p className="text-xs text-[#6E5F51] mb-1">Melhor Sequência</p>
            <p className="font-mono-tabular text-2xl font-semibold text-[#7C5338]">
              {stats.bestStreak}
            </p>
          </div>
        </div>

        {/* Secondary Tactical Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-5 border-b border-[#DFD4C3] text-sm">
          <div>
            <span className="text-[#6E5F51] block text-xs">Derrotas / Empates</span>
            <span className="font-mono-tabular font-medium">
              {stats.losses} / {stats.draws}
            </span>
          </div>
          <div>
            <span className="text-[#6E5F51] block text-xs">Sequência Atual</span>
            <span className="font-mono-tabular font-medium">{stats.currentStreak}</span>
          </div>
          <div>
            <span className="text-[#6E5F51] block text-xs">Capturas (Você / Pato)</span>
            <span className="font-mono-tabular font-medium">
              {stats.totalPlayerCaptures} / {stats.totalAiCaptures}
            </span>
          </div>
          <div>
            <span className="text-[#6E5F51] block text-xs">Média Lances / Vitória</span>
            <span className="font-mono-tabular font-medium">
              {avgMovesWin > 0 ? avgMovesWin : '—'}
            </span>
          </div>
        </div>

        {/* Per-Difficulty Breakdown */}
        <div className="py-5 border-b border-[#DFD4C3]">
          <h3 className="text-sm font-semibold text-[#4A3D32] mb-3">
            Desempenho por Nível de Dificuldade
          </h3>
          <div className="space-y-3">
            {DIFFICULTIES.map((d) => {
              const ds = stats.byDifficulty[d.id];
              const pct = ds.games > 0 ? Math.round((ds.wins / ds.games) * 100) : 0;
              return (
                <div key={d.id} className="flex items-center justify-between gap-4 text-sm">
                  <div className="min-w-[125px]">
                    <span className="font-medium text-[#2A211B]">{d.label}</span>
                    <span className="text-xs text-[#6E5F51] ml-1.5">· {d.subtitle}</span>
                  </div>
                  <div className="flex-1 h-2 bg-[#DFD4C3] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#2F523B] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="font-mono-tabular text-xs text-[#5E5247] min-w-[130px] text-right">
                    {ds.wins}V · {ds.losses}D · {ds.draws}E ({pct}%)
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Matches */}
        <div className="py-5">
          <h3 className="text-sm font-semibold text-[#4A3D32] mb-3">
            Histórico Recente
          </h3>
          {stats.recentMatches.length === 0 ? (
            <p className="text-sm text-[#6E5F51] py-4">
              Nenhuma partida concluída ainda. Comece um jogo para registrar seu desempenho.
            </p>
          ) : (
            <div className="divide-y divide-[#E3D9C9]">
              {stats.recentMatches.slice(0, 8).map((m) => {
                const diffLabel =
                  DIFFICULTIES.find((d) => d.id === m.difficulty)?.label ?? m.difficulty;
                const duckLabel =
                  DUCK_COLORS.find((c) => c.id === m.duckColor)?.label ?? m.duckColor;
                const resultText =
                  m.result === 'win'
                    ? 'Vitória'
                    : m.result === 'loss'
                      ? 'Derrota'
                      : 'Empate';
                const resultColor =
                  m.result === 'win'
                    ? 'text-[#2F523B]'
                    : m.result === 'loss'
                      ? 'text-[#991B1B]'
                      : 'text-[#6E5F51]';

                return (
                  <div
                    key={m.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`font-semibold ${resultColor}`}>{resultText}</span>
                      <span className="text-[#A89B8B]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#4A3D32]">{diffLabel}</span>
                      <span className="text-[#A89B8B]" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[#6E5F51]">{duckLabel}</span>
                    </div>
                    <div className="font-mono-tabular text-xs text-[#6E5F51] flex items-center gap-2">
                      <span>{m.movesCount} lances</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDuration(m.durationSec)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="pt-4 border-t border-[#DFD4C3] flex items-center justify-between gap-3">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={stats.totalGames === 0}
              className="px-3.5 py-2 text-xs font-medium text-[#6E5F51] hover:text-[#991B1B] disabled:opacity-40 disabled:pointer-events-none flex items-center gap-1.5 rounded-lg hover:bg-[#E5DCCD] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Limpar estatísticas
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[#991B1B] font-medium">Confirmar limpeza?</span>
              <button
                type="button"
                onClick={() => {
                  onReset();
                  setConfirmReset(false);
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#991B1B] rounded-lg hover:bg-[#7F1D1D] cursor-pointer"
              >
                Sim, apagar
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 text-xs font-medium text-[#5E5247] hover:bg-[#E5DCCD] rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-sm font-semibold text-[#FAF7F2] bg-[#2F523B] hover:bg-[#24402E] rounded-lg transition-colors cursor-pointer"
          >
            Voltar
          </button>
        </div>
      </div>
    </div>
  );
};
