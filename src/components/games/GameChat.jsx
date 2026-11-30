import React, { useState, useEffect, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, MessageCircle, Flag } from 'lucide-react';
import { sendNotification } from '@/components/notifications/notificationHelpers.jsx';

export default function GameChat({ roomId, currentUser, opponent, chatEnabled, aiModerationEnabled = true, onReport, gameStatus }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef();
  const lastNotifiedId = useRef(null);

  const canChat = chatEnabled && !currentUser?.chat_blocked;

  useEffect(() => {
    if (!roomId) return;
    base44.entities.GameChat.filter({ game_room_id: roomId }, '-created_date', 50).then(msgs => {
      setMessages(msgs.reverse());
      if (msgs.length > 0) lastNotifiedId.current = msgs[msgs.length - 1].id;
    });
    const unsub = base44.entities.GameChat.subscribe((ev) => {
      if (ev.data?.game_room_id !== roomId) return;
      if (ev.type === 'create') {
        setMessages(prev => {
          if (prev.some(m => m.id === ev.data.id)) return prev;
          return [...prev, ev.data];
        });
        // Powiadom o nowej wiadomości od przeciwnika (realtime)
        if (ev.data.user_id !== currentUser?.id && ev.data.user_id && lastNotifiedId.current !== ev.data.id) {
          lastNotifiedId.current = ev.data.id;
          if (opponent?.id && document.hidden) {
            sendNotification({
              userId: currentUser.id,
              userEmail: currentUser.email,
              type: 'message_received',
              title: `Nowa wiadomość od ${ev.data.user_name || 'przeciwnika'}`,
              message: ev.data.message?.slice(0, 80) || '',
              referenceId: roomId,
              referenceType: 'other',
            });
          }
        }
      }
    });
    return unsub;
  }, [roomId, currentUser?.id, opponent?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const moderateAndSend = async (raw) => {
    if (!aiModerationEnabled) {
      await base44.entities.GameChat.create({
        game_room_id: roomId,
        user_id: currentUser.id,
        user_name: currentUser.display_name || currentUser.full_name || currentUser.email,
        message: raw.slice(0, 200),
      });
      return;
    }
    let moderated = raw;
    try {
      const result = await base44.integrations.Core.InvokeLLM({
        prompt: `Jesteś surowym moderatorem czatu w grze online. Przejrzyz tę wiadomość użytkownika (polski lub angielski):
"""
${raw}
"""
Zasady:
1. Wulgaryzmy i przekleństwa (także te z gwiazdkami, zamienione znakami, np. "k*rwa", "kurw@", pisownia przez spacje) — cenzuruj całe słowo gwiazdkami (***).
2. Obelgi, mowa nienawiści, groźby, molestowanie, treści sexualne, dane osobowe — cenzuruj obraźliwe fragmenty gwiazdkami (***).
3. Linki, reklama, spam, prośby o przelew/punkty poza platformą — usuń ten fragment.
4. Nadpisywanie liter ("kurwwwa"), rozbijanie słów ("k u r w a"), podchwytliwe warianty — traktuj jak oryginalne słowo i cenzuruj.
5. Zwykła, kulturalna rozmowa — zwróć wiadomość bez zmian, bez komentarzy.
Odpowiedz WYŁĄCZNIE obiektem JSON: {"message": gotowa wiadomość do wysłania, "was_moderated": true/false, "blocked": true/false}
Ustaw "blocked": true tylko, gdy wiadomość składa się głównie z treści zakazanych i nie da się jej naprawić — wtedy w polu "message" zwróć pusty string.`,
        response_json_schema: {
          type: "object",
          properties: {
            message: { type: "string" },
            was_moderated: { type: "boolean" },
            blocked: { type: "boolean" }
          }
        }
      });
      if (result.blocked) {
        toast.error('Wiadomość została zablokowana przez moderatora AI — narusza zasady kulturalnej rozmowy.');
        return;
      }
      moderated = (result.message || raw).slice(0, 200);
      if (result.was_moderated) toast.warning('Twoja wiadomość została skorygowana przez moderatora AI.');
    } catch {
      // Fail closed: don't send unmoderated content if AI is unreachable.
      toast.error('Moderacja niedostępna. Spróbuj ponownie za chwilę.');
      return;
    }
    await base44.entities.GameChat.create({
      game_room_id: roomId,
      user_id: currentUser.id,
      user_name: currentUser.display_name || currentUser.full_name || currentUser.email,
      message: moderated
    });
  };

  const sendMessage = async () => {
    if (!text.trim() || !canChat) return;
    setSending(true);
    try {
      await moderateAndSend(text.trim());
      setText('');
    } catch {
      toast.error('Nie udało się wysłać wiadomości.');
    } finally {
      setSending(false);
    }
  };

  if (!chatEnabled) {
    return (
      <div className="bg-slate-100/80 rounded-xl p-3 text-center text-slate-500 text-sm">
        <MessageCircle className="w-5 h-5 mx-auto mb-1 opacity-40" />
        Czat wyłączony
      </div>
    );
  }

  return (
    <div className="bg-white/80 border border-purple-200 rounded-xl flex flex-col h-64">
      <div className="flex items-center justify-between px-3 py-2 border-b border-purple-200">
        <span className="text-slate-900 text-sm font-medium flex items-center gap-1">
          <MessageCircle className="w-4 h-4 text-cyan-600" /> Czat
        </span>
        {opponent && (
          <button onClick={() => onReport?.(opponent)}
            className="text-xs text-red-500 hover:text-red-300 flex items-center gap-1 transition-colors">
            <Flag className="w-3 h-3" /> Zgłoś
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {messages.map((msg) => {
          const isMe = msg.user_id === currentUser?.id;
          return (
            <div key={msg.id} className={`flex items-start gap-1.5 ${isMe ? 'flex-row-reverse' : ''}`}>
              <div className={`max-w-[80%] px-2.5 py-1.5 rounded-xl text-sm ${
                isMe ? 'bg-purple-600 text-white' : 'bg-white border border-slate-200 text-slate-900'
              }`}>
                {!isMe && <p className="text-cyan-700 text-xs font-semibold mb-0.5">{msg.user_name}</p>}
                <span className="break-words leading-snug">{msg.message}</span>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {currentUser?.chat_blocked ? (
        <div className="px-3 py-2 text-xs text-red-600 text-center border-t border-purple-100">
          Twój czat jest zablokowany przez administratora
        </div>
      ) : (
        <div className="flex gap-2 p-2 border-t border-purple-100">
          <Input value={text} onChange={e => setText(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && sendMessage()}
            placeholder="Wpisz wiadomość..." maxLength={200}
            className="bg-slate-100 border-purple-200 text-slate-900 text-sm h-8" />
          <Button size="icon" className="h-8 w-8 bg-purple-600 shrink-0" onClick={sendMessage} disabled={sending || !text.trim()}>
            <Send className="w-3 h-3" />
          </Button>
        </div>
      )}
    </div>
  );
}