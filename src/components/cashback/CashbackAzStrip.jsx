import React, { useMemo } from 'react';

const PL_LETTERS = 'AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ'.split('');

function firstLetter(name) {
  if (!name) return '#';
  const ch = String(name).trim().charAt(0).toUpperCase();
  if (/[A-ZĄĆĘŁŃÓŚŹŻ]/.test(ch)) return ch;
  if (/[0-9]/.test(ch)) return '#';
  return '#';
}

export default function CashbackAzStrip({ stores = [], activeLetter, onSelectLetter, className = '' }) {
  const available = useMemo(() => {
    const set = new Set();
    for (const s of stores) set.add(firstLetter(s.name));
    return set;
  }, [stores]);

  const letters = useMemo(() => {
    const list = PL_LETTERS.filter((l) => available.has(l));
    if (available.has('#')) list.push('#');
    return list;
  }, [available]);

  if (letters.length < 4) return null;

  return (
    <nav aria-label="Sklepy alfabetycznie" className={`flex flex-wrap gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={() => onSelectLetter(null)}
        className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
          activeLetter == null
            ? 'bg-emerald-600 text-white border-emerald-600'
            : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
        }`}
      >
        Wszystkie
      </button>
      {letters.map((letter) => (
        <button
          key={letter}
          type="button"
          onClick={() => onSelectLetter(letter)}
          className={`min-w-[2rem] px-2 py-1 rounded-md text-xs font-semibold border transition-colors ${
            activeLetter === letter
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
          }`}
        >
          {letter}
        </button>
      ))}
    </nav>
  );
}

export { firstLetter };