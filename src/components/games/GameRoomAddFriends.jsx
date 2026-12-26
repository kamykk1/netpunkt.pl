import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { UserPlus, Users, Loader2, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { base44 } from '@/api/base44Client';
import { getRoomPeerPlayers } from '@/lib/gameRoomParticipants';
import { fetchUserProfileById, sendFriendRequest } from '@/lib/friendsClient';

/**
 * Przyciski „Dodaj do znajomych” dla współgraczy w pokoju (2–8 osób).
 */
export default function GameRoomAddFriends({ room, currentUser, opponent }) {
  const queryClient = useQueryClient();
  const [addingId, setAddingId] = useState(null);
  const peers = useMemo(
    () => getRoomPeerPlayers(room, currentUser, opponent),
    [room, currentUser, opponent],
  );

  const { data: sentRequests = [] } = useQuery({
    queryKey: ['friendsSent', currentUser?.id],
    queryFn: () => base44.entities.Friendship.filter({ requester_id: currentUser?.id }),
    enabled: !!currentUser?.id && peers.length > 0,
  });

  const { data: receivedRequests = [] } = useQuery({
    queryKey: ['friendsReceived', currentUser?.id],
    queryFn: () => base44.entities.Friendship.filter({ addressee_id: currentUser?.id }),
    enabled: !!currentUser?.id && peers.length > 0,
  });

  const friendState = useMemo(() => {
    const accepted = new Set();
    const pending = new Set();
    for (const r of sentRequests) {
      if (r.status === 'accepted') accepted.add(String(r.addressee_id));
      if (r.status === 'pending') pending.add(String(r.addressee_id));
    }
    for (const r of receivedRequests) {
      if (r.status === 'accepted') accepted.add(String(r.requester_id));
      if (r.status === 'pending') pending.add(String(r.requester_id));
    }
    return { accepted, pending };
  }, [sentRequests, receivedRequests]);

  const addMutation = useMutation({
    mutationFn: async (peer) => {
      setAddingId(peer.id);
      const profile = await fetchUserProfileById(peer.id);
      if (!profile) throw new Error('Nie udało się wczytać profilu gracza.');
      await sendFriendRequest(currentUser, { ...profile, login: profile.login || peer.name });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['friendsSent', currentUser?.id] });
      toast.success('Zaproszenie do znajomych wysłane!');
    },
    onError: (e) => toast.error(e?.message || 'Nie udało się wysłać zaproszenia.'),
    onSettled: () => setAddingId(null),
  });

  if (!currentUser || peers.length === 0) return null;

  return (
    <div className="bg-white/80 border border-purple-200 rounded-xl p-3 mb-3">
      <p className="text-slate-900 text-sm font-medium flex items-center gap-1.5 mb-2">
        <Users className="w-4 h-4 text-purple-600" /> Gracze w pokoju
      </p>
      <ul className="space-y-2">
        {peers.map((peer) => {
          const pid = String(peer.id);
          const isFriend = friendState.accepted.has(pid);
          const isPending = friendState.pending.has(pid);
          const loading = addingId === pid && addMutation.isPending;

          return (
            <li key={peer.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="text-slate-800 truncate font-medium">{peer.name}</span>
              {isFriend ? (
                <span className="text-emerald-600 text-xs flex items-center gap-1 shrink-0">
                  <Check className="w-3.5 h-3.5" /> Znajomy
                </span>
              ) : isPending ? (
                <span className="text-slate-500 text-xs shrink-0">Wysłano</span>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs border-purple-300 text-purple-700 shrink-0"
                  disabled={loading}
                  onClick={() => addMutation.mutate(peer)}
                >
                  {loading ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <>
                      <UserPlus className="w-3 h-3 mr-1" /> Dodaj do znajomych
                    </>
                  )}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}