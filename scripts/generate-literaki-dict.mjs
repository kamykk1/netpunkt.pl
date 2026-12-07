/**
 * Generuje słownik Literaki z pakietu dictionary-pl (słowa 2–15 znaków, ortografia PL).
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(__dirname, '../supabase/functions/game-action/literaki-words.txt');
const dicCandidates = [
  path.resolve(__dirname, '../node_modules/dictionary-pl/index.dic'),
  path.resolve(process.cwd(), 'node_modules/dictionary-pl/index.dic'),
];

function main() {
  const dicPath = dicCandidates.find((p) => existsSync(p));
  if (!dicPath) {
    if (existsSync(out)) {
      console.log('literaki-words.txt już istnieje, pomijam (brak dictionary-pl).');
      return;
    }
    console.error('Zainstaluj dictionary-pl: npm i -D dictionary-pl');
    process.exit(1);
  }

  const lines = readFileSync(dicPath, 'utf8').split('\n').slice(1);
  const words = new Set();
  for (const line of lines) {
    const w = line.replace(/\/.*$/, '').trim().toLowerCase();
    if (w.length >= 2 && w.length <= 15 && /^[a-ząćęłńóśźż]+$/.test(w)) words.add(w);
  }
  writeFileSync(out, [...words].sort().join('\n') + '\n');
  console.log(`Zapisano ${words.size} słów → ${out}`);
}

main();