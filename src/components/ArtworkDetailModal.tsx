import {
  Bookmark,
  Clock,
  Edit3,
  Flag,
  Heart,
  MessageCircle,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getArtworkReadTime } from '../lib/readTime';
import { ArtworkVisual } from './ArtworkVisual';
import type {
  ArtCollection,
  Artwork,
  ArtworkComment,
  Profile,
} from '../types/artelia';

interface ArtworkDetailModalProps {
  artwork: Artwork | null;
  artist: Profile | undefined;
  profiles: Profile[];
  comments: ArtworkComment[];
  collections: ArtCollection[];
  isLiked: boolean;
  currentUser: Profile | null;
  onClose: () => void;
  onToggleLike: (artworkId: string) => void;
  onAddComment: (
    artworkId: string,
    body: string,
    isCritique: boolean,
  ) => Promise<boolean>;
  onSelectArtist: (profileId: string) => void;
  onToggleSaveToCollection: (
    collectionId: string,
    artworkId: string,
  ) => Promise<void>;
  onCreateCollection: (
    title: string,
    description: string,
    initialArtworkId?: string,
  ) => Promise<void>;
  onShareToMessage: (artwork: Artwork) => void;
  onReportArtwork: (artworkId: string, reason: string) => Promise<void>;
  onEditArtwork?: (artwork: Artwork) => void;
  onDeleteArtwork?: (artworkId: string) => Promise<void>;
}

export function ArtworkDetailModal({
  artwork,
  artist,
  profiles,
  comments,
  collections,
  isLiked,
  currentUser,
  onClose,
  onToggleLike,
  onAddComment,
  onSelectArtist,
  onToggleSaveToCollection,
  onCreateCollection,
  onShareToMessage,
  onReportArtwork,
  onEditArtwork,
  onDeleteArtwork,
}: ArtworkDetailModalProps) {
  const [commentText, setCommentText] = useState('');
  const [isCritique, setIsCritique] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [showCollections, setShowCollections] = useState(false);
  const [newColTitle, setNewColTitle] = useState('');
  const [colError, setColError] = useState('');
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportFeedback, setReportFeedback] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Reset local modal drawers/inputs whenever the selected artwork changes
  useEffect(() => {
    setCommentText('');
    setIsCritique(false);
    setCommentError('');
    setShowCollections(false);
    setNewColTitle('');
    setColError('');
    setShowReport(false);
    setReportReason('');
    setReportFeedback('');
    setConfirmDelete(false);
    setDeleting(false);
  }, [artwork?.id]);

  useEffect(() => {
    if (!artwork) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [artwork, onClose]);

  if (!artwork) return null;

  const isOwner = Boolean(currentUser && currentUser.id === artwork.artistId);
  const primaryMedia = artwork.media[0];
  const detectedSpecParts = [
    primaryMedia?.mimeType ? primaryMedia.mimeType.split('/')[1]?.toUpperCase() : '',
    primaryMedia?.width && primaryMedia?.height
      ? `${primaryMedia.width} × ${primaryMedia.height} px`
      : artwork.dimensionsOrSpec || '',
    primaryMedia?.durationSeconds ? `${primaryMedia.durationSeconds}s` : '',
  ].filter(Boolean);

  const readTime = getArtworkReadTime(artwork);
  const artworkComments = comments.filter((c) => c.artworkId === artwork.id);
  const myCollections = currentUser
    ? collections.filter((c) => c.curatorId === currentUser.id)
    : [];

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setCommentError('');
    setSubmitting(true);
    try {
      const added = await onAddComment(artwork.id, commentText, isCritique);
      if (added) {
        setCommentText('');
      }
    } catch (err) {
      setCommentError(
        err instanceof Error ? err.message : 'Unable to post comment.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCol = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColTitle.trim()) return;
    setColError('');
    try {
      await onCreateCollection(newColTitle.trim(), 'Personal collection', artwork.id);
      setNewColTitle('');
    } catch (err) {
      setColError(
        err instanceof Error ? err.message : 'Unable to create collection.',
      );
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportReason.trim()) return;
    setReportFeedback('');
    try {
      await onReportArtwork(artwork.id, reportReason.trim());
      setReportFeedback('Report submitted.');
      setReportReason('');
    } catch (err) {
      setReportFeedback(
        err instanceof Error ? err.message : 'Unable to send report.',
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={artwork.title}
    >
      <div
        className="relative grid max-h-[92vh] w-full max-w-6xl grid-cols-1 overflow-hidden rounded-2xl border border-[#E8DDD3] bg-[#F7EFE6] text-[#211816] shadow-2xl lg:grid-cols-12 dark:border-[#39312C] dark:bg-[#171412] dark:text-[#F7EFE6]"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close artwork detail"
          className="absolute right-4 top-4 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E8DDD3] bg-white text-[#211816] transition-colors hover:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6]"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left: Artwork Visual Stage */}
        <div className="flex items-center justify-center bg-[#EFE5DA] p-4 sm:p-8 lg:col-span-7 dark:bg-[#120F0E]">
          <div className="w-full max-w-xl overflow-hidden rounded-xl border border-[#E8DDD3] dark:border-[#39312C]">
            <ArtworkVisual artwork={artwork} interactiveAudio />
            {artwork.media[0]?.caption && (
              <p className="border-t border-[#E8DDD3] bg-white px-4 py-2.5 font-editorial text-sm italic text-[#756A64] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3]">
                {artwork.media[0].caption}
              </p>
            )}
          </div>
        </div>

        {/* Right: Work Details, Actions & Notes */}
        <div className="flex max-h-[92vh] flex-col overflow-y-auto border-t border-[#E8DDD3] bg-white p-6 sm:p-8 lg:col-span-5 lg:border-l lg:border-t-0 dark:border-[#39312C] dark:bg-[#24201D]">
          <div className="pr-10">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="text-xs font-medium capitalize text-[#756A64] dark:text-[#B9ACA3]">
                {artwork.categoryItems && artwork.categoryItems.length > 0
                  ? artwork.categoryItems.map((c) => c.name).join(' · ')
                  : artwork.disciplineName || artwork.disciplineSlug.replace(/-/g, ' ')}{' '}
                · {artwork.yearCreated}
              </p>
              {artwork.visibility !== 'public' && (
                <span className="rounded-md border border-[#F04432]/40 bg-[#F04432]/[0.08] px-2 py-0.5 text-[11px] font-medium capitalize text-[#F04432] dark:border-[#FF624C]/40 dark:text-[#FF624C]">
                  {artwork.visibility}
                </span>
              )}
              <span
                title={`${readTime.wordCount} words`}
                aria-label={`Estimated reading time: ${readTime.label}`}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#E8DDD3] bg-[#F7EFE6] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#756A64] dark:border-[#39312C] dark:bg-[#171412] dark:text-[#B9ACA3]"
              >
                <Clock className="h-3 w-3 text-[#F04432] dark:text-[#FF624C]" />
                {readTime.label}
              </span>
            </div>
            <h2 className="mt-2 font-editorial text-3xl leading-tight text-[#211816] sm:text-4xl dark:text-[#F7EFE6]">
              {artwork.title}
            </h2>
          </div>

          {artist && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSelectArtist(artist.id);
              }}
              className="mt-5 flex items-center gap-3 self-start rounded-lg py-1 text-left transition-opacity hover:opacity-80"
            >
              <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-[#211816] text-xs font-semibold text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]">
                {artist.avatarUrl ? (
                  <img
                    src={artist.avatarUrl}
                    alt={artist.displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  artist.displayName.slice(0, 2).toUpperCase()
                )}
              </span>
              <div>
                <div className="text-sm font-semibold text-[#211816] dark:text-[#F7EFE6]">
                  {artist.displayName}
                </div>
                <div className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                  @{artist.username} · {artist.location}
                </div>
              </div>
            </button>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-2.5 border-y border-[#E8DDD3] py-4 dark:border-[#39312C]">
            <button
              type="button"
              onClick={() => onToggleLike(artwork.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                isLiked
                  ? 'border-[#F04432] bg-[#F04432] text-white dark:border-[#FF624C] dark:bg-[#FF624C] dark:text-[#171412]'
                  : 'border-[#E8DDD3] text-[#211816] hover:border-[#211816] dark:border-[#39312C] dark:text-[#F7EFE6]'
              }`}
            >
              <Heart className="h-3.5 w-3.5" fill={isLiked ? 'currentColor' : 'none'} />
              <span className="tabular-nums">{artwork.likeCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowCollections((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8DDD3] px-3.5 py-2 text-xs font-medium text-[#211816] transition-colors hover:border-[#211816] dark:border-[#39312C] dark:text-[#F7EFE6]"
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>Save</span>
            </button>

            {!isOwner && (
              <button
                type="button"
                onClick={() => onShareToMessage(artwork)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8DDD3] px-3.5 py-2 text-xs font-medium text-[#211816] transition-colors hover:border-[#211816] dark:border-[#39312C] dark:text-[#F7EFE6]"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Message creator</span>
              </button>
            )}

            {isOwner && onEditArtwork && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditArtwork(artwork);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8DDD3] px-3.5 py-2 text-xs font-medium text-[#211816] transition-colors hover:border-[#F04432] dark:border-[#39312C] dark:text-[#F7EFE6] dark:hover:border-[#FF624C]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit</span>
              </button>
            )}

            {isOwner && onDeleteArtwork && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8DDD3] px-3.5 py-2 text-xs font-medium text-[#756A64] transition-colors hover:border-[#F04432] hover:text-[#F04432] dark:border-[#39312C] dark:text-[#B9ACA3] dark:hover:text-[#FF624C]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}

            {!isOwner && (
              <button
                type="button"
                onClick={() => {
                  setShowReport((v) => !v);
                  setReportFeedback('');
                }}
                className="ml-auto inline-flex items-center gap-1 text-xs text-[#756A64] hover:text-[#F04432] dark:text-[#B9ACA3] dark:hover:text-[#FF624C]"
              >
                <Flag className="h-3.5 w-3.5" />
                <span>Report</span>
              </button>
            )}
          </div>

          {isOwner && confirmDelete && onDeleteArtwork && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F04432]/40 bg-[#F04432]/[0.07] p-3.5 text-xs dark:border-[#FF624C]/40 dark:bg-[#FF624C]/[0.1]">
              <span className="font-medium">Delete this artwork permanently?</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-lg border border-[#E8DDD3] bg-white px-3 py-1.5 font-medium dark:border-[#39312C] dark:bg-[#24201D]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={async () => {
                    setDeleting(true);
                    try {
                      await onDeleteArtwork(artwork.id);
                      onClose();
                    } finally {
                      setDeleting(false);
                    }
                  }}
                  className="rounded-lg bg-[#F04432] px-3 py-1.5 font-semibold text-white disabled:opacity-50 dark:bg-[#FF624C] dark:text-[#171412]"
                >
                  {deleting ? 'Deleting...' : 'Confirm delete'}
                </button>
              </div>
            </div>
          )}

          {showCollections && (
            <div className="mt-4 rounded-xl border border-[#E8DDD3] bg-[#F7EFE6] p-4 dark:border-[#39312C] dark:bg-[#171412]">
              <div className="text-xs font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                Save to collection
              </div>
              {!currentUser ? (
                <p className="mt-2 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                  Sign in to save works to a collection.
                </p>
              ) : (
                <>
                  <div className="mt-2.5 space-y-1.5">
                    {myCollections.map((col) => {
                      const saved = col.artworkIds.includes(artwork.id);
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => onToggleSaveToCollection(col.id, artwork.id)}
                          className="flex w-full items-center justify-between rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-left text-xs font-medium dark:border-[#39312C] dark:bg-[#24201D]"
                        >
                          <span>{col.title}</span>
                          <span
                            className={
                              saved
                                ? 'text-[#F04432] dark:text-[#FF624C]'
                                : 'text-[#756A64] dark:text-[#B9ACA3]'
                            }
                          >
                            {saved ? 'Saved' : 'Add'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <form onSubmit={handleCreateCol} className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={newColTitle}
                      onChange={(e) => setNewColTitle(e.target.value)}
                      placeholder="New collection name..."
                      className="flex-1 rounded-lg border border-[#E8DDD3] bg-white px-3 py-1.5 text-xs outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D]"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#211816] px-3 py-1.5 text-xs font-medium text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Create</span>
                    </button>
                  </form>
                  {colError && (
                    <p className="mt-2 text-xs text-[#F04432] dark:text-[#FF624C]">
                      {colError}
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {showReport && (
            <form
              onSubmit={handleReportSubmit}
              className="mt-4 rounded-xl border border-[#E8DDD3] bg-[#F7EFE6] p-4 dark:border-[#39312C] dark:bg-[#171412]"
            >
              <label className="block text-xs font-semibold">Report issue</label>
              <input
                type="text"
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                placeholder="Describe copyright, attribution, or policy issue..."
                className="mt-2 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D]"
              />
              <div className="mt-2.5 flex items-center justify-between">
                <span className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                  {reportFeedback}
                </span>
                <button
                  type="submit"
                  className="rounded-lg bg-[#F04432] px-3 py-1.5 text-xs font-medium text-white"
                >
                  Submit
                </button>
              </div>
            </form>
          )}

          {artwork.description && (
            <p className="mt-5 text-sm leading-relaxed text-[#211816] dark:text-[#F7EFE6]">
              {artwork.description}
            </p>
          )}

          {artwork.processNotes && (
            <div className="mt-5 border-t border-[#E8DDD3] pt-4 dark:border-[#39312C]">
              <h3 className="text-xs font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                Process notes
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
                {artwork.processNotes}
              </p>
            </div>
          )}

          <dl className="mt-5 divide-y divide-[#E8DDD3] border-y border-[#E8DDD3] text-xs dark:divide-[#39312C] dark:border-[#39312C]">
            {detectedSpecParts.length > 0 && (
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#756A64] dark:text-[#B9ACA3]">Media details</dt>
                <dd className="text-right font-medium">{detectedSpecParts.join(' · ')}</dd>
              </div>
            )}
            {artwork.materialsUsed && artwork.materialsUsed.length > 0 && (
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#756A64] dark:text-[#B9ACA3]">Materials</dt>
                <dd className="text-right font-medium">
                  {artwork.materialsUsed.join(' · ')}
                </dd>
              </div>
            )}
            {artwork.toolsUsed && artwork.toolsUsed.length > 0 && (
              <div className="flex justify-between gap-4 py-2.5">
                <dt className="text-[#756A64] dark:text-[#B9ACA3]">Tools</dt>
                <dd className="text-right font-medium">
                  {artwork.toolsUsed.join(' · ')}
                </dd>
              </div>
            )}
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="shrink-0 text-[#756A64] dark:text-[#B9ACA3]">Tags</dt>
              <dd className="flex flex-wrap justify-end gap-1.5">
                {artwork.tags.length > 0 ? (
                  artwork.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded border border-[#E8DDD3] bg-[#F7EFE6] px-2 py-0.5 font-medium dark:border-[#39312C] dark:bg-[#171412]"
                    >
                      #{tag}
                    </span>
                  ))
                ) : (
                  <span className="font-medium">Original</span>
                )}
              </dd>
            </div>
          </dl>

          {/* Comments & Critique */}
          <div className="mt-6">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#756A64] dark:text-[#B9ACA3]">
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Notes & Critique ({artworkComments.length})</span>
            </div>

            <form onSubmit={handleSubmitComment} className="mt-3 space-y-2">
              <textarea
                rows={2}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={
                  currentUser
                    ? 'Leave a note or critique...'
                    : 'Sign in to leave a note...'
                }
                className="w-full resize-none rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#171412]"
              />
              {commentError && (
                <p className="text-xs text-[#F04432] dark:text-[#FF624C]">
                  {commentError}
                </p>
              )}
              <div className="flex items-center justify-between">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                  <input
                    type="checkbox"
                    checked={isCritique}
                    onChange={(e) => setIsCritique(e.target.checked)}
                    className="accent-[#F04432]"
                  />
                  <span>Mark as critique</span>
                </label>
                <button
                  type="submit"
                  disabled={submitting || !commentText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#211816] px-3.5 py-1.5 text-xs font-medium text-[#F7EFE6] disabled:opacity-40 dark:bg-[#F7EFE6] dark:text-[#171412]"
                >
                  <Send className="h-3 w-3" />
                  <span>Post</span>
                </button>
              </div>
            </form>

            <div className="mt-4 space-y-3">
              {artworkComments.map((comment) => {
                const author = profiles.find((p) => p.id === comment.authorId);
                return (
                  <div
                    key={comment.id}
                    className="border-b border-[#E8DDD3] pb-3 last:border-b-0 dark:border-[#39312C]"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">
                        {author?.displayName || 'Member'}
                      </span>
                      <span className="text-[#756A64] dark:text-[#B9ACA3]">
                        {comment.isCritique ? 'Critique · ' : ''}
                        {new Date(comment.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
                      {comment.body}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
