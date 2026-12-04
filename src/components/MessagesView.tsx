import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
} from 'firebase/firestore';
import { ArrowUpRight, Lock, MessageSquare, Send } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatRelativeTime } from '../lib/utils';
import type { ChatMessage, ConversationThread, PublicProfile } from '../types';

interface MessagesViewProps {
  currentUid: string | null;
  currentProfile: PublicProfile | null;
  threads: ConversationThread[];
  activeThreadId: string | null;
  onSelectThread: (id: string) => void;
  onOpenAuth: () => void;
  onOpenDossier: (startupId: string) => void;
}

export function MessagesView({
  currentUid,
  currentProfile,
  threads,
  activeThreadId,
  onSelectThread,
  onOpenAuth,
  onOpenDossier,
}: MessagesViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [body, setBody] = useState('');
  const [tag, setTag] = useState<ChatMessage['tag']>('Investment Inquiry');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const activeThread = threads.find((t) => t.id === activeThreadId) || threads[0] || null;

  useEffect(() => {
    if (!activeThreadId && threads.length > 0) {
      onSelectThread(threads[0].id);
    }
  }, [activeThreadId, threads, onSelectThread]);

  // Real-time participant-scoped message subscription
  useEffect(() => {
    if (!currentUid || !activeThread) {
      setMessages([]);
      return;
    }

    const mPath = `conversations/${activeThread.id}/messages`;
    const unsub = onSnapshot(
      query(collection(db, mPath), orderBy('createdAt', 'asc')),
      (snap) => {
        setMessages(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) })));
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, mPath)
    );

    // Clear unread flag for current user
    if (activeThread.unreadBy?.[currentUid]) {
      const nextUnread = { ...(activeThread.unreadBy || {}), [currentUid]: false };
      void updateDoc(doc(db, 'conversations', activeThread.id), {
        unreadBy: nextUnread,
      }).catch(() => {});
    }

    return () => unsub();
  }, [currentUid, activeThread?.id]);

  if (!currentUid || !currentProfile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-10 space-y-4">
          <MessageSquare className="w-8 h-8 text-[#DC4A50] mx-auto" />
          <h1 className="text-2xl font-bold text-[#F7F3EE]">Secure Deal Messaging</h1>
          <p className="text-sm text-[#A19C96]">
            Private 1-on-1 conversations between founders, investors, and collaborators—enforced by participant-only Firestore security rules.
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

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!activeThread || !currentUid || !currentProfile) return;
    const text = body.trim();
    if (!text) return;

    setSending(true);
    const now = new Date().toISOString();
    const otherUid = activeThread.participantIds.find((id) => id !== currentUid) || currentUid;

    try {
      await addDoc(collection(db, 'conversations', activeThread.id, 'messages'), {
        senderUid: currentUid,
        senderName: currentProfile.displayName,
        body: text.slice(0, 2000),
        tag: tag || 'General',
        createdAt: now,
      });

      await updateDoc(doc(db, 'conversations', activeThread.id), {
        lastMessageText: text.slice(0, 300),
        lastSenderId: currentUid,
        lastMessageAt: now,
        unreadBy: {
          [currentUid]: false,
          [otherUid]: otherUid !== currentUid,
        },
      });

      setBody('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `conversations/${activeThread.id}/messages`);
    } finally {
      setSending(false);
    }
  }

  function getCounterpart(thread: ConversationThread) {
    const otherUid = thread.participantIds.find((id) => id !== currentUid) || currentUid!;
    return thread.participants?.[otherUid] || { displayName: 'Member', role: 'founder' as const };
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 pb-16">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#F7F3EE]">Secure Messages</h1>
          <p className="text-xs text-[#A19C96] mt-1 inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#34D399]" />
            Strictly participant-scoped in Firestore — only the two members of a thread can read or send messages.
          </p>
        </div>
      </div>

      {threads.length === 0 ? (
        <div className="bg-[#16161A] border border-white/[0.08] rounded-xl p-12 text-center space-y-3">
          <h2 className="text-lg font-semibold text-[#F7F3EE]">No conversations yet</h2>
          <p className="text-sm text-[#A19C96] max-w-md mx-auto">
            Open any startup dossier in the Showcase and click &ldquo;Message Founder&rdquo; to start a private investment or collaboration thread.
          </p>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 bg-[#16161A] border border-white/[0.08] rounded-xl overflow-hidden min-h-[540px]">
          {/* Thread List */}
          <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-white/[0.08] divide-y divide-white/[0.06] max-h-[260px] lg:max-h-[600px] overflow-y-auto">
            {threads.map((t) => {
              const other = getCounterpart(t);
              const isSelected = activeThread?.id === t.id;
              const isUnread = Boolean(t.unreadBy?.[currentUid]);

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectThread(t.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer space-y-1 ${
                    isSelected ? 'bg-[#202026]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#F7F3EE] truncate">
                      {other.displayName}
                    </span>
                    <span className="text-[11px] font-mono text-[#78716C] shrink-0">
                      {formatRelativeTime(t.lastMessageAt || t.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-[#DC4A50] truncate">
                    {t.startupTitle}
                    {t.startupCity ? ` · ${t.startupCity}` : ''}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-[#A19C96] truncate">
                      {t.lastMessageText || 'Start the conversation…'}
                    </p>
                    {isUnread && (
                      <span className="text-[10px] font-mono font-semibold text-[#DC4A50] shrink-0">
                        New
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </aside>

          {/* Active Chat Pane */}
          {activeThread && (
            <div className="lg:col-span-8 flex flex-col h-[540px] lg:h-[600px]">
              {/* Linked startup header */}
              <div className="px-5 py-3.5 border-b border-white/[0.08] bg-[#0E0E10]/60 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#F7F3EE] truncate">
                    {getCounterpart(activeThread).displayName}{' '}
                    <span className="font-normal text-xs text-[#A19C96] capitalize">
                      · {getCounterpart(activeThread).role}
                    </span>
                  </p>
                  <p className="text-xs text-[#A19C96] truncate">
                    Re: <strong className="text-[#D6D3CE]">{activeThread.startupTitle}</strong>
                    {activeThread.startupStage ? ` · ${activeThread.startupStage}` : ''}
                    {activeThread.startupScore ? ` · AI ${activeThread.startupScore}/100` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDossier(activeThread.startupId)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC4A50] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Open dossier
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Message list */}
              <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
                {messages.length === 0 ? (
                  <p className="text-xs text-[#78716C] text-center py-12">
                    Say hello — introduce your ticket size, questions, or collaboration interest.
                  </p>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderUid === currentUid;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                            isMine
                              ? 'bg-[#9E161E] text-[#F7F3EE]'
                              : 'bg-[#0E0E10] border border-white/[0.08] text-[#F7F3EE]'
                          }`}
                        >
                          {m.tag && m.tag !== 'General' && (
                            <p
                              className={`text-[10px] font-mono mb-1 ${
                                isMine ? 'text-[#0A0A0C]/75' : 'text-[#DC4A50]'
                              }`}
                            >
                              {m.tag}
                            </p>
                          )}
                          <p className="whitespace-pre-wrap break-words">{m.body}</p>
                        </div>
                        <span className="text-[10px] font-mono text-[#78716C] mt-1 px-1">
                          {isMine ? 'You' : m.senderName} · {formatRelativeTime(m.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSend}
                className="p-4 border-t border-white/[0.08] bg-[#0E0E10]/60 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Message topic tag"
                    value={tag}
                    onChange={(e) => setTag(e.target.value as ChatMessage['tag'])}
                    className="px-2.5 py-1 text-[11px] rounded-md bg-[#16161A] border border-white/10 text-[#D6D3CE]"
                  >
                    <option value="Investment Inquiry">Investment Inquiry</option>
                    <option value="Collaboration">Collaboration</option>
                    <option value="Vault Question">Vault Question</option>
                    <option value="General">General</option>
                  </select>
                </div>
                <div className="flex items-end gap-2">
                  <textarea
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    rows={1}
                    maxLength={2000}
                    placeholder="Write a message… (Enter to send)"
                    className="flex-1 px-3.5 py-2.5 text-sm rounded-lg bg-[#16161A] border border-white/10 text-[#F7F3EE] placeholder:text-[#78716C] resize-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !body.trim()}
                    aria-label="Send message"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#9E161E] text-[#F7F3EE] hover:bg-[#B91C22] disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    Send
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
