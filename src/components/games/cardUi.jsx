import React from 'react';

export const SUIT_SYM = { h: '♥', d: '♦', c: '♣', s: '♠' };

export function suitClass(suit) {
  return suit === 'h' || suit === 'd' ? 'text-red-600' : 'text-slate-900';
}

export function CardButton({ card, selected, disabled, onClick }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`min-w-[46px] rounded-lg border px-2 py-1.5 text-sm font-bold transition-colors
        ${selected ? 'ring-2 ring-purple-500 bg-purple-50' : 'bg-white border-slate-300'}
        ${disabled ? 'opacity-50' : 'hover:bg-slate-50'} ${suitClass(card.suit)}`}
    >
      {card.rank}{SUIT_SYM[card.suit] || card.suit}
    </button>
  );
}