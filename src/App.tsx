import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ArtistProfileView } from './components/ArtistProfileView';
import {
  CommunitySkeleton,
  DiscoverSkeleton,
  ExploreArtistsSkeleton,
  HomeSkeleton,
  OpportunitiesSkeleton,
} from './components/AtelierSkeletons';
import { ArtworkDetailModal } from './components/ArtworkDetailModal';
import { AuthModal } from './components/AuthModal';
import { CommunityView } from './components/CommunityView';
import { DiscoverView } from './components/DiscoverView';
import { ExploreArtistsView } from './components/ExploreArtistsView';
import { HomeView } from './components/HomeView';
import { MessagingView } from './components/MessagingView';
import { type AppView, Navbar } from './components/Navbar';
import { OpportunitiesView } from './components/OpportunitiesView';
import { ProfileSetupModal } from './components/ProfileSetupModal';
import { PublishArtworkModal } from './components/PublishArtworkModal';
import {
  atelierApi,
  IS_WEBSOCKET_AVAILABLE,
  resolveUploadUrls,
  resolveWsUrl,
  setAuthToken,
} from './lib/api';
import { supabase } from './lib/supabase';
import {
  isOAuthCallbackRoute,
  completeOAuthCallback,
} from './lib/googleAuth';

const LivingCanvas3D = lazy(() => import('./components/LivingCanvas3D'));
import type {
  AtelierSnapshot,
  Artwork,
  CommissionRequest,
  CommunityLayout,
  CommunityPostType,
  Conversation,
  DisciplineSlug,
  DiscoverLayout,
  Message,
  ModerationReport,
  OpportunityKind,
  Profile,
  SessionUser,
  UserFeedPreferences,
} from './types/artelia';

const FEED_PREFS_STORAGE_KEY = 'artelia_feed_prefs';

function loadStoredFeedPreferences(): UserFeedPreferences {
  try {
    const raw = window.localStorage.getItem(FEED_PREFS_STORAGE_KEY);
    if (!raw) return { discoverLayout: 'masonry', communityLayout: 'list' };
    const parsed = JSON.parse(raw) as Partial<UserFeedPreferences>;
    const discoverLayout: DiscoverLayout =
      parsed.discoverLayout === 'grid' || parsed.discoverLayout === 'list'
        ? parsed.discoverLayout
        : 'masonry';
    const communityLayout: CommunityLayout =
      parsed.communityLayout === 'grid' ? 'grid' : 'list';
    return { discoverLayout, communityLayout };
  } catch {
    return { discoverLayout: 'masonry', communityLayout: 'list' };
  }
}

function saveStoredFeedPreferences(prefs: UserFeedPreferences) {
  try {
    window.localStorage.setItem(FEED_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const [isDark, setIsDark] = useState(false);
  const [activeView, setActiveView] = useState<AppView>('home');
  const [selectedDiscipline, setSelectedDiscipline] =
    useState<DisciplineSlug>('all');
  const [selectedArtistId, setSelectedArtistId] = useState<string | null>(null);
  const [selectedArtwork, setSelectedArtwork] = useState<Artwork | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    null,
  );

  const [snapshot, setSnapshot] = useState<AtelierSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [session, setSession] = useState<SessionUser | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [editingArtwork, setEditingArtwork] = useState<Artwork | null>(null);
  const [profileSetupModal, setProfileSetupModal] = useState<{
    open: boolean;
    mode: 'onboarding' | 'edit';
    initialStep: number;
  }>({ open: false, mode: 'edit', initialStep: 0 });
  const [toast, setToast] = useState('');
  const [ambientWebglActive, setAmbientWebglActive] = useState(true);
  const [feedPrefs, setFeedPrefs] = useState<UserFeedPreferences>(() =>
    loadStoredFeedPreferences(),
  );

  const wsRef = useRef<WebSocket | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setToast('');
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Sync theme class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const refreshSnapshot = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError('');
    try {
      const data = await atelierApi.fetchSnapshot();
      setSnapshot(data);
    } catch (err) {
      if (!silent) {
        setLoadError(
          err instanceof Error ? err.message : 'Unable to reach ARTÉLIA.',
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      // A Google sign-in redirect lands back here at /auth/callback after the
      // user completes (or cancels) the Supabase OAuth flow. Hydrate the
      // verified Supabase session into the app's own session here.
      if (isOAuthCallbackRoute()) {
        const outcome = await completeOAuthCallback(
          supabase,
          atelierApi.establishOAuthSession,
        );
        if (outcome.status === 'authenticated') {
          await handleAuthenticated(
            {
              profile: outcome.profile,
              token: outcome.token,
            },
            outcome.isNewRegistration,
          );
          // handleAuthenticated already refreshed the snapshot and notified.
          active = false;
        } else {
          // Cancelled / not configured / timed out / error: surface feedback
          // and redirect off the callback path so a refresh does not retry it.
          const msg = outcome.message || 'Google sign-in failed.';
          if (outcome.status === 'cancelled') {
            notify(msg);
          } else if (outcome.status === 'not-configured') {
            notify(msg);
          } else if (outcome.status === 'error') {
            notify(msg);
          } else {
            notify(msg);
          }
          active = false;
        }
        return;
      }

      try {
        const { session: restored } = await atelierApi.getSessionMe();
        if (active && restored) {
          setAuthToken(restored.token);
          setSession(restored);
        }
      } catch {
        // Ignore unauthenticated startup
      }
      if (active) {
        await refreshSnapshot(false);
      }
    };
    bootstrap();
    return () => {
      active = false;
    };
  }, [refreshSnapshot, notify]);

  // Sync per-account feed layout preferences when signed in
  useEffect(() => {
    if (!session || !snapshot?.feedPreferences) return;
    setFeedPrefs(snapshot.feedPreferences);
    saveStoredFeedPreferences(snapshot.feedPreferences);
  }, [
    session,
    snapshot?.feedPreferences?.discoverLayout,
    snapshot?.feedPreferences?.communityLayout,
  ]);

  // Real-time updates: WebSocket in the standalone Node server, polling on
  // Vercel (serverless functions cannot accept WebSocket upgrades).
  useEffect(() => {
    if (!session?.token) {
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }

    if (!IS_WEBSOCKET_AVAILABLE) {
      let cancelled = false;
      let pollTimer = 0;
      const tick = async () => {
        if (cancelled) return;
        await refreshSnapshot(true);
        if (!cancelled) {
          pollTimer = window.setTimeout(tick, 6000);
        }
      };
      void tick();
      return () => {
        cancelled = true;
        window.clearTimeout(pollTimer);
      };
    }

    let closedByUser = false;
    let reconnectTimer = 0;

    const connect = () => {
      const ws = new WebSocket(
        resolveWsUrl(`/ws?token=${encodeURIComponent(session.token)}`),
      );
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const parsed = resolveUploadUrls(
            JSON.parse(String(event.data)) as {
              type: string;
              payload: unknown;
            },
          );

          if (parsed.type === 'message:created') {
            const { conversationId, message } = parsed.payload as {
              conversationId: string;
              message: Message;
            };
            setSnapshot((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                conversations: prev.conversations.map((c) => {
                  if (c.id !== conversationId) return c;
                  if (c.messages.some((m) => m.id === message.id)) return c;
                  return {
                    ...c,
                    lastMessageAt: message.createdAt,
                    messages: [...c.messages, message],
                  };
                }),
              };
            });
          } else if (parsed.type === 'conversation:updated') {
            const conv = parsed.payload as Conversation;
            setSnapshot((prev) => {
              if (!prev) return prev;
              const exists = prev.conversations.some((c) => c.id === conv.id);
              return {
                ...prev,
                conversations: exists
                  ? prev.conversations.map((c) => (c.id === conv.id ? conv : c))
                  : [conv, ...prev.conversations],
              };
            });
          } else if (parsed.type === 'commission:created') {
            const { commission, conversation, message } = parsed.payload as {
              commission: CommissionRequest;
              conversation: Conversation;
              message: Message;
            };
            setSnapshot((prev) => {
              if (!prev) return prev;
              const convExists = prev.conversations.some(
                (c) => c.id === conversation.id,
              );
              const nextConvs = convExists
                ? prev.conversations.map((c) => {
                    if (c.id !== conversation.id) return c;
                    if (c.messages.some((m) => m.id === message.id)) return c;
                    return {
                      ...c,
                      lastMessageAt: message.createdAt,
                      messages: [...c.messages, message],
                    };
                  })
                : [conversation, ...prev.conversations];

              const commExists = prev.commissionRequests.some(
                (cr) => cr.id === commission.id,
              );
              return {
                ...prev,
                conversations: nextConvs,
                commissionRequests: commExists
                  ? prev.commissionRequests
                  : [commission, ...prev.commissionRequests],
              };
            });
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (!closedByUser) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();

    return () => {
      closedByUser = true;
      window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [session?.token, refreshSnapshot]);

  const handleAuthenticated = async (
    nextSession: SessionUser,
    isNewRegistration = false,
  ) => {
    setAuthToken(nextSession.token);
    setSession(nextSession);
    await refreshSnapshot(true);
    if (nextSession.profile.onboardingCompleted === false) {
      notify(
        `Welcome to ARTÉLIA, ${nextSession.profile.displayName}.`,
      );
      setSelectedArtistId(nextSession.profile.id);
      setProfileSetupModal({ open: true, mode: 'onboarding', initialStep: 0 });
    } else {
      notify(`Signed in as ${nextSession.profile.displayName}`);
    }
  };

  const handleSignOut = async () => {
    try {
      await atelierApi.logout();
    } catch {
      // Clear local session regardless
    }
    // Also revoke the browser-side Supabase session created by Google
    // sign-in so a signed-out user is not silently signed back in.
    if (supabase) {
      supabase.auth.signOut().catch(() => {});
    }
    setAuthToken(null);
    setSession(null);
    setProfileSetupModal((prev) => ({ ...prev, open: false }));
    await refreshSnapshot(true);
    notify('Signed out');
  };

  // Marks onboarding complete on the server and refreshes the local
  // session so the profile reflects the new database status.
  const handleCompleteOnboarding = async () => {
    if (!session) return;
    try {
      const { profile } = await atelierApi.completeOnboarding();
      setSession((prev) =>
        prev ? { ...prev, profile } : prev,
      );
    } catch (err) {
      throw err instanceof Error ? err : new Error('Unable to complete onboarding.');
    }
  };

  const requireAuthAction = (): boolean => {
    if (!session) {
      setShowAuthModal(true);
      return false;
    }
    // Users whose database onboarding status is incomplete are directed
    // back to onboarding when they attempt a protected action.
    if (session.profile.onboardingCompleted === false) {
      setProfileSetupModal({ open: true, mode: 'onboarding', initialStep: 0 });
      return false;
    }
    return true;
  };

  const handleNavigate = (view: AppView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExploreDiscipline = (slug: DisciplineSlug) => {
    setSelectedDiscipline(slug);
    handleNavigate('discover');
  };

  const handleSelectArtist = (profileId: string) => {
    setSelectedArtistId(profileId);
    handleNavigate('profile');
  };

  const handleToggleLike = async (artworkId: string) => {
    if (!requireAuthAction()) return;
    try {
      const { liked, likeCount } = await atelierApi.toggleLike(artworkId);
      setSnapshot((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          artworks: prev.artworks.map((a) =>
            a.id === artworkId ? { ...a, likeCount } : a,
          ),
          likedArtworkIds: liked
            ? [...prev.likedArtworkIds, artworkId]
            : prev.likedArtworkIds.filter((id) => id !== artworkId),
        };
      });
      setSelectedArtwork((prev) =>
        prev && prev.id === artworkId ? { ...prev, likeCount } : prev,
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update appreciation.');
    }
  };

  const handleAddComment = async (
    artworkId: string,
    body: string,
    isCritique: boolean,
  ): Promise<boolean> => {
    if (!requireAuthAction()) return false;
    const { comment } = await atelierApi.addComment(artworkId, body, isCritique);
    setSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        comments: [comment, ...prev.comments],
        artworks: prev.artworks.map((a) =>
          a.id === artworkId ? { ...a, commentCount: a.commentCount + 1 } : a,
        ),
      };
    });
    return true;
  };

  const handleToggleFollow = async (profileId: string) => {
    if (!requireAuthAction()) return;
    try {
      const { following, followerCount, followingCount } =
        await atelierApi.toggleFollow(profileId);
      const viewerId = session?.profile.id;
      if (viewerId && typeof followingCount === 'number') {
        setSession((prev) =>
          prev
            ? { ...prev, profile: { ...prev.profile, followingCount } }
            : prev,
        );
      }
      setSnapshot((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          profiles: prev.profiles.map((p) => {
            if (p.id === profileId) return { ...p, followerCount };
            if (viewerId && p.id === viewerId && typeof followingCount === 'number') {
              return { ...p, followingCount };
            }
            return p;
          }),
          followingIds: following
            ? [...prev.followingIds, profileId]
            : prev.followingIds.filter((id) => id !== profileId),
        };
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update follow status.');
    }
  };

  const handleToggleBlock = async (profileId: string) => {
    if (!requireAuthAction()) return;
    try {
      const { blocked } = await atelierApi.toggleBlock(profileId);
      await refreshSnapshot(true);
      notify(blocked ? 'Account blocked and hidden.' : 'Account unblocked.');
      if (blocked && activeView === 'profile') {
        handleNavigate('explore');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update block status.');
    }
  };

  const handleOpenMessageWith = async (recipientId: string) => {
    if (!requireAuthAction()) return;
    try {
      const { conversation } = await atelierApi.openConversation(recipientId);
      setSnapshot((prev) => {
        if (!prev) return prev;
        const exists = prev.conversations.some((c) => c.id === conversation.id);
        return exists
          ? prev
          : { ...prev, conversations: [conversation, ...prev.conversations] };
      });
      setActiveConversationId(conversation.id);
      handleNavigate('messages');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cannot open conversation.');
    }
  };

  const handleShareToMessage = async (artwork: Artwork) => {
    if (!requireAuthAction()) return;
    setSelectedArtwork(null);
    await handleOpenMessageWith(artwork.artistId);
  };

  const handleUpdateMyProfile = async (patch: Partial<Profile>) => {
    if (!requireAuthAction()) return;
    const { profile } = await atelierApi.updateMyProfile(patch);
    setSession((prev) => (prev ? { ...prev, profile } : prev));
    await refreshSnapshot(true);
    notify('Profile updated.');
  };

  const handleDeleteArtwork = async (artworkId: string) => {
    if (!requireAuthAction()) return;
    await atelierApi.deleteArtwork(artworkId);
    setSelectedArtwork((prev) => (prev?.id === artworkId ? null : prev));
    await refreshSnapshot(true);
    notify('Artwork deleted.');
  };

  const handleCreateCollection = async (
    title: string,
    description: string,
    initialArtworkId?: string,
  ) => {
    if (!requireAuthAction()) return;
    const { collection } = await atelierApi.createCollection(
      title,
      description,
      initialArtworkId,
    );
    setSnapshot((prev) =>
      prev ? { ...prev, collections: [collection, ...prev.collections] } : prev,
    );
    notify(`Collection "${collection.title}" created.`);
  };

  const handleToggleSaveToCollection = async (
    collectionId: string,
    artworkId: string,
  ) => {
    if (!requireAuthAction()) return;
    const { collection } = await atelierApi.toggleCollectionItem(
      collectionId,
      artworkId,
    );
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            collections: prev.collections.map((c) =>
              c.id === collection.id ? collection : c,
            ),
          }
        : prev,
    );
  };

  const handleSubmitCommission = async (payload: {
    artistId: string;
    projectTitle: string;
    projectBrief: string;
    budgetRange: string;
    timeline: string;
    requirements: string;
  }) => {
    if (!requireAuthAction()) return;
    const res = await atelierApi.createCommission(payload);
    await refreshSnapshot(true);
    setActiveConversationId(res.conversation.id);
    notify('Commission brief sent.');
  };

  const handleCreateOpportunity = async (payload: {
    kind: OpportunityKind;
    title: string;
    organization: string;
    description: string;
    requiredSkills: string[];
    budgetLabel: string;
    locationLabel: string;
    isRemote: boolean;
    deadline: string;
  }) => {
    if (!requireAuthAction()) return;
    const { opportunity } = await atelierApi.createOpportunity(payload);
    setSnapshot((prev) =>
      prev
        ? { ...prev, opportunities: [opportunity, ...prev.opportunities] }
        : prev,
    );
    notify('Opportunity published.');
  };

  const handleApplyOpportunity = async (
    opportunityId: string,
    portfolioUrl: string,
    proposal: string,
  ) => {
    if (!requireAuthAction()) return;
    const { application } = await atelierApi.applyToOpportunity(
      opportunityId,
      portfolioUrl,
      proposal,
    );
    setSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        applications: [application, ...prev.applications],
        opportunities: prev.opportunities.map((o) =>
          o.id === opportunityId
            ? { ...o, applicantCount: o.applicantCount + 1 }
            : o,
        ),
      };
    });
    notify('Proposal submitted.');
  };

  const handleReportContent = async (
    targetType: ModerationReport['targetType'],
    targetId: string,
    reason: string,
  ) => {
    if (!requireAuthAction()) return;
    try {
      await atelierApi.reportContent(targetType, targetId, reason);
      notify('Report submitted for review.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to send report.');
    }
  };

  const handleChangeFeedLayout = async (patch: Partial<UserFeedPreferences>) => {
    const previousPrefs = feedPrefs;
    const nextPrefs: UserFeedPreferences = { ...feedPrefs, ...patch };
    setFeedPrefs(nextPrefs);
    saveStoredFeedPreferences(nextPrefs);
    if (!session) return;

    setSnapshot((prev) =>
      prev ? { ...prev, feedPreferences: nextPrefs } : prev,
    );
    try {
      const { feedPreferences } = await atelierApi.updateFeedPreferences(patch);
      setFeedPrefs(feedPreferences);
      saveStoredFeedPreferences(feedPreferences);
      setSnapshot((prev) =>
        prev ? { ...prev, feedPreferences } : prev,
      );
    } catch (err) {
      setFeedPrefs(previousPrefs);
      saveStoredFeedPreferences(previousPrefs);
      setSnapshot((prev) =>
        prev ? { ...prev, feedPreferences: previousPrefs } : prev,
      );
      notify(
        err instanceof Error ? err.message : 'Unable to save layout preference.',
      );
    }
  };

  const handleCreateCommunityPost = async (payload: {
    postType: CommunityPostType;
    title: string;
    body: string;
    imageUrl?: string;
    disciplineSlug: string;
    topic: string;
  }) => {
    if (!requireAuthAction()) return;
    const { post } = await atelierApi.createCommunityPost(payload);
    setSnapshot((prev) =>
      prev
        ? { ...prev, communityPosts: [post, ...prev.communityPosts] }
        : prev,
    );
    notify('Post published to The Creative Exchange.');
  };

  const handleUpdateCommunityPost = async (
    postId: string,
    payload: Partial<{
      postType: CommunityPostType;
      title: string;
      body: string;
      imageUrl: string;
      disciplineSlug: string;
      topic: string;
      isResolved: boolean;
    }>,
  ) => {
    if (!requireAuthAction()) return;
    const { post } = await atelierApi.updateCommunityPost(postId, payload);
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            communityPosts: prev.communityPosts.map((p) =>
              p.id === post.id ? post : p,
            ),
          }
        : prev,
    );
    if (payload.isResolved !== undefined) {
      notify(post.isResolved ? 'Marked as resolved.' : 'Question reopened.');
    } else {
      notify('Post updated.');
    }
  };

  const handleDeleteCommunityPost = async (postId: string) => {
    if (!requireAuthAction()) return;
    await atelierApi.deleteCommunityPost(postId);
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            communityPosts: prev.communityPosts.filter((p) => p.id !== postId),
            communityComments: prev.communityComments.filter(
              (c) => c.postId !== postId,
            ),
            reactedPostIds: prev.reactedPostIds.filter((id) => id !== postId),
          }
        : prev,
    );
    notify('Post deleted.');
  };

  const handleToggleCommunityReaction = async (postId: string) => {
    if (!requireAuthAction()) return;
    try {
      const { reacted, reactionCount } =
        await atelierApi.toggleCommunityReaction(postId);
      setSnapshot((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          communityPosts: prev.communityPosts.map((p) =>
            p.id === postId
              ? { ...p, reactionCount, viewerReacted: reacted }
              : p,
          ),
          reactedPostIds: reacted
            ? Array.from(new Set([...prev.reactedPostIds, postId]))
            : prev.reactedPostIds.filter((id) => id !== postId),
        };
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update reaction.');
    }
  };

  const handleAddCommunityComment = async (
    postId: string,
    body: string,
    parentCommentId?: string | null,
  ) => {
    if (!requireAuthAction()) return;
    try {
      const { comment, commentCount } = await atelierApi.addCommunityComment(
        postId,
        { body, parentCommentId },
      );
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              communityComments: [...prev.communityComments, comment],
              communityPosts: prev.communityPosts.map((p) =>
                p.id === postId ? { ...p, commentCount } : p,
              ),
            }
          : prev,
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to post reply.');
    }
  };

  const handleDeleteCommunityComment = async (commentId: string) => {
    if (!requireAuthAction()) return;
    try {
      const { deletedIds, postId, commentCount } =
        await atelierApi.deleteCommunityComment(commentId);
      const removed = new Set(deletedIds);
      setSnapshot((prev) =>
        prev
          ? {
              ...prev,
              communityComments: prev.communityComments.filter(
                (c) => !removed.has(c.id),
              ),
              communityPosts: prev.communityPosts.map((p) =>
                p.id === postId ? { ...p, commentCount } : p,
              ),
            }
          : prev,
      );
      notify('Reply deleted.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to delete reply.');
    }
  };

  const handleCreateCollaboration = async (payload: {
    title: string;
    description: string;
    requiredDisciplines: string[];
    requiredSkills: string[];
    location: string;
    isRemote: boolean;
    deadline?: string;
  }) => {
    if (!requireAuthAction()) return;
    const { collaboration } =
      await atelierApi.createCollaborationRequest(payload);
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            collaborationRequests: [
              collaboration,
              ...prev.collaborationRequests,
            ],
          }
        : prev,
    );
    notify('Collaboration request posted.');
  };

  const handleUpdateCollaboration = async (
    collaborationId: string,
    payload: Partial<{
      title: string;
      description: string;
      requiredDisciplines: string[];
      requiredSkills: string[];
      location: string;
      isRemote: boolean;
      deadline: string;
      status: 'open' | 'closed';
    }>,
  ) => {
    if (!requireAuthAction()) return;
    const { collaboration } = await atelierApi.updateCollaborationRequest(
      collaborationId,
      payload,
    );
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            collaborationRequests: prev.collaborationRequests.map((c) =>
              c.id === collaboration.id ? collaboration : c,
            ),
          }
        : prev,
    );
    notify('Collaboration request updated.');
  };

  const handleDeleteCollaboration = async (collaborationId: string) => {
    if (!requireAuthAction()) return;
    await atelierApi.deleteCollaborationRequest(collaborationId);
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            collaborationRequests: prev.collaborationRequests.filter(
              (c) => c.id !== collaborationId,
            ),
          }
        : prev,
    );
    notify('Collaboration request deleted.');
  };

  const currentUser = session?.profile || null;
  const unreadRequestCount =
    snapshot && currentUser
      ? snapshot.conversations.filter(
          (c) =>
            c.isRequest &&
            !c.acceptedByRecipient &&
            c.participantIds[1] === currentUser.id,
        ).length
      : 0;

  const activeProfile =
    snapshot?.profiles.find((p) => p.id === selectedArtistId) ||
    currentUser ||
    snapshot?.profiles[0] ||
    null;

  const handleWebGLStatusChange = useCallback(
    (status: { active: boolean; reducedMotion: boolean }) => {
      setAmbientWebglActive(status.active);
    },
    [],
  );

  return (
    <div className="relative min-h-screen bg-[#F7EFE6] text-[#211816] transition-colors duration-200 dark:bg-[#171412] dark:text-[#F7EFE6]">
      <Suspense fallback={null}>
        <LivingCanvas3D
          isDark={isDark}
          activeView={activeView}
          onWebGLStatusChange={handleWebGLStatusChange}
        />
      </Suspense>

      <Navbar
        activeView={activeView}
        onNavigate={handleNavigate}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        currentUser={currentUser}
        unreadMessageCount={unreadRequestCount}
        onOpenAuth={() => setShowAuthModal(true)}
        onOpenPublish={() => {
          if (requireAuthAction()) {
            setEditingArtwork(null);
            setShowPublishModal(true);
          }
        }}
        onOpenMyProfile={() => {
          if (currentUser) {
            setSelectedArtistId(currentUser.id);
            handleNavigate('profile');
          }
        }}
      />

      {loading && !snapshot ? (
        <main className="relative z-10">
          {activeView === 'discover' ? (
            <DiscoverSkeleton />
          ) : activeView === 'explore' ? (
            <ExploreArtistsSkeleton />
          ) : activeView === 'opportunities' ? (
            <OpportunitiesSkeleton />
          ) : activeView === 'community' ? (
            <CommunitySkeleton />
          ) : (
            <HomeSkeleton />
          )}
        </main>
      ) : loadError && !snapshot ? (
        <main className="relative z-10 mx-auto max-w-2xl px-4 py-24 text-center">
          <h1 className="font-editorial text-4xl">Unable to load ARTÉLIA</h1>
          <p className="mt-3 text-sm text-[#756A64] dark:text-[#B9ACA3]">
            {loadError || 'Connection interrupted.'}
          </p>
          <button
            type="button"
            onClick={() => refreshSnapshot(false)}
            className="mt-6 rounded-xl bg-[#F04432] px-6 py-3 text-sm font-medium text-white dark:bg-[#FF624C] dark:text-[#171412]"
          >
            Try Again
          </button>
        </main>
      ) : !snapshot ? null : (
        <main className="relative z-10">
          {activeView === 'home' && (
            <HomeView
              isDark={isDark}
              isLoading={loading}
              showStaticCanvasFallback={!ambientWebglActive}
              artworks={snapshot.artworks}
              profiles={snapshot.profiles}
              disciplines={snapshot.disciplines}
              opportunities={snapshot.opportunities}
              communityPosts={snapshot.communityPosts}
              collaborationRequests={snapshot.collaborationRequests}
              likedArtworkIds={snapshot.likedArtworkIds}
              onNavigate={handleNavigate}
              onExploreDiscipline={handleExploreDiscipline}
              onSelectArtwork={setSelectedArtwork}
              onSelectArtist={handleSelectArtist}
              onToggleLike={handleToggleLike}
              onOpenPublish={() => {
                if (requireAuthAction()) {
                  setEditingArtwork(null);
                  setShowPublishModal(true);
                }
              }}
              onToggleTheme={() => setIsDark((d) => !d)}
            />
          )}

          {activeView === 'discover' && (
            <DiscoverView
              isLoading={loading}
              artworks={snapshot.artworks}
              profiles={snapshot.profiles}
              disciplines={snapshot.disciplines}
              likedArtworkIds={snapshot.likedArtworkIds}
              selectedDiscipline={selectedDiscipline}
              layout={feedPrefs.discoverLayout}
              onChangeLayout={(next) =>
                handleChangeFeedLayout({ discoverLayout: next })
              }
              onChangeDiscipline={setSelectedDiscipline}
              onSelectArtwork={setSelectedArtwork}
              onSelectArtist={handleSelectArtist}
              onToggleLike={handleToggleLike}
              onOpenPublish={() => {
                if (requireAuthAction()) {
                  setEditingArtwork(null);
                  setShowPublishModal(true);
                }
              }}
            />
          )}

          {activeView === 'explore' && (
            <ExploreArtistsView
              isLoading={loading}
              profiles={snapshot.profiles}
              disciplines={snapshot.disciplines}
              followingIds={snapshot.followingIds}
              currentUserId={currentUser?.id || null}
              onSelectArtist={handleSelectArtist}
              onToggleFollow={handleToggleFollow}
              onStartMessage={handleOpenMessageWith}
            />
          )}

          {activeView === 'profile' &&
            (activeProfile ? (
              <ArtistProfileView
                profile={activeProfile}
                artworks={snapshot.artworks}
                disciplines={snapshot.disciplines}
                isOwnProfile={currentUser?.id === activeProfile.id}
                isFollowing={snapshot.followingIds.includes(activeProfile.id)}
                isBlocked={snapshot.blockedIds.includes(activeProfile.id)}
                onBack={() => handleNavigate('explore')}
                onSelectArtwork={setSelectedArtwork}
                onToggleFollow={handleToggleFollow}
                onToggleBlock={handleToggleBlock}
                onReportProfile={(pid, reason) =>
                  handleReportContent('profile', pid, reason)
                }
                onOpenMessage={handleOpenMessageWith}
                onSubmitCommission={handleSubmitCommission}
                onOpenProfileSetup={(initialStep = 0) => {
                  if (requireAuthAction()) {
                    setProfileSetupModal({
                      open: true,
                      mode: 'edit',
                      initialStep,
                    });
                  }
                }}
                onOpenPublish={() => {
                  if (requireAuthAction()) {
                    setEditingArtwork(null);
                    setShowPublishModal(true);
                  }
                }}
                onEditArtwork={(art) => {
                  if (requireAuthAction()) {
                    setEditingArtwork(art);
                    setShowPublishModal(true);
                  }
                }}
              />
            ) : (
              <div className="mx-auto max-w-2xl px-4 py-24 text-center">
                <h1 className="font-editorial text-4xl">Profile not found</h1>
                <p className="mt-2 text-sm text-[#756A64] dark:text-[#B9ACA3]">
                  The requested creator profile is unavailable.
                </p>
                <button
                  type="button"
                  onClick={() => handleNavigate('explore')}
                  className="mt-6 rounded-xl bg-[#F04432] px-5 py-2.5 text-xs font-medium text-white dark:bg-[#FF624C] dark:text-[#171412]"
                >
                  Browse creators
                </button>
              </div>
            ))}

          {activeView === 'opportunities' && (
            <OpportunitiesView
              opportunities={snapshot.opportunities}
              applications={snapshot.applications}
              profiles={snapshot.profiles}
              currentUser={currentUser}
              onCreateOpportunity={handleCreateOpportunity}
              onApply={handleApplyOpportunity}
              onContactPoster={handleOpenMessageWith}
              onOpenAuth={() => setShowAuthModal(true)}
            />
          )}

          {activeView === 'community' && (
            <CommunityView
              posts={snapshot.communityPosts}
              comments={snapshot.communityComments}
              collaborations={snapshot.collaborationRequests}
              profiles={snapshot.profiles}
              catalog={snapshot.catalog}
              currentUser={currentUser}
              layout={feedPrefs.communityLayout}
              onChangeLayout={(next) =>
                handleChangeFeedLayout({ communityLayout: next })
              }
              onSelectArtist={handleSelectArtist}
              onOpenMessage={handleOpenMessageWith}
              onOpenAuth={() => setShowAuthModal(true)}
              onCreatePost={handleCreateCommunityPost}
              onUpdatePost={handleUpdateCommunityPost}
              onDeletePost={handleDeleteCommunityPost}
              onToggleReaction={handleToggleCommunityReaction}
              onAddComment={handleAddCommunityComment}
              onDeleteComment={handleDeleteCommunityComment}
              onCreateCollaboration={handleCreateCollaboration}
              onUpdateCollaboration={handleUpdateCollaboration}
              onDeleteCollaboration={handleDeleteCollaboration}
              onReportContent={handleReportContent}
              onBlockUser={handleToggleBlock}
            />
          )}

          {activeView === 'messages' && (
            <MessagingView
              currentUser={currentUser}
              profiles={snapshot.profiles}
              artworks={snapshot.artworks}
              conversations={snapshot.conversations}
              commissionRequests={snapshot.commissionRequests}
              initialConversationId={activeConversationId}
              onOpenAuth={() => setShowAuthModal(true)}
              onStartConversation={async (recipientId) => {
                const { conversation } = await atelierApi.openConversation(recipientId);
                await refreshSnapshot(true);
                return conversation;
              }}
              onAcceptConversation={async (convId) => {
                await atelierApi.acceptConversation(convId);
                await refreshSnapshot(true);
                notify('Message request accepted.');
              }}
              onSendMessage={async (convId, payload) => {
                await atelierApi.sendMessage(convId, payload);
                await refreshSnapshot(true);
              }}
              onCreateCommission={handleSubmitCommission}
              onUpdateCommissionStatus={async (commId, status) => {
                await atelierApi.updateCommissionStatus(commId, status);
                await refreshSnapshot(true);
                notify(`Commission ${status}.`);
              }}
              onBlockUser={handleToggleBlock}
              onReportMessage={(convId, reason) =>
                handleReportContent('message', convId, reason)
              }
              onSelectArtwork={setSelectedArtwork}
              onSelectArtist={handleSelectArtist}
            />
          )}
        </main>
      )}

      {/* Artwork Detail Lightbox */}
      {snapshot && (
        <ArtworkDetailModal
          artwork={selectedArtwork}
          artist={
            selectedArtwork
              ? snapshot.profiles.find((p) => p.id === selectedArtwork.artistId)
              : undefined
          }
          profiles={snapshot.profiles}
          comments={snapshot.comments}
          collections={snapshot.collections}
          isLiked={
            selectedArtwork
              ? snapshot.likedArtworkIds.includes(selectedArtwork.id)
              : false
          }
          currentUser={currentUser}
          onClose={() => setSelectedArtwork(null)}
          onToggleLike={handleToggleLike}
          onAddComment={handleAddComment}
          onSelectArtist={handleSelectArtist}
          onToggleSaveToCollection={handleToggleSaveToCollection}
          onCreateCollection={handleCreateCollection}
          onShareToMessage={handleShareToMessage}
          onReportArtwork={(aid, reason) =>
            handleReportContent('artwork', aid, reason)
          }
          onEditArtwork={(art) => {
            if (requireAuthAction()) {
              setEditingArtwork(art);
              setShowPublishModal(true);
            }
          }}
          onDeleteArtwork={handleDeleteArtwork}
        />
      )}

      {/* Publish / Edit Artwork Modal */}
      {snapshot && (
        <PublishArtworkModal
          isOpen={showPublishModal}
          editingArtwork={editingArtwork}
          catalog={snapshot.catalog}
          onClose={() => {
            setShowPublishModal(false);
            setEditingArtwork(null);
          }}
          onSaved={async (savedArt, isEdit) => {
            await refreshSnapshot(true);
            notify(isEdit ? 'Work updated.' : 'Work published.');
            if (isEdit && selectedArtwork?.id === savedArt.id) {
              setSelectedArtwork(savedArt);
            }
            if (!isEdit && savedArt.visibility === 'public') {
              handleNavigate('discover');
            }
          }}
        />
      )}

      {/* Multi-step Profile Setup / Edit Modal */}
      {snapshot && currentUser && (
        <ProfileSetupModal
          isOpen={profileSetupModal.open}
          mode={profileSetupModal.mode}
          initialStep={profileSetupModal.initialStep}
          profile={currentUser}
          catalog={snapshot.catalog}
          onClose={() =>
            setProfileSetupModal((prev) => ({ ...prev, open: false }))
          }
          onSaveProfile={handleUpdateMyProfile}
          onComplete={handleCompleteOnboarding}
        />
      )}

      {/* Auth / Atelier Resident Modal */}
      {snapshot && (
        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          onAuthenticated={handleAuthenticated}
        />
      )}

      {/* Subtle Toast Banner */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 right-4 z-50 rounded-xl border border-[#E8DDD3] bg-[#211816] px-4 py-2.5 text-xs font-medium text-[#F7EFE6] shadow-lg md:bottom-6 dark:border-[#39312C] dark:bg-[#F7EFE6] dark:text-[#171412]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
