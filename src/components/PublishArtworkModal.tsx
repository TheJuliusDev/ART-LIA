import { ChevronDown, ChevronUp, FileCheck2, Upload, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { atelierApi, sanitizeClientUrl } from '../lib/api';
import { CreatableMultiSelect } from './CreatableMultiSelect';
import type {
  Artwork,
  ArtworkMedia,
  ArtworkVisibility,
  AtelierCatalog,
  MediumType,
} from '../types/artelia';

interface PublishArtworkModalProps {
  isOpen: boolean;
  editingArtwork?: Artwork | null;
  catalog: AtelierCatalog;
  onClose: () => void;
  onSaved: (artwork: Artwork, isEdit: boolean) => void;
}

const ACCEPTED_MIME = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'audio/mpeg',
  'audio/wav',
  'model/gltf-binary',
];

function inferClosestAspectRatio(
  width?: number,
  height?: number,
): ArtworkMedia['aspectRatio'] {
  if (!width || !height || width <= 0 || height <= 0) return '4:3';
  const ratio = width / height;
  const targets: Array<{ key: ArtworkMedia['aspectRatio']; value: number }> = [
    { key: '3:4', value: 3 / 4 },
    { key: '1:1', value: 1 },
    { key: '4:3', value: 4 / 3 },
    { key: '16:9', value: 16 / 9 },
  ];
  let best = targets[2];
  let minDiff = Infinity;
  for (const t of targets) {
    const diff = Math.abs(ratio - t.value);
    if (diff < minDiff) {
      minDiff = diff;
      best = t;
    }
  }
  return best.key;
}

function inferMediumFromMime(mimeType: string): MediumType {
  if (mimeType === 'image/gif') return 'animation';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  if (mimeType === 'model/gltf-binary') return '3d_render';
  return 'image';
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function detectFileMetadata(file: File): Promise<{
  width?: number;
  height?: number;
  durationSeconds?: number;
  aspectRatio: ArtworkMedia['aspectRatio'];
  mediumType: MediumType;
}> {
  const mediumType = inferMediumFromMime(file.type);
  const objectUrl = URL.createObjectURL(file);
  try {
    if (file.type.startsWith('image/')) {
      const dims = await new Promise<{ width: number; height: number } | null>(
        (resolve) => {
          const img = new Image();
          img.onload = () =>
            resolve({ width: img.naturalWidth, height: img.naturalHeight });
          img.onerror = () => resolve(null);
          img.src = objectUrl;
        },
      );
      if (dims) {
        return {
          width: dims.width,
          height: dims.height,
          aspectRatio: inferClosestAspectRatio(dims.width, dims.height),
          mediumType,
        };
      }
    } else if (file.type.startsWith('video/')) {
      const meta = await new Promise<{
        width: number;
        height: number;
        duration: number;
      } | null>((resolve) => {
        const video = document.createElement('video');
        video.preload = 'metadata';
        video.onloadedmetadata = () =>
          resolve({
            width: video.videoWidth,
            height: video.videoHeight,
            duration: Number.isFinite(video.duration) ? video.duration : 0,
          });
        video.onerror = () => resolve(null);
        video.src = objectUrl;
      });
      if (meta) {
        return {
          width: meta.width || undefined,
          height: meta.height || undefined,
          durationSeconds:
            meta.duration > 0 ? Number(meta.duration.toFixed(1)) : undefined,
          aspectRatio: inferClosestAspectRatio(meta.width, meta.height),
          mediumType,
        };
      }
    } else if (file.type.startsWith('audio/')) {
      const duration = await new Promise<number | undefined>((resolve) => {
        const audio = document.createElement('audio');
        audio.preload = 'metadata';
        audio.onloadedmetadata = () =>
          resolve(
            Number.isFinite(audio.duration) && audio.duration > 0
              ? Number(audio.duration.toFixed(1))
              : undefined,
          );
        audio.onerror = () => resolve(undefined);
        audio.src = objectUrl;
      });
      return {
        durationSeconds: duration,
        aspectRatio: '16:9',
        mediumType,
      };
    }
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
  return {
    aspectRatio: '4:3',
    mediumType,
  };
}

export function PublishArtworkModal({
  isOpen,
  editingArtwork,
  catalog,
  onClose,
  onSaved,
}: PublishArtworkModalProps) {
  const isEditing = Boolean(editingArtwork);
  const categoryOptions =
    catalog.categories && catalog.categories.length > 0
      ? catalog.categories
      : catalog.disciplines;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [processNotes, setProcessNotes] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([
    'Visual Art',
  ]);
  const [tags, setTags] = useState<string[]>([]);
  const [toolsUsed, setToolsUsed] = useState<string[]>([]);
  const [showOptionalTechnical, setShowOptionalTechnical] = useState(false);
  const [visibility, setVisibility] = useState<ArtworkVisibility>('public');
  const [generativeVariant, setGenerativeVariant] =
    useState<ArtworkMedia['generativeVariant']>('kinetic-grid');
  const [ownershipDeclared, setOwnershipDeclared] = useState(false);

  // Auto-detected media metadata
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaPublicId, setMediaPublicId] = useState('');
  const [mimeType, setMimeType] = useState('image/jpeg');
  const [mediumType, setMediumType] = useState<MediumType>('image');
  const [aspectRatio, setAspectRatio] =
    useState<ArtworkMedia['aspectRatio']>('4:3');
  const [fileName, setFileName] = useState('');
  const [fileSizeBytes, setFileSizeBytes] = useState<number | undefined>(
    undefined,
  );
  const [width, setWidth] = useState<number | undefined>(undefined);
  const [height, setHeight] = useState<number | undefined>(undefined);
  const [durationSeconds, setDurationSeconds] = useState<number | undefined>(
    undefined,
  );

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (editingArtwork) {
      const existingCats =
        editingArtwork.categoryItems && editingArtwork.categoryItems.length > 0
          ? editingArtwork.categoryItems.map((c) => c.name)
          : editingArtwork.categories && editingArtwork.categories.length > 0
            ? editingArtwork.categories.map(
                (slug) =>
                  categoryOptions.find((c) => c.slug === slug)?.name || slug,
              )
            : [
                editingArtwork.disciplineName ||
                  catalog.disciplines.find(
                    (d) => d.slug === editingArtwork.disciplineSlug,
                  )?.name ||
                  editingArtwork.disciplineSlug,
              ];
      const primaryMedia = editingArtwork.media[0];

      setTitle(editingArtwork.title);
      setDescription(editingArtwork.description || '');
      setProcessNotes(editingArtwork.processNotes || '');
      setSelectedCategories(existingCats.filter(Boolean));
      setTags(editingArtwork.tags || []);
      setToolsUsed(editingArtwork.toolsUsed || []);
      setShowOptionalTechnical(
        Boolean(
          (editingArtwork.toolsUsed && editingArtwork.toolsUsed.length > 0) ||
            editingArtwork.processNotes?.trim(),
        ),
      );
      setVisibility(editingArtwork.visibility || 'public');
      setOwnershipDeclared(editingArtwork.ownershipDeclared !== false);

      setMediaUrl(primaryMedia?.mediaUrl || '');
      setMediaPublicId(primaryMedia?.publicId || '');
      setMimeType(primaryMedia?.mimeType || 'image/jpeg');
      setMediumType(editingArtwork.mediumType || 'image');
      setAspectRatio(primaryMedia?.aspectRatio || '4:3');
      setFileName(primaryMedia?.fileName || '');
      setFileSizeBytes(primaryMedia?.fileSizeBytes);
      setWidth(primaryMedia?.width);
      setHeight(primaryMedia?.height);
      setDurationSeconds(primaryMedia?.durationSeconds);
      setGenerativeVariant(primaryMedia?.generativeVariant || 'kinetic-grid');
    } else {
      setTitle('');
      setDescription('');
      setProcessNotes('');
      setSelectedCategories([
        categoryOptions[0]?.name || 'Visual Art',
      ]);
      setTags([]);
      setToolsUsed([]);
      setShowOptionalTechnical(false);
      setVisibility('public');
      setOwnershipDeclared(false);

      setMediaUrl('');
      setMediaPublicId('');
      setMimeType('image/jpeg');
      setMediumType('image');
      setAspectRatio('4:3');
      setFileName('');
      setFileSizeBytes(undefined);
      setWidth(undefined);
      setHeight(undefined);
      setDurationSeconds(undefined);
      setGenerativeVariant('kinetic-grid');
    }
  }, [isOpen, editingArtwork, catalog.disciplines, categoryOptions]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    if (!ACCEPTED_MIME.includes(file.type)) {
      setError(
        'Unsupported format. Allowed: JPG, PNG, WEBP, GIF, MP4, WEBM, MP3, WAV, or GLB.',
      );
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('File must be 10 MB or smaller.');
      return;
    }

    setUploading(true);
    try {
      const [detected, dataBase64] = await Promise.all([
        detectFileMetadata(file),
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read file.'));
          reader.readAsDataURL(file);
        }),
      ]);

      const res = await atelierApi.uploadMedia(file.type, dataBase64);
      const previousPublicId = mediaPublicId;
      const previousMimeType = mimeType;
      setMediaUrl(res.url);
      setMediaPublicId(res.publicId || '');
      setMimeType(res.mimeType);
      setFileName(file.name);
      setFileSizeBytes(file.size);
      setWidth(detected.width);
      setHeight(detected.height);
      setDurationSeconds(detected.durationSeconds);
      setAspectRatio(detected.aspectRatio);
      setMediumType(detected.mediumType);
      if (previousPublicId && previousPublicId !== res.publicId) {
        void atelierApi
          .deleteMedia(previousPublicId, previousMimeType)
          .catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleClearUpload = () => {
    const originalPublicId = editingArtwork?.media[0]?.publicId || '';
    if (mediaPublicId && mediaPublicId !== originalPublicId) {
      void atelierApi.deleteMedia(mediaPublicId, mimeType).catch(() => {});
    }
    setMediaUrl('');
    setMediaPublicId('');
    setFileName('');
    setFileSizeBytes(undefined);
    setWidth(undefined);
    setHeight(undefined);
    setDurationSeconds(undefined);
    setMimeType('image/jpeg');
    setMediumType('image');
    setAspectRatio('4:3');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!ownershipDeclared) {
      setError('Please confirm that this is your original work or that you hold publishing rights.');
      return;
    }
    if (selectedCategories.length === 0) {
      setError('Please choose or add at least one category.');
      return;
    }

    const primaryCategory = selectedCategories[0].trim();
    const matchedDisc = catalog.disciplines.find(
      (d) =>
        d.name.toLowerCase() === primaryCategory.toLowerCase() ||
        d.slug.toLowerCase() === primaryCategory.toLowerCase(),
    );

    const payload = {
      title: title.trim(),
      description: description.trim(),
      processNotes: processNotes.trim(),
      disciplineSlug: matchedDisc ? matchedDisc.slug : primaryCategory,
      categories: selectedCategories,
      mediumType,
      visibility,
      tags,
      toolsUsed,
      mediaUrl,
      mediaPublicId,
      mimeType,
      aspectRatio,
      fileName: fileName || undefined,
      fileSizeBytes,
      width,
      height,
      durationSeconds,
      generativeVariant,
      ownershipDeclared,
    };

    setSubmitting(true);
    try {
      if (editingArtwork) {
        const { artwork } = await atelierApi.updateArtwork(
          editingArtwork.id,
          payload,
        );
        onSaved(artwork, true);
      } else {
        const { artwork } = await atelierApi.createArtwork(payload);
        onSaved(artwork, false);
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save work.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const safePreviewUrl = sanitizeClientUrl(mediaUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit work' : 'Share new work'}
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E8DDD3] bg-[#F7EFE6] p-6 text-[#211816] shadow-2xl sm:p-8 dark:border-[#39312C] dark:bg-[#171412] dark:text-[#F7EFE6]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-editorial text-3xl">
              {isEditing ? 'Edit Work' : 'Share New Work'}
            </h2>
            <p className="mt-1 text-xs text-[#756A64] dark:text-[#B9ACA3]">
              {isEditing
                ? 'Update title, categories, description, tags, or visibility.'
                : 'Share photography, fashion, illustration, film, spatial design, audio, or craft. Technical metadata is detected automatically.'}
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

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {/* Media upload + auto-detected metadata */}
          <div className="rounded-xl border border-dashed border-[#756A64]/40 bg-white p-5 dark:border-[#B9ACA3]/30 dark:bg-[#24201D]">
            {safePreviewUrl && mimeType.startsWith('image/') && (
              <div className="mb-4 overflow-hidden rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] dark:border-[#39312C] dark:bg-[#171412]">
                <img
                  src={safePreviewUrl}
                  alt={title || 'Uploaded work preview'}
                  className="max-h-56 w-full object-contain"
                />
              </div>
            )}

            {safePreviewUrl && mimeType.startsWith('video/') && (
              <div className="mb-4 overflow-hidden rounded-lg border border-[#E8DDD3] bg-black dark:border-[#39312C]">
                <video
                  src={safePreviewUrl}
                  controls
                  className="max-h-56 w-full"
                />
              </div>
            )}

            {safePreviewUrl && mimeType.startsWith('audio/') && (
              <div className="mb-4 rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] p-3 dark:border-[#39312C] dark:bg-[#171412]">
                <audio src={safePreviewUrl} controls className="w-full" />
              </div>
            )}

            <label className="flex cursor-pointer flex-col items-center gap-2 text-center">
              <Upload className="h-5 w-5 text-[#F04432] dark:text-[#FF624C]" />
              <span className="text-sm font-medium">
                {uploading
                  ? 'Detecting metadata & uploading...'
                  : mediaUrl
                    ? fileName || 'Media attached — click to replace'
                    : 'Upload image, video, audio, or 3D GLB (max 10 MB)'}
              </span>
              <span className="text-xs text-[#756A64] dark:text-[#B9ACA3]">
                Format, resolution, aspect ratio, and duration are captured automatically.
              </span>
              <input
                type="file"
                accept={ACCEPTED_MIME.join(',')}
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {mediaUrl && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#171412]">
                <span className="inline-flex items-center gap-1.5 text-[#211816] dark:text-[#F7EFE6]">
                  <FileCheck2 className="h-3.5 w-3.5 text-[#F04432] dark:text-[#FF624C]" />
                  <span>
                    {mimeType}
                    {width && height ? ` · ${width} × ${height} px` : ''}
                    {durationSeconds ? ` · ${durationSeconds}s` : ''}
                    {fileSizeBytes ? ` · ${formatBytes(fileSizeBytes)}` : ''}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleClearUpload}
                  className="font-medium text-[#F04432] hover:underline dark:text-[#FF624C]"
                >
                  Remove file
                </button>
              </div>
            )}

            {!mediaUrl && (
              <div className="mt-4 border-t border-[#E8DDD3] pt-3 dark:border-[#39312C]">
                <label className="block text-xs font-semibold">
                  Studio plate fallback (if not uploading a file)
                </label>
                <select
                  value={generativeVariant}
                  onChange={(e) =>
                    setGenerativeVariant(
                      e.target.value as ArtworkMedia['generativeVariant'],
                    )
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-xs dark:border-[#39312C] dark:bg-[#171412]"
                >
                  <option value="kinetic-grid">Geometric study</option>
                  <option value="type-specimen">Typography specimen</option>
                  <option value="sound-wave">Sound waveform</option>
                  <option value="botanical-ink">Botanical ink</option>
                  <option value="motion-reel">Kinetic pendulum</option>
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">Title *</label>
              <input
                required
                minLength={2}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Autumn Editorial Lookbook or Dune Study"
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold">Visibility</label>
              <select
                value={visibility}
                onChange={(e) =>
                  setVisibility(e.target.value as ArtworkVisibility)
                }
                className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D]"
              >
                <option value="public">Public — Discover feed & profile</option>
                <option value="unlisted">Unlisted — Profile only</option>
                <option value="private">Private — Only visible to you</option>
              </select>
            </div>
          </div>

          <CreatableMultiSelect
            label="Categories *"
            helperText="Select one or more creative categories (fashion, photography, illustration, music, film, craft...), or type your own."
            placeholder="Search or enter categories..."
            options={categoryOptions}
            selected={selectedCategories}
            onChange={setSelectedCategories}
            maxItems={6}
          />

          <div>
            <label className="block text-xs font-semibold">
              Description (optional)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share the story, direction, collaborators, or creative context behind this piece..."
              className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-white px-3 py-2 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#24201D]"
            />
          </div>

          <CreatableMultiSelect
            label="Tags"
            helperText="Search existing tags or add custom keywords with Enter or Add."
            placeholder="e.g. editorial, monochrome, portrait, runway..."
            options={catalog.tags}
            selected={tags}
            onChange={setTags}
            maxItems={14}
            normalizeLowercase
          />

          {/* Optional collapsible tools & notes */}
          <div className="rounded-xl border border-[#E8DDD3] bg-white dark:border-[#39312C] dark:bg-[#24201D]">
            <button
              type="button"
              onClick={() => setShowOptionalTechnical((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[#211816] dark:text-[#F7EFE6]"
            >
              <span>Optional tools & behind-the-scenes notes</span>
              {showOptionalTechnical ? (
                <ChevronUp className="h-4 w-4 text-[#756A64] dark:text-[#B9ACA3]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#756A64] dark:text-[#B9ACA3]" />
              )}
            </button>

            {showOptionalTechnical && (
              <div className="space-y-4 border-t border-[#E8DDD3] p-4 dark:border-[#39312C]">
                <CreatableMultiSelect
                  label="Tools & software used (optional)"
                  placeholder="e.g. Blender, Procreate, Lightroom, Logic Pro..."
                  options={catalog.tools}
                  selected={toolsUsed}
                  onChange={setToolsUsed}
                  maxItems={12}
                />

                <div>
                  <label className="block text-xs font-semibold">
                    Process or production notes (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={processNotes}
                    onChange={(e) => setProcessNotes(e.target.value)}
                    placeholder="Lighting setup, location context, team credits, or production notes..."
                    className="mt-1.5 w-full rounded-lg border border-[#E8DDD3] bg-[#F7EFE6] px-3 py-2 text-sm outline-none focus:border-[#F04432] dark:border-[#39312C] dark:bg-[#171412]"
                  />
                </div>
              </div>
            )}
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E8DDD3] bg-white p-3.5 text-xs dark:border-[#39312C] dark:bg-[#24201D]">
            <input
              type="checkbox"
              checked={ownershipDeclared}
              onChange={(e) => setOwnershipDeclared(e.target.checked)}
              className="mt-0.5 accent-[#F04432]"
            />
            <span>
              I confirm that this is my original work or that I hold full rights to publish it.
            </span>
          </label>

          {error && (
            <p className="text-xs font-medium text-[#F04432] dark:text-[#FF624C]">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E8DDD3] px-5 py-2.5 text-xs font-medium dark:border-[#39312C]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="rounded-xl bg-[#F04432] px-6 py-2.5 text-xs font-semibold text-white disabled:opacity-50 dark:bg-[#FF624C] dark:text-[#171412]"
            >
              {submitting
                ? isEditing
                  ? 'Saving...'
                  : 'Publishing...'
                : isEditing
                  ? 'Save changes'
                  : 'Publish'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
