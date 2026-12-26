import React, { useState, useEffect, useRef, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, MessageCircle, Flag, Megaphone } from 'lucide-react';
import { sendNotification } from '@/components/notifications/notificationHelpers.jsx';
import { sendGameChatMessage } from '@/api/gameChat';
import { requestGameChatPromo } from '@/api/gameChatPromo';
import { playerLabel } from '@/lib/playerDisplay';

function linkifyMessage(text) {
  if (!text) return null;
  const parts = String(text).split(/(https?:\/\/[^\s]+)/gi);
  return parts.map((part, i) => {
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="underline text-cyan-700 break-all"
        >
          {part}
        </a>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export default function GameChat({
  roomId,
  currentUser,
  opponent,
  chatEnabled,
  aiModerationEnabled = true,
  onReport,
  gameStatus,
  chatPromoEnabled = false,
  chatPromoIntervalMin = 15,
}) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef();
  const lastNotifiedId = useRef(null);
  const promoStartRequested = useRef(false);

  const canChat = chatEnabled && !currentUser?.chat_blocked;
  const myChatName = playerLabel(currentUser, 'Ty');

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
  }, [roomId, currentUser?.id, currentUser?.email, opponent?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const tryPromo = useCallback(async (trigger) => {
    if (!chatPromoEnabled || !roomId || gameStatus !== 'active') return;
    try {
      await requestGameChatPromo({ roomId, trigger });
    } catch {
      /* promo opcjonalne */
    }
  }, [chatPromoEnabled, roomId, gameStatus]);

  useEffect(() => {
    if (!chatPromoEnabled || gameStatus !== 'active' || !roomId) return;
    if (!promoStartRequested.current) {
      promoStartRequested.current = true;
      tryPromo('start');
    }
    const ms = Math.max(1, Number(chatPromoIntervalMin) || 15) * 60_000;
    const id = setInterval(() => tryPromo('interval'), ms);
    return () => clearInterval(id);
  }, [chatPromoEnabled, gameStatus, roomId, chatPromoIntervalMin, tryPromo]);

  useEffect(() => {
    promoStartRequested.current = false;
  }, [roomId]);

  const moderateAndSend = async (raw) => {
    try {
      const { was_moderated } = await sendGameChatMessage({
        roomId,
        message: raw,
        userName: myChatName,
        moderate: aiModerationEnabled,
      });
      if (was_moderated && aiModerationEnabled) {
        toast.warning('Twoja wiadomość została skorygowana przez filtr czatu.');
      }
    } catch (err) {
      if (err.blocked) {
        toast.error('Wiadomość została zablokowana — wulgaryzmy, linki i spam są niedozwolone.');
        return;
      }
      throw err;
    }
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
        {aiModerationEnabled && (
          <span className="text-[10px] text-slate-400 hidden sm:inline">Filtr: wulgaryzmy · linki</span>
        )}
        {opponent && (
          <button onClick={() => onReport?.(opponent)}
            className="text-xs text-red-500 hover:text-red-300 flex items-center gap-1 transition-colors">
            <Flag className="w-3 h-3" /> Zgłoś
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {messages.map((msg) => {
          const isSystem = msg.is_system || !msg.user_id;
          const isMe = !isSystem && msg.user_id === currentUser?.id;
          return (
            <div key={msg.id} className={`flex items-start gap-1.5 ${isMe ? 'flex-row-reverse' : ''}`}>
              <div className={`max-w-[85%] px-2.5 py-1.5 rounded-xl text-sm ${
                isSystem
                  ? 'bg-amber-50 border border-amber-200 text-amber-950 mx-auto text-center'
                  : isMe
                    ? 'bg-purple-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-900'
              }`}>
                {isSystem ? (
                  <p className="text-[10px] font-semibold text-amber-700 flex items-center justify-center gap-1 mb-0.5">
                    <Megaphone className="w-3 h-3" /> Informacja
                  </p>
                ) : !isMe && (
                  <p className="text-cyan-700 text-xs font-semibold mb-0.5">{msg.user_name}</p>
                )}
                <span className="break-words leading-snug">{linkifyMessage(msg.message)}</span>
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
            placeholder="Wpisz wiadomość (bez linków)..." maxLength={200}
            className="bg-slate-100 border-purple-200 text-slate-900 text-sm h-8" />
          <Button size="icon" className="h-8 w-8 bg-purple-600 shrink-0" onClick={sendMessage} disabled={sending || !text.trim()}>
            <Send className="w-3 h-3" />
          </Button>
        </div>
      )}
    </div>
  );
}