import {
  ClipboardList, Gift, Target, Smartphone, Globe, Coins, Star,
} from 'lucide-react';

export const CATEGORY_ICONS = {
  survey: ClipboardList,
  app: Smartphone,
  game: Target,
  signup: Globe,
  purchase: Coins,
  video: Star,
  other: Gift,
};

export const CATEGORY_LABELS = {
  all: 'Wszystkie',
  survey: 'Ankiety',
  app: 'Aplikacje',
  game: 'Gry',
  signup: 'Rejestracje',
  purchase: 'Zakupy',
  video: 'Wideo',
  other: 'Inne',
};

export const DIFFICULTY_STYLES = {
  easy: 'bg-emerald-100 text-emerald-600 border-emerald-500/30',
  medium: 'bg-amber-100 text-amber-600 border-amber-500/30',
  hard: 'bg-red-100 text-red-500 border-red-500/30',
};

export const DIFFICULTY_LABELS = { easy: 'Łatwe', medium: 'Średnie', hard: 'Trudne' };

export const OFFER_CATEGORIES = ['all', 'survey', 'app', 'game', 'signup', 'purchase', 'video', 'other'];