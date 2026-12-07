import {
  Ban,
  CheckCircle2,
  Clock,
  Edit3,
  Flag,
  Globe,
  Heart,
  ImagePlus,
  MapPin,
  MessageCircle,
  MessageSquare,
  Plus,
  Reply,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useState } from 'react';
import { atelierApi, sanitizeClientUrl } from '../lib/api';
import { getCommunityPostReadTime } from '../lib/readTime';
import { CreatableMultiSelect } from './CreatableMultiSelect';
import { FeedLayoutSwitcher } from './FeedLayoutSwitcher';
import type {
  AtelierCatalog,
  CollaborationRequest,
  CommunityComment,
  CommunityLayout,
  CommunityPost,
  CommunityPostType,
  ModerationReport,
  Profile,
} from '../types/artelia';

interface CommunityViewProps {
  posts: CommunityPost[];
  comments: CommunityComment[];
  collaborations: CollaborationRequest[];
  profiles: Profile[];
  catalog: AtelierCatalog;
  currentUser: Profile | null;
  layout: CommunityLayout;
  onChangeLayout: (next: CommunityLayout) => void;
  onSelectArtist: (profileId: string) => void;
  onOpenMessage: (profileId: string) => void;
  onOpenAuth: () => void;
  onCreatePost: (payload: {
    postType: CommunityPostType;
    title: string;
    body: string;
    imageUrl?: string;
    disciplineSlug: string;
    topic: string;
  }) => Promise<void>;
  onUpdatePost: (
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
  ) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onToggleReaction: (postId: string) => Promise<void>;
  onAddComment: (
    postId: string,
    body: string,
    parentCommentId?: string | null,
  ) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
  onCreateCollaboration: (payload: {
    title: string;
    description: string;
    requiredDisciplines: string[];
    requiredSkills: string[];
    location: string;
    isRemote: boolean;
    deadline?: string;
  }) => Promise<void>;
  onUpdateCollaboration: (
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
  ) => Promise<void>;
  onDeleteCollaboration: (collaborationId: string) => Promise<void>;
  onReportContent: (
    targetType: ModerationReport['targetType'],
    targetId: string,
    reason: string,
  ) => Promise<void>;
  onBlockUser: (profileId: string) => Promise<void>;
}

type CommunitySection =
  | 'all'
  | 'discussion'
  | 'question'
  | 'collaborations'
  | 'experience'
  | 'mine';

type SortOrder = 'newest' | 'discussed' | 'appreciated';

const COMMUNITY_LAYOUT_OPTIONS: Array<{
  value: CommunityLayout;
  label: string;
  icon: 'list' | 'grid';
}> = [
  { value: 'list', label: 'List', icon: 'list' },
  { value: 'grid', label: 'Grid', icon: 'grid' },
];

const POST_TYPE_LABELS: Record<CommunityPostType, string> = {
  discussion: 'Discussion',
  question: 'Question & Feedback',
  experience: 'Experience & Insight',
};

const SUGGESTED_TOPICS = [
  'Studio Practice',
  'Critique & Technique',
  'Pricing & Commissions',
  'Creative Process',
  'Industry & Showcasing',
  'Materials & Tools',
];

const ALLOWED_IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export function CommunityView({
  posts,
  comments,
  collaborations,
  profiles,
  catalog,
  currentUser,
  layout,
  onChangeLayout,
  onSelectArtist,
  onOpenMessage,
  onOpenAuth,
  onCreatePost,
  onUpdatePost,
  onDeletePost,
  onToggleReaction,
  onAddComment,
  onDeleteComment,
  onCreateCollaboration,
  onUpdateCollaboration,
  onDeleteCollaboration,
  onReportContent,
  onBlockUser,
}: CommunityViewProps) {
  const prefersReducedMotion = useReducedMotion();

  const [section, setSection] = useState<CommunitySection>('all');
  const [query, setQuery] = useState('');
  const [disciplineFilter, setDisciplineFilter] = useState<string>('all');
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');

  // Post composer / edit state
  const [showPostForm, setShowPostForm] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [postType, setPostType] = useState<CommunityPostType>('discussion');
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [postDiscipline, setPostDiscipline] = useState(
    catalog.disciplines[0]?.slug || 'visual-art',
  );
  const [postTopic, setPostTopic] = useState('Studio Practice');
  const [postImageUrl, setPostImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [postBusy, setPostBusy] = useState(false);
  const [postError, setPostError] = useState('');

  // Collaboration composer / edit state
  const [showCollabForm, setShowCollabForm] = useState(false);
  const [editingCollabId, setEditingCollabId] = useState<string | null>(null);
  const [collabTitle, setCollabTitle] = useState('');
  const [collabDesc, setCollabDesc] = useState('');
  const [collabDisciplines, setCollabDisciplines] = useState<string[]>([]);
  const [collabSkills, setCollabSkills] = useState<string[]>([]);
  const [collabLocation, setCollabLocation] = useState('');
  const [collabRemote, setCollabRemote] = useState(true);
  const [collabDeadline, setCollabDeadline] = useState('');
  const [collabBusy, setCollabBusy] = useState(false);
  const [collabError, setCollabError] = useState('');

  // Thread, replies, confirm-delete & report drawers
  const [expandedPostIds, setExpandedPostIds] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [replyTargets, setReplyTargets] = useState<Record<string, string | null>>({});
  const [commentBusyId, setCommentBusyId] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    type: ModerationReport['targetType'];
    id: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');

  const topics = useMemo(() => {
    const set = new Set<string>(SUGGESTED_TOPICS);
    for (const p of posts) {
      if (p.topic?.trim()) set.add(p.topic.trim());
    }
    return Array.from(set);
  }, [posts]);

  const handleSwitchLayout = (next: CommunityLayout) => {
    const y = window.scrollY;
    onChangeLayout(next);
    window.requestAnimationFrame(() => window.scrollTo({ top: y }));
  };

  const resetPostForm = () => {
    setEditingPostId(null);
    setPostType('discussion');
    setPostTitle('');
    setPostBody('');
    setPostDiscipline(catalog.disciplines[0]?.slug || 'visual-art');
    setPostTopic('Studio Practice');
    setPostImageUrl('');
    setPostError('');
  };

  const openCreatePost = (defaultType: CommunityPostType = 'discussion') => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    setShowCollabForm(false);
    resetPostForm();
    setPostType(defaultType);
    setShowPostForm(true);
  };

  const openEditPost = (post: CommunityPost) => {
    setShowCollabForm(false);
    setEditingPostId(post.id);
    setPostType(post.postType);
    setPostTitle(post.title);
    setPostBody(post.body);
    setPostDiscipline(post.disciplineSlug || catalog.disciplines[0]?.slug || 'visual-art');
    setPostTopic(post.topic || 'Studio Practice');
    setPostImageUrl(post.imageUrl || '');
    setPostError('');
    setShowPostForm(true);
  };

  const resetCollabForm = () => {
    setEditingCollabId(null);
    setCollabTitle('');
    setCollabDesc('');
    setCollabDisciplines([]);
    setCollabSkills([]);
    setCollabLocation('');
    setCollabRemote(true);
    setCollabDeadline('');
    setCollabError('');
  };

  const openCreateCollab = () => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    setShowPostForm(false);
    resetCollabForm();
    setShowCollabForm(true);
  };

  const openEditCollab = (collab: CollaborationRequest) => {
    setShowPostForm(false);
    setEditingCollabId(collab.id);
    setCollabTitle(collab.title);
    setCollabDesc(collab.description);
    setCollabDisciplines(collab.requiredDisciplines || []);
    setCollabSkills(collab.requiredSkills || []);
    setCollabLocation(collab.location || '');
    setCollabRemote(collab.isRemote);
    setCollabDeadline(collab.deadline || '');
    setCollabError('');
    setShowCollabForm(true);
  };

  const handleUploadPostImage = async (file: File | undefined) => {
    if (!file) return;
    setPostError('');
    if (!ALLOWED_IMAGE_MIME.includes(file.type)) {
      setPostError('Please upload a JPG, PNG, WEBP, or GIF image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setPostError('Image must be 10 MB or smaller.');
      return;
    }
    setUploadingImage(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image.'));
        reader.readAsDataURL(file);
      });
      const res = await atelierApi.uploadMedia(file.type, base64);
      setPostImageUrl(res.url);
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmitPost = async (e: React.FormEvent) => {
    e.preventDefault();
    setPostError('');
    if (postTitle.trim().length < 3 || postBody.trim().length < 6) {
      setPostError('Please include a clear title and message.');
      return;
    }
    setPostBusy(true);
    try {
      if (editingPostId) {
        await onUpdatePost(editingPostId, {
          postType,
          title: postTitle.trim(),
          body: postBody.trim(),
          imageUrl: postImageUrl,
          disciplineSlug: postDiscipline,
          topic: postTopic.trim() || 'Creative Practice',
        });
      } else {
        await onCreatePost({
          postType,
          title: postTitle.trim(),
          body: postBody.trim(),
          imageUrl: postImageUrl || undefined,
          disciplineSlug: postDiscipline,
          topic: postTopic.trim() || 'Creative Practice',
        });
      }
      setShowPostForm(false);
      resetPostForm();
    } catch (err) {
      setPostError(err instanceof Error ? err.message : 'Unable to save post.');
    } finally {
      setPostBusy(false);
    }
  };

  const handleSubmitCollab = async (e: React.FormEvent) => {
    e.preventDefault();
    setCollabError('');
    if (collabTitle.trim().length < 3 || collabDesc.trim().length < 6) {
      setCollabError('Please enter a project title and description.');
      return;
    }
    setCollabBusy(true);
    try {
      if (editingCollabId) {
        await onUpdateCollaboration(editingCollabId, {
          title: collabTitle.trim(),
          description: collabDesc.trim(),
          requiredDisciplines: collabDisciplines,
          requiredSkills: collabSkills,
          location: collabLocation.trim() || 'Flexible',
          isRemote: collabRemote,
          deadline: collabDeadline.trim(),
        });
      } else {
        await onCreateCollaboration({
          title: collabTitle.trim(),
          description: collabDesc.trim(),
          requiredDisciplines: collabDisciplines,
          requiredSkills: collabSkills,
          location: collabLocation.trim() || 'Flexible',
          isRemote: collabRemote,
          deadline: collabDeadline.trim() || undefined,
        });
      }
      setShowCollabForm(false);
      resetCollabForm();
    } catch (err) {
      setCollabError(
        err instanceof Error ? err.message : 'Unable to save collaboration request.',
      );
    } finally {
      setCollabBusy(false);
    }
  };

  const handleSendComment = async (postId: string) => {
    if (!currentUser) {
      onOpenAuth();
      return;
    }
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    setCommentBusyId(postId);
    try {
      await onAddComment(postId, text, replyTargets[postId] || null);
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
      setReplyTargets((prev) => ({ ...prev, [postId]: null }));
      setExpandedPostIds((prev) => ({ ...prev, [postId]: true }));
    } finally {
      setCommentBusyId(null);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !reportReason.trim()) return;
    await onReportContent(reportTarget.type, reportTarget.id, reportReason.trim());
    setReportTarget(null);
    setReportReason('');
  };

  const filteredPosts = useMemo(() => {
    if (section === 'collaborations') return [];
    const q = query.trim().toLowerCase();
    const myCommentedPostIds = currentUser
      ? new Set(
          comments
            .filter((c) => c.authorId === currentUser.id)
            .map((c) => c.postId),
        )
      : new Set<string>();

    return posts
      .filter((post) => {
        if (section === 'discussion' && post.postType !== 'discussion') return false;
        if (section === 'question' && post.postType !== 'question') return false;
        if (section === 'experience' && post.postType !== 'experience') return false;
        if (section === 'mine') {
          if (!currentUser) return false;
          if (post.authorId !== currentUser.id && !myCommentedPostIds.has(post.id)) {
            return false;
          }
        }
        if (disciplineFilter !== 'all' && post.disciplineSlug !== disciplineFilter) {
          return false;
        }
        if (topicFilter !== 'all' && post.topic.toLowerCase() !== topicFilter.toLowerCase()) {
          return false;
        }
        if (!q) return true;
        const author = profiles.find((p) => p.id === post.authorId);
        return (
          post.title.toLowerCase().includes(q) ||
          post.body.toLowerCase().includes(q) ||
          post.topic.toLowerCase().includes(q) ||
          (post.disciplineName || post.disciplineSlug).toLowerCase().includes(q) ||
          (author?.displayName.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        if (sortOrder === 'discussed') return b.commentCount - a.commentCount;
        if (sortOrder === 'appreciated') return b.reactionCount - a.reactionCount;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [
    section,
    posts,
    comments,
    profiles,
    currentUser,
    disciplineFilter,
    topicFilter,
    query,
    sortOrder,
  ]);

  const filteredCollaborations = useMemo(() => {
    if (
      section === 'discussion' ||
      section === 'question' ||
      section === 'experience'
    ) {
      return [];
    }
    const q = query.trim().toLowerCase();
    return collaborations
      .filter((collab) => {
        if (section === 'mine') {
          if (!currentUser || collab.authorId !== currentUser.id) return false;
        }
        if (disciplineFilter !== 'all') {
          const discObj = catalog.disciplines.find((d) => d.slug === disciplineFilter);
          const discName = discObj?.name.toLowerCase() || disciplineFilter.toLowerCase();
          const matchesDisc = collab.requiredDisciplines.some(
            (d) =>
              d.toLowerCase() === discName ||
              d.toLowerCase().replace(/\s+/g, '-') === disciplineFilter,
          );
          if (!matchesDisc) return false;
        }
        if (!q) return true;
        const author = profiles.find((p) => p.id === collab.authorId);
        return (
          collab.title.toLowerCase().includes(q) ||
          collab.description.toLowerCase().includes(q) ||
          collab.location.toLowerCase().includes(q) ||
          collab.requiredDisciplines.some((d) => d.toLowerCase().includes(q)) ||
          collab.requiredSkills.some((s) => s.toLowerCase().includes(q)) ||
          (author?.displayName.toLowerCase().includes(q) ?? false)
        );
      })
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
  }, [section, collaborations, profiles, currentUser, disciplineFilter, catalog.disciplines, query]);

  const showPostsSection = section !== 'collaborations';
  const showCollabsSection = section === 'all' || section === 'collaborations' || section === 'mine';

  const containerLayoutClass =
    layout === 'grid'
      ? 'grid grid-cols-1 gap-6 md:grid-cols-2'
      : 'space-y-5';

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 pb-24 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-6 border-b border-[#E8DDD3] pb-8 lg:flex-row lg:items-end dark:border-[#39312C]">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F04432] dark:text-[#FF624C]">
            The Creative Exchange
          </p>
          <h1 className="mt-1.5 font-editorial text-4xl text-[#211816] sm:text-5xl dark:text-[#F7EFE6]">
            Community
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
            Open discussions, peer questions, shared studio experiences, and real-world collaborations across every creative field.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={openCreateCollab}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#E8DDD3] bg-white px-4 text-xs font-semibold text-[#211816] transition-colors hover:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6]"
          >
            <Users className="h-3.5 w-3.5 text-[#F04432] dark:text-[#FF624C]" />
            <span>Request collaboration</span>
          </button>
          <button
            type="button"
            onClick={() => openCreatePost('discussion')}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#F04432] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#d83827] dark:bg-[#FF624C] dark:text-[#171412]"
          >
            <Plus className="h-4 w-4" />
            <span>Create post</span>
          </button>
        </div>
      </div>

      {/* Sub-Navigation + Layout Switcher */}
      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <nav
          aria-label="Community sections"
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {(
            [
              ['all', 'Community home'],
              ['discussion', 'Discussions'],
              ['question', 'Questions'],
              ['collaborations', 'Collaborations'],
              ['experience', 'Experiences'],
              ['mine', 'My activity'],
            ] as Array<[CommunitySection, string]>
          ).map(([key, label]) => {
            const active = section === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSection(key)}
                className={`shrink-0 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'border-[#211816] bg-[#211816] text-[#F7EFE6] dark:border-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                    : 'border-[#E8DDD3] bg-white text-[#756A64] hover:text-[#211816] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3] dark:hover:text-[#F7EFE6]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>

        <FeedLayoutSwitcher
          value={layout}
          options={COMMUNITY_LAYOUT_OPTIONS}
          onChange={handleSwitchLayout}
          ariaLabel="Community feed layout"
        />
      </div>

      {/* Filters Row */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search threads, questions, topics, or collaborations..."
          className="h-10 rounded-xl border border-[#E8DDD3] bg-white px-3.5 text-xs text-[#211816] outline-none focus:border-[#F04432] lg:col-span-5 dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6]"
        />

        <select
          aria-label="Filter by discipline"
          value={disciplineFilter}
          onChange={(e) => setDisciplineFilter(e.target.value)}
          className="h-10 rounded-xl border border-[#E8DDD3] bg-white px-3 text-xs font-medium outline-none lg:col-span-3 dark:border-[#39312C] dark:bg-[#24201D]"
        >
          <option value="all">All disciplines</option>
          {catalog.disciplines.map((d) => (
            <option key={d.id} value={d.slug}>
              {d.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by topic"
          value={topicFilter}
          onChange={(e) => setTopicFilter(e.target.value)}
          className="h-10 rounded-xl border border-[#E8DDD3] bg-white px-3 text-xs font-medium outline-none lg:col-span-2 dark:border-[#39312C] dark:bg-[#24201D]"
        >
          <option value="all">All topics</option>
          {topics.map((topic) => (
            <option key={topic} value={topic}>
              {topic}
            </option>
          ))}
        </select>

        <select
          aria-label="Sort community feed"
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as SortOrder)}
          className="h-10 rounded-xl border border-[#E8DDD3] bg-white px-3 text-xs font-medium outline-none lg:col-span-2 dark:border-[#39312C] dark:bg-[#24201D]"
        >
          <option value="newest">Newest first</option>
          <option value="discussed">Most discussed</option>
          <option value="appreciated">Most appreciated</option>
        </select>
      </div>

      {/* Create / Edit Post Form */}
      {showPostForm && (
        <form
          onSubmit={handleSubmitPost}
          className="mt-6 space-y-4 rounded-2xl border border-[#E8DDD3] bg-white p-6 dark:border-[#39312C] dark:bg-[#24201D]"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl">
              {editingPostId ? 'Edit Post' : 'Start a Discussion, Question, or Insight'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowPostForm(false);
                resetPostForm();
              }}
              aria-label="Close post composer"
              className="rounded-lg p-1.5 text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold">Post type</label>
              <select
                value={postType}
                onChange={(e) => setPostType(e.target.value as CommunityPostType)}
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#171412]"
              >
                <option value="discussion">Discussion</option>
                <option value="question">Question & Feedback</option>
                <option value="experience">Experience & Insight</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold">Creative field</label>
              <select
                value={postDiscipline}
                onChange={(e) => setPostDiscipline(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#171412]"
              >
                {catalog.disciplines.map((d) => (
                  <option key={d.id} value={d.slug}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold">Topic</label>
              <input
                type="text"
                list="artelia-community-topics"
                value={postTopic}
                onChange={(e) => setPostTopic(e.target.value)}
                placeholder="e.g. Studio Practice"
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#171412]"
              />
              <datalist id="artelia-community-topics">
                {topics.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold">Title *</label>
            <input
              required
              minLength={3}
              type="text"
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              placeholder={
                postType === 'question'
                  ? 'e.g. How do you balance lighting contrast on satin garments?'
                  : postType === 'experience'
                    ? 'e.g. Lessons from producing an independent fashion short in Lisbon'
                    : 'e.g. Sustainable sourcing for large-scale spatial installations'
              }
              className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2.5 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#171412]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold">Message *</label>
            <textarea
              required
              minLength={6}
              rows={4}
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              placeholder="Share context, specific questions, or lessons learned with the community..."
              className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2.5 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#171412]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs font-medium hover:border-[#F04432] dark:border-[#39312C] dark:bg-[#171412]">
                <ImagePlus className="h-3.5 w-3.5 text-[#F04432] dark:text-[#FF624C]" />
                <span>
                  {uploadingImage
                    ? 'Uploading image...'
                    : postImageUrl
                      ? 'Replace optional image'
                      : 'Attach reference image (optional)'}
                </span>
                <input
                  type="file"
                  accept={ALLOWED_IMAGE_MIME.join(',')}
                  onChange={(e) => handleUploadPostImage(e.target.files?.[0])}
                  className="hidden"
                />
              </label>
              {postImageUrl && (
                <button
                  type="button"
                  onClick={() => setPostImageUrl('')}
                  className="text-xs font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
                >
                  Remove image
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowPostForm(false);
                  resetPostForm();
                }}
                className="rounded-xl border border-[#E8DDD3] px-4 py-2 text-xs font-medium dark:border-[#39312C]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={postBusy || uploadingImage}
                className="rounded-xl bg-[#F04432] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50 dark:bg-[#FF624C] dark:text-[#171412]"
              >
                {postBusy
                  ? 'Saving...'
                  : editingPostId
                    ? 'Save changes'
                    : 'Publish post'}
              </button>
            </div>
          </div>

          {sanitizeClientUrl(postImageUrl) && (
            <div className="overflow-hidden rounded-xl border border-[#E8DDD3] bg-[#F7EFE6] p-2 dark:border-[#39312C] dark:bg-[#171412]">
              <img
                src={sanitizeClientUrl(postImageUrl)}
                alt="Post reference preview"
                className="max-h-48 rounded-lg object-contain"
              />
            </div>
          )}

          {postError && (
            <p className="text-xs font-medium text-[#F04432] dark:text-[#FF624C]">
              {postError}
            </p>
          )}
        </form>
      )}

      {/* Create / Edit Collaboration Request Form */}
      {showCollabForm && (
        <form
          onSubmit={handleSubmitCollab}
          className="mt-6 space-y-4 rounded-2xl border border-[#E8DDD3] bg-white p-6 dark:border-[#39312C] dark:bg-[#24201D]"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl">
              {editingCollabId ? 'Edit Collaboration Request' : 'Request a Collaboration'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowCollabForm(false);
                resetCollabForm();
              }}
              aria-label="Close collaboration composer"
              className="rounded-lg p-1.5 text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold">Project title *</label>
            <input
              required
              minLength={3}
              type="text"
              value={collabTitle}
              onChange={(e) => setCollabTitle(e.target.value)}
              placeholder="e.g. Fashion stylist & model needed for seasonal lookbook"
              className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2.5 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#171412]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold">Project brief *</label>
            <textarea
              required
              minLength={6}
              rows={3}
              value={collabDesc}
              onChange={(e) => setCollabDesc(e.target.value)}
              placeholder="Describe the project vision, roles needed, creative credit, and timeline..."
              className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2.5 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#171412]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <CreatableMultiSelect
              label="Needed disciplines"
              placeholder="e.g. Fashion, Photography, Makeup..."
              options={catalog.disciplines}
              selected={collabDisciplines}
              onChange={setCollabDisciplines}
              maxItems={8}
            />
            <CreatableMultiSelect
              label="Needed skills"
              placeholder="e.g. Lighting, Editorial Styling, Sound Mixing..."
              options={catalog.skills}
              selected={collabSkills}
              onChange={setCollabSkills}
              maxItems={10}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold">Location</label>
              <input
                type="text"
                value={collabLocation}
                onChange={(e) => setCollabLocation(e.target.value)}
                placeholder="e.g. London / Paris / Remote"
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#171412]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Deadline (optional)</label>
              <input
                type="text"
                value={collabDeadline}
                onChange={(e) => setCollabDeadline(e.target.value)}
                placeholder="e.g. 2026-06-30 or Ongoing"
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#171412]"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3.5 py-2 text-xs font-medium dark:border-[#39312C] dark:bg-[#171412]">
                <input
                  type="checkbox"
                  checked={collabRemote}
                  onChange={(e) => setCollabRemote(e.target.checked)}
                  className="accent-[#F04432]"
                />
                <span>Open to remote collaborators</span>
              </label>
            </div>
          </div>

          {collabError && (
            <p className="text-xs font-medium text-[#F04432] dark:text-[#FF624C]">
              {collabError}
            </p>
          )}

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => {
                setShowCollabForm(false);
                resetCollabForm();
              }}
              className="rounded-xl border border-[#E8DDD3] px-4 py-2 text-xs font-medium dark:border-[#39312C]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={collabBusy}
              className="rounded-xl bg-[#F04432] px-5 py-2 text-xs font-semibold text-white disabled:opacity-50 dark:bg-[#FF624C] dark:text-[#171412]"
            >
              {collabBusy
                ? 'Saving...'
                : editingCollabId
                  ? 'Save changes'
                  : 'Post collaboration'}
            </button>
          </div>
        </form>
      )}

      {/* Report Modal Banner */}
      {reportTarget && (
        <form
          onSubmit={handleSubmitReport}
          className="mt-6 rounded-2xl border border-[#F04432]/40 bg-white p-5 dark:border-[#FF624C]/40 dark:bg-[#24201D]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#F04432] dark:text-[#FF624C]">
              Report content for moderation review
            </span>
            <button
              type="button"
              onClick={() => setReportTarget(null)}
              aria-label="Cancel report"
              className="text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              required
              minLength={4}
              type="text"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Briefly describe the issue (spam, harassment, attribution, policy)..."
              className="flex-1 rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#171412]"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#F04432] px-4 py-2 text-xs font-semibold text-white dark:bg-[#FF624C] dark:text-[#171412]"
            >
              Submit report
            </button>
          </div>
        </form>
      )}

      {/* Signed-out hint on My Activity */}
      {section === 'mine' && !currentUser && (
        <div className="mt-8 rounded-2xl border border-[#E8DDD3] bg-white p-10 text-center dark:border-[#39312C] dark:bg-[#24201D]">
          <h2 className="font-editorial text-3xl">Sign in to view your activity</h2>
          <p className="mt-2 text-sm text-[#756A64] dark:text-[#B9ACA3]">
            Track your discussions, questions, replies, and collaboration calls in one place.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="mt-5 rounded-xl bg-[#F04432] px-5 py-2.5 text-xs font-semibold text-white dark:bg-[#FF624C] dark:text-[#171412]"
          >
            Sign in
          </button>
        </div>
      )}

      {/* Feed Content */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${section}-${layout}`}
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={{ duration: prefersReducedMotion ? 0.1 : 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="mt-8 space-y-12"
        >
          {/* Collaborations Section */}
          {showCollabsSection && (section !== 'mine' || currentUser) && (
            <section>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-editorial text-3xl text-[#211816] dark:text-[#F7EFE6]">
                  Collaboration Requests
                </h2>
                {section === 'all' && collaborations.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSection('collaborations')}
                    className="text-xs font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
                  >
                    See all collaborations ({filteredCollaborations.length})
                  </button>
                )}
              </div>

              {filteredCollaborations.length === 0 ? (
                <div className="rounded-2xl border border-[#E8DDD3] bg-white p-8 text-center text-sm text-[#756A64] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3]">
                  No collaboration requests match your current filters.
                </div>
              ) : (
                <div className={containerLayoutClass}>
                  {(section === 'all'
                    ? filteredCollaborations.slice(0, 2)
                    : filteredCollaborations
                  ).map((collab) => {
                    const author = profiles.find((p) => p.id === collab.authorId);
                    const isOwner = currentUser?.id === collab.authorId;
                    const deleteKey = `collab-${collab.id}`;
                    return (
                      <article
                        key={collab.id}
                        className="flex flex-col justify-between rounded-2xl border border-[#E8DDD3] bg-white p-6 dark:border-[#39312C] dark:bg-[#24201D]"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
                                  collab.status === 'open'
                                    ? 'bg-[#D7F36A] text-[#211816]'
                                    : 'border border-[#E8DDD3] bg-[#F7EFE6] text-[#756A64] dark:border-[#39312C] dark:bg-[#171412] dark:text-[#B9ACA3]'
                                }`}
                              >
                                {collab.status}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[#756A64] dark:text-[#B9ACA3]">
                                {collab.isRemote ? (
                                  <Globe className="h-3.5 w-3.5 text-[#F04432] dark:text-[#FF624C]" />
                                ) : (
                                  <MapPin className="h-3.5 w-3.5 text-[#F04432] dark:text-[#FF624C]" />
                                )}
                                <span>
                                  {collab.location} · {collab.isRemote ? 'Remote friendly' : 'In-person'}
                                </span>
                              </span>
                            </div>
                            {collab.deadline && (
                              <span className="text-[#756A64] dark:text-[#B9ACA3]">
                                Due {collab.deadline}
                              </span>
                            )}
                          </div>

                          <h3 className="mt-3 font-editorial text-2xl leading-snug text-[#211816] dark:text-[#F7EFE6]">
                            {collab.title}
                          </h3>
                          <p className="mt-2 text-sm leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
                            {collab.description}
                          </p>

                          {(collab.requiredDisciplines.length > 0 ||
                            collab.requiredSkills.length > 0) && (
                            <div className="mt-4 flex flex-wrap gap-1.5">
                              {collab.requiredDisciplines.map((d) => (
                                <span
                                  key={d}
                                  className="rounded-md border border-[#F04432]/30 bg-[#F04432]/[0.07] px-2 py-0.5 text-[11px] font-medium text-[#F04432] dark:border-[#FF624C]/35 dark:text-[#FF624C]"
                                >
                                  {d}
                                </span>
                              ))}
                              {collab.requiredSkills.map((s) => (
                                <span
                                  key={s}
                                  className="rounded-md border border-[#E8DDD3] bg-[#F7EFE6] px-2 py-0.5 text-[11px] font-medium text-[#211816] dark:border-[#39312C] dark:bg-[#171412] dark:text-[#F7EFE6]"
                                >
                                  {s}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8DDD3] pt-4 text-xs dark:border-[#39312C]">
                          <button
                            type="button"
                            onClick={() => author && onSelectArtist(author.id)}
                            className="font-semibold hover:text-[#F04432] hover:underline dark:hover:text-[#FF624C]"
                          >
                            {author?.displayName || 'Creator'}
                          </button>

                          <div className="flex flex-wrap items-center gap-2">
                            {isOwner ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateCollaboration(collab.id, {
                                      status: collab.status === 'open' ? 'closed' : 'open',
                                    })
                                  }
                                  className="rounded-lg border border-[#E8DDD3] px-3 py-1.5 font-medium hover:border-[#F04432] dark:border-[#39312C]"
                                >
                                  {collab.status === 'open' ? 'Mark closed' : 'Reopen'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditCollab(collab)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E8DDD3] px-3 py-1.5 font-medium hover:border-[#F04432] dark:border-[#39312C]"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  <span>Edit</span>
                                </button>
                                {confirmDeleteKey === deleteKey ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeleteCollaboration(collab.id);
                                      setConfirmDeleteKey(null);
                                    }}
                                    className="rounded-lg bg-[#F04432] px-3 py-1.5 font-semibold text-white dark:bg-[#FF624C] dark:text-[#171412]"
                                  >
                                    Confirm delete
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(deleteKey)}
                                    aria-label="Delete collaboration request"
                                    className="rounded-lg border border-[#E8DDD3] p-1.5 text-[#756A64] hover:text-[#F04432] dark:border-[#39312C] dark:text-[#B9ACA3]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={collab.status === 'closed'}
                                  onClick={() => onOpenMessage(collab.authorId)}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F04432] px-3.5 py-1.5 font-semibold text-white disabled:opacity-45 dark:bg-[#FF624C] dark:text-[#171412]"
                                >
                                  <MessageSquare className="h-3.5 w-3.5" />
                                  <span>
                                    {collab.status === 'open' ? 'Respond & message' : 'Closed'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!currentUser) onOpenAuth();
                                    else
                                      setReportTarget({
                                        type: 'collaboration_request',
                                        id: collab.id,
                                      });
                                  }}
                                  aria-label="Report collaboration request"
                                  className="rounded-lg border border-[#E8DDD3] p-1.5 text-[#756A64] hover:text-[#F04432] dark:border-[#39312C] dark:text-[#B9ACA3]"
                                >
                                  <Flag className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Discussions, Questions & Experiences Feed */}
          {showPostsSection && (section !== 'mine' || currentUser) && (
            <section>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-editorial text-3xl text-[#211816] dark:text-[#F7EFE6]">
                  {section === 'question'
                    ? 'Questions & Peer Feedback'
                    : section === 'experience'
                      ? 'Experiences & Insights'
                      : section === 'discussion'
                        ? 'Open Discussions'
                        : 'Discussions, Questions & Insights'}
                </h2>
                <span className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                  {filteredPosts.length} {filteredPosts.length === 1 ? 'thread' : 'threads'}
                </span>
              </div>

              {filteredPosts.length === 0 ? (
                <div className="rounded-2xl border border-[#E8DDD3] bg-white p-10 text-center dark:border-[#39312C] dark:bg-[#24201D]">
                  <h3 className="font-editorial text-2xl">No threads found</h3>
                  <p className="mt-1.5 text-sm text-[#756A64] dark:text-[#B9ACA3]">
                    Try another discipline or topic filter, or start the first conversation.
                  </p>
                </div>
              ) : (
                <div className={containerLayoutClass}>
                  {filteredPosts.map((post) => {
                    const author = profiles.find((p) => p.id === post.authorId);
                    const isOwner = currentUser?.id === post.authorId;
                    const readTime = getCommunityPostReadTime(post);
                    const postComments = comments.filter((c) => c.postId === post.id);
                    const topLevelComments = postComments.filter((c) => !c.parentCommentId);
                    const isExpanded = Boolean(expandedPostIds[post.id]);
                    const safePostImage = sanitizeClientUrl(post.imageUrl);
                    const deleteKey = `post-${post.id}`;
                    const activeReplyParent = replyTargets[post.id]
                      ? postComments.find((c) => c.id === replyTargets[post.id])
                      : null;
                    const activeReplyAuthor = activeReplyParent
                      ? profiles.find((p) => p.id === activeReplyParent.authorId)
                      : null;

                    return (
                      <article
                        key={post.id}
                        className="flex flex-col justify-between rounded-2xl border border-[#E8DDD3] bg-white p-6 dark:border-[#39312C] dark:bg-[#24201D]"
                      >
                        <div>
                          {/* Metadata Row */}
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md border border-[#F04432]/30 bg-[#F04432]/[0.08] px-2 py-0.5 text-[11px] font-semibold text-[#F04432] dark:border-[#FF624C]/35 dark:text-[#FF624C]">
                                {POST_TYPE_LABELS[post.postType]}
                              </span>
                              <span className="rounded-md border border-[#E8DDD3] bg-[#F7EFE6] px-2 py-0.5 text-[11px] font-medium text-[#211816] dark:border-[#39312C] dark:bg-[#171412] dark:text-[#F7EFE6]">
                                {post.topic}
                              </span>
                              <span className="capitalize text-[#756A64] dark:text-[#B9ACA3]">
                                {post.disciplineName || post.disciplineSlug.replace(/-/g, ' ')}
                              </span>
                              {post.postType === 'question' && post.isResolved && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-[#D7F36A] px-2 py-0.5 text-[11px] font-semibold text-[#211816]">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Resolved
                                </span>
                              )}
                            </div>

                            <span className="inline-flex items-center gap-1 text-[11px] tabular-nums text-[#756A64] dark:text-[#B9ACA3]">
                              <Clock className="h-3 w-3 text-[#F04432] dark:text-[#FF624C]" />
                              {readTime.label}
                            </span>
                          </div>

                          {/* Author */}
                          <div className="mt-4 flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => author && onSelectArtist(author.id)}
                              className="flex items-center gap-2.5 text-left hover:opacity-85"
                            >
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#211816] text-[11px] font-semibold text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]">
                                {author?.avatarUrl ? (
                                  <img
                                    src={author.avatarUrl}
                                    alt={author.displayName}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  (author?.displayName || 'CR').slice(0, 2).toUpperCase()
                                )}
                              </span>
                              <div>
                                <div className="text-xs font-semibold text-[#211816] dark:text-[#F7EFE6]">
                                  {author?.displayName || 'Creator'}
                                </div>
                                <div className="text-[11px] text-[#756A64] dark:text-[#B9ACA3]">
                                  {new Date(post.createdAt).toLocaleDateString()}
                                  {post.updatedAt ? ' · edited' : ''}
                                </div>
                              </div>
                            </button>
                          </div>

                          {/* Title & Body */}
                          <h3 className="mt-3 font-editorial text-2xl leading-snug text-[#211816] dark:text-[#F7EFE6]">
                            {post.title}
                          </h3>
                          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
                            {post.body}
                          </p>

                          {safePostImage && (
                            <div className="mt-4 overflow-hidden rounded-xl border border-[#E8DDD3] bg-[#F7EFE6] dark:border-[#39312C] dark:bg-[#171412]">
                              <img
                                src={safePostImage}
                                alt={post.title}
                                loading="lazy"
                                className="max-h-64 w-full object-cover"
                              />
                            </div>
                          )}
                        </div>

                        {/* Actions Bar */}
                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8DDD3] pt-4 text-xs dark:border-[#39312C]">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (!currentUser) onOpenAuth();
                                else onToggleReaction(post.id);
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium tabular-nums transition-colors ${
                                post.viewerReacted
                                  ? 'border-[#F04432] bg-[#F04432] text-white dark:border-[#FF624C] dark:bg-[#FF624C] dark:text-[#171412]'
                                  : 'border-[#E8DDD3] text-[#211816] hover:border-[#F04432] dark:border-[#39312C] dark:text-[#F7EFE6]'
                              }`}
                            >
                              <Heart
                                className="h-3.5 w-3.5"
                                fill={post.viewerReacted ? 'currentColor' : 'none'}
                              />
                              <span>{post.reactionCount}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedPostIds((prev) => ({
                                  ...prev,
                                  [post.id]: !prev[post.id],
                                }))
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8DDD3] px-3 py-1.5 font-medium text-[#211816] hover:border-[#211816] dark:border-[#39312C] dark:text-[#F7EFE6]"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span className="tabular-nums">
                                {postComments.length}{' '}
                                {postComments.length === 1 ? 'reply' : 'replies'}
                              </span>
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {isOwner ? (
                              <>
                                {post.postType === 'question' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdatePost(post.id, {
                                        isResolved: !post.isResolved,
                                      })
                                    }
                                    className="rounded-lg border border-[#E8DDD3] px-2.5 py-1.5 font-medium hover:border-[#F04432] dark:border-[#39312C]"
                                  >
                                    {post.isResolved ? 'Reopen' : 'Mark resolved'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEditPost(post)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E8DDD3] px-2.5 py-1.5 font-medium hover:border-[#F04432] dark:border-[#39312C]"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  <span>Edit</span>
                                </button>
                                {confirmDeleteKey === deleteKey ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeletePost(post.id);
                                      setConfirmDeleteKey(null);
                                    }}
                                    className="rounded-lg bg-[#F04432] px-2.5 py-1.5 font-semibold text-white dark:bg-[#FF624C] dark:text-[#171412]"
                                  >
                                    Confirm
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteKey(deleteKey)}
                                    aria-label="Delete post"
                                    className="rounded-lg border border-[#E8DDD3] p-1.5 text-[#756A64] hover:text-[#F04432] dark:border-[#39312C] dark:text-[#B9ACA3]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!currentUser) onOpenAuth();
                                    else
                                      setReportTarget({
                                        type: 'community_post',
                                        id: post.id,
                                      });
                                  }}
                                  aria-label="Report post"
                                  title="Report post"
                                  className="rounded-lg border border-[#E8DDD3] p-1.5 text-[#756A64] hover:text-[#F04432] dark:border-[#39312C] dark:text-[#B9ACA3]"
                                >
                                  <Flag className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!currentUser) onOpenAuth();
                                    else onBlockUser(post.authorId);
                                  }}
                                  aria-label="Block user"
                                  title="Block user"
                                  className="rounded-lg border border-[#E8DDD3] p-1.5 text-[#756A64] hover:text-[#F04432] dark:border-[#39312C] dark:text-[#B9ACA3]"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Threaded Replies */}
                        {isExpanded && (
                          <div className="mt-4 space-y-3 border-t border-[#E8DDD3] pt-4 dark:border-[#39312C]">
                            {topLevelComments.length === 0 ? (
                              <p className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                                No replies yet. Share your perspective below.
                              </p>
                            ) : (
                              <div className="space-y-3">
                                {topLevelComments.map((comment) => {
                                  const cAuthor = profiles.find(
                                    (p) => p.id === comment.authorId,
                                  );
                                  const replies = postComments.filter(
                                    (r) => r.parentCommentId === comment.id,
                                  );
                                  return (
                                    <div
                                      key={comment.id}
                                      className="rounded-xl border border-[#E8DDD3] bg-[#F7EFE6] p-3.5 text-xs dark:border-[#39312C] dark:bg-[#171412]"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            cAuthor && onSelectArtist(cAuthor.id)
                                          }
                                          className="font-semibold hover:underline"
                                        >
                                          {cAuthor?.displayName || 'Creator'}
                                        </button>
                                        <div className="flex items-center gap-2 text-[11px] text-[#756A64] dark:text-[#B9ACA3]">
                                          <span>
                                            {new Date(comment.createdAt).toLocaleDateString()}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setReplyTargets((prev) => ({
                                                ...prev,
                                                [post.id]: comment.id,
                                              }))
                                            }
                                            className="inline-flex items-center gap-1 hover:text-[#F04432]"
                                          >
                                            <Reply className="h-3 w-3" />
                                            <span>Reply</span>
                                          </button>
                                          {currentUser?.id === comment.authorId ? (
                                            <button
                                              type="button"
                                              onClick={() => onDeleteComment(comment.id)}
                                              aria-label="Delete comment"
                                              className="hover:text-[#F04432]"
                                            >
                                              <Trash2 className="h-3 w-3" />
                                            </button>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                if (!currentUser) onOpenAuth();
                                                else
                                                  setReportTarget({
                                                    type: 'community_comment',
                                                    id: comment.id,
                                                  });
                                              }}
                                              aria-label="Report comment"
                                              className="hover:text-[#F04432]"
                                            >
                                              <Flag className="h-3 w-3" />
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                      <p className="mt-1.5 leading-relaxed text-[#211816] dark:text-[#F7EFE6]">
                                        {comment.body}
                                      </p>

                                      {replies.length > 0 && (
                                        <div className="mt-3 space-y-2 border-l-2 border-[#E8DDD3] pl-3 dark:border-[#39312C]">
                                          {replies.map((reply) => {
                                            const rAuthor = profiles.find(
                                              (p) => p.id === reply.authorId,
                                            );
                                            return (
                                              <div
                                                key={reply.id}
                                                className="rounded-lg bg-white p-2.5 dark:bg-[#24201D]"
                                              >
                                                <div className="flex items-center justify-between gap-2">
                                                  <span className="font-semibold">
                                                    {rAuthor?.displayName || 'Creator'}
                                                  </span>
                                                  <div className="flex items-center gap-2 text-[11px] text-[#756A64] dark:text-[#B9ACA3]">
                                                    <span>
                                                      {new Date(
                                                        reply.createdAt,
                                                      ).toLocaleDateString()}
                                                    </span>
                                                    {currentUser?.id === reply.authorId && (
                                                      <button
                                                        type="button"
                                                        onClick={() => onDeleteComment(reply.id)}
                                                        aria-label="Delete reply"
                                                        className="hover:text-[#F04432]"
                                                      >
                                                        <Trash2 className="h-3 w-3" />
                                                      </button>
                                                    )}
                                                  </div>
                                                </div>
                                                <p className="mt-1 leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
                                                  {reply.body}
                                                </p>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Reply Composer */}
                            <div className="space-y-2 pt-1">
                              {activeReplyParent && (
                                <div className="flex items-center justify-between rounded-lg bg-[#F7EFE6] px-3 py-1.5 text-[11px] dark:bg-[#171412]">
                                  <span>
                                    Replying to{' '}
                                    <strong>
                                      {activeReplyAuthor?.displayName || 'comment'}
                                    </strong>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReplyTargets((prev) => ({
                                        ...prev,
                                        [post.id]: null,
                                      }))
                                    }
                                    className="text-[#F04432] hover:underline"
                                  >
                                    Cancel reply
                                  </button>
                                </div>
                              )}

                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={commentDrafts[post.id] || ''}
                                  onChange={(e) =>
                                    setCommentDrafts((prev) => ({
                                      ...prev,
                                      [post.id]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSendComment(post.id);
                                    }
                                  }}
                                  placeholder={
                                    currentUser
                                      ? 'Write a reply...'
                                      : 'Sign in to reply to this thread...'
                                  }
                                  className="flex-1 rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#171412]"
                                />
                                <button
                                  type="button"
                                  disabled={
                                    commentBusyId === post.id ||
                                    !(commentDrafts[post.id] || '').trim()
                                  }
                                  onClick={() => handleSendComment(post.id)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#211816] px-3.5 py-2 text-xs font-medium text-[#F7EFE6] disabled:opacity-40 dark:bg-[#F7EFE6] dark:text-[#171412]"
                                >
                                  <Send className="h-3 w-3" />
                                  <span>Reply</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
