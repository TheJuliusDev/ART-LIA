import {
  Ban,
  Briefcase,
  Check,
  Flag,
  Image as ImageIcon,
  Send,
  UserPlus,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArtworkVisual } from './ArtworkVisual';
import type {
  Artwork,
  CommissionRequest,
  Conversation,
  Profile,
} from '../types/artelia';

interface MessagingViewProps {
  currentUser: Profile | null;
  profiles: Profile[];
  artworks: Artwork[];
  conversations: Conversation[];
  commissionRequests: CommissionRequest[];
  initialConversationId?: string | null;
  onOpenAuth: () => void;
  onStartConversation: (recipientId: string) => Promise<Conversation | null>;
  onAcceptConversation: (conversationId: string) => Promise<void>;
  onSendMessage: (
    conversationId: string,
    payload: { body: string; sharedArtworkId?: string; messageKind?: 'text' | 'artwork_share' },
  ) => Promise<void>;
  onCreateCommission: (payload: {
    artistId: string;
    projectTitle: string;
    projectBrief: string;
    budgetRange: string;
    timeline: string;
    requirements: string;
  }) => Promise<void>;
  onUpdateCommissionStatus: (
    commissionId: string,
    status: CommissionRequest['status'],
  ) => Promise<void>;
  onBlockUser: (profileId: string) => Promise<void>;
  onReportMessage: (conversationId: string, reason: string) => Promise<void>;
  onSelectArtwork: (artwork: Artwork) => void;
  onSelectArtist: (profileId: string) => void;
}

export function MessagingView({
  currentUser,
  profiles,
  artworks,
  conversations,
  commissionRequests,
  initialConversationId,
  onOpenAuth,
  onStartConversation,
  onAcceptConversation,
  onSendMessage,
  onCreateCommission,
  onUpdateCommissionStatus,
  onBlockUser,
  onReportMessage,
  onSelectArtwork,
  onSelectArtist,
}: MessagingViewProps) {
  const [mailboxTab, setMailboxTab] = useState<'inbox' | 'requests'>('inbox');
  const [activeConvId, setActiveConvId] = useState<string | null>(
    initialConversationId || null,
  );
  const [draft, setDraft] = useState('');
  const [showShareArtwork, setShowShareArtwork] = useState(false);
  const [showCommissionForm, setShowCommissionForm] = useState(false);
  const [showNewThread, setShowNewThread] = useState(false);
  const [commissionTitle, setCommissionTitle] = useState('');
  const [commissionBrief, setCommissionBrief] = useState('');
  const [commissionBudget, setCommissionBudget] = useState('€4,000 – €9,000');
  const [commissionTimeline, setCommissionTimeline] = useState('6 weeks');
  const [commissionReq, setCommissionReq] = useState('');
  const [statusFeedback, setStatusFeedback] = useState('');
  const [actionError, setActionError] = useState('');
  const [sending, setSending] = useState(false);
  const [creatingCommission, setCreatingCommission] = useState(false);
  const [startingThread, setStartingThread] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialConversationId) {
      setActiveConvId(initialConversationId);
    }
  }, [initialConversationId]);

  const filteredConversations = useMemo(() => {
    if (!currentUser) return [];
    return conversations
      .filter((c) => {
        const isPendingRequest =
          c.isRequest && !c.acceptedByRecipient && c.participantIds[1] === currentUser.id;
        return mailboxTab === 'requests' ? isPendingRequest : !isPendingRequest;
      })
      .sort(
        (a, b) =>
          new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime(),
      );
  }, [conversations, currentUser, mailboxTab]);

  useEffect(() => {
    const existsInConversations = activeConvId
      ? conversations.some((c) => c.id === activeConvId)
      : false;
    if (!activeConvId || !existsInConversations) {
      setActiveConvId(filteredConversations[0]?.id || null);
    }
  }, [activeConvId, conversations, filteredConversations]);

  useEffect(() => {
    setStatusFeedback('');
    setActionError('');
  }, [activeConvId]);

  const activeConversation = conversations.find((c) => c.id === activeConvId) || null;
  const otherParticipant = activeConversation && currentUser
    ? profiles.find(
        (p) =>
          p.id ===
          activeConversation.participantIds.find((pid) => pid !== currentUser.id),
      )
    : undefined;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation?.messages.length]);

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <h1 className="font-editorial text-4xl text-[#211816] dark:text-[#F7EFE6]">
          Sign in to message artists and manage commissions
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-[#756A64] dark:text-[#B9ACA3]">
          Send direct inquiries, share works in context, and track commission briefs in one place.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="mt-6 rounded-xl bg-[#F04432] px-6 py-3 text-sm font-medium text-white dark:bg-[#FF624C] dark:text-[#171412]"
        >
          Sign in
        </button>
      </div>
    );
  }

  const requestCount = conversations.filter(
    (c) => c.isRequest && !c.acceptedByRecipient && c.participantIds[1] === currentUser.id,
  ).length;

  const threadCommissions = activeConversation
    ? commissionRequests.filter((cr) => cr.conversationId === activeConversation.id)
    : [];

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !draft.trim() || sending) return;
    setActionError('');
    setSending(true);
    try {
      await onSendMessage(activeConversation.id, { body: draft.trim(), messageKind: 'text' });
      setDraft('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleShareArt = async (art: Artwork) => {
    if (!activeConversation || sending) return;
    setActionError('');
    setSending(true);
    try {
      await onSendMessage(activeConversation.id, {
        body: `Shared work: ${art.title}`,
        sharedArtworkId: art.id,
        messageKind: 'artwork_share',
      });
      setShowShareArtwork(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to share work.');
    } finally {
      setSending(false);
    }
  };

  const handleCommissionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otherParticipant || creatingCommission) return;
    setActionError('');
    setCreatingCommission(true);
    try {
      await onCreateCommission({
        artistId: otherParticipant.id,
        projectTitle: commissionTitle,
        projectBrief: commissionBrief,
        budgetRange: commissionBudget,
        timeline: commissionTimeline,
        requirements: commissionReq,
      });
      setCommissionTitle('');
      setCommissionBrief('');
      setCommissionReq('');
      setShowCommissionForm(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to send commission brief.');
    } finally {
      setCreatingCommission(false);
    }
  };

  const handleReportThread = async () => {
    if (!activeConversation) return;
    setActionError('');
    try {
      await onReportMessage(
        activeConversation.id,
        'Conversation flagged by participant for review.',
      );
      setStatusFeedback('Conversation reported for review.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to report conversation.');
    }
  };

  const handleAcceptRequest = async (conversationId: string) => {
    if (updatingStatus) return;
    setActionError('');
    setUpdatingStatus(true);
    try {
      await onAcceptConversation(conversationId);
      setMailboxTab('inbox');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to accept request.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleCommissionStatus = async (
    commissionId: string,
    status: CommissionRequest['status'],
  ) => {
    if (updatingStatus) return;
    setActionError('');
    setUpdatingStatus(true);
    try {
      await onUpdateCommissionStatus(commissionId, status);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update commission status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleStartThread = async (recipientId: string) => {
    if (startingThread) return;
    setActionError('');
    setStartingThread(true);
    try {
      const conv = await onStartConversation(recipientId);
      if (conv) setActiveConvId(conv.id);
      setShowNewThread(false);
      setMailboxTab('inbox');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to start conversation.');
    } finally {
      setStartingThread(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 pb-24 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-editorial text-4xl sm:text-5xl">Messages</h1>
          <p className="mt-2 text-sm text-[#756A64] dark:text-[#B9ACA3]">
            Direct studio notes, shared works, and commission briefs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewThread((v) => !v)}
          className="inline-flex h-10 items-center gap-2 self-start rounded-xl border border-[#E8DDD3] bg-white px-4 text-xs font-medium dark:border-[#39312C] dark:bg-[#24201D]"
        >
          <UserPlus className="h-3.5 w-3.5" />
          <span>New message</span>
        </button>
      </div>

      {showNewThread && (
        <div className="mb-6 rounded-xl border border-[#E8DDD3] bg-white p-4 dark:border-[#39312C] dark:bg-[#24201D]">
          <div className="text-xs font-medium text-[#756A64] dark:text-[#B9ACA3]">
            Choose a member to message
          </div>
          <div className="mt-3 flex max-h-40 flex-wrap gap-2 overflow-y-auto pr-1">
            {profiles
              .filter((p) => p.id !== currentUser.id)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={startingThread}
                  onClick={() => handleStartThread(p.id)}
                  className="rounded-lg border border-[#E8DDD3] px-3 py-1.5 text-xs font-medium hover:border-[#F04432] disabled:opacity-50 dark:border-[#39312C]"
                >
                  {p.displayName} (@{p.username})
                </button>
              ))}
          </div>
        </div>
      )}

      <div className="grid min-h-[600px] grid-cols-1 overflow-hidden rounded-2xl border border-[#E8DDD3] bg-white lg:grid-cols-12 dark:border-[#39312C] dark:bg-[#24201D]">
        {/* Left: Threads List */}
        <aside className="border-b border-[#E8DDD3] lg:col-span-4 lg:border-b-0 lg:border-r dark:border-[#39312C]">
          <div className="flex border-b border-[#E8DDD3] p-2 dark:border-[#39312C]">
            <button
              type="button"
              onClick={() => setMailboxTab('inbox')}
              className={`flex-1 rounded-lg py-2 text-xs font-medium ${
                mailboxTab === 'inbox'
                  ? 'bg-[#211816] text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                  : 'text-[#756A64] dark:text-[#B9ACA3]'
              }`}
            >
              Inbox
            </button>
            <button
              type="button"
              onClick={() => setMailboxTab('requests')}
              className={`flex-1 rounded-lg py-2 text-xs font-medium ${
                mailboxTab === 'requests'
                  ? 'bg-[#211816] text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                  : 'text-[#756A64] dark:text-[#B9ACA3]'
              }`}
            >
              Requests ({requestCount})
            </button>
          </div>

          <div className="divide-y divide-[#E8DDD3] dark:divide-[#39312C]">
            {filteredConversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#756A64] dark:text-[#B9ACA3]">
                {mailboxTab === 'requests'
                  ? 'No message requests.'
                  : 'No conversations yet.'}
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const otherId = conv.participantIds.find((id) => id !== currentUser.id);
                const other = profiles.find((p) => p.id === otherId);
                const lastMsg = conv.messages[conv.messages.length - 1];
                const isActive = conv.id === activeConversation?.id;

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setActiveConvId(conv.id)}
                    className={`flex w-full items-start gap-3 p-4 text-left transition-colors ${
                      isActive
                        ? 'bg-[#F7EFE6] dark:bg-[#171412]'
                        : 'hover:bg-[#F7EFE6]/50 dark:hover:bg-[#171412]/50'
                    }`}
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#211816] text-xs font-semibold text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]">
                      {other?.avatarUrl ? (
                        <img
                          src={other.avatarUrl}
                          alt={other.displayName}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        other?.displayName.slice(0, 2).toUpperCase() || 'AR'
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold">
                          {other?.displayName || 'Member'}
                        </span>
                        <span className="shrink-0 text-[11px] text-[#756A64] dark:text-[#B9ACA3]">
                          {new Date(conv.lastMessageAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-[#756A64] dark:text-[#B9ACA3]">
                        {lastMsg?.body || 'New conversation'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: Active Thread */}
        <section className="flex flex-col lg:col-span-8">
          {!activeConversation || !otherParticipant ? (
            <div className="flex flex-1 items-center justify-center p-10 text-sm text-[#756A64] dark:text-[#B9ACA3]">
              Select a conversation or start a new message.
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8DDD3] px-6 py-4 dark:border-[#39312C]">
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectArtist(otherParticipant.id)}
                    className="text-base font-semibold hover:text-[#F04432] dark:hover:text-[#FF624C]"
                  >
                    {otherParticipant.displayName}
                  </button>
                  <div className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                    @{otherParticipant.username}
                    {otherParticipant.location ? ` · ${otherParticipant.location}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {activeConversation.isRequest &&
                    !activeConversation.acceptedByRecipient &&
                    activeConversation.participantIds[1] === currentUser.id && (
                      <button
                        type="button"
                        disabled={updatingStatus}
                        onClick={() => handleAcceptRequest(activeConversation.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#D7F36A] px-3 py-1.5 text-xs font-semibold text-[#211816] disabled:opacity-50"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Accept</span>
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={() => setShowCommissionForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8DDD3] px-3 py-1.5 text-xs font-medium hover:border-[#F04432] dark:border-[#39312C]"
                  >
                    <Briefcase className="h-3.5 w-3.5" />
                    <span>Commission</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onBlockUser(otherParticipant.id)}
                    title="Block user"
                    aria-label="Block user"
                    className="rounded-lg border border-[#E8DDD3] p-2 text-[#756A64] hover:text-[#F04432] dark:border-[#39312C] dark:text-[#B9ACA3]"
                  >
                    <Ban className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={handleReportThread}
                    title="Report conversation"
                    aria-label="Report conversation"
                    className="rounded-lg border border-[#E8DDD3] p-2 text-[#756A64] hover:text-[#F04432] dark:border-[#39312C] dark:text-[#B9ACA3]"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {(statusFeedback || actionError) && (
                <div className="border-b border-[#E8DDD3] bg-[#F7EFE6] px-6 py-2 text-xs text-[#F04432] dark:border-[#39312C] dark:bg-[#171412] dark:text-[#FF624C]">
                  {actionError || statusFeedback}
                </div>
              )}

              {/* Active Commission Status Strip */}
              {threadCommissions.length > 0 && (
                <div className="space-y-2 border-b border-[#E8DDD3] bg-[#F7EFE6]/70 px-6 py-3 dark:border-[#39312C] dark:bg-[#171412]/70">
                  {threadCommissions.map((cr) => (
                    <div
                      key={cr.id}
                      className="flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold">Commission: {cr.projectTitle}</span>
                        <span className="text-[#756A64] dark:text-[#B9ACA3]">
                          {' '}
                          · {cr.budgetRange} · {cr.timeline} · {cr.status}
                        </span>
                      </div>
                      {cr.artistId === currentUser.id && cr.status === 'pending' && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={updatingStatus}
                            onClick={() => handleCommissionStatus(cr.id, 'accepted')}
                            className="rounded bg-[#211816] px-2.5 py-1 text-[11px] font-medium text-[#F7EFE6] disabled:opacity-50 dark:bg-[#F7EFE6] dark:text-[#171412]"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            disabled={updatingStatus}
                            onClick={() => handleCommissionStatus(cr.id, 'declined')}
                            className="rounded border border-[#E8DDD3] px-2.5 py-1 text-[11px] disabled:opacity-50 dark:border-[#39312C]"
                          >
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Inline Commission Inquiry Builder */}
              {showCommissionForm && (
                <form
                  onSubmit={handleCommissionSubmit}
                  className="border-b border-[#E8DDD3] bg-[#F7EFE6] p-5 dark:border-[#39312C] dark:bg-[#171412]"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      required
                      type="text"
                      value={commissionTitle}
                      onChange={(e) => setCommissionTitle(e.target.value)}
                      placeholder="Project title"
                      className="rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                    />
                    <input
                      required
                      type="text"
                      value={commissionBudget}
                      onChange={(e) => setCommissionBudget(e.target.value)}
                      placeholder="Budget range"
                      className="rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                    />
                    <input
                      required
                      type="text"
                      value={commissionTimeline}
                      onChange={(e) => setCommissionTimeline(e.target.value)}
                      placeholder="Timeline"
                      className="rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                    />
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={commissionBrief}
                    onChange={(e) => setCommissionBrief(e.target.value)}
                    placeholder="Describe the project and goals..."
                    className="mt-3 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                  />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={commissionReq}
                      onChange={(e) => setCommissionReq(e.target.value)}
                      placeholder="Dimensions or format (optional)"
                      className="flex-1 rounded-lg border border-[#E8DDD3] bg-white px-3 py-1.5 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                    />
                    <button
                      type="submit"
                      disabled={creatingCommission}
                      className="rounded-lg bg-[#F04432] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      {creatingCommission ? 'Sending...' : 'Send brief'}
                    </button>
                  </div>
                </form>
              )}

              {/* Messages Feed */}
              <div className="flex-1 space-y-4 overflow-y-auto p-6">
                {activeConversation.messages.map((msg) => {
                  const isMine = msg.senderId === currentUser.id;
                  const sharedArt = msg.sharedArtworkId
                    ? artworks.find((a) => a.id === msg.sharedArtworkId)
                    : undefined;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-lg rounded-2xl px-4 py-3 text-sm ${
                          isMine
                            ? 'bg-[#211816] text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                            : 'border border-[#E8DDD3] bg-[#F7EFE6] text-[#211816] dark:border-[#39312C] dark:bg-[#171412] dark:text-[#F7EFE6]'
                        }`}
                      >
                        {msg.messageKind === 'commission_brief' && msg.commissionMeta && (
                          <div className="mb-2 border-b border-current/15 pb-2 text-xs">
                            <div className="font-semibold">
                              Commission · {msg.commissionMeta.projectTitle}
                            </div>
                            <div className="mt-0.5 opacity-80">
                              {msg.commissionMeta.budgetRange} · {msg.commissionMeta.timeline}
                            </div>
                          </div>
                        )}

                        <p className="leading-relaxed">{msg.body}</p>

                        {sharedArt && (
                          <button
                            type="button"
                            onClick={() => onSelectArtwork(sharedArt)}
                            className="mt-3 block w-56 overflow-hidden rounded-lg border border-current/20 text-left"
                          >
                            <ArtworkVisual artwork={sharedArt} />
                            <div className="p-2 text-xs font-medium">
                              {sharedArt.title}
                            </div>
                          </button>
                        )}
                      </div>
                      <span className="mt-1 text-[11px] text-[#756A64] dark:text-[#B9ACA3]">
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Artwork Share Picker */}
              {showShareArtwork && (
                <div className="border-t border-[#E8DDD3] bg-[#F7EFE6] p-3 dark:border-[#39312C] dark:bg-[#171412]">
                  <div className="mb-2 text-xs font-semibold">Share a work</div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {artworks.slice(0, 8).map((art) => (
                      <button
                        key={art.id}
                        type="button"
                        disabled={sending}
                        onClick={() => handleShareArt(art)}
                        className="shrink-0 rounded-lg border border-[#E8DDD3] bg-white px-3 py-1.5 text-xs hover:border-[#F04432] disabled:opacity-50 dark:border-[#39312C] dark:bg-[#24201D]"
                      >
                        {art.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Message Composer */}
              <form
                onSubmit={handleSendText}
                className="flex items-center gap-2 border-t border-[#E8DDD3] p-4 dark:border-[#39312C]"
              >
                <button
                  type="button"
                  onClick={() => setShowShareArtwork((v) => !v)}
                  title="Share work"
                  aria-label="Share work"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E8DDD3] text-[#756A64] hover:text-[#211816] dark:border-[#39312C] dark:text-[#B9ACA3]"
                >
                  <ImageIcon className="h-4 w-4" />
                </button>

                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message..."
                  className="h-10 flex-1 rounded-xl border border-[#E8DDD3] bg-[#F7EFE6] px-4 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#171412]"
                />

                <button
                  type="submit"
                  disabled={!draft.trim() || sending}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#F04432] px-4 text-xs font-semibold text-white disabled:opacity-40 dark:bg-[#FF624C] dark:text-[#171412]"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{sending ? 'Sending...' : 'Send'}</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
