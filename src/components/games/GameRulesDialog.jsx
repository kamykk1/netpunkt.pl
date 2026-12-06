import React from 'react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ExternalLink } from 'lucide-react';
import { GAME_RULES } from '@/lib/gameRulesContent';

export default function GameRulesDialog({ open, onClose, gameKey, onPlay }) {
  const rules = GAME_RULES[gameKey];
  if (!rules) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="bg-white border-purple-200 text-slate-900 max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-slate-900">{rules.title}</DialogTitle>
          {rules.source && (
            <DialogDescription className="text-left">
              <a
                href={rules.source}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-purple-600 hover:underline text-sm"
              >
                Pełne zasady na Kurniku <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </DialogDescription>
          )}
        </DialogHeader>
        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          {rules.sections.map((s) => (
            <div key={s.heading}>
              <h4 className="font-semibold text-slate-900 mb-1">{s.heading}</h4>
              <p>{s.body}</p>
            </div>
          ))}
        </div>
        <div className="flex gap-2 justify-end pt-2">
          <Button variant="outline" onClick={onClose}>Zamknij</Button>
          {onPlay && (
            <Button className="bg-cyan-600 hover:bg-cyan-500 text-white" onClick={() => { onClose(); onPlay(); }}>
              Utwórz pokój
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}