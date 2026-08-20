/**
 * useSocket — singleton Socket.IO connection with JWT auth.
 * Drivers join room 'driver-{driverId}' automatically on connect.
 * Admin users join 'admin-broadcast'.
 */

import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

let sharedSocket = null;

export function useSocket() {
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);

  useEffect(() => {
    if (!sharedSocket) {
      const token = localStorage.getItem('token');
      sharedSocket = io(import.meta.env.VITE_API_URL, {
        auth: { token },
        transports: ['websocket'],
        reconnectionDelay: 2000,
        reconnectionAttempts: 10,
      });
    }

    socketRef.current = sharedSocket;

    sharedSocket.on('connect', () => setConnected(true));
    sharedSocket.on('disconnect', () => setConnected(false));

    if (!sharedSocket.connected) sharedSocket.connect();

    return () => {
      sharedSocket.off('connect');
      sharedSocket.off('disconnect');
    };
  }, []);

  return socketRef.current;
}

export function useSocketEvent(event, handler) {
  const socket = useSocket();

  useEffect(() => {
    if (!socket) return;
    socket.on(event, handler);
    return () => socket.off(event, handler);
  }, [socket, event, handler]);
}
