import React from 'react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { resolveGameRules } from '@/lib/gameRulesContent';
import { usePublicLegalSettings, parseGameRulesOverrides } from '@/hooks/usePublicLegalSettings';
import { MULTIPLAYER_GAME_CATALOG } from '@/lib/gameCatalog';

export default function GameRulesDialog({ open, onClose, gameKey, onPlay, catalogDesc = '' }) {
  const { data: legal } = usePublicLegalSettings();
  const overrides = parseGameRulesOverrides(legal?.legal_game_rules_json);
  const rules = resolveGameRules(
    gameKey,
    catalogDesc || MULTIPLAYER_GAME_CATALOG[gameKey]?.desc,
    overrides,
  );
  if (!rules) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="bg-white border-purple-200 text-slate-900 max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-slate-900">{rules.title}</DialogTitle>
          <DialogDescription className="text-left text-slate-500 text-sm">
            Skrót zasad obowiązujących na serwerze netPunkt — szczegóły weryfikuje silnik gry.
          </DialogDescription>
        </DialogHeader>
        {rules.summary && (
          <p className="text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
            {rules.summary}
          </p>
        )}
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