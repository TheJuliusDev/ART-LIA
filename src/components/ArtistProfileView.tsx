import {
  ArrowLeft,
  Award,
  Ban,
  Briefcase,
  Edit3,
  ExternalLink,
  FileText,
  Flag,
  MapPin,
  MessageSquare,
  Plus,
  Send,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { sanitizeClientUrl } from '../lib/api';
import { ArtworkVisual } from './ArtworkVisual';
import type {
  Artwork,
  AvailabilityStatus,
  CatalogOption,
  Discipline,
  Profile,
} from '../types/artelia';

interface ArtistProfileViewProps {
  profile: Profile;
  artworks: Artwork[];
  disciplines: Discipline[];
  isOwnProfile: boolean;
  isFollowing: boolean;
  isBlocked: boolean;
  onBack: () => void;
  onSelectArtwork: (artwork: Artwork) => void;
  onToggleFollow: (profileId: string) => void;
  onToggleBlock: (profileId: string) => void;
  onReportProfile: (profileId: string, reason: string) => Promise<void>;
  onOpenMessage: (profileId: string) => void;
  onSubmitCommission: (payload: {
    artistId: string;
    projectTitle: string;
    projectBrief: string;
    budgetRange: string;
    timeline: string;
    requirements: string;
  }) => Promise<void>;
  onOpenProfileSetup: (initialStep?: number) => void;
  onOpenPublish: () => void;
  onEditArtwork?: (artwork: Artwork) => void;
}

const AVAILABILITY_TEXT: Record<AvailabilityStatus, string> = {
  open_to_commissions: 'Open to commissions',
  available_for_hire: 'Available for hire',
  curating_and_hiring: 'Curating & hiring',
  studio_focus: 'In studio',
};

function renderAttributeChips(
  names: string[],
  items?: CatalogOption[],
) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {names.map((label) => {
        const meta = items?.find(
          (i) => i.name.toLowerCase() === label.toLowerCase() || i.slug === label,
        );
        const displayName = meta?.name || label;
        const isCustom = Boolean(meta?.isCustom);
        return (
          <span
            key={label}
            className="inline-flex items-center gap-1 rounded-md border border-[#E8DDD3] bg-white px-2.5 py-1 text-xs font-medium text-[#211816] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6]"
          >
            <span>{displayName}</span>
            {isCustom && (
              <span className="text-[10px] font-normal text-[#F04432] dark:text-[#FF624C]">
                custom
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

export function ArtistProfileView({
  profile,
  artworks,
  disciplines,
  isOwnProfile,
  isFollowing,
  isBlocked,
  onBack,
  onSelectArtwork,
  onToggleFollow,
  onToggleBlock,
  onReportProfile,
  onOpenMessage,
  onSubmitCommission,
  onOpenProfileSetup,
  onOpenPublish,
  onEditArtwork,
}: ArtistProfileViewProps) {
  const [showCommissionForm, setShowCommissionForm] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [coverError, setCoverError] = useState(false);
  const [reporting, setReporting] = useState(false);

  const [projectTitle, setProjectTitle] = useState('');
  const [projectBrief, setProjectBrief] = useState('');
  const [budgetRange, setBudgetRange] = useState('€5,000 – €12,000');
  const [timeline, setTimeline] = useState('8 weeks');
  const [requirements, setRequirements] = useState('');
  const [sendingCommission, setSendingCommission] = useState(false);
  const [commissionSent, setCommissionSent] = useState('');
  const [commissionError, setCommissionError] = useState('');

  useEffect(() => {
    setShowCommissionForm(false);
    setAvatarError(false);
    setCoverError(false);
    setCommissionSent('');
    setCommissionError('');
  }, [profile.id, profile.avatarUrl, profile.coverUrl]);

  const artistWorks = artworks.filter(
    (a) =>
      a.artistId === profile.id &&
      (isOwnProfile || a.visibility === 'public'),
  );

  const safeWebsiteUrl = sanitizeClientUrl(profile.websiteUrl);
  const safeAvatarUrl = sanitizeClientUrl(profile.avatarUrl);
  const safeCoverUrl = sanitizeClientUrl(profile.coverUrl);
  const trimmedLocation = profile.location.trim();

  const disciplineDisplayItems: CatalogOption[] =
    profile.disciplineItems && profile.disciplineItems.length > 0
      ? profile.disciplineItems
      : profile.disciplines.map((slug) => {
          const found = disciplines.find((d) => d.slug === slug);
          return (
            found || {
              id: slug,
              slug,
              name: slug.replace(/-/g, ' '),
              isCustom: false,
            }
          );
        });

  const handleSendCommission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBlocked || sendingCommission) return;
    setCommissionError('');
    setCommissionSent('');
    setSendingCommission(true);
    try {
      await onSubmitCommission({
        artistId: profile.id,
        projectTitle: projectTitle.trim(),
        projectBrief: projectBrief.trim(),
        budgetRange: budgetRange.trim(),
        timeline: timeline.trim(),
        requirements: requirements.trim(),
      });
      setProjectTitle('');
      setProjectBrief('');
      setRequirements('');
      setCommissionSent('Commission request sent.');
    } catch (err) {
      setCommissionError(
        err instanceof Error ? err.message : 'Unable to send commission request.',
      );
    } finally {
      setSendingCommission(false);
    }
  };

  const handleReport = async () => {
    if (reporting) return;
    setReporting(true);
    try {
      await onReportProfile(profile.id, 'Profile review requested by member.');
    } finally {
      setReporting(false);
    }
  };

  const hasPracticeSection =
    disciplineDisplayItems.length > 0 ||
    profile.skills.length > 0 ||
    (profile.materials && profile.materials.length > 0) ||
    profile.tools.length > 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 pb-24 sm:px-6 lg:px-8">
      <div className="mb-8">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-[#E8DDD3] bg-white px-3.5 py-2 text-xs font-medium text-[#211816] transition-colors hover:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6] dark:hover:border-[#FF624C]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to creators</span>
        </button>
      </div>

      {safeCoverUrl && !coverError && (
        <div className="mb-6 h-40 w-full overflow-hidden rounded-2xl border border-[#E8DDD3] sm:h-52 dark:border-[#39312C]">
          <img
            src={safeCoverUrl}
            alt={`${profile.displayName} studio cover`}
            onError={() => setCoverError(true)}
            className="h-full w-full object-cover"
          />
        </div>
      )}

      <div className="flex flex-col justify-between gap-6 border-b border-[#E8DDD3] pb-8 md:flex-row md:items-end dark:border-[#39312C]">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#E8DDD3] bg-[#211816] text-2xl font-semibold text-[#F7EFE6] sm:h-28 sm:w-28 dark:border-[#39312C] dark:bg-[#F7EFE6] dark:text-[#171412]">
            {safeAvatarUrl && !avatarError ? (
              <img
                src={safeAvatarUrl}
                alt={profile.displayName}
                onError={() => setAvatarError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              profile.displayName.slice(0, 2).toUpperCase() || 'AR'
            )}
          </div>

          <div>
            <div className="text-xs font-medium text-[#F04432] dark:text-[#FF624C]">
              {AVAILABILITY_TEXT[profile.availabilityStatus]}
              {profile.isEmerging ? ' · Emerging creator' : ''}
            </div>
            <h1 className="mt-1 font-editorial text-4xl text-[#211816] sm:text-5xl dark:text-[#F7EFE6]">
              {profile.displayName}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#756A64] dark:text-[#B9ACA3]">
              <span>@{profile.username}</span>
              {trimmedLocation && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{trimmedLocation}</span>
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {profile.followerCount.toLocaleString()}{' '}
                {profile.followerCount === 1 ? 'follower' : 'followers'} ·{' '}
                {profile.followingCount.toLocaleString()} following
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isOwnProfile ? (
            <>
              <button
                type="button"
                onClick={() => onOpenProfileSetup(0)}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E8DDD3] bg-white px-4 text-xs font-medium text-[#211816] transition-colors hover:border-[#211816]/40 dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6]"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>Edit profile</span>
              </button>
              <button
                type="button"
                onClick={onOpenPublish}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#F04432] px-4 text-xs font-medium text-white transition-colors hover:bg-[#d83827] dark:bg-[#FF624C] dark:text-[#171412]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Share work</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={isBlocked}
                onClick={() => onToggleFollow(profile.id)}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-4 text-xs font-medium disabled:opacity-45 ${
                  isFollowing
                    ? 'border-[#211816] bg-[#211816] text-[#F7EFE6] dark:border-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                    : 'border-[#E8DDD3] bg-white text-[#211816] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6]'
                }`}
              >
                {isFollowing ? (
                  <UserCheck className="h-3.5 w-3.5" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" />
                )}
                <span>{isFollowing ? 'Following' : 'Follow'}</span>
              </button>

              <button
                type="button"
                disabled={isBlocked}
                onClick={() => onOpenMessage(profile.id)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E8DDD3] bg-white px-4 text-xs font-medium text-[#211816] disabled:opacity-45 dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#F7EFE6]"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Message</span>
              </button>

              <button
                type="button"
                disabled={isBlocked}
                onClick={() => {
                  setShowCommissionForm((v) => !v);
                  setCommissionSent('');
                  setCommissionError('');
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#F04432] px-4 text-xs font-medium text-white disabled:opacity-45 dark:bg-[#FF624C] dark:text-[#171412]"
              >
                <span>Commission</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleBlock(profile.id)}
                aria-label={isBlocked ? 'Unblock user' : 'Block user'}
                title={isBlocked ? 'Unblock user' : 'Block user'}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                  isBlocked
                    ? 'border-[#F04432] bg-[#F04432]/[0.09] text-[#F04432] dark:border-[#FF624C] dark:bg-[#FF624C]/[0.14] dark:text-[#FF624C]'
                    : 'border-[#E8DDD3] bg-white text-[#756A64] hover:text-[#F04432] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3]'
                }`}
              >
                <Ban className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                disabled={reporting}
                onClick={handleReport}
                aria-label="Report profile"
                title="Report profile"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8DDD3] bg-white text-[#756A64] hover:text-[#F04432] disabled:opacity-50 dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3]"
              >
                <Flag className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {isOwnProfile && !profile.profileCompleted && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E8DDD3] bg-white px-5 py-4 dark:border-[#39312C] dark:bg-[#24201D]">
          <div>
            <div className="text-sm font-semibold">
              Finish shaping your studio profile
            </div>
            <p className="mt-0.5 text-xs text-[#756A64] dark:text-[#B9ACA3]">
              Add your disciplines, skills, materials, tools, or exhibitions whenever you are ready.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenProfileSetup(1)}
            className="rounded-lg bg-[#211816] px-4 py-2 text-xs font-medium text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]"
          >
            Complete profile
          </button>
        </div>
      )}

      {isBlocked && !isOwnProfile && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F04432]/30 bg-[#F04432]/[0.06] px-4 py-3 text-xs text-[#211816] dark:border-[#FF624C]/35 dark:bg-[#FF624C]/[0.1] dark:text-[#F7EFE6]">
          <span>You blocked this account. Unblock to follow, message, or commission.</span>
          <button
            type="button"
            onClick={() => onToggleBlock(profile.id)}
            className="font-semibold text-[#F04432] hover:underline dark:text-[#FF624C]"
          >
            Unblock
          </button>
        </div>
      )}

      {showCommissionForm && !isOwnProfile && !isBlocked && (
        <form
          onSubmit={handleSendCommission}
          className="mt-8 rounded-2xl border border-[#E8DDD3] bg-white p-6 dark:border-[#39312C] dark:bg-[#24201D]"
        >
          <h2 className="font-editorial text-2xl">
            Commission {profile.displayName}
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold">Project title</label>
              <input
                required
                type="text"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                placeholder="e.g. Lobby wall relief"
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#171412]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Budget</label>
              <input
                required
                type="text"
                value={budgetRange}
                onChange={(e) => setBudgetRange(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#171412]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Timeline</label>
              <input
                required
                type="text"
                value={timeline}
                onChange={(e) => setTimeline(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#171412]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold">Project brief</label>
              <textarea
                required
                rows={3}
                value={projectBrief}
                onChange={(e) => setProjectBrief(e.target.value)}
                placeholder="Describe the space, concept, and deliverables..."
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#171412]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Requirements</label>
              <textarea
                rows={3}
                value={requirements}
                onChange={(e) => setRequirements(e.target.value)}
                placeholder="Size, materials, format..."
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm dark:border-[#39312C] dark:bg-[#171412]"
              />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#F04432] dark:text-[#FF624C]">
              {commissionError || commissionSent}
            </span>
            <button
              type="submit"
              disabled={sendingCommission}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F04432] px-5 py-2.5 text-xs font-semibold text-white disabled:opacity-50 dark:bg-[#FF624C] dark:text-[#171412]"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{sendingCommission ? 'Sending...' : 'Send request'}</span>
            </button>
          </div>
        </form>
      )}

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <aside className="space-y-8 lg:col-span-4">
          {/* About & Links */}
          <div>
            <h2 className="text-xs font-semibold text-[#756A64] dark:text-[#B9ACA3]">
              About
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#211816] dark:text-[#F7EFE6]">
              {profile.bio.trim() || 'No bio added yet.'}
            </p>

            {(safeWebsiteUrl || (profile.socialLinks && profile.socialLinks.length > 0)) && (
              <div className="mt-3 flex flex-wrap gap-3">
                {safeWebsiteUrl && (
                  <a
                    href={safeWebsiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
                  >
                    <span>Website</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {profile.socialLinks?.map((sl) => {
                  const safeSl = sanitizeClientUrl(sl.url);
                  if (!safeSl) return null;
                  return (
                    <a
                      key={sl.id}
                      href={safeSl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#211816] hover:text-[#F04432] hover:underline dark:text-[#F7EFE6] dark:hover:text-[#FF624C]"
                    >
                      <span>{sl.platform}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  );
                })}
              </div>
            )}
          </div>

          {/* Practice, Materials & Tools */}
          {hasPracticeSection && (
            <div className="border-t border-[#E8DDD3] pt-6 dark:border-[#39312C]">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                  Practice, materials & tools
                </h2>
                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={() => onOpenProfileSetup(1)}
                    className="text-xs font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
                  >
                    Edit
                  </button>
                )}
              </div>

              <dl className="mt-3 space-y-4 text-sm">
                {disciplineDisplayItems.length > 0 && (
                  <div>
                    <dt className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                      Disciplines
                    </dt>
                    <dd>
                      {renderAttributeChips(
                        disciplineDisplayItems.map((d) => d.name),
                        disciplineDisplayItems,
                      )}
                    </dd>
                  </div>
                )}

                {profile.skills.length > 0 && (
                  <div>
                    <dt className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                      Skills
                    </dt>
                    <dd>{renderAttributeChips(profile.skills, profile.skillItems)}</dd>
                  </div>
                )}

                {profile.materials && profile.materials.length > 0 && (
                  <div>
                    <dt className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                      Materials
                    </dt>
                    <dd>
                      {renderAttributeChips(profile.materials, profile.materialItems)}
                    </dd>
                  </div>
                )}

                {profile.tools.length > 0 && (
                  <div>
                    <dt className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                      Tools & software
                    </dt>
                    <dd>{renderAttributeChips(profile.tools, profile.toolItems)}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}

          {/* Achievements */}
          {(profile.achievements.length > 0 || isOwnProfile) && (
            <div className="border-t border-[#E8DDD3] pt-6 dark:border-[#39312C]">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                  Exhibitions, awards & achievements
                </h2>
                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={() => onOpenProfileSetup(3)}
                    className="text-xs font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
                  >
                    Manage
                  </button>
                )}
              </div>

              {profile.achievements.length === 0 ? (
                <p className="mt-3 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                  No exhibitions, certifications, or awards added yet.
                </p>
              ) : (
                <ul className="mt-3 space-y-4">
                  {profile.achievements.map((ach) => {
                    const safeEv = sanitizeClientUrl(ach.evidenceUrl);
                    const safeCert = sanitizeClientUrl(ach.certificateUrl);
                    return (
                      <li key={ach.id} className="flex items-start gap-2.5 text-sm">
                        <Award className="mt-0.5 h-4 w-4 shrink-0 text-[#F04432] dark:text-[#FF624C]" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium">{ach.title}</span>
                            <span className="rounded border border-[#E8DDD3] px-1.5 py-0.5 text-[10px] capitalize text-[#756A64] dark:border-[#39312C] dark:text-[#B9ACA3]">
                              {ach.achievementType}
                            </span>
                          </div>
                          <div className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                            {ach.institution} · {ach.yearOrDate || ach.year}
                          </div>
                          {ach.description && (
                            <p className="mt-1 text-xs leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
                              {ach.description}
                            </p>
                          )}
                          {(safeEv || safeCert) && (
                            <div className="mt-1.5 flex flex-wrap gap-3 text-[11px]">
                              {safeEv && (
                                <a
                                  href={safeEv}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  <span>Evidence</span>
                                </a>
                              )}
                              {safeCert && (
                                <a
                                  href={safeCert}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
                                >
                                  <FileText className="h-3 w-3" />
                                  <span>Certificate</span>
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* Experience & Studio Notes */}
          {((profile.experiences && profile.experiences.length > 0) ||
            Boolean(profile.creativeNotes?.trim())) && (
            <div className="border-t border-[#E8DDD3] pt-6 dark:border-[#39312C]">
              <h2 className="text-xs font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                Experience & background
              </h2>
              {profile.experiences && profile.experiences.length > 0 && (
                <ul className="mt-3 space-y-3">
                  {profile.experiences.map((exp) => (
                    <li key={exp.id} className="flex items-start gap-2.5 text-sm">
                      <Briefcase className="mt-0.5 h-4 w-4 shrink-0 text-[#756A64] dark:text-[#B9ACA3]" />
                      <div>
                        <div className="font-medium">
                          {exp.role}
                          {exp.organization ? ` · ${exp.organization}` : ''}
                        </div>
                        {exp.period && (
                          <div className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                            {exp.period}
                          </div>
                        )}
                        {exp.description && (
                          <p className="mt-1 text-xs leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
                            {exp.description}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {profile.creativeNotes?.trim() && (
                <p className="mt-3 text-xs leading-relaxed text-[#756A64] dark:text-[#B9ACA3]">
                  {profile.creativeNotes}
                </p>
              )}
            </div>
          )}
        </aside>

        <div className="lg:col-span-8">
          <div className="flex items-center justify-between border-b border-[#E8DDD3] pb-4 dark:border-[#39312C]">
            <h2 className="font-editorial text-3xl">
              Works ({artistWorks.length})
            </h2>
          </div>

          {artistWorks.length === 0 ? (
            <div className="mt-8 rounded-xl border border-[#E8DDD3] bg-white p-10 text-center text-sm text-[#756A64] dark:border-[#39312C] dark:bg-[#24201D] dark:text-[#B9ACA3]">
              No works shared yet.
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
              {artistWorks.map((work) => {
                const media = work.media[0];
                const metaLabel =
                  media?.width && media?.height
                    ? `${media.width} × ${media.height} px · `
                    : work.dimensionsOrSpec
                      ? `${work.dimensionsOrSpec} · `
                      : '';
                return (
                  <article
                    key={work.id}
                    className="group overflow-hidden rounded-xl border border-[#E8DDD3] bg-white dark:border-[#39312C] dark:bg-[#24201D]"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectArtwork(work)}
                      className="block w-full text-left"
                    >
                      <ArtworkVisual artwork={work} />
                    </button>
                    <div className="flex items-start justify-between gap-2 p-4">
                      <button
                        type="button"
                        onClick={() => onSelectArtwork(work)}
                        className="min-w-0 text-left"
                      >
                        <div className="truncate text-base font-medium group-hover:text-[#F04432] dark:group-hover:text-[#FF624C]">
                          {work.title}
                        </div>
                        <div className="mt-1 text-xs capitalize text-[#756A64] dark:text-[#B9ACA3]">
                          {work.categoryItems && work.categoryItems.length > 0
                            ? work.categoryItems.map((c) => c.name).join(' · ')
                            : work.disciplineName || work.disciplineSlug.replace(/-/g, ' ')}{' '}
                          · {metaLabel}
                          {work.yearCreated}
                          {work.visibility !== 'public' ? ` · ${work.visibility}` : ''}
                        </div>
                      </button>

                      {isOwnProfile && onEditArtwork && (
                        <button
                          type="button"
                          onClick={() => onEditArtwork(work)}
                          aria-label={`Edit ${work.title}`}
                          className="shrink-0 rounded-lg border border-[#E8DDD3] p-1.5 text-[#756A64] hover:border-[#F04432] hover:text-[#F04432] dark:border-[#39312C] dark:text-[#B9ACA3] dark:hover:text-[#FF624C]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
