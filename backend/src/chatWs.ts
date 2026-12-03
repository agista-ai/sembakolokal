import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { verifyAuthToken } from './auth.ts';
import type { ChatMessageRecord } from './db.ts';
import * as db from './db.ts';

export const ROOM_ID_REGEX = /^umkm-(\d+)-([a-zA-Z0-9_-]{4,48})$/;

interface ClientMeta {
  ws: WebSocket;
  roomId: string | null;
  role: 'pembeli' | 'penjual';
  isAdminWatcher: boolean;
  adminStoreId: number | null;
}

const roomClients = new Map<string, Set<ClientMeta>>();
const adminWatchers = new Set<ClientMeta>();

function safeSend(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getRoomParticipants(roomId: string): { pembeliOnline: number; penjualOnline: number } {
  const set = roomClients.get(roomId);
  if (!set) return { pembeliOnline: 0, penjualOnline: 0 };
  let pembeliOnline = 0;
  let penjualOnline = 0;
  for (const client of set) {
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    if (client.role === 'penjual') penjualOnline += 1;
    else pembeliOnline += 1;
  }
  return { pembeliOnline, penjualOnline };
}

function broadcastRoomPresence(roomId: string): void {
  const set = roomClients.get(roomId);
  if (!set) return;
  const participants = getRoomParticipants(roomId);
  for (const client of set) {
    safeSend(client.ws, { type: 'presence:update', roomId, participants });
  }
}

export function broadcastNewChatMessage(roomId: string, message: ChatMessageRecord): void {
  const set = roomClients.get(roomId);
  if (set) {
    for (const client of set) {
      safeSend(client.ws, { type: 'message:created', roomId, message });
    }
  }
  for (const watcher of adminWatchers) {
    if (watcher.adminStoreId === message.id_umkm) {
      safeSend(watcher.ws, { type: 'inbox:update', roomId, message });
    }
  }
}

export function parseRoomStoreId(roomId: string): number | null {
  const match = ROOM_ID_REGEX.exec(roomId);
  if (!match) return null;
  const id = Number(match[1]);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function attachChatWebSocket(server: HttpServer): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req: IncomingMessage, socket, head) => {
    const rawUrl = req.url || '/';
    const pathname = rawUrl.split('?')[0];
    if (pathname !== '/ws/chat') {
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws: WebSocket) => {
    const meta: ClientMeta = {
      ws,
      roomId: null,
      role: 'pembeli',
      isAdminWatcher: false,
      adminStoreId: null,
    };

    const leaveCurrentRoom = () => {
      if (!meta.roomId) return;
      const oldRoom = meta.roomId;
      const set = roomClients.get(oldRoom);
      if (set) {
        set.delete(meta);
        if (set.size === 0) {
          roomClients.delete(oldRoom);
        } else {
          broadcastRoomPresence(oldRoom);
        }
      }
      meta.roomId = null;
    };

    ws.on('message', async (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData)) as Record<string, unknown>;
      } catch {
        safeSend(ws, { type: 'error', error: 'Format pesan WebSocket tidak valid.' });
        return;
      }

      const type = msg.type;

      if (type === 'admin:watch') {
        const token = typeof msg.token === 'string' ? msg.token.trim() : '';
        const verified = token ? verifyAuthToken(token) : null;
        if (!verified) {
          safeSend(ws, { type: 'error', error: 'Token admin tidak valid.' });
          return;
        }
        if (verified.role !== 'store_admin' || !verified.id_umkm) {
          safeSend(ws, {
            type: 'error',
            error: 'Chat pembeli hanya dapat diakses oleh 1 Admin Toko khusus masing-masing toko.',
          });
          return;
        }
        meta.isAdminWatcher = true;
        meta.adminStoreId = verified.id_umkm;
        adminWatchers.add(meta);
        safeSend(ws, { type: 'admin:watching', ok: true, idUmkm: verified.id_umkm });
        return;
      }

      if (type === 'room:join') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim() : '';
        const idUmkm = parseRoomStoreId(roomId);
        if (!idUmkm) {
          safeSend(ws, { type: 'error', error: 'ID ruang chat tidak valid.' });
          return;
        }

        const requestedRole = msg.role === 'penjual' ? 'penjual' : 'pembeli';
        const token = typeof msg.token === 'string' ? msg.token.trim() : '';
        if (requestedRole === 'penjual') {
          const verified = token ? verifyAuthToken(token) : null;
          if (!verified) {
            safeSend(ws, { type: 'error', error: 'Autentikasi penjual/admin toko diperlukan.' });
            return;
          }
          if (verified.role !== 'store_admin' || verified.id_umkm !== idUmkm) {
            safeSend(ws, {
              type: 'error',
              error: 'Akses ditolak: percakapan ini hanya dapat diakses oleh 1 admin khusus toko ini.',
            });
            return;
          }
        }

        const store = await db.getUmkmById(idUmkm);
        if (!store) {
          safeSend(ws, { type: 'error', error: 'Toko UMKM tidak ditemukan.' });
          return;
        }

        leaveCurrentRoom();
        meta.roomId = roomId;
        meta.role = requestedRole;

        let set = roomClients.get(roomId);
        if (!set) {
          set = new Set();
          roomClients.set(roomId, set);
        }
        set.add(meta);

        const messages = await db.listChatMessages(roomId);
        const participants = getRoomParticipants(roomId);
        safeSend(ws, { type: 'room:sync', roomId, messages, participants });
        broadcastRoomPresence(roomId);
        return;
      }

      if (type === 'message:send') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim() : '';
        const idUmkm = parseRoomStoreId(roomId);
        const pesan = typeof msg.pesan === 'string' ? msg.pesan.trim() : '';
        const senderNameRaw = typeof msg.senderName === 'string' ? msg.senderName.trim() : '';
        const clientMsgId = typeof msg.clientMsgId === 'string' ? msg.clientMsgId.trim().slice(0, 80) : null;

        if (!idUmkm) {
          safeSend(ws, { type: 'error', error: 'ID ruang chat tidak valid.' });
          return;
        }
        if (pesan.length < 1 || pesan.length > 1000) {
          safeSend(ws, { type: 'error', error: 'Pesan harus 1–1000 karakter.' });
          return;
        }

        let role: 'pembeli' | 'penjual' = 'pembeli';
        const token = typeof msg.token === 'string' ? msg.token.trim() : '';
        if (msg.role === 'penjual') {
          const verified = token ? verifyAuthToken(token) : null;
          if (!verified) {
            safeSend(ws, { type: 'error', error: 'Autentikasi penjual/admin toko diperlukan untuk membalas.' });
            return;
          }
          if (verified.role !== 'store_admin' || verified.id_umkm !== idUmkm) {
            safeSend(ws, {
              type: 'error',
              error: 'Akses ditolak: hanya 1 admin khusus toko ini yang dapat membalas pembeli.',
            });
            return;
          }
          role = 'penjual';
        }

        const store = await db.getUmkmById(idUmkm);
        if (!store) {
          safeSend(ws, { type: 'error', error: 'Toko UMKM tidak ditemukan.' });
          return;
        }

        const senderName =
          senderNameRaw.slice(0, 80) || (role === 'penjual' ? store.pemilik : 'Pembeli Balunijuk');

        const { message, deduplicated } = await db.saveChatMessage({
          id_umkm: idUmkm,
          room_id: roomId,
          client_msg_id: clientMsgId,
          sender_role: role,
          sender_name: senderName,
          pesan,
        });

        if (!deduplicated) {
          broadcastNewChatMessage(roomId, message);
        } else {
          safeSend(ws, { type: 'message:created', roomId, message });
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom();
      adminWatchers.delete(meta);
    });
  });
}
