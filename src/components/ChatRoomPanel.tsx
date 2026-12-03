import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Info, MessageSquare, RefreshCw, Send, Store } from 'lucide-react';
import { fetchChatMessages, sendChatMessageHttp } from '../api';
import {
  getChatWsUrl,
  type ChatMessageItem,
  type ChatParticipants,
} from '../types';

interface ChatRoomPanelProps {
  roomId: string;
  idUmkm: number;
  storeName: string;
  ownerName: string;
  role: 'pembeli' | 'penjual';
  defaultSenderName: string;
  hasStoreAdmin?: boolean;
  token?: string | null;
  onSenderNameChange?: (name: string) => void;
  onMessageSent?: (msg: ChatMessageItem) => void;
  onBack?: () => void;
}

const BUYER_QUICK_PROMPTS = [
  'Halo, apakah stok beras & minyak goreng tersedia hari ini?',
  'Permisi, apakah gas LPG 3 kg ready?',
  'Apakah bisa pesan antar ke sekitar Balunijuk?',
];

const SELLER_QUICK_REPLIES = [
  'Halo, stok tersedia dan toko sedang buka. Silakan datang ke toko.',
  'Bisa pesan antar sekitar Balunijuk, silakan kirim patokan alamat/kos.',
  'Mohon maaf, stok barang tersebut sedang habis hari ini.',
];

function mergeMessagesIdempotent(
  existing: ChatMessageItem[],
  incoming: ChatMessageItem[],
): ChatMessageItem[] {
  const byId = new Map<number, ChatMessageItem>();
  for (const item of existing) {
    byId.set(item.id_pesan, item);
  }
  for (const item of incoming) {
    byId.set(item.id_pesan, item);
  }
  return Array.from(byId.values()).sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id_pesan - b.id_pesan,
  );
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ChatRoomPanel({
  roomId,
  idUmkm,
  storeName,
  ownerName,
  role,
  defaultSenderName,
  hasStoreAdmin,
  token,
  onSenderNameChange,
  onMessageSent,
  onBack,
}: ChatRoomPanelProps) {
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [participants, setParticipants] = useState<ChatParticipants>({
    pembeliOnline: 0,
    penjualOnline: 0,
  });
  const [senderName, setSenderName] = useState(defaultSenderName);
  const [draft, setDraft] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const unmountedRef = useRef(false);

  useEffect(() => {
    setSenderName(defaultSenderName);
  }, [defaultSenderName, roomId]);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, scrollToBottom]);

  const syncMessages = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const latest = await fetchChatMessages(roomId, role === 'penjual' ? token : undefined);
        if (!unmountedRef.current) {
          setMessages((prev) => mergeMessagesIdempotent(prev, latest));
          setLoading(false);
        }
      } catch (err) {
        if (!unmountedRef.current && !silent) {
          if (err instanceof Error && err.message) {
            setErrorMsg(err.message);
          }
          setLoading(false);
        }
      } finally {
        if (!unmountedRef.current && !silent) {
          setRefreshing(false);
        }
      }
    },
    [roomId, role, token],
  );

  useEffect(() => {
    unmountedRef.current = false;
    setMessages([]);
    setDraft('');
    setLoading(true);
    setErrorMsg(null);

    void syncMessages(false);

    const connectWs = () => {
      if (unmountedRef.current) return;
      const ws = new WebSocket(getChatWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) return;
        setWsConnected(true);
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomId,
            idUmkm,
            role,
            token: token || undefined,
          }),
        );
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as Record<string, unknown>;
          if (payload.type === 'room:sync' && payload.roomId === roomId) {
            const synced = Array.isArray(payload.messages)
              ? (payload.messages as ChatMessageItem[])
              : [];
            setMessages((prev) => mergeMessagesIdempotent(prev, synced));
            if (payload.participants && typeof payload.participants === 'object') {
              setParticipants(payload.participants as ChatParticipants);
            }
            setLoading(false);
          } else if (payload.type === 'message:created' && payload.roomId === roomId) {
            const msg = payload.message as ChatMessageItem;
            setMessages((prev) => mergeMessagesIdempotent(prev, [msg]));
          } else if (payload.type === 'presence:update' && payload.roomId === roomId) {
            setParticipants(payload.participants as ChatParticipants);
          } else if (payload.type === 'error' && typeof payload.error === 'string') {
            setErrorMsg(payload.error);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (unmountedRef.current) return;
        setWsConnected(false);
        reconnectTimerRef.current = window.setTimeout(connectWs, 2500);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connectWs();

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [roomId, idUmkm, role, token, syncMessages]);

  // Safety-net background polling only when WebSocket is disconnected
  useEffect(() => {
    if (wsConnected) return;
    const pollTimer = window.setInterval(() => {
      void syncMessages(true);
    }, 4500);
    return () => window.clearInterval(pollTimer);
  }, [wsConnected, syncMessages]);

  async function submitMessage(textToSend: string, clearComposer: boolean) {
    const cleanText = textToSend.trim();
    if (!cleanText || sending) return;
    setErrorMsg(null);
    setSending(true);

    const clientMsgId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    const cleanName = senderName.trim() || defaultSenderName;

    try {
      const saved = await sendChatMessageHttp(
        roomId,
        {
          pesan: cleanText,
          sender_name: cleanName,
          sender_role: role,
          client_msg_id: clientMsgId,
        },
        role === 'penjual' ? token : undefined,
      );
      setMessages((prev) => mergeMessagesIdempotent(prev, [saved]));
      if (clearComposer) {
        setDraft('');
      }
      onMessageSent?.(saved);
      inputRef.current?.focus();
    } catch (err) {
      setErrorMsg((err as Error).message || 'Gagal mengirim pesan. Coba kirim ulang.');
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitMessage(draft, true);
  }

  const counterpartStatus =
    role === 'pembeli'
      ? participants.penjualOnline > 0
        ? `${ownerName} (Admin Khusus ${storeName}) sedang online`
        : `Chat khusus ke 1 admin resmi ${storeName}`
      : participants.pembeliOnline > 0
        ? 'Pembeli sedang aktif di ruang chat'
        : 'Pembeli sedang offline · balasan tetap tersimpan untuk pembeli';

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#F7FAF7]">
      {/* Chat Header */}
      <div className="shrink-0 border-b border-[#CBE2CB] bg-[#EFF8EE] px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Kembali ke detail toko"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#BDD9BC] bg-white text-[#112A1B] hover:bg-[#E1F3DE] cursor-pointer"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#9AE66E] text-[#112A1B]">
              <Store className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="truncate font-display text-lg font-extrabold text-[#112A1B]">
                {storeName}
              </h3>
              <p className="truncate text-sm font-medium text-[#355340]">
                {counterpartStatus}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="text-xs font-semibold text-[#236B1A]">
              {wsConnected ? 'Terhubung' : 'Sinkronisasi...'}
            </span>
            <button
              type="button"
              onClick={() => void syncMessages(false)}
              disabled={refreshing}
              title="Muat ulang pesan terbaru"
              aria-label="Muat ulang pesan terbaru"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#BDD9BC] bg-white text-[#236B1A] hover:bg-[#E1F3DE] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Sender Identity Bar */}
        <div className="mt-3 flex items-center gap-3">
          <label
            htmlFor={`sender-name-${roomId}`}
            className="shrink-0 text-sm font-semibold text-[#355340]"
          >
            {role === 'pembeli' ? 'Nama Pembeli:' : 'Nama Admin Toko:'}
          </label>
          <input
            id={`sender-name-${roomId}`}
            type="text"
            maxLength={80}
            value={senderName}
            onChange={(e) => {
              const val = e.target.value;
              setSenderName(val);
              onSenderNameChange?.(val);
            }}
            placeholder={role === 'pembeli' ? 'Nama Anda (misal: Budi)' : ownerName}
            className="min-h-[38px] flex-1 rounded-xl border border-[#BDD9BC] bg-white px-3 text-sm font-medium text-[#112A1B] focus:border-[#236B1A] focus:outline-none"
          />
        </div>
      </div>

      {/* Store admin activation notice for buyers when store has no assigned admin yet */}
      {role === 'pembeli' && hasStoreAdmin === false && (
        <div className="flex shrink-0 items-start gap-2.5 border-b border-[#D6E8D6] bg-[#FFFBEB] px-5 py-3 text-sm text-[#6B4F10]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#946800]" aria-hidden="true" />
          <p>
            Admin khusus toko ini belum login/diaktifkan. Pesan Anda tetap aman tersimpan dan dapat langsung dibalas saat Admin Toko masuk.
          </p>
        </div>
      )}

      {/* Messages Viewport */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 py-5">
        {loading ? (
          <div className="space-y-3">
            <div className="h-14 w-3/4 animate-pulse rounded-2xl bg-[#E4EFE4]" />
            <div className="ml-auto h-14 w-2/3 animate-pulse rounded-2xl bg-[#DCF0DA]" />
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-2xl border border-[#D6E8D6] bg-white p-6 text-center">
            <MessageSquare className="mx-auto h-9 w-9 text-[#236B1A]" />
            <p className="mt-3 font-display text-lg font-bold text-[#112A1B]">
              {role === 'pembeli'
                ? `Mulai Percakapan dengan ${ownerName}`
                : 'Belum Ada Pesan di Ruang Ini'}
            </p>
            <p className="mt-1 text-base text-[#42604D]">
              {role === 'pembeli'
                ? 'Tanyakan ketersediaan beras, minyak goreng, gas LPG, atau pengantaran langsung di aplikasi.'
                : 'Balasan yang Anda kirim akan langsung muncul di layar pembeli secara real-time.'}
            </p>
            {role === 'pembeli' && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {BUYER_QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={sending}
                    onClick={() => void submitMessage(q, false)}
                    className="rounded-xl border border-[#BDD9BC] bg-[#EFF8EE] px-3.5 py-2 text-left text-sm font-semibold text-[#112A1B] hover:bg-[#9AE66E] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          messages.map((msg) => {
            const isOwn = msg.sender_role === role;
            return (
              <div
                key={msg.id_pesan}
                className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
              >
                <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#42604D]">
                  <span>{msg.sender_name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{msg.sender_role === 'penjual' ? 'Admin Toko' : 'Pembeli'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatTime(msg.created_at)}</span>
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-base leading-relaxed whitespace-pre-wrap break-words ${
                    isOwn
                      ? 'bg-[#236B1A] text-white'
                      : 'border border-[#CBE2CB] bg-white text-[#112A1B]'
                  }`}
                >
                  {msg.pesan}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {errorMsg && (
        <div className="mx-5 mb-2 shrink-0 rounded-xl border border-[#E5B8B0] bg-[#FDF1EF] px-4 py-2 text-sm font-medium text-[#8C2D1E]">
          {errorMsg}
        </div>
      )}

      {/* Quick Replies for Store Admin */}
      {role === 'penjual' && (
        <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-t border-[#E4EFE4] bg-[#F7FAF7] px-5 py-2.5">
          <span className="shrink-0 text-xs font-bold text-[#355340]">Balas cepat:</span>
          {SELLER_QUICK_REPLIES.map((reply) => (
            <button
              key={reply}
              type="button"
              onClick={() => {
                setDraft(reply);
                inputRef.current?.focus();
              }}
              className="shrink-0 rounded-xl border border-[#BDD9BC] bg-white px-3 py-1.5 text-xs font-semibold text-[#112A1B] hover:bg-[#9AE66E] transition-colors cursor-pointer whitespace-nowrap"
            >
              {reply}
            </button>
          ))}
        </div>
      )}

      {/* Message Composer */}
      <form
        onSubmit={handleFormSubmit}
        className="flex shrink-0 items-center gap-3 border-t border-[#CBE2CB] bg-white px-5 py-4"
      >
        <input
          ref={inputRef}
          type="text"
          maxLength={1000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            role === 'penjual'
              ? 'Ketik balasan untuk pembeli di sini...'
              : 'Tulis pertanyaan untuk admin toko...'
          }
          aria-label="Ketik pesan chat"
          className="min-h-[48px] flex-1 rounded-2xl border border-[#BDD9BC] bg-[#F7FAF7] px-4 text-base text-[#112A1B] focus:border-[#236B1A] focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#9AE66E] px-5 py-2.5 text-base font-bold text-[#112A1B] hover:bg-[#88DB58] disabled:opacity-50 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Send className="h-5 w-5" />
          {sending ? 'Mengirim...' : role === 'penjual' ? 'Kirim Balasan' : 'Kirim'}
        </button>
      </form>
    </div>
  );
}
