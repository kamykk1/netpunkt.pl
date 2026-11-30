import { useEffect, useState } from 'react';

export function useLiveRoom(room) {
  const [live, setLive] = useState(room);

  useEffect(() => {
    setLive(prev => (!prev || prev.id !== room.id || room.state_version >= prev.state_version ? room : prev));
  }, [room]);

  return [live, setLive];
}
