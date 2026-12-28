import { useEffect, useMemo } from 'react';
import { io } from 'socket.io-client';
import { getApiBase } from '../lib/api.js';

export function useRoomSocket(roomId, enabled = true) {
  const socket = useMemo(() => enabled ? io(getApiBase() || window.location.origin, {
    path: '/socket.io',
    withCredentials: true,
    transports: ['websocket', 'polling'],
    autoConnect: false,
  }) : null, [enabled]);

  useEffect(() => {
    if (!socket || !roomId) return undefined;
    socket.connect();
    const join = () => socket.emit('room:join', { roomId }, (result) => {
      if (!result?.ok) console.warn('Could not join realtime room:', result?.error);
    });
    socket.on('connect', join);
    if (socket.connected) join();
    return () => { socket.off('connect', join); socket.disconnect(); };
  }, [socket, roomId]);

  return socket;
}
