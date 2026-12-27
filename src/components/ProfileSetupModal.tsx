import {
  Award,
  Briefcase,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  ImagePlus,
  Link2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { atelierApi, sanitizeClientUrl } from '../lib/api';
import { CreatableMultiSelect } from './CreatableMultiSelect';
import type {
  Achievement,
  AchievementType,
  AtelierCatalog,
  AvailabilityStatus,
  ExperienceItem,
  Profile,
  SocialLink,
} from '../types/artelia';

interface ProfileSetupModalProps {
  isOpen: boolean;
  mode: 'onboarding' | 'edit';
  initialStep?: number;
  profile: Profile;
  catalog: AtelierCatalog;
  onClose: () => void;
  onSaveProfile: (patch: Partial<Profile>) => Promise<void>;
  // Called after a successful save in onboarding mode so the app can mark
  // onboarding as completed against the user's database record.
  onComplete?: () => Promise<void>;
}

const STEPS = [
  { id: 'basics', label: 'Basics & links' },
  { id: 'practice', label: 'Disciplines & skills' },
  { id: 'materials', label: 'Materials & tools' },
  { id: 'recognition', label: 'Awards & experience' },
  { id: 'review', label: 'Review' },
] as const;

const SOCIAL_PLATFORMS = [
  'Instagram',
  'Behance',
  'LinkedIn',
  'YouTube',
  'Vimeo',
  'X / Twitter',
  'Are.na',
  'Substack',
  'SoundCloud',
  'GitHub',
  'Portfolio',
];

const ACHIEVEMENT_TYPES: Array<{ value: AchievementType; label: string }> = [
  { value: 'exhibition', label: 'Exhibition' },
  { value: 'award', label: 'Award' },
  { value: 'certification', label: 'Certification' },
  { value: 'competition', label: 'Competition' },
  { value: 'publication', label: 'Publication' },
  { value: 'residency', label: 'Residency' },
  { value: 'milestone', label: 'Milestone' },
  { value: 'other', label: 'Other recognition' },
];

const IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const CERT_MIME = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

function normalizeUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return sanitizeClientUrl(trimmed);
  }
  return sanitizeClientUrl(`https://${trimmed}`);
}

export function ProfileSetupModal({
  isOpen,
  mode,
  initialStep = 0,
  profile,
  catalog,
  onClose,
  onSaveProfile,
  onComplete,
}: ProfileSetupModalProps) {
  const [step, setStep] = useState(initialStep);

  // Step 0: Basics
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl);
  const [coverUrl, setCoverUrl] = useState(profile.coverUrl);
  const [avatarPublicId, setAvatarPublicId] = useState(
    profile.avatarPublicId || '',
  );
  const [coverPublicId, setCoverPublicId] = useState(
    profile.coverPublicId || '',
  );
  const [location, setLocation] = useState(profile.location);
  const [bio, setBio] = useState(profile.bio);
  const [availabilityStatus, setAvailabilityStatus] = useState<AvailabilityStatus>(
    profile.availabilityStatus,
  );
  const [websiteUrl, setWebsiteUrl] = useState(profile.websiteUrl);
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>(profile.socialLinks || []);
  const [newSocialPlatform, setNewSocialPlatform] = useState('Instagram');
  const [newSocialUrl, setNewSocialUrl] = useState('');

  // Step 1 & 2: Multi-select
  const [selectedDisciplines, setSelectedDisciplines] = useState<string[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [selectedMaterials, setSelectedMaterials] = useState<string[]>([]);
  const [selectedTools, setSelectedTools] = useState<string[]>([]);

  // Step 3: Achievements & Experience
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [editingAchId, setEditingAchId] = useState<string | null>(null);
  const [showAchForm, setShowAchForm] = useState(false);
  const [achTitle, setAchTitle] = useState('');
  const [achType, setAchType] = useState<AchievementType>('exhibition');
  const [achInstitution, setAchInstitution] = useState('');
  const [achYearOrDate, setAchYearOrDate] = useState(String(new Date().getFullYear()));
  const [achDescription, setAchDescription] = useState('');
  const [achEvidenceUrl, setAchEvidenceUrl] = useState('');
  const [achCertificateUrl, setAchCertificateUrl] = useState('');
  const [achError, setAchError] = useState('');

  const [experiences, setExperiences] = useState<ExperienceItem[]>([]);
  const [showExpForm, setShowExpForm] = useState(false);
  const [expRole, setExpRole] = useState('');
  const [expOrg, setExpOrg] = useState('');
  const [expPeriod, setExpPeriod] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [creativeNotes, setCreativeNotes] = useState('');

  // Status
  const [uploadingField, setUploadingField] = useState<'avatar' | 'cover' | 'cert' | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setStep(Math.max(0, Math.min(STEPS.length - 1, initialStep)));
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setAvatarUrl(profile.avatarUrl);
    setCoverUrl(profile.coverUrl);
    setAvatarPublicId(profile.avatarPublicId || '');
    setCoverPublicId(profile.coverPublicId || '');
    setLocation(profile.location);
    setBio(profile.bio);
    setAvailabilityStatus(profile.availabilityStatus);
    setWebsiteUrl(profile.websiteUrl);
    setSocialLinks(profile.socialLinks || []);

    const discNames =
      profile.disciplineItems && profile.disciplineItems.length > 0
        ? profile.disciplineItems.map((d) => d.name)
        : profile.disciplines.map(
            (slug) => catalog.disciplines.find((d) => d.slug === slug)?.name || slug,
          );
    setSelectedDisciplines(discNames);
    setSelectedSkills(profile.skills || []);
    setSelectedMaterials(profile.materials || []);
    setSelectedTools(profile.tools || []);
    setAchievements(profile.achievements || []);
    setExperiences(profile.experiences || []);
    setCreativeNotes(profile.creativeNotes || '');

    setShowAchForm(false);
    setEditingAchId(null);
    setShowExpForm(false);
    setError('');
    setAchError('');
  }, [isOpen, initialStep, profile, catalog.disciplines]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleUploadImage = async (
    file: File | undefined,
    target: 'avatar' | 'cover' | 'cert',
  ) => {
    if (!file) return;
    setError('');
    setAchError('');
    const allowed = target === 'cert' ? CERT_MIME : IMAGE_MIME;
    if (!allowed.includes(file.type)) {
      const msg =
        target === 'cert'
          ? 'Allowed formats: JPG, PNG, WEBP, or PDF.'
          : 'Allowed image formats: JPG, PNG, WEBP, or GIF.';
      if (target === 'cert') setAchError(msg);
      else setError(msg);
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      const msg = 'File must be 10 MB or smaller.';
      if (target === 'cert') setAchError(msg);
      else setError(msg);
      return;
    }

    setUploadingField(target);
    try {
      const base64 = await readFileAsDataUrl(file);
      const uploaded = await atelierApi.uploadMedia(file.type, base64);
      if (target === 'avatar') {
        if (avatarPublicId && avatarPublicId !== uploaded.publicId) {
          void atelierApi
            .deleteMedia(avatarPublicId, 'image/jpeg')
            .catch(() => {});
        }
        setAvatarUrl(uploaded.url);
        setAvatarPublicId(uploaded.publicId || '');
      } else if (target === 'cover') {
        if (coverPublicId && coverPublicId !== uploaded.publicId) {
          void atelierApi
            .deleteMedia(coverPublicId, 'image/jpeg')
            .catch(() => {});
        }
        setCoverUrl(uploaded.url);
        setCoverPublicId(uploaded.publicId || '');
      } else {
        setAchCertificateUrl(uploaded.url);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      if (target === 'cert') setAchError(msg);
      else setError(msg);
    } finally {
      setUploadingField(null);
    }
  };

  const handleAddSocialLink = () => {
    setError('');
    const cleanPlatform = newSocialPlatform.trim();
    const cleanUrl = normalizeUrlInput(newSocialUrl);
    if (!cleanPlatform || !cleanUrl) {
      setError('Enter a valid http:// or https:// social link URL.');
      return;
    }
    if (
      socialLinks.some(
        (sl) => sl.url.toLowerCase() === cleanUrl.toLowerCase(),
      )
    ) {
      setError('This link is already added.');
      return;
    }
    setSocialLinks((prev) => [
      ...prev,
      {
        id: `sl-${Date.now().toString(36)}`,
        platform: cleanPlatform,
        url: cleanUrl,
      },
    ]);
    setNewSocialUrl('');
  };

  const openNewAchievementForm = () => {
    setEditingAchId(null);
    setAchTitle('');
    setAchType('exhibition');
    setAchInstitution('');
    setAchYearOrDate(String(new Date().getFullYear()));
    setAchDescription('');
    setAchEvidenceUrl('');
    setAchCertificateUrl('');
    setAchError('');
    setShowAchForm(true);
  };

  const openEditAchievementForm = (ach: Achievement) => {
    setEditingAchId(ach.id);
    setAchTitle(ach.title);
    setAchType(ach.achievementType);
    setAchInstitution(ach.institution);
    setAchYearOrDate(ach.yearOrDate || String(ach.year));
    setAchDescription(ach.description || '');
    setAchEvidenceUrl(ach.evidenceUrl || '');
    setAchCertificateUrl(ach.certificateUrl || '');
    setAchError('');
    setShowAchForm(true);
  };

  const handleCommitAchievement = () => {
    setAchError('');
    const title = achTitle.trim();
    if (title.length < 2) {
      setAchError('Please enter an achievement title (2+ characters).');
      return;
    }
    let cleanEvidence = '';
    if (achEvidenceUrl.trim()) {
      cleanEvidence = normalizeUrlInput(achEvidenceUrl);
      if (!cleanEvidence) {
        setAchError('Evidence URL must be a valid http:// or https:// link.');
        return;
      }
    }
    const cleanDate = achYearOrDate.trim() || String(new Date().getFullYear());
    const yearMatch = cleanDate.match(/(19|20)\d{2}/);
    const parsedYear = yearMatch ? Number(yearMatch[0]) : new Date().getFullYear();

    const nextItem: Achievement = {
      id: editingAchId || `ach-${Date.now().toString(36)}`,
      profileId: profile.id,
      title,
      achievementType: achType,
      institution: achInstitution.trim() || 'Independent / Self-Issued',
      year: parsedYear,
      yearOrDate: cleanDate,
      description: achDescription.trim(),
      evidenceUrl: cleanEvidence || undefined,
      certificateUrl: achCertificateUrl || undefined,
    };

    if (editingAchId) {
      setAchievements((prev) =>
        prev.map((a) => (a.id === editingAchId ? nextItem : a)),
      );
    } else {
      setAchievements((prev) => [nextItem, ...prev]);
    }
    setShowAchForm(false);
    setEditingAchId(null);
  };

  const handleAddExperience = () => {
    if (!expRole.trim() && !expOrg.trim()) return;
    setExperiences((prev) => [
      {
        id: `exp-${Date.now().toString(36)}`,
        role: expRole.trim() || 'Creative Contributor',
        organization: expOrg.trim() || 'Independent',
        period: expPeriod.trim(),
        description: expDesc.trim(),
      },
      ...prev,
    ]);
    setExpRole('');
    setExpOrg('');
    setExpPeriod('');
    setExpDesc('');
    setShowExpForm(false);
  };

  const handlePersistAll = async () => {
    setError('');
    const cleanName = displayName.trim();
    const cleanUsername = username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');

    if (cleanName.length < 2) {
      setStep(0);
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (cleanUsername.length < 3) {
      setStep(0);
      setError('Username must be at least 3 valid characters (letters, numbers, ., _, -).');
      return;
    }

    let cleanWebsite = '';
    if (websiteUrl.trim()) {
      cleanWebsite = normalizeUrlInput(websiteUrl);
      if (!cleanWebsite) {
        setStep(0);
        setError('Please enter a valid http:// or https:// website URL.');
        return;
      }
    }

    setSaving(true);
    try {
      await onSaveProfile({
        displayName: cleanName,
        username: cleanUsername,
        avatarUrl: sanitizeClientUrl(avatarUrl),
        coverUrl: sanitizeClientUrl(coverUrl),
        avatarPublicId,
        coverPublicId,
        location: location.trim(),
        bio: bio.trim(),
        availabilityStatus,
        websiteUrl: cleanWebsite,
        socialLinks,
        disciplines: selectedDisciplines,
        skills: selectedSkills,
        materials: selectedMaterials,
        tools: selectedTools,
        achievements,
        experiences,
        creativeNotes: creativeNotes.trim(),
      });
      if (mode === 'onboarding' && onComplete) {
        try {
          await onComplete();
        } catch (err) {
          setStep(0);
          setError(
            err instanceof Error
              ? err.message
              : "We couldn't save your information. Your progress hasn't been marked as complete.",
          );
          return;
        }
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const safeAvatar = sanitizeClientUrl(avatarUrl);
  const safeCover = sanitizeClientUrl(coverUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'onboarding' ? 'Set up your profile' : 'Edit profile'}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E8DDD3] bg-[#F7EFE6] text-[#211816] shadow-2xl dark:border-[#39312C] dark:bg-[#171412] dark:text-[#F7EFE6]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#E8DDD3] px-6 py-5 sm:px-8 dark:border-[#39312C]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F04432] dark:text-[#FF624C]">
              {mode === 'onboarding' ? 'Studio Onboarding' : 'Profile Studio'}
            </p>
            <h2 className="mt-1 font-editorial text-3xl leading-tight">
              {mode === 'onboarding'
                ? 'Shape your creative presence'
                : `Edit ${profile.displayName}`}
            </h2>
            <p className="mt-1 text-xs text-[#756A64] dark:text-[#B9ACA3]">
              For visual artists, fashion designers, models, photographers, filmmakers, architects, musicians, performers, and craftspeople. Everything beyond name and username is optional.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-2 text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3] dark:hover:text-[#F7EFE6]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step Navigation */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-[#E8DDD3] bg-white px-4 py-2.5 sm:px-8 dark:border-[#39312C] dark:bg-[#24201D]">
          {STEPS.map((s, idx) => {
            const active = idx === step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(idx)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#211816] text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]'
                    : 'text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3] dark:hover:text-[#F7EFE6]'
                }`}
              >
                <span className="tabular-nums opacity-70">{idx + 1}.</span>
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* Step Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-8">
          {/* STEP 0: BASICS & LINKS */}
          {step === 0 && (
            <div className="space-y-6">
              {/* Avatar & Cover */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E8DDD3] bg-white p-4 dark:border-[#39312C] dark:bg-[#24201D]">
                  <div className="text-xs font-semibold">Profile picture</div>
                  <div className="mt-3 flex items-center gap-3.5">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#E8DDD3] bg-[#211816] text-base font-semibold text-[#F7EFE6] dark:border-[#39312C] dark:bg-[#F7EFE6] dark:text-[#171412]">
                      {safeAvatar ? (
                        <img
                          src={safeAvatar}
                          alt="Profile preview"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        displayName.slice(0, 2).toUpperCase() || 'AR'
                      )}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E8DDD3] px-3 py-1.5 text-xs font-medium hover:border-[#F04432] dark:border-[#39312C] dark:hover:border-[#FF624C]">
                        <Upload className="h-3.5 w-3.5 text-[#F04432] dark:text-[#FF624C]" />
                        <span>
                          {uploadingField === 'avatar' ? 'Uploading...' : 'Upload photo'}
                        </span>
                        <input
                          type="file"
                          accept={IMAGE_MIME.join(',')}
                          onChange={(e) => handleUploadImage(e.target.files?.[0], 'avatar')}
                          className="hidden"
                        />
                      </label>
                      {safeAvatar && (
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              avatarPublicId &&
                              avatarPublicId !== (profile.avatarPublicId || '')
                            ) {
                              void atelierApi
                                .deleteMedia(avatarPublicId, 'image/jpeg')
                                .catch(() => {});
                            }
                            setAvatarUrl('');
                            setAvatarPublicId('');
                          }}
                          className="self-start text-[11px] text-[#756A64] hover:text-[#F04432] dark:text-[#B9ACA3]"
                        >
                          Remove photo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E8DDD3] bg-white p-4 dark:border-[#39312C] dark:bg-[#24201D]">
                  <div className="text-xs font-semibold">Cover image (optional)</div>
                  <div className="mt-3 flex items-center gap-3.5">
                    <div className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#E8DDD3] bg-[#EFE5DA] text-xs text-[#756A64] dark:border-[#39312C] dark:bg-[#171412] dark:text-[#B9ACA3]">
                      {safeCover ? (
                        <img
                          src={safeCover}
                          alt="Cover preview"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ImagePlus className="h-5 w-5 opacity-60" />
                      )}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E8DDD3] px-3 py-1.5 text-xs font-medium hover:border-[#F04432] dark:border-[#39312C] dark:hover:border-[#FF624C]">
                        <Upload className="h-3.5 w-3.5 text-[#F04432] dark:text-[#FF624C]" />
                        <span>
                          {uploadingField === 'cover' ? 'Uploading...' : 'Upload cover'}
                        </span>
                        <input
                          type="file"
                          accept={IMAGE_MIME.join(',')}
                          onChange={(e) => handleUploadImage(e.target.files?.[0], 'cover')}
                          className="hidden"
                        />
                      </label>
                      {safeCover && (
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              coverPublicId &&
                              coverPublicId !== (profile.coverPublicId || '')
                            ) {
                              void atelierApi
                                .deleteMedia(coverPublicId, 'image/jpeg')
                                .catch(() => {});
                            }
                            setCoverUrl('');
                            setCoverPublicId('');
                          }}
                          className="self-start text-[11px] text-[#756A64] hover:text-[#F04432] dark:text-[#B9ACA3]"
                        >
                          Remove cover
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold">Full name *</label>
                  <input
                    required
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Soraia Vane"
                    className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">Username *</label>
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#756A64] dark:text-[#B9ACA3]">
                      @
                    </span>
                    <input
                      required
                      type="text"
                      value={username}
                      onChange={(e) =>
                        setUsername(
                          e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''),
                        )
                      }
                      className="w-full rounded-lg border border-[#E8DDD3] bg-white pl-7 pr-3 py-2 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold">
                    Location (optional)
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Lisbon, Portugal"
                    className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">Availability</label>
                  <select
                    value={availabilityStatus}
                    onChange={(e) =>
                      setAvailabilityStatus(e.target.value as AvailabilityStatus)
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D]"
                  >
                    <option value="open_to_commissions">Open to commissions</option>
                    <option value="available_for_hire">Available for hire</option>
                    <option value="curating_and_hiring">Curating & hiring</option>
                    <option value="studio_focus">In studio</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold">Bio</label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Describe your creative focus, curatorial interest, or what you're looking to collaborate on..."
                  className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold">Website</label>
                <input
                  type="text"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://yourstudio.com"
                  className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D]"
                />
              </div>

              {/* Social Links */}
              <div className="rounded-xl border border-[#E8DDD3] bg-white p-4 dark:border-[#39312C] dark:bg-[#24201D]">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Link2 className="h-3.5 w-3.5 text-[#F04432] dark:text-[#FF624C]" />
                  <span>Social & portfolio links</span>
                </div>

                {socialLinks.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {socialLinks.map((sl) => (
                      <div
                        key={sl.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#171412]"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-semibold">{sl.platform}:</span>{' '}
                          <span className="text-[#756A64] dark:text-[#B9ACA3]">
                            {sl.url}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSocialLinks((prev) => prev.filter((x) => x.id !== sl.id))
                          }
                          aria-label={`Remove ${sl.platform} link`}
                          className="shrink-0 text-[#756A64] hover:text-[#F04432] dark:text-[#B9ACA3]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <select
                    value={newSocialPlatform}
                    onChange={(e) => setNewSocialPlatform(e.target.value)}
                    className="rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs sm:col-span-4 dark:border-[#39312C] dark:bg-[#171412]"
                  >
                    {SOCIAL_PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newSocialUrl}
                    onChange={(e) => setNewSocialUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSocialLink();
                      }
                    }}
                    placeholder="https://instagram.com/yourhandle"
                    className="rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs sm:col-span-6 dark:border-[#39312C] dark:bg-[#171412]"
                  />
                  <button
                    type="button"
                    onClick={handleAddSocialLink}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#E8DDD3] px-3 py-2 text-xs font-semibold hover:border-[#F04432] sm:col-span-2 dark:border-[#39312C]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 1: DISCIPLINES & SKILLS */}
          {step === 1 && (
            <div className="space-y-6">
              <CreatableMultiSelect
                label="Creative disciplines"
                helperText="Select one or more fields — fashion, modelling, photography, illustration, architecture, film, music, dance, craft, or type your own."
                placeholder="Search or type a discipline..."
                options={catalog.disciplines}
                selected={selectedDisciplines}
                onChange={setSelectedDisciplines}
                maxItems={12}
              />

              <CreatableMultiSelect
                label="Skills & specialties"
                helperText="Search suggested skills or add custom specialties (e.g. Styling, Runway Modelling, Set Design, Cinematography)."
                placeholder="e.g. Art direction, Pattern cutting, Lighting..."
                options={catalog.skills}
                selected={selectedSkills}
                onChange={setSelectedSkills}
                maxItems={20}
              />
            </div>
          )}

          {/* STEP 2: MATERIALS & TOOLS */}
          {step === 2 && (
            <div className="space-y-6">
              <CreatableMultiSelect
                label="Materials"
                helperText="Physical, textile, cosmetic, acoustic, or organic materials you work with (fabric, clay, pigment, film, wood...)."
                placeholder="Search or add custom materials..."
                options={catalog.materials}
                selected={selectedMaterials}
                onChange={setSelectedMaterials}
                maxItems={20}
              />

              <CreatableMultiSelect
                label="Tools & software"
                helperText="Software, cameras, sewing machines, instruments, lighting rigs, or studio equipment."
                placeholder="e.g. Blender, Procreate, Lightroom, CLO 3D, Logic Pro..."
                options={catalog.tools}
                selected={selectedTools}
                onChange={setSelectedTools}
                maxItems={20}
              />
            </div>
          )}

          {/* STEP 3: RECOGNITION & EXPERIENCE */}
          {step === 3 && (
            <div className="space-y-6">
              {/* Awards & Achievements */}
              <div className="rounded-xl border border-[#E8DDD3] bg-white p-5 dark:border-[#39312C] dark:bg-[#24201D]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <Award className="h-4 w-4 text-[#F04432] dark:text-[#FF624C]" />
                      <span>Awards, exhibitions & achievements</span>
                    </h3>
                    <p className="mt-0.5 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                      Exhibitions, awards, certifications, competitions, publications, or milestones.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={openNewAchievementForm}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#211816] px-3 py-1.5 text-xs font-medium text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add achievement</span>
                  </button>
                </div>

                {showAchForm && (
                  <div className="mt-4 space-y-3 rounded-xl border border-[#E8DDD3] bg-[#F7EFE6] p-4 dark:border-[#39312C] dark:bg-[#171412]">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold">Title *</label>
                        <input
                          type="text"
                          value={achTitle}
                          onChange={(e) => setAchTitle(e.target.value)}
                          placeholder="e.g. Venice Architecture Biennale Shortlist"
                          className="mt-1 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold">Type</label>
                        <select
                          value={achType}
                          onChange={(e) =>
                            setAchType(e.target.value as AchievementType)
                          }
                          className="mt-1 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                        >
                          {ACHIEVEMENT_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold">
                          Issuing organisation
                        </label>
                        <input
                          type="text"
                          value={achInstitution}
                          onChange={(e) => setAchInstitution(e.target.value)}
                          placeholder="e.g. Kunsthalle Basel"
                          className="mt-1 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold">Year or date</label>
                        <input
                          type="text"
                          value={achYearOrDate}
                          onChange={(e) => setAchYearOrDate(e.target.value)}
                          placeholder="e.g. 2025 or May 2024"
                          className="mt-1 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold">
                        Description (optional)
                      </label>
                      <textarea
                        rows={2}
                        value={achDescription}
                        onChange={(e) => setAchDescription(e.target.value)}
                        placeholder="Brief context or project recognized..."
                        className="mt-1 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-semibold">
                          Evidence URL (optional)
                        </label>
                        <input
                          type="text"
                          value={achEvidenceUrl}
                          onChange={(e) => setAchEvidenceUrl(e.target.value)}
                          placeholder="https://exhibition.org/catalog"
                          className="mt-1 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold">
                          Certificate attachment (optional)
                        </label>
                        <div className="mt-1 flex items-center gap-2">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs font-medium hover:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D]">
                            <Upload className="h-3.5 w-3.5 text-[#F04432] dark:text-[#FF624C]" />
                            <span>
                              {uploadingField === 'cert'
                                ? 'Uploading...'
                                : achCertificateUrl
                                  ? 'Replace file'
                                  : 'Upload PDF / image'}
                            </span>
                            <input
                              type="file"
                              accept={CERT_MIME.join(',')}
                              onChange={(e) =>
                                handleUploadImage(e.target.files?.[0], 'cert')
                              }
                              className="hidden"
                            />
                          </label>
                          {achCertificateUrl && (
                            <button
                              type="button"
                              onClick={() => setAchCertificateUrl('')}
                              className="text-xs text-[#F04432] hover:underline dark:text-[#FF624C]"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {achError && (
                      <p className="text-xs text-[#F04432] dark:text-[#FF624C]">
                        {achError}
                      </p>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowAchForm(false);
                          setEditingAchId(null);
                        }}
                        className="rounded-lg border border-[#E8DDD3] px-3 py-1.5 text-xs font-medium dark:border-[#39312C]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleCommitAchievement}
                        className="rounded-lg bg-[#F04432] px-4 py-1.5 text-xs font-semibold text-white dark:bg-[#FF624C] dark:text-[#171412]"
                      >
                        {editingAchId ? 'Update achievement' : 'Add to profile'}
                      </button>
                    </div>
                  </div>
                )}

                {achievements.length > 0 && (
                  <ul className="mt-4 space-y-2.5">
                    {achievements.map((ach) => (
                      <li
                        key={ach.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] p-3 text-xs dark:border-[#39312C] dark:bg-[#171412]"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#F04432] dark:bg-[#24201D] dark:text-[#FF624C]">
                              {ach.achievementType}
                            </span>
                            <span className="font-semibold text-[#211816] dark:text-[#F7EFE6]">
                              {ach.title}
                            </span>
                          </div>
                          <div className="mt-1 text-[#756A64] dark:text-[#B9ACA3]">
                            {ach.institution} · {ach.yearOrDate || ach.year}
                          </div>
                          {ach.description && (
                            <p className="mt-1 text-[#756A64] dark:text-[#B9ACA3]">
                              {ach.description}
                            </p>
                          )}
                          {(ach.evidenceUrl || ach.certificateUrl) && (
                            <div className="mt-1.5 flex flex-wrap gap-3">
                              {ach.evidenceUrl && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-[#F04432] dark:text-[#FF624C]">
                                  <ExternalLink className="h-3 w-3" /> Evidence attached
                                </span>
                              )}
                              {ach.certificateUrl && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-[#F04432] dark:text-[#FF624C]">
                                  <FileText className="h-3 w-3" /> Certificate attached
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditAchievementForm(ach)}
                            aria-label={`Edit ${ach.title}`}
                            className="rounded p-1 text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3] dark:hover:text-[#F7EFE6]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setAchievements((prev) =>
                                prev.filter((x) => x.id !== ach.id),
                              )
                            }
                            aria-label={`Delete ${ach.title}`}
                            className="rounded p-1 text-[#756A64] hover:text-[#F04432] dark:text-[#B9ACA3]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Experience & Creative Notes */}
              <div className="rounded-xl border border-[#E8DDD3] bg-white p-5 dark:border-[#39312C] dark:bg-[#24201D]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <Briefcase className="h-4 w-4 text-[#F04432] dark:text-[#FF624C]" />
                      <span>Experience & creative background</span>
                    </h3>
                    <p className="mt-0.5 text-xs text-[#756A64] dark:text-[#B9ACA3]">
                      Studio roles, collaborations, teaching, or curatorial experience.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowExpForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8DDD3] px-3 py-1.5 text-xs font-medium hover:border-[#F04432] dark:border-[#39312C]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add experience</span>
                  </button>
                </div>

                {showExpForm && (
                  <div className="mt-4 space-y-3 rounded-xl border border-[#E8DDD3] bg-[#F7EFE6] p-4 dark:border-[#39312C] dark:bg-[#171412]">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        value={expRole}
                        onChange={(e) => setExpRole(e.target.value)}
                        placeholder="Role (e.g. Lead Illustrator)"
                        className="rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                      />
                      <input
                        type="text"
                        value={expOrg}
                        onChange={(e) => setExpOrg(e.target.value)}
                        placeholder="Studio / Organization"
                        className="rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                      />
                      <input
                        type="text"
                        value={expPeriod}
                        onChange={(e) => setExpPeriod(e.target.value)}
                        placeholder="Period (e.g. 2022–Present)"
                        className="rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                      />
                    </div>
                    <textarea
                      rows={2}
                      value={expDesc}
                      onChange={(e) => setExpDesc(e.target.value)}
                      placeholder="Key projects, exhibitions curated, or responsibilities..."
                      className="w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#24201D]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowExpForm(false)}
                        className="rounded-lg border border-[#E8DDD3] px-3 py-1.5 text-xs dark:border-[#39312C]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleAddExperience}
                        className="rounded-lg bg-[#211816] px-3.5 py-1.5 text-xs font-medium text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]"
                      >
                        Add entry
                      </button>
                    </div>
                  </div>
                )}

                {experiences.length > 0 && (
                  <ul className="mt-4 space-y-2">
                    {experiences.map((exp) => (
                      <li
                        key={exp.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] p-3 text-xs dark:border-[#39312C] dark:bg-[#171412]"
                      >
                        <div>
                          <div className="font-semibold">
                            {exp.role} · {exp.organization}
                          </div>
                          {exp.period && (
                            <div className="text-[#756A64] dark:text-[#B9ACA3]">
                              {exp.period}
                            </div>
                          )}
                          {exp.description && (
                            <p className="mt-1 text-[#756A64] dark:text-[#B9ACA3]">
                              {exp.description}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setExperiences((prev) =>
                              prev.filter((x) => x.id !== exp.id),
                            )
                          }
                          aria-label={`Remove ${exp.role}`}
                          className="text-[#756A64] hover:text-[#F04432]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-4">
                  <label className="block text-xs font-semibold">
                    Creative notes & studio context (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={creativeNotes}
                    onChange={(e) => setCreativeNotes(e.target.value)}
                    placeholder="Residencies, commission approach, representation, or open creative interests..."
                    className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#171412]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: REVIEW */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E8DDD3] bg-white p-5 dark:border-[#39312C] dark:bg-[#24201D]">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-[#211816] text-sm font-semibold text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]">
                    {safeAvatar ? (
                      <img
                        src={safeAvatar}
                        alt={displayName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      displayName.slice(0, 2).toUpperCase() || 'AR'
                    )}
                  </div>
                  <div>
                    <div className="font-editorial text-2xl">{displayName}</div>
                    <div className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                      @{username}
                      {location.trim() ? ` · ${location.trim()}` : ''}
                    </div>
                  </div>
                </div>
                {bio.trim() && (
                  <p className="mt-3 text-sm text-[#756A64] dark:text-[#B9ACA3]">
                    {bio.trim()}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E8DDD3] bg-white p-4 text-xs dark:border-[#39312C] dark:bg-[#24201D]">
                  <div className="font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                    Disciplines ({selectedDisciplines.length})
                  </div>
                  <div className="mt-1.5 font-medium">
                    {selectedDisciplines.join(' · ') || 'None selected yet'}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E8DDD3] bg-white p-4 text-xs dark:border-[#39312C] dark:bg-[#24201D]">
                  <div className="font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                    Skills ({selectedSkills.length})
                  </div>
                  <div className="mt-1.5 font-medium">
                    {selectedSkills.join(' · ') || 'None selected yet'}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E8DDD3] bg-white p-4 text-xs dark:border-[#39312C] dark:bg-[#24201D]">
                  <div className="font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                    Materials ({selectedMaterials.length})
                  </div>
                  <div className="mt-1.5 font-medium">
                    {selectedMaterials.join(' · ') || 'None selected yet'}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E8DDD3] bg-white p-4 text-xs dark:border-[#39312C] dark:bg-[#24201D]">
                  <div className="font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                    Tools & software ({selectedTools.length})
                  </div>
                  <div className="mt-1.5 font-medium">
                    {selectedTools.join(' · ') || 'None selected yet'}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#E8DDD3] bg-white p-4 text-xs dark:border-[#39312C] dark:bg-[#24201D]">
                <div className="font-semibold text-[#756A64] dark:text-[#B9ACA3]">
                  Recognition & background
                </div>
                <div className="mt-1.5">
                  {achievements.length} {achievements.length === 1 ? 'achievement' : 'achievements'} ·{' '}
                  {experiences.length} {experiences.length === 1 ? 'experience entry' : 'experience entries'} ·{' '}
                  {socialLinks.length} {socialLinks.length === 1 ? 'social link' : 'social links'}
                </div>
              </div>
            </div>
          )}

          {error && (
            <p className="mt-4 text-xs font-medium text-[#F04432] dark:text-[#FF624C]">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8DDD3] bg-white px-6 py-4 sm:px-8 dark:border-[#39312C] dark:bg-[#24201D]">
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="inline-flex items-center gap-1 rounded-xl border border-[#E8DDD3] px-4 py-2 text-xs font-medium dark:border-[#39312C]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
            )}
            {mode === 'onboarding' && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-3 py-2 text-xs font-medium text-[#756A64] hover:text-[#211816] dark:text-[#B9ACA3] dark:hover:text-[#F7EFE6]"
              >
                Complete later
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {mode === 'onboarding' && step < STEPS.length - 1 && (
              <>
                <button
                  type="button"
                  disabled={saving || uploadingField !== null}
                  onClick={handlePersistAll}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8DDD3] px-4 py-2 text-xs font-medium text-[#211816] hover:border-[#F04432] disabled:opacity-50 dark:border-[#39312C] dark:text-[#F7EFE6]"
                >
                  <span>{saving ? 'Saving...' : 'Skip optional steps & save'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#211816] px-4 py-2 text-xs font-medium text-[#F7EFE6] dark:bg-[#F7EFE6] dark:text-[#171412]"
                >
                  <span>{step === 0 ? 'Continue' : 'Next / Skip'}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            {mode === 'edit' && step < STEPS.length - 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
                className="inline-flex items-center gap-1 rounded-xl border border-[#E8DDD3] px-4 py-2 text-xs font-medium dark:border-[#39312C]"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}

            {(mode === 'edit' || step === STEPS.length - 1) && (
              <button
                type="button"
                disabled={saving || uploadingField !== null}
                onClick={handlePersistAll}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F04432] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#d83827] disabled:opacity-50 dark:bg-[#FF624C] dark:text-[#171412]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>{saving ? 'Saving...' : 'Save profile'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
