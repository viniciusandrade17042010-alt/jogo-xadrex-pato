import React from 'react';
import { PieceType } from '../types/chess';

interface PromotionModalProps {
  onSelect: (piece: Exclude<PieceType, 'p' | 'k'>) => void;
  onCancel: () => void;
}

const PROMO_OPTIONS: { type: Exclude<PieceType, 'p' | 'k'>; label: string; symbol: string }[] = [
  { type: 'q', label: 'Rainha', symbol: '♕' },
  { type: 'r', label: 'Torre', symbol: '♖' },
  { type: 'b', label: 'Bispo', symbol: '♗' },
  { type: 'n', label: 'Cavalo', symbol: '♘' },
];

export const PromotionModal: React.FC<PromotionModalProps> = ({ onSelect, onCancel }) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#19241B]/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="promo-title"
      onClick={onCancel}
    >
      <div
        className="bg-[#F2ECE1] border border-[#C9B9A3] rounded-2xl shadow-2xl p-6 max-w-sm w-full text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="promo-title" className="font-display text-xl font-semibold text-[#2A211B] mb-1">
          Promover Peão
        </h2>
        <p className="text-xs text-[#6E5F51] mb-5">
          Escolha a peça para substituir seu peão na última fileira.
        </p>

        <div className="grid grid-cols-2 gap-3">
          {PROMO_OPTIONS.map((opt) => (
            <button
              key={opt.type}
              type="button"
              onClick={() => onSelect(opt.type)}
              className="min-h-[64px] flex flex-col items-center justify-center gap-1 p-3 rounded-xl border border-[#D3C5B0] bg-[#E9E0D0] hover:bg-[#DFD4C1] hover:border-[#2F523B] transition-colors cursor-pointer"
            >
              <span className="text-3xl leading-none text-[#2A211B]">{opt.symbol}</span>
              <span className="text-sm font-semibold text-[#2A211B]">{opt.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
