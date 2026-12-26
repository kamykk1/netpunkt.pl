/**
 * Generuje mapę mianownik → wołacz (plik JSON w src/data).
 * Uruchom: node scripts/generate-polish-vocative.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Ręczne poprawki (priorytet nad heurystyką). */
const OVERRIDES = {
  Piotr: 'Piotrze', Przemysław: 'Przemysławie', Mirosław: 'Mirosławie', Sławomir: 'Sławomirze',
  Maria: 'Mario', Anna: 'Anno', Kasia: 'Kasiu', Basia: 'Basio', Zosia: 'Zosiu', Klaudia: 'Klaudio',
  Jan: 'Janie', Paweł: 'Pawle', Michał: 'Michale', Tomasz: 'Tomaszu', Andrzej: 'Andrzeju',
  Marek: 'Marku', Tomek: 'Tomku', Krzysztof: 'Krzysztofie', Wojciech: 'Wojtku', Łukasz: 'Łukaszu',
  Bartosz: 'Bartku', Kacper: 'Kacprze', Natalia: 'Natalio', Agnieszka: 'Agnieszko',
  Magdalena: 'Magdaleno', Katarzyna: 'Katarzyno', Joanna: 'Joanno', Monika: 'Moniko',
  Ewa: 'Ewo', Marta: 'Marto', Ola: 'Olu', Aleksandra: 'Aleksandro', Karolina: 'Karolino',
  Weronika: 'Weroniko', Henryk: 'Henryku', Stanisław: 'Stanisławie', Zbigniew: 'Zbigniewie',
  Józef: 'Józefie', Tadeusz: 'Tadeuszu', Ryszard: 'Ryszardzie', Czesław: 'Czesławie',
  Leszek: 'Leszku', Grzegorz: 'Grzegorzu', Sławomir: 'Sławomirze', Bogdan: 'Bogdanie',
};

function norm(name) {
  const t = String(name || '').trim();
  if (!t) return '';
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}

function compute(n) {
  const key = norm(n);
  if (!key) return '';
  if (OVERRIDES[key]) return OVERRIDES[key];
  if (key.endsWith('ia')) return `${key.slice(0, -2)}io`;
  if (key.endsWith('yna')) return `${key.slice(0, -3)}yno`;
  if (key.endsWith('ej')) return `${key.slice(0, -2)}eju`;
  if (key.endsWith('ław')) return `${key}ie`;
  if (key.endsWith('ek')) return `${key.slice(0, -2)}ku`;
  if (key.endsWith('ł')) return `${key.slice(0, -1)}le`;
  if (key.endsWith('sz')) return `${key.slice(0, -2)}szu`;
  if (key.endsWith('rz')) return `${key.slice(0, -2)}rzu`;
  if (key.endsWith('ch')) return `${key}u`;
  if (key.endsWith('r')) return `${key}ze`;
  if (key.endsWith('a')) return `${key.slice(0, -1)}o`;
  return key;
}

const raw = fs.readFileSync(path.join(__dirname, 'polish-first-names-pl.txt'), 'utf8');
const names = [...new Set(raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))];

const map = {};
for (const n of names) {
  const k = norm(n);
  if (k) map[k] = compute(k);
}

const outPath = path.join(__dirname, '../src/data/polishNamesVocative.json');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(map));
console.log(`Zapisano ${Object.keys(map).length} imion → ${outPath}`);