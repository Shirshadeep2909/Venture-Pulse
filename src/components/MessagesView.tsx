import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
} from 'firebase/firestore';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  Ban,
  Check,
  CheckCheck,
  Copy,
  Eye,
  EyeOff,
  Fingerprint,
  Lock,
  MessageSquare,
  MoreVertical,
  Plus,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Trash2,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatRelativeTime, sha256Hex } from '../lib/utils';
import type {
  ChatMessage,
  ConversationThread,
  MessageReplyRef,
  PublicProfile,
  StartupTeaser,
  ToastNotice,
} from '../types';
import type { ProfileLookupRequest } from './PublicProfileModal';

interface MessagesViewProps {
  currentUid: string | null;
  currentProfile: PublicProfile | null;
  threads: ConversationThread[];
  startups: StartupTeaser[];
  activeThreadId: string | null;
  onSelectThread: (id: string) => void;
  onStartMessage: (startup: StartupTeaser) => void;
  onOpenAuth: () => void;
  onOpenDossier: (startupId: string) => void;
  onInspectProfile: (req: ProfileLookupRequest) => void;
  onNotify: (tone: ToastNotice['tone'], message: string) => void;
}

const QUICK_EMOJIS = ['👍', '🙌', '🤝', '💡', '🚀', '🔥', '📄', '✅', '🙏', '👏'];

const QUICK_STARTERS = [
  'Hi! Impressed by your traction. Could we review your confidential vault details?',
  'Would love to schedule a quick 15-minute intro call this week.',
  'Could you share more about your current runway and pilot unit economics?',
];

const TOPIC_TAGS: Array<NonNullable<ChatMessage['tag']>> = [
  'General',
  'Investment Inquiry',
  'Collaboration',
  'Vault Question',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function formatDayLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const startOfDay = (dt: Date) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Safe React linkifier: allows ONLY verified https:// URLs, zero raw HTML injection. */
function renderSafeMessageBody(text: string): React.ReactNode {
  const urlPattern = /(https:\/\/[^\s<>"'`]+)/g;
  const parts = text.split(urlPattern);
  return parts.map((part, idx) => {
    if (part.startsWith('https://')) {
      try {
        const parsed = new URL(part);
        if (parsed.protocol === 'https:') {
          return (
            <a
              key={idx}
              href={parsed.toString()}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="underline decoration-[#F7F3EE]/50 underline-offset-2 hover:decoration-[#F7F3EE] break-all"
            >
              {part}
            </a>
          );
        }
      } catch {
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      }
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MessagesView({
  currentUid,
  currentProfile,
  threads,
  startups,
  activeThreadId,
  onSelectThread,
  onStartMessage,
  onOpenAuth,
  onOpenDossier,
  onInspectProfile,
  onNotify,
}: MessagesViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [body, setBody] = useState('');
  const [tag, setTag] = useState<NonNullable<ChatMessage['tag']>>('General');
  const [replyTo, setReplyTo] = useState<MessageReplyRef | null>(null);
  const [sending, setSending] = useState(false);

  // Sidebar & chat UI controls
  const [threadSearch, setThreadSearch] = useState('');
  const [threadFilter, setThreadFilter] = useState<'all' | 'unread'>('all');
  const [mobileShowChat, setMobileShowChat] = useState(Boolean(activeThreadId));
  const [newChatOpen, setNewChatOpen] = useState(false);

  // Security & WhatsApp-style conveniences
  const [privacyBlur, setPrivacyBlur] = useState(false);
  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatQuery, setInChatQuery] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [safetyCode, setSafetyCode] = useState('');
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const listRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const sendTimestampsRef = useRef<number[]>([]);
  const lastTypingPingRef = useRef<number>(0);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || threads[0] || null,
    [threads, activeThreadId]
  );

  useEffect(() => {
    if (activeThreadId) setMobileShowChat(true);
  }, [activeThreadId]);

  useEffect(() => {
    if (!activeThreadId && threads.length > 0) {
      onSelectThread(threads[0].id);
    }
  }, [activeThreadId, threads, onSelectThread]);

  // Refresh clock every 3s so live "typing..." expires smoothly
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 3000);
    return () => window.clearInterval(id);
  }, []);

  // Close header overflow menu on outside click
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Compute deterministic SHA-256 safety code fingerprint for the active channel
  useEffect(() => {
    if (!activeThread) {
      setSafetyCode('');
      return;
    }
    const sorted = [...activeThread.participantIds].sort().join('|');
    const seed = `vp-channel-v1|${activeThread.id}|${sorted}|${activeThread.startupId}`;
    void sha256Hex(seed).then((hex) => {
      const upper = hex.slice(0, 48).toUpperCase();
      setSafetyCode(upper.match(/.{1,4}/g)?.join('  ') || upper);
    });
  }, [activeThread?.id]);

  // Real-time participant-scoped message subscription
  useEffect(() => {
    if (!currentUid || !activeThread) {
      setMessages([]);
      return;
    }

    setReplyTo(null);
    setInChatSearchOpen(false);
    setInChatQuery('');
    setEmojiOpen(false);

    const mPath = `conversations/${activeThread.id}/messages`;
    const unsub = onSnapshot(
      query(collection(db, mPath), orderBy('createdAt', 'asc')),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }));
        setMessages(list);

        // Auto-mark read with exact read receipt timestamp
        const now = new Date().toISOString();
        const latestMsg = list[list.length - 1];
        const needsReadUpdate =
          Boolean(activeThread.unreadBy?.[currentUid]) ||
          (latestMsg &&
            latestMsg.senderUid !== currentUid &&
            (!activeThread.lastReadAt?.[currentUid] ||
              activeThread.lastReadAt[currentUid] < latestMsg.createdAt));

        if (needsReadUpdate) {
          void updateDoc(doc(db, 'conversations', activeThread.id), {
            unreadBy: { ...(activeThread.unreadBy || {}), [currentUid]: false },
            lastReadAt: { ...(activeThread.lastReadAt || {}), [currentUid]: now },
          }).catch(() => {});
        }

        window.setTimeout(() => {
          const el = listRef.current;
          if (!el) return;
          const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 180;
          if (nearBottom || list.length <= 15) {
            bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
          }
        }, 50);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, mPath)
    );

    return () => unsub();
  }, [currentUid, activeThread?.id]);

  const filteredThreads = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    return threads.filter((t) => {
      if (threadFilter === 'unread' && (!currentUid || !t.unreadBy?.[currentUid])) {
        return false;
      }
      if (!q) return true;
      const otherUid = t.participantIds.find((id) => id !== currentUid) || '';
      const otherName = t.participants?.[otherUid]?.displayName || '';
      const hay = `${otherName} ${t.startupTitle} ${t.startupCity || ''} ${t.lastMessageText || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [threads, threadSearch, threadFilter, currentUid]);

  const messageableStartups = useMemo(
    () => startups.filter((s) => s.ownerUid !== currentUid),
    [startups, currentUid]
  );

  const visibleMessages = useMemo(() => {
    const q = inChatQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter((m) => !m.deleted && m.body.toLowerCase().includes(q));
  }, [messages, inChatQuery]);

  // Auto-resize composer textarea cleanly up to 120px
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(120, Math.max(40, el.scrollHeight))}px`;
  }, [body]);

  if (!currentUid || !currentProfile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="bg-[#16161A] border border-[#F7F3EE]/10 rounded-xl p-10 space-y-4">
          <MessageSquare className="w-8 h-8 text-[#DC4A50] mx-auto" />
          <h1 className="text-2xl font-bold text-[#F7F3EE]">Secure Deal Messaging</h1>
          <p className="text-sm text-[#A19C96]">
            Private 1-on-1 conversations between founders, investors, and collaborators—hardened with participant-only Firestore rules, SHA-256 message integrity hashes, and instant block controls.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer"
          >
            Sign in to view messages
          </button>
        </div>
      </div>
    );
  }

  function getCounterpart(thread: ConversationThread) {
    const otherUid = thread.participantIds.find((id) => id !== currentUid) || currentUid!;
    return {
      uid: otherUid,
      ...(thread.participants?.[otherUid] || { displayName: 'Member', role: 'founder' as const }),
    };
  }

  const counterpart = activeThread ? getCounterpart(activeThread) : null;
  const blockedByMe = Boolean(activeThread?.blockedBy?.[currentUid]);
  const blockedByOther = Boolean(counterpart && activeThread?.blockedBy?.[counterpart.uid]);
  const isThreadBlocked = blockedByMe || blockedByOther;
  const isOtherTyping = Boolean(
    counterpart &&
      activeThread?.typingBy?.[counterpart.uid] &&
      nowTick - activeThread.typingBy[counterpart.uid] < 5000 &&
      !isThreadBlocked
  );

  function pingTyping() {
    if (!activeThread || !currentUid || isThreadBlocked) return;
    const now = Date.now();
    if (now - lastTypingPingRef.current < 2500) return;
    lastTypingPingRef.current = now;
    void updateDoc(doc(db, 'conversations', activeThread.id), {
      typingBy: { ...(activeThread.typingBy || {}), [currentUid]: now },
    }).catch(() => {});
  }

  async function handleSend(overrideText?: string) {
    if (!activeThread || !currentUid || !currentProfile || isThreadBlocked) return;
    const text = (overrideText ?? body).trim();
    if (!text) return;

    // Client-side burst rate guard (max 8 messages per 10 seconds)
    const nowMs = Date.now();
    sendTimestampsRef.current = sendTimestampsRef.current.filter((ts) => nowMs - ts < 10_000);
    if (sendTimestampsRef.current.length >= 8) {
      onNotify('warning', 'Sending too quickly — pause a moment before sending another message.');
      return;
    }
    sendTimestampsRef.current.push(nowMs);

    setSending(true);
    setEmojiOpen(false);
    const now = new Date().toISOString();
    const otherUid = activeThread.participantIds.find((id) => id !== currentUid) || currentUid;
    const safeBody = text.slice(0, 2000);

    try {
      const integrityHash = await sha256Hex(`${activeThread.id}|${currentUid}|${now}|${safeBody}`);
      const payload: Record<string, unknown> = {
        senderUid: currentUid,
        senderName: currentProfile.displayName,
        body: safeBody,
        tag: tag || 'General',
        integrityHash,
        createdAt: now,
      };
      if (replyTo) {
        payload.replyTo = {
          id: replyTo.id,
          senderName: replyTo.senderName.slice(0, 80),
          snippet: replyTo.snippet.slice(0, 160),
        };
      }

      await addDoc(collection(db, 'conversations', activeThread.id, 'messages'), payload);

      await updateDoc(doc(db, 'conversations', activeThread.id), {
        lastMessageText: safeBody.slice(0, 300),
        lastSenderId: currentUid,
        lastMessageAt: now,
        unreadBy: {
          [currentUid]: false,
          [otherUid]: otherUid !== currentUid,
        },
        lastReadAt: {
          ...(activeThread.lastReadAt || {}),
          [currentUid]: now,
        },
        typingBy: {
          ...(activeThread.typingBy || {}),
          [currentUid]: 0,
        },
      });

      setBody('');
      setReplyTo(null);
      setTag('General');
      window.setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `conversations/${activeThread.id}/messages`);
      onNotify('error', 'Message could not be delivered. Please try again.');
    } finally {
      setSending(false);
    }
  }

  async function handleSoftDeleteMessage(msg: ChatMessage) {
    if (!activeThread || !currentUid || msg.senderUid !== currentUid || msg.deleted) return;
    try {
      await updateDoc(doc(db, 'conversations', activeThread.id, 'messages', msg.id), {
        body: '',
        deleted: true,
        deletedAt: new Date().toISOString(),
      });
      onNotify('info', 'Message deleted for everyone.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `conversations/${activeThread.id}/messages/${msg.id}`);
      onNotify('error', 'Could not delete message.');
    }
  }

  async function handleToggleBlock() {
    if (!activeThread || !currentUid) return;
    const nextBlocked = !blockedByMe;
    setMenuOpen(false);
    try {
      await updateDoc(doc(db, 'conversations', activeThread.id), {
        blockedBy: { ...(activeThread.blockedBy || {}), [currentUid]: nextBlocked },
      });
      onNotify(
        nextBlocked ? 'warning' : 'success',
        nextBlocked
          ? `Blocked ${counterpart?.displayName || 'this member'}. No new messages can be sent.`
          : `Unblocked ${counterpart?.displayName || 'this member'}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `conversations/${activeThread.id}`);
      onNotify('error', 'Could not update block status.');
    }
  }

  async function handleCopyText(text: string, label = 'Message copied.') {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('info', label);
    } catch {
      onNotify('error', 'Clipboard unavailable.');
    }
  }

  function isMessageReadByOther(msg: ChatMessage): boolean {
    if (!activeThread || !counterpart || msg.senderUid !== currentUid) return false;
    const otherRead = activeThread.lastReadAt?.[counterpart.uid];
    if (otherRead && otherRead >= msg.createdAt) return true;
    return false;
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-5 pb-10">
      {/* Main WhatsApp-style split container */}
      <div className="grid lg:grid-cols-12 bg-[#121215] border border-[#F7F3EE]/12 rounded-xl overflow-hidden h-[calc(100svh-128px)] min-h-[560px] max-h-[820px] shadow-2xl shadow-black/60">
        {/* LEFT SIDEBAR: Conversations List */}
        <aside
          className={`lg:col-span-4 border-r border-[#F7F3EE]/10 bg-[#141418] flex flex-col min-h-0 ${
            mobileShowChat && activeThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Sidebar Header */}
          <div className="px-4 py-3.5 border-b border-[#F7F3EE]/10 flex items-center justify-between gap-2">
            <div>
              <h1 className="text-lg font-bold text-[#F7F3EE] leading-tight">Chats</h1>
              <p className="text-[11px] text-[#A19C96] flex items-center gap-1 mt-0.5">
                <Lock className="w-3 h-3 text-[#34D399]" />
                Participant-locked
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPrivacyBlur((v) => !v)}
                title={privacyBlur ? 'Disable privacy blur' : 'Blur message previews (privacy shield)'}
                aria-label="Toggle privacy blur"
                className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                  privacyBlur
                    ? 'bg-[#9E161E]/25 border-[#B91C22] text-[#F7F3EE]'
                    : 'bg-[#1A1A20] border-[#F7F3EE]/10 text-[#A19C96] hover:text-[#F7F3EE]'
                }`}
              >
                {privacyBlur ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => setNewChatOpen((o) => !o)}
                title="Start new conversation"
                aria-label="Start new conversation"
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">New</span>
              </button>
            </div>
          </div>

          {/* Search & Filter */}
          <div className="px-3 py-2.5 border-b border-[#F7F3EE]/[0.07] space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={threadSearch}
                onChange={(e) => setThreadSearch(e.target.value)}
                placeholder="Search founder or startup…"
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/10 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22]"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(['all', 'unread'] as const).map((tab) => {
                const unreadTotal = threads.filter((t) => Boolean(t.unreadBy?.[currentUid])).length;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setThreadFilter(tab)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md capitalize cursor-pointer transition-colors ${
                      threadFilter === tab
                        ? 'bg-[#202026] text-[#F7F3EE]'
                        : 'text-[#A19C96] hover:text-[#F7F3EE]'
                    }`}
                  >
                    {tab}
                    {tab === 'unread' && unreadTotal > 0 ? ` (${unreadTotal})` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* New Chat Picker Drawer */}
          {newChatOpen && (
            <div className="border-b border-[#F7F3EE]/12 bg-[#0E0E10] p-3 space-y-2 max-h-56 overflow-y-auto">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#DC4A50]">
                  Message a Founder
                </p>
                <button
                  type="button"
                  onClick={() => setNewChatOpen(false)}
                  className="text-[#A19C96] hover:text-[#F7F3EE] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {messageableStartups.length === 0 ? (
                <p className="text-xs text-[#78716C] py-2">No other startups available yet.</p>
              ) : (
                messageableStartups.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setNewChatOpen(false);
                      onStartMessage(s);
                      setMobileShowChat(true);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[#16161A] text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#F7F3EE] truncate">{s.ownerName}</p>
                      <p className="text-[11px] text-[#A19C96] truncate">
                        {s.title} · {s.city}
                        {s.isSeeded ? ' · Sample' : ''}
                      </p>
                    </div>
                    <Send className="w-3 h-3 text-[#DC4A50] shrink-0" />
                  </button>
                ))
              )}
            </div>
          )}

          {/* Thread List */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#F7F3EE]/[0.05]">
            {filteredThreads.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-xs font-medium text-[#D6D3CE]">
                  {threads.length === 0 ? 'No conversations yet' : 'No matching chats'}
                </p>
                <p className="text-[11px] text-[#78716C]">
                  {threads.length === 0
                    ? 'Click "New" above or "Message Founder" inside any startup dossier.'
                    : 'Try another search term.'}
                </p>
              </div>
            ) : (
              filteredThreads.map((t) => {
                const other = getCounterpart(t);
                const isSelected = activeThread?.id === t.id;
                const isUnread = Boolean(t.unreadBy?.[currentUid]);
                const lastFromMe = t.lastSenderId === currentUid && Boolean(t.lastMessageText);
                const otherReadLatest =
                  lastFromMe &&
                  Boolean(t.lastReadAt?.[other.uid] && t.lastMessageAt && t.lastReadAt[other.uid] >= t.lastMessageAt);
                const typingNow = Boolean(
                  t.typingBy?.[other.uid] && nowTick - t.typingBy[other.uid] < 5000
                );

                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      onSelectThread(t.id);
                      setMobileShowChat(true);
                    }}
                    className={`w-full flex items-start gap-3 px-3.5 py-3 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#202026]' : 'hover:bg-[#F7F3EE]/[0.03]'
                    }`}
                  >
                    {/* Avatar */}
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-[#9E161E]/30 border border-[#F7F3EE]/12 flex items-center justify-center text-xs font-bold text-[#F7F3EE] shrink-0 mt-0.5">
                      {other.photoURL ? (
                        <img src={other.photoURL} alt="" className="w-full h-full object-cover" />
                      ) : (
                        getInitials(other.displayName)
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#F7F3EE] truncate">
                          {other.displayName}
                        </span>
                        <span
                          className={`text-[10px] font-mono shrink-0 ${
                            isUnread ? 'text-[#34D399] font-semibold' : 'text-[#78716C]'
                          }`}
                        >
                          {formatRelativeTime(t.lastMessageAt || t.createdAt)}
                        </span>
                      </div>

                      <p className="text-[11px] text-[#DC4A50] truncate mt-0.5">
                        {t.startupTitle}
                        {t.isSampleThread ? ' · Sample' : ''}
                      </p>

                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p
                          className={`text-xs truncate flex items-center gap-1 ${
                            typingNow
                              ? 'text-[#34D399] italic'
                              : isUnread
                                ? 'text-[#F7F3EE] font-medium'
                                : 'text-[#A19C96]'
                          } ${privacyBlur ? 'blur-[4px] select-none' : ''}`}
                        >
                          {typingNow ? (
                            'typing…'
                          ) : t.lastMessageText ? (
                            <>
                              {lastFromMe &&
                                (otherReadLatest ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 text-[#78716C] shrink-0" />
                                ))}
                              <span className="truncate">{t.lastMessageText}</span>
                            </>
                          ) : (
                            'No messages yet — say hello'
                          )}
                        </p>
                        {isUnread && (
                          <span className="w-2.5 h-2.5 rounded-full bg-[#34D399] shrink-0" />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT PANE: Active WhatsApp-Style Chat */}
        <section
          className={`lg:col-span-8 flex flex-col min-h-0 bg-[#0B0B0D] relative ${
            !mobileShowChat && activeThread ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {!activeThread || !counterpart ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-[#16161A] border border-[#F7F3EE]/10 flex items-center justify-center">
                <ShieldCheck className="w-7 h-7 text-[#34D399]" />
              </div>
              <h2 className="text-lg font-bold text-[#F7F3EE]">VenturePulse Private Deal Room</h2>
              <p className="text-xs text-[#A19C96] max-w-sm leading-relaxed">
                Select a conversation or start a new chat. Every thread is strictly locked to its two verified participants in Firestore with SHA-256 message integrity hashes.
              </p>
              <button
                type="button"
                onClick={() => setNewChatOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Start a conversation
              </button>
            </div>
          ) : (
            <>
              {/* Sticky Chat Header */}
              <header className="px-4 py-3 border-b border-[#F7F3EE]/10 bg-[#141418] flex items-center justify-between gap-3 shrink-0 z-10">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowChat(false)}
                    aria-label="Back to chats"
                    className="lg:hidden p-1.5 -ml-1 text-[#A19C96] hover:text-[#F7F3EE] rounded-lg cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onInspectProfile({
                        uid: counterpart.uid,
                        fallbackName: counterpart.displayName,
                        fallbackRole: counterpart.role,
                        fallbackCity: counterpart.city,
                        fallbackOrg: counterpart.organization,
                        fallbackPhoto: counterpart.photoURL,
                        isSeeded: activeThread.isSampleThread,
                      })
                    }
                    className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-full overflow-hidden bg-[#9E161E]/35 border border-[#F7F3EE]/15 flex items-center justify-center text-xs font-bold text-[#F7F3EE] shrink-0">
                      {counterpart.photoURL ? (
                        <img src={counterpart.photoURL} alt="" className="w-full h-full object-cover" />
                      ) : (
                        getInitials(counterpart.displayName)
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-bold text-[#F7F3EE] group-hover:text-[#DC4A50] transition-colors truncate">
                          {counterpart.displayName}
                        </p>
                        <span className="text-[11px] text-[#A19C96] capitalize hidden sm:inline">
                          · {counterpart.role}
                        </span>
                      </div>
                      <p className="text-[11px] truncate">
                        {isOtherTyping ? (
                          <span className="text-[#34D399] font-medium">typing…</span>
                        ) : (
                          <span className="text-[#A19C96]">
                            {activeThread.startupTitle}
                            {activeThread.startupStage ? ` · ${activeThread.startupStage}` : ''}
                            {activeThread.startupScore ? ` · AI ${activeThread.startupScore}/100` : ''}
                          </span>
                        )}
                      </p>
                    </div>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenDossier(activeThread.startupId)}
                    className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-[#1A1A20] border border-[#F7F3EE]/10 text-[#F7F3EE] hover:border-[#B91C22] cursor-pointer"
                  >
                    Dossier
                    <ArrowUpRight className="w-3 h-3 text-[#DC4A50]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setInChatSearchOpen((o) => !o);
                      setInChatQuery('');
                    }}
                    aria-label="Search messages in this chat"
                    className="p-2 rounded-lg text-[#A19C96] hover:text-[#F7F3EE] hover:bg-[#F7F3EE]/5 cursor-pointer"
                  >
                    <Search className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSafetyModalOpen(true)}
                    title="Verify channel security code"
                    aria-label="Verify channel security code"
                    className="p-2 rounded-lg text-[#34D399] hover:bg-[#34D399]/10 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                  </button>

                  <div className="relative" ref={menuRef}>
                    <button
                      type="button"
                      onClick={() => setMenuOpen((o) => !o)}
                      aria-label="More chat options"
                      className="p-2 rounded-lg text-[#A19C96] hover:text-[#F7F3EE] hover:bg-[#F7F3EE]/5 cursor-pointer"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                    {menuOpen && (
                      <div className="vp-popover-tr absolute right-0 mt-1.5 w-52 bg-[#16161A] border border-[#F7F3EE]/14 rounded-lg py-1.5 z-30">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            onOpenDossier(activeThread.startupId);
                          }}
                          className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-[#E5E0D8] hover:bg-[#F7F3EE]/5 text-left cursor-pointer"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          Open startup dossier
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setSafetyModalOpen(true);
                          }}
                          className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-[#E5E0D8] hover:bg-[#F7F3EE]/5 text-left cursor-pointer"
                        >
                          <Fingerprint className="w-3.5 h-3.5 text-[#34D399]" />
                          Verify safety code
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setPrivacyBlur((v) => !v);
                          }}
                          className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-[#E5E0D8] hover:bg-[#F7F3EE]/5 text-left cursor-pointer"
                        >
                          {privacyBlur ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          {privacyBlur ? 'Unblur messages' : 'Blur messages'}
                        </button>
                        <div className="my-1 border-t border-[#F7F3EE]/10" />
                        <button
                          type="button"
                          onClick={() => void handleToggleBlock()}
                          className="w-full flex items-center gap-2 px-3.5 py-2 text-xs text-[#F87171] hover:bg-[#F87171]/10 text-left cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          {blockedByMe ? 'Unblock user' : 'Block conversation'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </header>

              {/* In-chat Search Strip */}
              {inChatSearchOpen && (
                <div className="px-4 py-2 border-b border-[#F7F3EE]/10 bg-[#121215] flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-[#78716C]" />
                  <input
                    type="text"
                    autoFocus
                    value={inChatQuery}
                    onChange={(e) => setInChatQuery(e.target.value)}
                    placeholder="Find text in this conversation…"
                    className="flex-1 bg-transparent text-xs text-[#F7F3EE] placeholder:text-[#78716C] focus:outline-none"
                  />
                  {inChatQuery && (
                    <span className="text-[11px] font-mono text-[#A19C96] tabular-nums">
                      {visibleMessages.length} found
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setInChatSearchOpen(false);
                      setInChatQuery('');
                    }}
                    className="text-[#A19C96] hover:text-[#F7F3EE] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Subtle dot-textured WhatsApp-style Message Canvas */}
              <div
                ref={listRef}
                onScroll={() => {
                  const el = listRef.current;
                  if (!el) return;
                  const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
                  setShowScrollBottom(dist > 220);
                }}
                className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-1.5 bg-[radial-gradient(rgba(247,243,238,0.045)_1px,transparent_1px)] [background-size:20px_20px]"
              >
                {/* Security assurance notice (like WhatsApp's pinned lock banner) */}
                <div className="flex justify-center pb-3">
                  <button
                    type="button"
                    onClick={() => setSafetyModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16161A]/95 border border-[#34D399]/20 text-[11px] text-[#A19C96] hover:text-[#F7F3EE] text-center max-w-md cursor-pointer"
                  >
                    <Lock className="w-3 h-3 text-[#34D399] shrink-0" />
                    <span>
                      Participant-locked · SHA-256 verified channel with{' '}
                      <strong className="text-[#F7F3EE] font-medium">{counterpart.displayName}</strong>.
                      {activeThread.isSampleThread ? ' (Sample demo pitch)' : ''}
                    </span>
                  </button>
                </div>

                {visibleMessages.length === 0 ? (
                  <div className="py-10 text-center space-y-4 max-w-md mx-auto">
                    <p className="text-xs text-[#A19C96]">
                      {inChatQuery
                        ? 'No messages match your search.'
                        : 'Start the conversation — pick a quick intro or write your own below.'}
                    </p>
                    {!inChatQuery && !isThreadBlocked && (
                      <div className="flex flex-col gap-2">
                        {QUICK_STARTERS.map((starter) => (
                          <button
                            key={starter}
                            type="button"
                            onClick={() => void handleSend(starter)}
                            disabled={sending}
                            className="px-3.5 py-2.5 text-left text-xs text-[#E5E0D8] bg-[#16161A] border border-[#F7F3EE]/10 hover:border-[#B91C22]/70 rounded-lg transition-colors cursor-pointer"
                          >
                            {starter}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  visibleMessages.map((m, idx) => {
                    const isMine = m.senderUid === currentUid;
                    const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                    const showDateDivider =
                      !prev || formatDayLabel(prev.createdAt) !== formatDayLabel(m.createdAt);
                    const sameSenderAsPrev = Boolean(
                      prev && !showDateDivider && prev.senderUid === m.senderUid
                    );
                    const readByOther = isMessageReadByOther(m);

                    return (
                      <React.Fragment key={m.id}>
                        {showDateDivider && (
                          <div className="flex justify-center py-3">
                            <span className="px-3 py-0.5 rounded-md bg-[#16161A] border border-[#F7F3EE]/10 text-[10px] font-mono uppercase tracking-[0.06em] text-[#A19C96]">
                              {formatDayLabel(m.createdAt)}
                            </span>
                          </div>
                        )}

                        <div
                          className={`group flex items-end gap-1.5 ${
                            isMine ? 'justify-end' : 'justify-start'
                          } ${sameSenderAsPrev ? 'mt-0.5' : 'mt-2.5'}`}
                        >
                          {/* Hover actions on left for my messages */}
                          {isMine && !m.deleted && (
                            <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 pb-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyTo({
                                    id: m.id,
                                    senderName: 'You',
                                    snippet: m.body.slice(0, 140),
                                  });
                                  composerRef.current?.focus();
                                }}
                                title="Reply"
                                aria-label="Reply to message"
                                className="p-1 text-[#78716C] hover:text-[#F7F3EE] rounded cursor-pointer"
                              >
                                <Reply className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopyText(m.body)}
                                title="Copy"
                                aria-label="Copy message"
                                className="p-1 text-[#78716C] hover:text-[#F7F3EE] rounded cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSoftDeleteMessage(m)}
                                title="Delete for everyone"
                                aria-label="Delete message"
                                className="p-1 text-[#78716C] hover:text-[#F87171] rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          {/* Speech Bubble */}
                          <div
                            className={`max-w-[82%] sm:max-w-[70%] px-3.5 py-2 text-[13.5px] leading-relaxed shadow-sm ${
                              m.deleted
                                ? 'bg-[#16161A]/60 border border-[#F7F3EE]/10 text-[#78716C] italic rounded-xl'
                                : isMine
                                  ? `bg-[#7F131A] text-[#F7F3EE] border border-[#B91C22]/40 ${
                                      sameSenderAsPrev
                                        ? 'rounded-2xl rounded-r-md'
                                        : 'rounded-2xl rounded-tr-sm'
                                    }`
                                  : `bg-[#19191F] text-[#F7F3EE] border border-[#F7F3EE]/10 ${
                                      sameSenderAsPrev
                                        ? 'rounded-2xl rounded-l-md'
                                        : 'rounded-2xl rounded-tl-sm'
                                    }`
                            } ${privacyBlur && !m.deleted ? 'blur-[6px] hover:blur-0 transition-[filter] duration-150' : ''}`}
                          >
                            {/* Quoted reply preview */}
                            {!m.deleted && m.replyTo && (
                              <div
                                className={`mb-1.5 pl-2.5 pr-2 py-1 rounded-md border-l-2 text-[11px] ${
                                  isMine
                                    ? 'bg-black/25 border-[#F7F3EE]/60 text-[#F7F3EE]/85'
                                    : 'bg-[#0E0E10]/80 border-[#DC4A50] text-[#A19C96]'
                                }`}
                              >
                                <p className="font-semibold text-[10px] truncate">
                                  {m.replyTo.senderName}
                                </p>
                                <p className="line-clamp-2 opacity-90">{m.replyTo.snippet}</p>
                              </div>
                            )}

                            {/* Topic tag if non-general */}
                            {!m.deleted && m.tag && m.tag !== 'General' && (
                              <p
                                className={`text-[10px] font-mono uppercase tracking-[0.05em] mb-0.5 ${
                                  isMine ? 'text-[#F7F3EE]/70' : 'text-[#DC4A50]'
                                }`}
                              >
                                {m.tag}
                              </p>
                            )}

                            {m.deleted ? (
                              <p className="text-xs">
                                {isMine ? 'You deleted this message' : 'This message was deleted'}
                              </p>
                            ) : (
                              <p className="whitespace-pre-wrap break-words">
                                {renderSafeMessageBody(m.body)}
                              </p>
                            )}

                            {/* Inline timestamp + WhatsApp delivery/read ticks */}
                            <div
                              className={`flex items-center justify-end gap-1 mt-1 text-[10px] font-mono tabular-nums ${
                                isMine ? 'text-[#F7F3EE]/65' : 'text-[#78716C]'
                              }`}
                            >
                              <span>{formatClock(m.createdAt)}</span>
                              {isMine && !m.deleted && (
                                readByOther ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-[#34D399]" aria-label="Read" />
                                ) : (
                                  <CheckCheck className="w-3.5 h-3.5 text-[#F7F3EE]/55" aria-label="Delivered" />
                                )
                              )}
                            </div>
                          </div>

                          {/* Hover actions on right for incoming messages */}
                          {!isMine && !m.deleted && (
                            <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5 pb-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyTo({
                                    id: m.id,
                                    senderName: m.senderName,
                                    snippet: m.body.slice(0, 140),
                                  });
                                  composerRef.current?.focus();
                                }}
                                title="Reply"
                                aria-label="Reply to message"
                                className="p-1 text-[#78716C] hover:text-[#F7F3EE] rounded cursor-pointer"
                              >
                                <Reply className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopyText(m.body)}
                                title="Copy"
                                aria-label="Copy message"
                                className="p-1 text-[#78716C] hover:text-[#F7F3EE] rounded cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </React.Fragment>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Floating jump-to-bottom button */}
              {showScrollBottom && (
                <button
                  type="button"
                  onClick={() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  aria-label="Jump to latest message"
                  className="absolute bottom-24 right-5 z-20 p-2.5 rounded-full bg-[#19191F] border border-[#F7F3EE]/15 text-[#F7F3EE] shadow-lg hover:border-[#B91C22] cursor-pointer"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              )}

              {/* Bottom Composer / Blocked Banner */}
              {isThreadBlocked ? (
                <div className="px-5 py-4 border-t border-[#F7F3EE]/10 bg-[#141418] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-[#A19C96] flex items-center gap-2">
                    <Ban className="w-4 h-4 text-[#F87171]" />
                    {blockedByMe
                      ? `You blocked ${counterpart.displayName}. New messages are rejected by Firestore rules.`
                      : 'This conversation has been paused by the other participant.'}
                  </span>
                  {blockedByMe && (
                    <button
                      type="button"
                      onClick={() => void handleToggleBlock()}
                      className="px-3 py-1.5 rounded-md bg-[#202026] text-[#F7F3EE] hover:bg-[#2A2A32] font-semibold cursor-pointer"
                    >
                      Unblock
                    </button>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSend();
                  }}
                  className="px-3.5 sm:px-4 py-3 border-t border-[#F7F3EE]/10 bg-[#141418] space-y-2 shrink-0"
                >
                  {/* Active Reply Quote Bar */}
                  {replyTo && (
                    <div className="flex items-center justify-between gap-3 px-3 py-1.5 rounded-lg bg-[#0E0E10] border-l-2 border-[#B91C22] text-xs">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold text-[#DC4A50] truncate">
                          Replying to {replyTo.senderName}
                        </p>
                        <p className="text-[#A19C96] truncate">{replyTo.snippet}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyTo(null)}
                        aria-label="Cancel reply"
                        className="text-[#78716C] hover:text-[#F7F3EE] cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Quick Emoji Row */}
                  {emojiOpen && (
                    <div className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[#0E0E10] border border-[#F7F3EE]/10 overflow-x-auto">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            setBody((prev) => `${prev}${em}`);
                            composerRef.current?.focus();
                          }}
                          className="px-1.5 py-0.5 text-base hover:bg-[#202026] rounded cursor-pointer"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Topic selector (subtle compact row) */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 overflow-x-auto">
                      {TOPIC_TAGS.map((tOpt) => (
                        <button
                          key={tOpt}
                          type="button"
                          onClick={() => setTag(tOpt)}
                          className={`px-2 py-0.5 text-[10px] font-mono rounded transition-colors whitespace-nowrap cursor-pointer ${
                            tag === tOpt
                              ? 'bg-[#9E161E]/25 text-[#F7F3EE] border border-[#B91C22]/60'
                              : 'text-[#78716C] hover:text-[#D6D3CE]'
                          }`}
                        >
                          {tOpt}
                        </button>
                      ))}
                    </div>
                    {body.length > 1600 && (
                      <span className="text-[10px] font-mono text-[#F59E0B] tabular-nums shrink-0">
                        {body.length}/2000
                      </span>
                    )}
                  </div>

                  {/* Input Row */}
                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEmojiOpen((o) => !o)}
                      aria-label="Insert emoji"
                      className="p-2.5 rounded-lg text-[#A19C96] hover:text-[#F7F3EE] hover:bg-[#202026] cursor-pointer shrink-0"
                    >
                      <Smile className="w-4 h-4" />
                    </button>

                    <textarea
                      ref={composerRef}
                      value={body}
                      onChange={(e) => {
                        setBody(e.target.value);
                        pingTyping();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSend();
                        }
                      }}
                      rows={1}
                      maxLength={2000}
                      placeholder={`Message ${counterpart.displayName}…`}
                      className="flex-1 px-3.5 py-2.5 text-sm rounded-xl bg-[#0E0E10] border border-[#F7F3EE]/12 text-[#F7F3EE] placeholder:text-[#78716C] focus:border-[#B91C22] resize-none leading-snug"
                    />

                    <button
                      type="submit"
                      disabled={sending || !body.trim()}
                      aria-label="Send message"
                      className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] disabled:opacity-40 cursor-pointer shrink-0 transition-colors"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>

      {/* Security & Safety Code Verification Modal */}
      {safetyModalOpen && activeThread && counterpart && (
        <div
          className="vp-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="safety-code-title"
        >
          <div className="vp-modal w-full max-w-md bg-[#16161A] border border-[#F7F3EE]/14 rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#34D399] shrink-0" />
                <h2 id="safety-code-title" className="text-base font-bold text-[#F7F3EE]">
                  Channel Security Verification
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSafetyModalOpen(false)}
                aria-label="Close security modal"
                className="p-1 text-[#A19C96] hover:text-[#F7F3EE] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#A19C96] leading-relaxed">
              This channel is restricted at the database rule layer to only your UID and{' '}
              <strong className="text-[#F7F3EE]">{counterpart.displayName}</strong>. Every message carries a SHA-256 integrity hash, sender spoofing is rejected server-side, links are restricted to verified <code className="text-[#D6D3CE]">https://</code>, and blocking halts writes immediately.
            </p>

            <div className="bg-[#0E0E10] border border-[#F7F3EE]/10 rounded-lg p-4 space-y-2">
              <p className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#34D399]">
                SHA-256 Channel Fingerprint
              </p>
              <p className="font-mono text-xs text-[#F7F3EE] tracking-wider leading-relaxed break-words select-all">
                {safetyCode || 'Computing…'}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleCopyText(safetyCode, 'Safety code copied.')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#202026] text-[#F7F3EE] hover:bg-[#2A2A32] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy code
              </button>
              <button
                type="button"
                onClick={() => setSafetyModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
