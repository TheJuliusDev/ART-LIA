import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { supabaseAdmin, USE_SUPABASE_BACKEND } from './supabase.ts';
import { isOwnedCloudinaryPublicId } from './cloudinary.ts';
import type {
  Achievement,
  AchievementType,
  Application,
  ArtCollection,
  Artwork,
  ArtworkComment,
  ArtworkMedia,
  ArtworkVisibility,
  CatalogOption,
  CollaborationRequest,
  CommissionRequest,
  CommunityComment,
  CommunityLayout,
  CommunityPost,
  CommunityPostType,
  Conversation,
  Discipline,
  DiscoverLayout,
  ExperienceItem,
  Message,
  ModerationReport,
  Opportunity,
  Profile,
  SocialLink,
  UserFeedPreferences,
} from '../src/types/artelia.ts';
import {
  SEED_ARTWORKS,
  SEED_CATEGORIES,
  SEED_COLLABORATION_REQUESTS,
  SEED_COLLECTIONS,
  SEED_COMMENTS,
  SEED_COMMISSIONS,
  SEED_COMMUNITY_COMMENTS,
  SEED_COMMUNITY_POSTS,
  SEED_CONVERSATIONS,
  SEED_DISCIPLINES,
  SEED_MATERIALS,
  SEED_OPPORTUNITIES,
  SEED_PROFILES,
  SEED_SKILLS,
  SEED_TAGS,
  SEED_TOOLS,
} from './seedData.ts';

interface AuthAccount {
  profileId: string;
  email: string;
  passwordHash: string;
  // Present when credentials are managed by Supabase Auth (production).
  authUserId?: string;
  authProvider?: 'local' | 'supabase';
}

interface ProfileRecord {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  location: string;
  avatarUrl: string;
  coverUrl: string;
  availabilityStatus: Profile['availabilityStatus'];
  isEmerging: boolean;
  websiteUrl: string;
  socialLinks: SocialLink[];
  experiences: ExperienceItem[];
  creativeNotes: string;
  followerCount: number;
  followingCount: number;
  avatarPublicId?: string;
  coverPublicId?: string;
  onboardingCompleted?: boolean;
  createdAt: string;
}

interface ArtworkRecord {
  id: string;
  artistId: string;
  disciplineId: string;
  disciplineSlug: string;
  title: string;
  description: string;
  processNotes: string;
  mediumType: Artwork['mediumType'];
  dimensionsOrSpec?: string;
  yearCreated: number;
  visibility: ArtworkVisibility;
  isFeatured: boolean;
  isCurated: boolean;
  ownershipDeclared: boolean;
  likeCount: number;
  commentCount: number;
  createdAt: string;
}

const CURRENT_SCHEMA_VERSION = 4;

interface ProfileDisciplineLink {
  profileId: string;
  disciplineId: string;
  sortOrder?: number;
}

interface ProfileSkillLink {
  profileId: string;
  skillId: string;
  sortOrder?: number;
}

interface ProfileMaterialLink {
  profileId: string;
  materialId: string;
  sortOrder?: number;
}

interface ProfileToolLink {
  profileId: string;
  toolId: string;
  sortOrder?: number;
}

interface ArtworkCategoryLink {
  artworkId: string;
  categoryId: string;
  sortOrder?: number;
}

interface PersistedDatabase {
  schemaVersion: number;
  profiles: ProfileRecord[];
  accounts: AuthAccount[];
  disciplines: Discipline[];
  categories: CatalogOption[];
  profileDisciplines: ProfileDisciplineLink[];
  skills: CatalogOption[];
  profileSkills: ProfileSkillLink[];
  materials: CatalogOption[];
  profileMaterials: ProfileMaterialLink[];
  tools: CatalogOption[];
  profileTools: ProfileToolLink[];
  achievements: Achievement[];
  artworks: ArtworkRecord[];
  artworkMedia: ArtworkMedia[];
  artworkCategories: ArtworkCategoryLink[];
  tags: CatalogOption[];
  artworkTags: Array<{ artworkId: string; tagId: string }>;
  artworkMaterials: Array<{ artworkId: string; materialId: string }>;
  artworkTools: Array<{ artworkId: string; toolId: string }>;
  comments: ArtworkComment[];
  collections: ArtCollection[];
  communityPosts: CommunityPost[];
  communityComments: CommunityComment[];
  communityReactions: Array<{ postId: string; profileId: string }>;
  collaborationRequests: CollaborationRequest[];
  userFeedPreferences: Record<string, UserFeedPreferences>;
  opportunities: Opportunity[];
  applications: Application[];
  conversations: Conversation[];
  commissionRequests: CommissionRequest[];
  likes: Array<{ artworkId: string; profileId: string }>;
  follows: Array<{ followerId: string; followingId: string }>;
  blocks: Array<{ blockerId: string; blockedId: string }>;
  reports: ModerationReport[];
}

// Local JSON store location for development. In production on Vercel the
// Supabase-backed state row and Storage bucket are used instead, so this
// directory is never written to.
const DATA_DIR = process.env.ARTELIA_DATA_DIR
  ? path.resolve(process.env.ARTELIA_DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'artelia-db.json');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

// Single JSONB row holding the normalized atelier document when the API runs
// on Vercel. Kept private: only the service-role key can read or write it.
const SUPABASE_STATE_TABLE =
  process.env.ARTELIA_STATE_TABLE || 'artelia_state';
const SUPABASE_STATE_ROW_ID = 'primary';

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function signSessionToken(profileId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: profileId,
      iat: Date.now(),
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf-8'),
    ) as { sub?: string; exp?: number };
    if (!parsed.sub || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed.sub;
  } catch {
    return null;
  }
}

export function sanitizeText(value: unknown, maxLen = 2000): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/uploads/')) {
    return trimmed;
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

// Demo profiles/artworks are never seeded in production. They can be enabled
// for local UI exploration only with ARTELIA_SEED_DEMO=true.
const SEED_DEMO_CONTENT = process.env.ARTELIA_SEED_DEMO === 'true';

const VALID_AVAILABILITY = new Set<Profile['availabilityStatus']>([
  'open_to_commissions',
  'available_for_hire',
  'curating_and_hiring',
  'studio_focus',
]);

const VALID_ACHIEVEMENT_TYPES = new Set<AchievementType>([
  'exhibition',
  'award',
  'certification',
  'competition',
  'publication',
  'residency',
  'milestone',
  'other',
]);

const VALID_MEDIUM_TYPES = new Set<Artwork['mediumType']>([
  'image',
  'video',
  'animation',
  '3d_render',
  'audio',
  'multimedia',
]);

const VALID_VISIBILITY = new Set<ArtworkVisibility>([
  'public',
  'unlisted',
  'private',
]);

const VALID_ASPECT_RATIOS = new Set<ArtworkMedia['aspectRatio']>([
  '3:4',
  '4:3',
  '1:1',
  '16:9',
]);

const VALID_GENERATIVE_VARIANTS = new Set<
  NonNullable<ArtworkMedia['generativeVariant']>
>([
  'kinetic-grid',
  'sound-wave',
  'type-specimen',
  'motion-reel',
  'spatial-wireframe',
  'botanical-ink',
]);

const VALID_MESSAGE_KINDS = new Set<Message['messageKind']>([
  'text',
  'artwork_share',
  'commission_brief',
]);
const VALID_COMMISSION_STATUS = new Set<CommissionRequest['status']>([
  'pending',
  'accepted',
  'declined',
  'completed',
]);
const VALID_OPPORTUNITY_KINDS = new Set<Opportunity['kind']>([
  'job',
  'commission',
  'collaboration',
  'competition',
]);
const VALID_REPORT_TARGETS = new Set<ModerationReport['targetType']>([
  'artwork',
  'profile',
  'comment',
  'message',
  'community_post',
  'community_comment',
  'collaboration_request',
]);
const VALID_POST_TYPES = new Set<CommunityPostType>([
  'discussion',
  'question',
  'experience',
]);
const VALID_DISCOVER_LAYOUTS = new Set<DiscoverLayout>([
  'masonry',
  'grid',
  'list',
]);
const VALID_COMMUNITY_LAYOUTS = new Set<CommunityLayout>([
  'list',
  'grid',
]);

class AtelierStore {
  private db: PersistedDatabase;
  private remoteDirty = false;

  constructor() {
    if (USE_SUPABASE_BACKEND) {
      // Seed in memory only. Each serverless request hydrates from Supabase
      // (and writes the seed on first use) instead of touching the filesystem.
      this.db = this.buildInitialRelationalDb();
      return;
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    this.db = this.loadOrSeed();
  }

  private upsertCatalogItem<T extends CatalogOption>(
    catalog: T[],
    prefix: string,
    rawInput: string,
    createdBy: string | null,
    buildExtra?: (slug: string, name: string) => Partial<T>,
  ): T | null {
    const cleanName = sanitizeText(rawInput, 56);
    if (!cleanName) return null;
    const cleanSlug = slugify(cleanName);
    if (!cleanSlug) return null;

    const existing = catalog.find(
      (item) =>
        item.slug === cleanSlug ||
        item.name.toLowerCase() === cleanName.toLowerCase(),
    );
    if (existing) return existing;

    const extra = buildExtra ? buildExtra(cleanSlug, cleanName) : {};
    const nextItem = {
      id: `${prefix}-${crypto.randomUUID().slice(0, 8)}`,
      slug: cleanSlug,
      name: cleanName,
      isCustom: true,
      createdBy,
      ...extra,
    } as T;

    catalog.push(nextItem);
    return nextItem;
  }

  private buildInitialRelationalDb(): PersistedDatabase {
    const demoProfiles = SEED_DEMO_CONTENT ? SEED_PROFILES : [];
    const demoArtworks = SEED_DEMO_CONTENT ? SEED_ARTWORKS : [];
    const demoPassword = SEED_DEMO_CONTENT
      ? hashPassword('atelier2026')
      : '';
    const disciplines: Discipline[] = structuredClone(SEED_DISCIPLINES);
    const categories: CatalogOption[] = structuredClone(SEED_CATEGORIES);
    const skills: CatalogOption[] = structuredClone(SEED_SKILLS);
    const materials: CatalogOption[] = structuredClone(SEED_MATERIALS);
    const tools: CatalogOption[] = structuredClone(SEED_TOOLS);
    const tags: CatalogOption[] = structuredClone(SEED_TAGS);

    const profileDisciplines: ProfileDisciplineLink[] = [];
    const profileSkills: ProfileSkillLink[] = [];
    const profileMaterials: ProfileMaterialLink[] = [];
    const profileTools: ProfileToolLink[] = [];
    const achievements: Achievement[] = [];

    const profiles: ProfileRecord[] = demoProfiles.map((sp) => {
      let discOrder = 0;
      for (const dSlug of sp.disciplines) {
        const disc = this.upsertCatalogItem(
          disciplines,
          'disc',
          dSlug,
          sp.id,
          () => ({ description: 'Custom creative discipline.' }),
        );
        if (
          disc &&
          !profileDisciplines.some(
            (pd) => pd.profileId === sp.id && pd.disciplineId === disc.id,
          )
        ) {
          profileDisciplines.push({
            profileId: sp.id,
            disciplineId: disc.id,
            sortOrder: discOrder++,
          });
        }
      }
      let skillOrder = 0;
      for (const sName of sp.skills) {
        const sk = this.upsertCatalogItem(skills, 'sk', sName, sp.id);
        if (
          sk &&
          !profileSkills.some((ps) => ps.profileId === sp.id && ps.skillId === sk.id)
        ) {
          profileSkills.push({
            profileId: sp.id,
            skillId: sk.id,
            sortOrder: skillOrder++,
          });
        }
      }
      let matOrder = 0;
      for (const mName of sp.materials || []) {
        const mat = this.upsertCatalogItem(materials, 'mat', mName, sp.id);
        if (
          mat &&
          !profileMaterials.some(
            (pm) => pm.profileId === sp.id && pm.materialId === mat.id,
          )
        ) {
          profileMaterials.push({
            profileId: sp.id,
            materialId: mat.id,
            sortOrder: matOrder++,
          });
        }
      }
      let toolOrder = 0;
      for (const tName of sp.tools) {
        const tl = this.upsertCatalogItem(tools, 'tool', tName, sp.id);
        if (
          tl &&
          !profileTools.some((pt) => pt.profileId === sp.id && pt.toolId === tl.id)
        ) {
          profileTools.push({
            profileId: sp.id,
            toolId: tl.id,
            sortOrder: toolOrder++,
          });
        }
      }
      for (const ach of sp.achievements) {
        achievements.push(structuredClone(ach));
      }

      return {
        id: sp.id,
        username: sp.username,
        displayName: sp.displayName,
        bio: sp.bio,
        location: sp.location,
        avatarUrl: sp.avatarUrl,
        coverUrl: sp.coverUrl,
        availabilityStatus: sp.availabilityStatus,
        isEmerging: sp.isEmerging,
        websiteUrl: sp.websiteUrl,
        socialLinks: structuredClone(sp.socialLinks || []),
        experiences: structuredClone(sp.experiences || []),
        creativeNotes: sp.creativeNotes || '',
        followerCount: sp.followerCount,
        followingCount: sp.followingCount,
        createdAt: sp.createdAt,
      };
    });

    const artworkMedia: ArtworkMedia[] = [];
    const artworkCategories: ArtworkCategoryLink[] = [];
    const artworkTags: Array<{ artworkId: string; tagId: string }> = [];
    const artworkMaterials: Array<{ artworkId: string; materialId: string }> = [];
    const artworkTools: Array<{ artworkId: string; toolId: string }> = [];

    const artworks: ArtworkRecord[] = demoArtworks.map((sa) => {
      const disc =
        disciplines.find((d) => d.slug === sa.disciplineSlug) || disciplines[0];
      const cat =
        this.upsertCatalogItem(categories, 'cat', disc.name, null, () => ({
          description: disc.description,
        })) || categories[0];
      if (
        cat &&
        !artworkCategories.some(
          (ac) => ac.artworkId === sa.id && ac.categoryId === cat.id,
        )
      ) {
        artworkCategories.push({
          artworkId: sa.id,
          categoryId: cat.id,
          sortOrder: 0,
        });
      }

      for (const m of sa.media) {
        artworkMedia.push(structuredClone(m));
      }
      for (const tagStr of sa.tags) {
        const tg = this.upsertCatalogItem(tags, 'tag', tagStr.toLowerCase(), sa.artistId);
        if (
          tg &&
          !artworkTags.some((at) => at.artworkId === sa.id && at.tagId === tg.id)
        ) {
          artworkTags.push({ artworkId: sa.id, tagId: tg.id });
        }
      }
      for (const mName of sa.materialsUsed || []) {
        const mat = this.upsertCatalogItem(materials, 'mat', mName, sa.artistId);
        if (
          mat &&
          !artworkMaterials.some(
            (am) => am.artworkId === sa.id && am.materialId === mat.id,
          )
        ) {
          artworkMaterials.push({ artworkId: sa.id, materialId: mat.id });
        }
      }
      for (const tName of sa.toolsUsed || []) {
        const tl = this.upsertCatalogItem(tools, 'tool', tName, sa.artistId);
        if (
          tl &&
          !artworkTools.some((at) => at.artworkId === sa.id && at.toolId === tl.id)
        ) {
          artworkTools.push({ artworkId: sa.id, toolId: tl.id });
        }
      }

      return {
        id: sa.id,
        artistId: sa.artistId,
        disciplineId: disc.id,
        disciplineSlug: disc.slug,
        title: sa.title,
        description: sa.description,
        processNotes: sa.processNotes,
        mediumType: sa.mediumType,
        dimensionsOrSpec: sa.dimensionsOrSpec,
        yearCreated: sa.yearCreated,
        visibility: sa.visibility || 'public',
        isFeatured: sa.isFeatured,
        isCurated: sa.isCurated,
        ownershipDeclared: sa.ownershipDeclared,
        likeCount: sa.likeCount,
        commentCount: sa.commentCount,
        createdAt: sa.createdAt,
      };
    });

    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      profiles,
      accounts: demoProfiles.map((p) => ({
        profileId: p.id,
        email: `${p.username}@artelia.gallery`,
        passwordHash: demoPassword,
        authProvider: 'local' as const,
      })),
      disciplines,
      categories,
      profileDisciplines,
      skills,
      profileSkills,
      materials,
      profileMaterials,
      tools,
      profileTools,
      achievements,
      artworks,
      artworkMedia,
      artworkCategories,
      tags,
      artworkTags,
      artworkMaterials,
      artworkTools,
      comments: SEED_DEMO_CONTENT ? structuredClone(SEED_COMMENTS) : [],
      collections: SEED_DEMO_CONTENT ? structuredClone(SEED_COLLECTIONS) : [],
      communityPosts: SEED_DEMO_CONTENT
        ? structuredClone(SEED_COMMUNITY_POSTS)
        : [],
      communityComments: SEED_DEMO_CONTENT
        ? structuredClone(SEED_COMMUNITY_COMMENTS)
        : [],
      communityReactions: SEED_DEMO_CONTENT
        ? [
            { postId: 'cp-1', profileId: 'prof-soraia' },
            { postId: 'cp-2', profileId: 'prof-soraia' },
          ]
        : [],
      collaborationRequests: SEED_DEMO_CONTENT
        ? structuredClone(SEED_COLLABORATION_REQUESTS)
        : [],
      userFeedPreferences: {},
      opportunities: SEED_DEMO_CONTENT
        ? structuredClone(SEED_OPPORTUNITIES)
        : [],
      applications: SEED_DEMO_CONTENT
        ? [
            {
              id: 'app-1',
              opportunityId: 'opp-2',
              applicantId: 'prof-soraia',
              portfolioUrl: 'https://soraiavane.studio',
              proposal:
                'Interested in collaborating on tactile exhibition surface direction for the Spring retrospective.',
              status: 'shortlisted',
              createdAt: '2026-11-21T14:00:00Z',
            },
          ]
        : [],
      conversations: SEED_DEMO_CONTENT
        ? structuredClone(SEED_CONVERSATIONS)
        : [],
      commissionRequests: SEED_DEMO_CONTENT
        ? structuredClone(SEED_COMMISSIONS)
        : [],
      likes: SEED_DEMO_CONTENT
        ? [
            { artworkId: 'art-1', profileId: 'prof-kenji' },
            { artworkId: 'art-2', profileId: 'prof-soraia' },
            { artworkId: 'art-5', profileId: 'prof-soraia' },
          ]
        : [],
      follows: SEED_DEMO_CONTENT
        ? [
            { followerId: 'prof-soraia', followingId: 'prof-kenji' },
            { followerId: 'prof-soraia', followingId: 'prof-elena' },
          ]
        : [],
      blocks: [],
      reports: [],
    };
  }

  private migrateLegacyDb(raw: Record<string, unknown>): PersistedDatabase {
    const legacyProfiles = Array.isArray(raw.profiles)
      ? (raw.profiles as Array<Profile & Record<string, unknown>>)
      : [];
    const legacyArtworks = Array.isArray(raw.artworks)
      ? (raw.artworks as Array<Artwork & Record<string, unknown>>)
      : [];

    const disciplines: Discipline[] = structuredClone(SEED_DISCIPLINES);
    if (Array.isArray(raw.disciplines)) {
      for (const d of raw.disciplines as Discipline[]) {
        if (d?.slug && !disciplines.some((ex) => ex.slug === d.slug)) {
          disciplines.push({ ...d, isCustom: Boolean(d.isCustom) });
        }
      }
    }

    const categories: CatalogOption[] = structuredClone(SEED_CATEGORIES);
    const skills: CatalogOption[] = structuredClone(SEED_SKILLS);
    const materials: CatalogOption[] = structuredClone(SEED_MATERIALS);
    const tools: CatalogOption[] = structuredClone(SEED_TOOLS);
    const tags: CatalogOption[] = structuredClone(SEED_TAGS);

    const profileDisciplines: ProfileDisciplineLink[] = [];
    const profileSkills: ProfileSkillLink[] = [];
    const profileMaterials: ProfileMaterialLink[] = [];
    const profileTools: ProfileToolLink[] = [];
    const achievements: Achievement[] = [];

    const profiles: ProfileRecord[] = legacyProfiles.map((lp) => {
      const seedMatch = SEED_PROFILES.find((sp) => sp.id === lp.id);

      let discOrder = 0;
      const dList = Array.isArray(lp.disciplines) ? lp.disciplines : [];
      for (const dSlug of dList) {
        const disc = this.upsertCatalogItem(
          disciplines,
          'disc',
          String(dSlug),
          lp.id,
          () => ({ description: 'Custom creative discipline.' }),
        );
        if (
          disc &&
          !profileDisciplines.some(
            (pd) => pd.profileId === lp.id && pd.disciplineId === disc.id,
          )
        ) {
          profileDisciplines.push({
            profileId: lp.id,
            disciplineId: disc.id,
            sortOrder: discOrder++,
          });
        }
      }

      let skillOrder = 0;
      const sList = Array.isArray(lp.skills) ? lp.skills : [];
      for (const sName of sList) {
        const sk = this.upsertCatalogItem(skills, 'sk', String(sName), lp.id);
        if (
          sk &&
          !profileSkills.some((ps) => ps.profileId === lp.id && ps.skillId === sk.id)
        ) {
          profileSkills.push({
            profileId: lp.id,
            skillId: sk.id,
            sortOrder: skillOrder++,
          });
        }
      }

      let matOrder = 0;
      const mList = Array.isArray(lp.materials)
        ? lp.materials
        : seedMatch?.materials || [];
      for (const mName of mList) {
        const mat = this.upsertCatalogItem(materials, 'mat', String(mName), lp.id);
        if (
          mat &&
          !profileMaterials.some(
            (pm) => pm.profileId === lp.id && pm.materialId === mat.id,
          )
        ) {
          profileMaterials.push({
            profileId: lp.id,
            materialId: mat.id,
            sortOrder: matOrder++,
          });
        }
      }

      let toolOrder = 0;
      const tList = Array.isArray(lp.tools) ? lp.tools : [];
      for (const tName of tList) {
        // Route legacy tools that match known materials only if profile had no explicit materials list
        const isSeedMat =
          !Array.isArray(lp.materials) &&
          SEED_MATERIALS.some(
            (sm) => sm.name.toLowerCase() === String(tName).toLowerCase(),
          );
        if (isSeedMat) {
          const mat = this.upsertCatalogItem(materials, 'mat', String(tName), lp.id);
          if (
            mat &&
            !profileMaterials.some(
              (pm) => pm.profileId === lp.id && pm.materialId === mat.id,
            )
          ) {
            profileMaterials.push({
              profileId: lp.id,
              materialId: mat.id,
              sortOrder: matOrder++,
            });
          }
        } else {
          const tl = this.upsertCatalogItem(tools, 'tool', String(tName), lp.id);
          if (
            tl &&
            !profileTools.some((pt) => pt.profileId === lp.id && pt.toolId === tl.id)
          ) {
            profileTools.push({
              profileId: lp.id,
              toolId: tl.id,
              sortOrder: toolOrder++,
            });
          }
        }
      }

      const achList = Array.isArray(lp.achievements) ? lp.achievements : [];
      for (const ach of achList) {
        achievements.push({
          id: ach.id || `ach-${crypto.randomUUID().slice(0, 8)}`,
          profileId: lp.id,
          title: sanitizeText(ach.title, 160),
          achievementType: VALID_ACHIEVEMENT_TYPES.has(ach.achievementType)
            ? ach.achievementType
            : 'award',
          institution: sanitizeText(ach.institution, 120),
          year: Number(ach.year) || new Date().getFullYear(),
          yearOrDate: sanitizeText(ach.yearOrDate, 40) || String(ach.year || ''),
          description: sanitizeText(ach.description, 600),
          evidenceUrl: sanitizeUrl(ach.evidenceUrl),
          certificateUrl: sanitizeUrl(ach.certificateUrl),
        });
      }

      return {
        id: lp.id,
        username: lp.username,
        displayName: lp.displayName,
        bio: lp.bio || '',
        location: lp.location || '',
        avatarUrl: lp.avatarUrl || '',
        coverUrl: lp.coverUrl || '',
        availabilityStatus: VALID_AVAILABILITY.has(lp.availabilityStatus)
          ? lp.availabilityStatus
          : 'open_to_commissions',
        isEmerging: Boolean(lp.isEmerging),
        websiteUrl: lp.websiteUrl || '',
        socialLinks: Array.isArray(lp.socialLinks)
          ? lp.socialLinks
          : seedMatch?.socialLinks || [],
        experiences: Array.isArray(lp.experiences)
          ? lp.experiences
          : seedMatch?.experiences || [],
        creativeNotes:
          typeof lp.creativeNotes === 'string'
            ? lp.creativeNotes
            : seedMatch?.creativeNotes || '',
        followerCount: Number(lp.followerCount) || 0,
        followingCount: Number(lp.followingCount) || 0,
        avatarPublicId: typeof lp.avatarPublicId === 'string' ? lp.avatarPublicId : undefined,
        coverPublicId: typeof lp.coverPublicId === 'string' ? lp.coverPublicId : undefined,
        createdAt: lp.createdAt || new Date().toISOString(),
      };
    });

    const artworkMedia: ArtworkMedia[] = [];
    const artworkCategories: ArtworkCategoryLink[] = [];
    const artworkTags: Array<{ artworkId: string; tagId: string }> = [];
    const artworkMaterials: Array<{ artworkId: string; materialId: string }> = [];
    const artworkTools: Array<{ artworkId: string; toolId: string }> = [];

    const artworks: ArtworkRecord[] = legacyArtworks.map((la) => {
      const seedArt = SEED_ARTWORKS.find((sa) => sa.id === la.id);
      const disc =
        this.upsertCatalogItem(
          disciplines,
          'disc',
          String(la.disciplineSlug || 'visual-art'),
          la.artistId,
          () => ({ description: 'Custom creative discipline.' }),
        ) || disciplines[0];

      const cat = this.upsertCatalogItem(
        categories,
        'cat',
        disc.name,
        disc.createdBy ?? null,
        () => ({ description: disc.description }),
      );
      if (cat) {
        artworkCategories.push({
          artworkId: la.id,
          categoryId: cat.id,
          sortOrder: 0,
        });
      }

      const medList = Array.isArray(la.media) ? la.media : [];
      for (const m of medList) {
        artworkMedia.push({
          ...m,
          artworkId: la.id,
        });
      }

      const tagList = Array.isArray(la.tags) ? la.tags : [];
      for (const tagStr of tagList) {
        const tg = this.upsertCatalogItem(
          tags,
          'tag',
          String(tagStr).toLowerCase(),
          la.artistId,
        );
        if (
          tg &&
          !artworkTags.some((at) => at.artworkId === la.id && at.tagId === tg.id)
        ) {
          artworkTags.push({ artworkId: la.id, tagId: tg.id });
        }
      }

      for (const mName of la.materialsUsed || seedArt?.materialsUsed || []) {
        const mat = this.upsertCatalogItem(materials, 'mat', String(mName), la.artistId);
        if (
          mat &&
          !artworkMaterials.some(
            (am) => am.artworkId === la.id && am.materialId === mat.id,
          )
        ) {
          artworkMaterials.push({ artworkId: la.id, materialId: mat.id });
        }
      }

      for (const tName of la.toolsUsed || seedArt?.toolsUsed || []) {
        const tl = this.upsertCatalogItem(tools, 'tool', String(tName), la.artistId);
        if (
          tl &&
          !artworkTools.some((at) => at.artworkId === la.id && at.toolId === tl.id)
        ) {
          artworkTools.push({ artworkId: la.id, toolId: tl.id });
        }
      }

      return {
        id: la.id,
        artistId: la.artistId,
        disciplineId: disc.id,
        disciplineSlug: disc.slug,
        title: la.title,
        description: la.description || '',
        processNotes: la.processNotes || '',
        mediumType: VALID_MEDIUM_TYPES.has(la.mediumType) ? la.mediumType : 'image',
        dimensionsOrSpec: la.dimensionsOrSpec,
        yearCreated: Number(la.yearCreated) || new Date().getFullYear(),
        visibility: VALID_VISIBILITY.has(la.visibility) ? la.visibility : 'public',
        isFeatured: Boolean(la.isFeatured),
        isCurated: Boolean(la.isCurated),
        ownershipDeclared: la.ownershipDeclared !== false,
        likeCount: Number(la.likeCount) || 0,
        commentCount: Number(la.commentCount) || 0,
        createdAt: la.createdAt || new Date().toISOString(),
      };
    });

    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      profiles,
      accounts: Array.isArray(raw.accounts) ? (raw.accounts as AuthAccount[]) : [],
      disciplines,
      categories,
      profileDisciplines,
      skills,
      profileSkills,
      materials,
      profileMaterials,
      tools,
      profileTools,
      achievements,
      artworks,
      artworkMedia,
      artworkCategories,
      tags,
      artworkTags,
      artworkMaterials,
      artworkTools,
      comments: Array.isArray(raw.comments) ? (raw.comments as ArtworkComment[]) : [],
      collections: Array.isArray(raw.collections) ? (raw.collections as ArtCollection[]) : [],
      communityPosts: Array.isArray(raw.communityPosts)
        ? (raw.communityPosts as CommunityPost[])
        : SEED_DEMO_CONTENT
          ? structuredClone(SEED_COMMUNITY_POSTS)
          : [],
      communityComments: Array.isArray(raw.communityComments)
        ? (raw.communityComments as CommunityComment[])
        : SEED_DEMO_CONTENT
          ? structuredClone(SEED_COMMUNITY_COMMENTS)
          : [],
      communityReactions: Array.isArray(raw.communityReactions)
        ? (raw.communityReactions as Array<{ postId: string; profileId: string }>)
        : [],
      collaborationRequests: Array.isArray(raw.collaborationRequests)
        ? (raw.collaborationRequests as CollaborationRequest[])
        : SEED_DEMO_CONTENT
          ? structuredClone(SEED_COLLABORATION_REQUESTS)
          : [],
      userFeedPreferences:
        raw.userFeedPreferences && typeof raw.userFeedPreferences === 'object'
          ? (raw.userFeedPreferences as Record<string, UserFeedPreferences>)
          : {},
      opportunities: Array.isArray(raw.opportunities) ? (raw.opportunities as Opportunity[]) : [],
      applications: Array.isArray(raw.applications) ? (raw.applications as Application[]) : [],
      conversations: Array.isArray(raw.conversations) ? (raw.conversations as Conversation[]) : [],
      commissionRequests: Array.isArray(raw.commissionRequests)
        ? (raw.commissionRequests as CommissionRequest[])
        : [],
      likes: Array.isArray(raw.likes)
        ? (raw.likes as Array<{ artworkId: string; profileId: string }>)
        : [],
      follows: Array.isArray(raw.follows)
        ? (raw.follows as Array<{ followerId: string; followingId: string }>)
        : [],
      blocks: Array.isArray(raw.blocks)
        ? (raw.blocks as Array<{ blockerId: string; blockedId: string }>)
        : [],
      reports: Array.isArray(raw.reports) ? (raw.reports as ModerationReport[]) : [],
    };
  }

  private ensureCanonicalCatalog<T extends CatalogOption>(
    existing: unknown,
    seeds: T[],
  ): T[] {
    const list: T[] = Array.isArray(existing) ? structuredClone(existing) : [];
    for (const seedItem of seeds) {
      const match = list.find(
        (item) => item.id === seedItem.id || item.slug === seedItem.slug,
      );
      if (match) {
        match.name = seedItem.name;
        match.isCustom = false;
        match.createdBy = null;
        if ('description' in seedItem && seedItem.description && !match.description) {
          match.description = seedItem.description;
        }
      } else {
        list.push(structuredClone(seedItem));
      }
    }
    return list;
  }

  private normalizeJunctionSortOrder<
    T extends { profileId: string; sortOrder?: number },
  >(rows: T[]): T[] {
    const perProfileCounter = new Map<string, number>();
    return rows.map((row) => {
      const nextFallback = perProfileCounter.get(row.profileId) ?? 0;
      const sortOrder =
        typeof row.sortOrder === 'number' && Number.isFinite(row.sortOrder)
          ? row.sortOrder
          : nextFallback;
      perProfileCounter.set(row.profileId, Math.max(nextFallback + 1, sortOrder + 1));
      return { ...row, sortOrder };
    });
  }

  private reconcileRelationalDb(
    raw: PersistedDatabase & Record<string, unknown>,
  ): PersistedDatabase {
    const disciplines = this.ensureCanonicalCatalog<Discipline>(
      raw.disciplines,
      SEED_DISCIPLINES,
    );
    const categories = this.ensureCanonicalCatalog<CatalogOption>(
      raw.categories,
      SEED_CATEGORIES,
    );
    for (const d of disciplines) {
      this.upsertCatalogItem(categories, 'cat', d.name, d.createdBy ?? null, () => ({
        description: d.description,
      }));
    }
    const skills = this.ensureCanonicalCatalog<CatalogOption>(
      raw.skills,
      SEED_SKILLS,
    );
    const materials = this.ensureCanonicalCatalog<CatalogOption>(
      raw.materials,
      SEED_MATERIALS,
    );
    const tools = this.ensureCanonicalCatalog<CatalogOption>(
      raw.tools,
      SEED_TOOLS,
    );
    const tags = this.ensureCanonicalCatalog<CatalogOption>(
      raw.tags,
      SEED_TAGS,
    );

    const profileDisciplines: ProfileDisciplineLink[] = Array.isArray(
      raw.profileDisciplines,
    )
      ? structuredClone(raw.profileDisciplines)
      : [];
    const profileSkills: ProfileSkillLink[] = Array.isArray(raw.profileSkills)
      ? structuredClone(raw.profileSkills)
      : [];
    const profileMaterials: ProfileMaterialLink[] = Array.isArray(
      raw.profileMaterials,
    )
      ? structuredClone(raw.profileMaterials)
      : [];
    const profileTools: ProfileToolLink[] = Array.isArray(raw.profileTools)
      ? structuredClone(raw.profileTools)
      : [];
    const achievements: Achievement[] = Array.isArray(raw.achievements)
      ? structuredClone(raw.achievements)
      : [];

    const nextOrderFor = (
      rows: Array<{ profileId: string; sortOrder?: number }>,
      profileId: string,
    ): number => {
      const existing = rows.filter((r) => r.profileId === profileId);
      if (existing.length === 0) return 0;
      return (
        existing.reduce(
          (max, item, idx) => Math.max(max, item.sortOrder ?? idx),
          -1,
        ) + 1
      );
    };

    const profiles: ProfileRecord[] = (
      raw.profiles as Array<ProfileRecord & Record<string, unknown>>
    ).map((rawProf) => {
      const profileId = rawProf.id;

      // Reconcile any legacy flat disciplines[] stored on the profile record
      if (Array.isArray(rawProf.disciplines)) {
        for (const dRaw of rawProf.disciplines) {
          const disc = this.upsertCatalogItem(
            disciplines,
            'disc',
            String(dRaw),
            profileId,
            () => ({ description: 'Custom creative discipline.' }),
          );
          if (
            disc &&
            !profileDisciplines.some(
              (pd) => pd.profileId === profileId && pd.disciplineId === disc.id,
            )
          ) {
            profileDisciplines.push({
              profileId,
              disciplineId: disc.id,
              sortOrder: nextOrderFor(profileDisciplines, profileId),
            });
          }
        }
      }

      // Reconcile any legacy flat skills[] stored on the profile record
      if (Array.isArray(rawProf.skills)) {
        for (const sRaw of rawProf.skills) {
          const sk = this.upsertCatalogItem(skills, 'sk', String(sRaw), profileId);
          if (
            sk &&
            !profileSkills.some(
              (ps) => ps.profileId === profileId && ps.skillId === sk.id,
            )
          ) {
            profileSkills.push({
              profileId,
              skillId: sk.id,
              sortOrder: nextOrderFor(profileSkills, profileId),
            });
          }
        }
      }

      // Reconcile any legacy flat materials[] stored on the profile record
      if (Array.isArray(rawProf.materials)) {
        for (const mRaw of rawProf.materials) {
          const mat = this.upsertCatalogItem(
            materials,
            'mat',
            String(mRaw),
            profileId,
          );
          if (
            mat &&
            !profileMaterials.some(
              (pm) => pm.profileId === profileId && pm.materialId === mat.id,
            )
          ) {
            profileMaterials.push({
              profileId,
              materialId: mat.id,
              sortOrder: nextOrderFor(profileMaterials, profileId),
            });
          }
        }
      }

      // Reconcile any legacy flat tools[] stored on the profile record
      if (Array.isArray(rawProf.tools)) {
        for (const tRaw of rawProf.tools) {
          const isSeedMat =
            !Array.isArray(rawProf.materials) &&
            SEED_MATERIALS.some(
              (sm) => sm.name.toLowerCase() === String(tRaw).toLowerCase(),
            );
          if (isSeedMat) {
            const mat = this.upsertCatalogItem(
              materials,
              'mat',
              String(tRaw),
              profileId,
            );
            if (
              mat &&
              !profileMaterials.some(
                (pm) => pm.profileId === profileId && pm.materialId === mat.id,
              )
            ) {
              profileMaterials.push({
                profileId,
                materialId: mat.id,
                sortOrder: nextOrderFor(profileMaterials, profileId),
              });
            }
          } else {
            const tl = this.upsertCatalogItem(tools, 'tool', String(tRaw), profileId);
            if (
              tl &&
              !profileTools.some(
                (pt) => pt.profileId === profileId && pt.toolId === tl.id,
              )
            ) {
              profileTools.push({
                profileId,
                toolId: tl.id,
                sortOrder: nextOrderFor(profileTools, profileId),
              });
            }
          }
        }
      }

      // Reconcile any legacy inline achievements[] stored on the profile record
      if (Array.isArray(rawProf.achievements)) {
        for (const rawAch of rawProf.achievements as Array<Partial<Achievement>>) {
          const normalized = this.sanitizeAchievementInput(
            profileId,
            rawAch,
            typeof rawAch?.id === 'string' ? rawAch.id : undefined,
          );
          if (!normalized) continue;
          const duplicate = achievements.some(
            (existing) =>
              existing.id === normalized.id ||
              (existing.profileId === profileId &&
                existing.title.toLowerCase() === normalized.title.toLowerCase() &&
                existing.year === normalized.year),
          );
          if (!duplicate) {
            achievements.push(normalized);
          }
        }
      }

      // Return strictly normalized ProfileRecord (strip flat legacy relation arrays)
      return {
        id: rawProf.id,
        username: rawProf.username,
        displayName: rawProf.displayName,
        bio: rawProf.bio || '',
        location: rawProf.location || '',
        avatarUrl: rawProf.avatarUrl || '',
        coverUrl: rawProf.coverUrl || '',
        availabilityStatus: VALID_AVAILABILITY.has(rawProf.availabilityStatus)
          ? rawProf.availabilityStatus
          : 'open_to_commissions',
        isEmerging: Boolean(rawProf.isEmerging),
        websiteUrl: rawProf.websiteUrl || '',
        socialLinks: Array.isArray(rawProf.socialLinks) ? rawProf.socialLinks : [],
        experiences: Array.isArray(rawProf.experiences) ? rawProf.experiences : [],
        creativeNotes:
          typeof rawProf.creativeNotes === 'string' ? rawProf.creativeNotes : '',
        followerCount: Number(rawProf.followerCount) || 0,
        followingCount: Number(rawProf.followingCount) || 0,
        avatarPublicId:
          typeof rawProf.avatarPublicId === 'string'
            ? rawProf.avatarPublicId
            : undefined,
        coverPublicId:
          typeof rawProf.coverPublicId === 'string'
            ? rawProf.coverPublicId
            : undefined,
        createdAt: rawProf.createdAt || new Date().toISOString(),
      };
    });

    const artworkCategories: ArtworkCategoryLink[] = Array.isArray(raw.artworkCategories)
      ? structuredClone(raw.artworkCategories as ArtworkCategoryLink[])
      : [];

    for (const art of (raw.artworks || []) as ArtworkRecord[]) {
      const hasCats = artworkCategories.some((ac) => ac.artworkId === art.id);
      if (!hasCats) {
        const disc =
          disciplines.find(
            (d) => d.id === art.disciplineId || d.slug === art.disciplineSlug,
          ) || disciplines[0];
        const cat =
          categories.find((c) => c.slug === disc.slug) ||
          this.upsertCatalogItem(categories, 'cat', disc.name, disc.createdBy ?? null);
        if (cat) {
          artworkCategories.push({
            artworkId: art.id,
            categoryId: cat.id,
            sortOrder: 0,
          });
        }
      }
    }

    const communityPosts: CommunityPost[] = Array.isArray(raw.communityPosts)
      ? structuredClone(raw.communityPosts as CommunityPost[])
      : SEED_DEMO_CONTENT
        ? structuredClone(SEED_COMMUNITY_POSTS)
        : [];
    const communityComments: CommunityComment[] = Array.isArray(raw.communityComments)
      ? structuredClone(raw.communityComments as CommunityComment[])
      : SEED_DEMO_CONTENT
        ? structuredClone(SEED_COMMUNITY_COMMENTS)
        : [];
    const communityReactions: Array<{ postId: string; profileId: string }> = Array.isArray(
      raw.communityReactions,
    )
      ? structuredClone(raw.communityReactions as Array<{ postId: string; profileId: string }>)
      : SEED_DEMO_CONTENT
        ? [
            { postId: 'cp-1', profileId: 'prof-soraia' },
            { postId: 'cp-2', profileId: 'prof-soraia' },
          ]
        : [];
    const collaborationRequests: CollaborationRequest[] = Array.isArray(
      raw.collaborationRequests,
    )
      ? structuredClone(raw.collaborationRequests as CollaborationRequest[])
      : SEED_DEMO_CONTENT
        ? structuredClone(SEED_COLLABORATION_REQUESTS)
        : [];
    const userFeedPreferences: Record<string, UserFeedPreferences> =
      raw.userFeedPreferences && typeof raw.userFeedPreferences === 'object'
        ? structuredClone(raw.userFeedPreferences as Record<string, UserFeedPreferences>)
        : {};

    return {
      ...raw,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      profiles,
      disciplines,
      categories,
      profileDisciplines: this.normalizeJunctionSortOrder(profileDisciplines),
      skills,
      profileSkills: this.normalizeJunctionSortOrder(profileSkills),
      materials,
      profileMaterials: this.normalizeJunctionSortOrder(profileMaterials),
      tools,
      profileTools: this.normalizeJunctionSortOrder(profileTools),
      achievements,
      artworkCategories,
      tags,
      communityPosts,
      communityComments,
      communityReactions,
      collaborationRequests,
      userFeedPreferences,
    };
  }

  private normalizeLoadedDb(
    parsed: PersistedDatabase & Record<string, unknown>,
  ): PersistedDatabase {
    const hasNormalizedTables =
      Array.isArray(parsed.profileDisciplines) &&
      Array.isArray(parsed.profileSkills) &&
      Array.isArray(parsed.achievements);
    const hasV4Tables =
      Array.isArray(parsed.categories) &&
      Array.isArray(parsed.artworkCategories) &&
      Array.isArray(parsed.communityPosts) &&
      Array.isArray(parsed.collaborationRequests);
    const hasInlineLegacyProfileFields = parsed.profiles.some((p) => {
      const rec = p as unknown as Record<string, unknown>;
      return (
        Array.isArray(rec.disciplines) ||
        Array.isArray(rec.skills) ||
        Array.isArray(rec.materials) ||
        Array.isArray(rec.tools) ||
        Array.isArray(rec.achievements)
      );
    });

    if (
      parsed.schemaVersion === CURRENT_SCHEMA_VERSION &&
      hasNormalizedTables &&
      hasV4Tables &&
      !hasInlineLegacyProfileFields
    ) {
      return parsed;
    }

    return hasNormalizedTables
      ? this.reconcileRelationalDb(parsed)
      : this.migrateLegacyDb(parsed);
  }

  private loadOrSeed(): PersistedDatabase {
    if (fs.existsSync(DB_PATH)) {
      try {
        const raw = fs.readFileSync(DB_PATH, 'utf-8');
        const parsed = JSON.parse(raw) as PersistedDatabase & Record<string, unknown>;
        if (parsed && Array.isArray(parsed.profiles) && Array.isArray(parsed.artworks)) {
          const normalized = this.normalizeLoadedDb(parsed);
          if (normalized !== parsed) {
            this.save(normalized);
          }
          return normalized;
        }
      } catch {
        // Fall back to fresh relational seed if file is corrupted
      }
    }

    const initial = this.buildInitialRelationalDb();
    this.save(initial);
    return initial;
  }

  // Loads the latest persisted document from Supabase. Called at the start of
  // every serverless request so writes from other Function instances are seen.
  async syncFromRemote(): Promise<void> {
    if (!USE_SUPABASE_BACKEND || !supabaseAdmin) return;

    if (this.remoteDirty) {
      // A previous flush failed; do not overwrite the pending in-memory state.
      await this.flushToRemote();
      return;
    }

    const { data, error } = await supabaseAdmin
      .from(SUPABASE_STATE_TABLE)
      .select('data')
      .eq('id', SUPABASE_STATE_ROW_ID)
      .maybeSingle();

    if (error) {
      throw new Error(
        `Unable to read ARTÉLIA state from Supabase: ${error.message}`,
      );
    }

    if (data?.data && typeof data.data === 'object') {
      const parsed = data.data as PersistedDatabase & Record<string, unknown>;
      if (Array.isArray(parsed.profiles) && Array.isArray(parsed.artworks)) {
        const normalized = this.normalizeLoadedDb(parsed);
        this.db = normalized;
        // Persist back only when we had to normalize/migrate the shape.
        if (normalized !== parsed) {
          this.remoteDirty = true;
          await this.flushToRemote();
        }
        return;
      }
    }

    // First run: write the built-in relational seed to Supabase.
    this.db = this.buildInitialRelationalDb();
    this.remoteDirty = true;
    await this.flushToRemote();
  }

  // Persists the current document to Supabase when a mutation marked it dirty.
  async flushToRemote(): Promise<void> {
    if (!USE_SUPABASE_BACKEND || !supabaseAdmin || !this.remoteDirty) return;

    const snapshot = this.db;
    const { error } = await supabaseAdmin
      .from(SUPABASE_STATE_TABLE)
      .upsert(
        {
          id: SUPABASE_STATE_ROW_ID,
          schema_version: CURRENT_SCHEMA_VERSION,
          data: snapshot,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
      );

    if (error) {
      throw new Error(
        `Unable to write ARTÉLIA state to Supabase: ${error.message}`,
      );
    }
    this.remoteDirty = false;
  }

  private save(nextDb: PersistedDatabase = this.db): void {
    if (USE_SUPABASE_BACKEND) {
      this.remoteDirty = true;
      return;
    }
    const tmpPath = `${DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(nextDb, null, 2), 'utf-8');
    fs.renameSync(tmpPath, DB_PATH);
  }

  private hydrateProfile(raw: ProfileRecord): Profile {
    const discIds = this.db.profileDisciplines
      .filter((pd) => pd.profileId === raw.id)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((pd) => pd.disciplineId);
    const disciplineItems = discIds
      .map((id) => this.db.disciplines.find((d) => d.id === id))
      .filter((d): d is Discipline => Boolean(d));

    const skillIds = this.db.profileSkills
      .filter((ps) => ps.profileId === raw.id)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((ps) => ps.skillId);
    const skillItems = skillIds
      .map((id) => this.db.skills.find((s) => s.id === id))
      .filter((s): s is CatalogOption => Boolean(s));

    const materialIds = this.db.profileMaterials
      .filter((pm) => pm.profileId === raw.id)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((pm) => pm.materialId);
    const materialItems = materialIds
      .map((id) => this.db.materials.find((m) => m.id === id))
      .filter((m): m is CatalogOption => Boolean(m));

    const toolIds = this.db.profileTools
      .filter((pt) => pt.profileId === raw.id)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((pt) => pt.toolId);
    const toolItems = toolIds
      .map((id) => this.db.tools.find((t) => t.id === id))
      .filter((t): t is CatalogOption => Boolean(t));

    const achievements = this.db.achievements
      .filter((a) => a.profileId === raw.id)
      .sort((a, b) => (b.year || 0) - (a.year || 0));

    const profileCompleted = Boolean(
      raw.bio.trim() ||
        disciplineItems.length > 0 ||
        skillItems.length > 0 ||
        materialItems.length > 0 ||
        toolItems.length > 0 ||
        achievements.length > 0,
    );

    const feedPreferences = this.getUserFeedPreferences(raw.id);

    return {
      ...raw,
      disciplines: disciplineItems.map((d) => d.slug),
      disciplineItems,
      skills: skillItems.map((s) => s.name),
      skillItems,
      materials: materialItems.map((m) => m.name),
      materialItems,
      tools: toolItems.map((t) => t.name),
      toolItems,
      achievements,
      profileCompleted,
      // Database-backed onboarding status. Records created before this field
      // existed (seed/demo/legacy users) default to completed so returning
      // users are never sent through onboarding unnecessarily.
      onboardingCompleted: raw.onboardingCompleted ?? true,
      feedPreferences,
    };
  }

  private hydrateArtwork(raw: ArtworkRecord): Artwork {
    const disc = this.db.disciplines.find(
      (d) => d.id === raw.disciplineId || d.slug === raw.disciplineSlug,
    );
    const catLinks = this.db.artworkCategories
      .filter((ac) => ac.artworkId === raw.id)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    let categoryItems = catLinks
      .map((ac) => this.db.categories.find((c) => c.id === ac.categoryId))
      .filter((c): c is CatalogOption => Boolean(c));

    if (categoryItems.length === 0) {
      const fallbackCat =
        this.db.categories.find((c) => c.slug === raw.disciplineSlug) ||
        (disc
          ? {
              id: disc.id,
              slug: disc.slug,
              name: disc.name,
              isCustom: disc.isCustom,
              createdBy: disc.createdBy ?? null,
            }
          : null);
      if (fallbackCat) categoryItems = [fallbackCat];
    }

    const tagIds = this.db.artworkTags
      .filter((at) => at.artworkId === raw.id)
      .map((at) => at.tagId);
    const tagItems = tagIds
      .map((id) => this.db.tags.find((t) => t.id === id))
      .filter((t): t is CatalogOption => Boolean(t));

    const matIds = this.db.artworkMaterials
      .filter((am) => am.artworkId === raw.id)
      .map((am) => am.materialId);
    const materialItems = matIds
      .map((id) => this.db.materials.find((m) => m.id === id))
      .filter((m): m is CatalogOption => Boolean(m));

    const toolIds = this.db.artworkTools
      .filter((at) => at.artworkId === raw.id)
      .map((at) => at.toolId);
    const toolItems = toolIds
      .map((id) => this.db.tools.find((t) => t.id === id))
      .filter((t): t is CatalogOption => Boolean(t));

    const media = this.db.artworkMedia.filter((m) => m.artworkId === raw.id);

    return {
      id: raw.id,
      artistId: raw.artistId,
      disciplineSlug: disc?.slug || categoryItems[0]?.slug || raw.disciplineSlug,
      disciplineName: disc?.name || categoryItems[0]?.name || raw.disciplineSlug,
      categories: categoryItems.map((c) => c.slug),
      categoryItems,
      title: raw.title,
      description: raw.description,
      processNotes: raw.processNotes,
      mediumType: raw.mediumType,
      dimensionsOrSpec: raw.dimensionsOrSpec,
      yearCreated: raw.yearCreated,
      tags: tagItems.map((t) => t.name),
      tagItems,
      materialsUsed: materialItems.map((m) => m.name),
      materialItems,
      toolsUsed: toolItems.map((t) => t.name),
      toolItems,
      visibility: raw.visibility || 'public',
      isFeatured: raw.isFeatured,
      isCurated: raw.isCurated,
      ownershipDeclared: raw.ownershipDeclared,
      media,
      likeCount: raw.likeCount,
      commentCount: raw.commentCount,
      createdAt: raw.createdAt,
    };
  }

  getUserFeedPreferences(profileId: string | null): UserFeedPreferences {
    if (profileId && this.db.userFeedPreferences[profileId]) {
      const saved = this.db.userFeedPreferences[profileId];
      return {
        discoverLayout: VALID_DISCOVER_LAYOUTS.has(saved.discoverLayout)
          ? saved.discoverLayout
          : 'masonry',
        communityLayout: VALID_COMMUNITY_LAYOUTS.has(saved.communityLayout)
          ? saved.communityLayout
          : 'list',
        updatedAt: saved.updatedAt,
      };
    }
    return {
      discoverLayout: 'masonry',
      communityLayout: 'list',
    };
  }

  getSnapshot(viewerId: string | null) {
    const blockedByViewer = new Set(
      viewerId
        ? this.db.blocks.filter((b) => b.blockerId === viewerId).map((b) => b.blockedId)
        : [],
    );

    const visibleArtworks = this.db.artworks
      .filter((a) => {
        if (viewerId && this.isMutuallyBlocked(viewerId, a.artistId)) return false;
        if (a.visibility === 'private' && a.artistId !== viewerId) return false;
        return true;
      })
      .map((a) => this.hydrateArtwork(a));

    const publicArtworks = visibleArtworks.filter((a) => a.visibility === 'public');

    const disciplinesWithCounts = this.db.disciplines.map((d) => ({
      ...d,
      artworkCount: publicArtworks.filter(
        (a) =>
          a.disciplineSlug === d.slug ||
          Boolean(a.categoryItems?.some((c) => c.slug === d.slug)),
      ).length,
    }));

    const profiles = this.db.profiles.map((p) => this.hydrateProfile(p));

    const conversations = viewerId
      ? this.db.conversations.filter(
          (c) =>
            c.participantIds.includes(viewerId) &&
            !c.participantIds.some((pid) => pid !== viewerId && blockedByViewer.has(pid)),
        )
      : [];

    const commissionRequests = viewerId
      ? this.db.commissionRequests.filter(
          (cr) => cr.requesterId === viewerId || cr.artistId === viewerId,
        )
      : [];

    const applications = viewerId
      ? this.db.applications.filter((app) => {
          if (app.applicantId === viewerId) return true;
          const opp = this.db.opportunities.find((o) => o.id === app.opportunityId);
          return opp?.posterId === viewerId;
        })
      : [];

    const reactedPostIds = viewerId
      ? this.db.communityReactions
          .filter((r) => r.profileId === viewerId)
          .map((r) => r.postId)
      : [];
    const reactedSet = new Set(reactedPostIds);

    const communityPosts = this.db.communityPosts
      .filter((p) => !(viewerId && this.isMutuallyBlocked(viewerId, p.authorId)))
      .map((p) => {
        const disc =
          this.db.disciplines.find((d) => d.slug === p.disciplineSlug) ||
          this.db.categories.find((c) => c.slug === p.disciplineSlug);
        return {
          ...p,
          disciplineName: disc?.name || p.disciplineName || p.disciplineSlug,
          viewerReacted: reactedSet.has(p.id),
        };
      });

    const visiblePostIds = new Set(communityPosts.map((p) => p.id));
    const communityComments = this.db.communityComments.filter(
      (c) =>
        visiblePostIds.has(c.postId) &&
        !(viewerId && this.isMutuallyBlocked(viewerId, c.authorId)),
    );

    const collaborationRequests = this.db.collaborationRequests.filter(
      (cr) => !(viewerId && this.isMutuallyBlocked(viewerId, cr.authorId)),
    );

    return {
      profiles,
      disciplines: disciplinesWithCounts,
      catalog: {
        disciplines: disciplinesWithCounts,
        categories: this.db.categories,
        skills: this.db.skills,
        materials: this.db.materials,
        tools: this.db.tools,
        tags: this.db.tags,
      },
      artworks: visibleArtworks,
      comments: this.db.comments,
      collections: this.db.collections.filter(
        (c) => c.isPublic || c.curatorId === viewerId,
      ),
      communityPosts,
      communityComments,
      reactedPostIds,
      collaborationRequests,
      opportunities: this.db.opportunities,
      applications,
      conversations,
      commissionRequests,
      likedArtworkIds: viewerId
        ? this.db.likes.filter((l) => l.profileId === viewerId).map((l) => l.artworkId)
        : [],
      followingIds: viewerId
        ? this.db.follows.filter((f) => f.followerId === viewerId).map((f) => f.followingId)
        : [],
      blockedIds: Array.from(blockedByViewer),
      feedPreferences: this.getUserFeedPreferences(viewerId),
    };
  }

  getProfileById(id: string): Profile | undefined {
    const raw = this.db.profiles.find((p) => p.id === id);
    return raw ? this.hydrateProfile(raw) : undefined;
  }

  validateRegistration(input: {
    email: string;
    password: string;
    username: string;
    displayName: string;
    location?: string;
  }):
    | {
        email: string;
        username: string;
        displayName: string;
        location: string;
      }
    | { error: string } {
    const email = sanitizeText(input.email, 120).toLowerCase();
    const username = sanitizeText(input.username, 32)
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');
    const displayName = sanitizeText(input.displayName, 64);
    const password = typeof input.password === 'string' ? input.password : '';

    if (!email.includes('@') || password.length < 6) {
      return {
        error: 'Valid email and password (6+ characters) are required.',
      };
    }
    if (username.length < 3 || displayName.length < 2) {
      return {
        error: 'Username (3+ chars) and full name (2+ chars) are required.',
      };
    }
    if (this.db.accounts.some((a) => a.email === email)) {
      return { error: 'An account with this email already exists.' };
    }
    if (this.db.profiles.some((p) => p.username === username)) {
      return { error: 'This username is already taken.' };
    }
    return {
      email,
      username,
      displayName,
      location: sanitizeText(input.location, 80),
    };
  }

  private createProfileForIdentity(
    identity: {
      id: string;
      username: string;
      displayName: string;
      location: string;
    },
    account: {
      email: string;
      passwordHash: string;
      authUserId?: string;
      authProvider: 'local' | 'supabase';
    },
    avatarUrl?: string,
  ): { profile: Profile; token: string } {
    const rawProfile: ProfileRecord = {
      id: identity.id,
      username: identity.username,
      displayName: identity.displayName,
      bio: '',
      location: identity.location,
      avatarUrl: avatarUrl || '',
      coverUrl: '',
      availabilityStatus: 'open_to_commissions',
      isEmerging: true,
      websiteUrl: '',
      socialLinks: [],
      experiences: [],
      creativeNotes: '',
      followerCount: 0,
      followingCount: 0,
      onboardingCompleted: false,
      createdAt: new Date().toISOString(),
    };

    this.db.profiles.unshift(rawProfile);
    this.db.accounts.push({
      profileId: rawProfile.id,
      email: account.email,
      passwordHash: account.passwordHash,
      authUserId: account.authUserId,
      authProvider: account.authProvider,
    });
    this.save();
    return {
      profile: this.hydrateProfile(rawProfile),
      token: signSessionToken(rawProfile.id),
    };
  }

  register(input: {
    email: string;
    password: string;
    username: string;
    displayName: string;
    location?: string;
  }): { profile: Profile; token: string } | { error: string } {
    const valid = this.validateRegistration(input);
    if ('error' in valid) return valid;
    return this.createProfileForIdentity(
      {
        id: `prof-${crypto.randomUUID().slice(0, 8)}`,
        username: valid.username,
        displayName: valid.displayName,
        location: valid.location,
      },
      {
        email: valid.email,
        passwordHash: hashPassword(input.password),
        authProvider: 'local',
      },
    );
  }

  // Creates the ARTÉLIA profile for a user whose credentials already exist in
  // Supabase Auth. The profile id is the Supabase auth user id so the two
  // systems map 1:1 without an extra lookup column.
  registerWithSupabaseIdentity(
    input: {
      email: string;
      password: string;
      username: string;
      displayName: string;
      location?: string;
    },
    authUserId: string,
  ): { profile: Profile; token: string } | { error: string } {
    const valid = this.validateRegistration(input);
    if ('error' in valid) return valid;
    if (
      this.db.accounts.some(
        (a) => a.authUserId === authUserId || a.profileId === authUserId,
      )
    ) {
      return { error: 'An account with this identity already exists.' };
    }
    return this.createProfileForIdentity(
      {
        id: authUserId,
        username: valid.username,
        displayName: valid.displayName,
        location: valid.location,
      },
      {
        email: valid.email,
        passwordHash: '',
        authUserId,
        authProvider: 'supabase',
      },
    );
  }

  findProfileForAuthUser(authUserId: string): Profile | undefined {
    const direct = this.getProfileById(authUserId);
    if (direct) return direct;
    const account = this.db.accounts.find(
      (a) => a.authUserId === authUserId,
    );
    return account ? this.getProfileById(account.profileId) : undefined;
  }

  // Links or creates an ARTÉLIA profile for a user authenticated with an
  // OAuth provider (Google). Existing accounts are matched by auth user id
  // first; otherwise an account with the same email is linked to the OAuth
  // identity (no duplicate profiles). New identities get a profile whose id
  // is the Supabase auth user id, mirroring registerWithSupabaseIdentity.
  signInWithOAuthIdentity(authUser: {
    id: string;
    email: string;
    displayName: string;
    avatarUrl: string;
  }): { profile: Profile; token: string; isNewRegistration: boolean } | { error: string } {
    const email = sanitizeText(authUser.email, 120).toLowerCase();
    if (!email.includes('@')) {
      return { error: 'The OAuth provider did not share a valid email address.' };
    }

    // Returning user: the identity is already linked.
    const linked = this.findProfileForAuthUser(authUser.id);
    if (linked) {
      return {
        profile: linked,
        token: signSessionToken(linked.id),
        isNewRegistration: false,
      };
    }

    // Existing account with the same email: link the OAuth identity to it.
    const emailAccount = this.db.accounts.find((a) => a.email === email);
    if (emailAccount) {
      emailAccount.authUserId = authUser.id;
      emailAccount.authProvider = 'supabase';
      this.save();
      const profile = this.getProfileById(emailAccount.profileId);
      if (!profile) return { error: 'Linked account profile not found.' };
      return {
        profile,
        token: signSessionToken(profile.id),
        isNewRegistration: false,
      };
    }

    // New OAuth user: derive a unique username from the email.
    const rawPrefix = sanitizeText(email.split('@')[0], 32)
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');
    const base = rawPrefix.length >= 3 ? rawPrefix.slice(0, 24) : '';
    let username = base;
    if (!username) {
      let n = 0;
      do {
        username = `artist-${n.toString(36)}`;
        n += 1;
      } while (this.db.profiles.some((p) => p.username === username));
    } else {
      let n = 0;
      while (this.db.profiles.some((p) => p.username === username)) {
        n += 1;
        username = `${base.slice(0, Math.max(1, base.length - 1 - String(n).length))}-${n}`;
      }
    }

    const displayName =
      sanitizeText(authUser.displayName, 64) ||
      sanitizeText(email.split('@')[0], 64) ||
      'New Artist';
    const avatarUrl = sanitizeUrl(authUser.avatarUrl);

    const created = this.createProfileForIdentity(
      {
        id: authUser.id,
        username,
        displayName,
        location: '',
      },
      {
        email,
        passwordHash: '',
        authUserId: authUser.id,
        authProvider: 'supabase',
      },
      avatarUrl,
    );
    return {
      profile: created.profile,
      token: created.token,
      isNewRegistration: true,
    };
  }

  // Marks onboarding as completed for a profile. Returns the updated
  // hydrated profile. Only the profile itself is touched; other profile
  // fields are preserved (Google metadata is never overwritten).
  completeOnboarding(
    profileId: string,
  ): { profile: Profile } | { error: string } {
    const raw = this.db.profiles.find((p) => p.id === profileId);
    if (!raw) return { error: 'Profile not found.' };
    raw.onboardingCompleted = true;
    this.save();
    const profile = this.hydrateProfile(raw);
    return { profile };
  }

  login(
    emailInput: string,
    password: string,
  ): { profile: Profile; token: string } | { error: string } {
    const email = sanitizeText(emailInput, 120).toLowerCase();
    const account = this.db.accounts.find((a) => a.email === email);
    if (!account || !verifyPassword(password, account.passwordHash)) {
      return { error: 'Invalid email or password.' };
    }
    const profile = this.getProfileById(account.profileId);
    if (!profile) return { error: 'Profile not found.' };
    return { profile, token: signSessionToken(profile.id) };
  }

  private replaceProfileRelation<T extends CatalogOption>(
    profileId: string,
    rawValues: string[],
    catalog: T[],
    prefix: string,
    maxItems: number,
    onInsert: (item: T, sortOrder: number) => void,
    clearExisting: () => void,
    buildExtra?: (slug: string, name: string) => Partial<T>,
  ) {
    clearExisting();
    const seen = new Set<string>();
    let sortOrder = 0;
    for (const raw of rawValues.slice(0, maxItems)) {
      const clean = sanitizeText(raw, 56);
      if (!clean) continue;
      const item = this.upsertCatalogItem(
        catalog,
        prefix,
        clean,
        profileId,
        buildExtra,
      );
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      onInsert(item, sortOrder++);
    }
  }

  updateProfile(
    profileId: string,
    patch: Partial<{
      username: string;
      displayName: string;
      bio: string;
      location: string;
      availabilityStatus: Profile['availabilityStatus'];
      websiteUrl: string;
      avatarUrl: string;
      coverUrl: string;
      avatarPublicId: string;
      coverPublicId: string;
      socialLinks: SocialLink[];
      disciplines: string[];
      skills: string[];
      materials: string[];
      tools: string[];
      experiences: ExperienceItem[];
      creativeNotes: string;
      achievements: Achievement[];
    }>,
  ): {
    profile: Profile;
    orphanedMedia?: Array<{ publicId: string; mimeType?: string }>;
  } | { error: string } {
    const profile = this.db.profiles.find((p) => p.id === profileId);
    if (!profile) return { error: 'Profile not found.' };
    const orphanedMedia: Array<{ publicId: string; mimeType?: string }> = [];

    if (patch.username !== undefined) {
      const cleanUser = sanitizeText(patch.username, 32)
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '');
      if (cleanUser.length < 3) {
        return { error: 'Username must be at least 3 valid characters.' };
      }
      if (
        this.db.profiles.some(
          (other) => other.id !== profileId && other.username === cleanUser,
        )
      ) {
        return { error: 'This username is already taken.' };
      }
      profile.username = cleanUser;
    }

    if (patch.displayName !== undefined) {
      const clean = sanitizeText(patch.displayName, 64);
      if (clean.length < 2) {
        return { error: 'Full name must be at least 2 characters.' };
      }
      profile.displayName = clean;
    }

    if (patch.bio !== undefined) profile.bio = sanitizeText(patch.bio, 800);
    if (patch.location !== undefined) profile.location = sanitizeText(patch.location, 80);
    if (patch.creativeNotes !== undefined) {
      profile.creativeNotes = sanitizeText(patch.creativeNotes, 1000);
    }
    if (patch.websiteUrl !== undefined) {
      const rawWeb = String(patch.websiteUrl || '').trim();
      if (rawWeb && !sanitizeUrl(rawWeb)) {
        return { error: 'Please enter a valid http:// or https:// website URL.' };
      }
      profile.websiteUrl = sanitizeUrl(rawWeb);
    }
    if (patch.avatarUrl !== undefined) profile.avatarUrl = sanitizeUrl(patch.avatarUrl);
    if (patch.coverUrl !== undefined) profile.coverUrl = sanitizeUrl(patch.coverUrl);
    if (patch.avatarPublicId !== undefined) {
      const next = sanitizeText(patch.avatarPublicId, 220);
      const safeNext =
        next && isOwnedCloudinaryPublicId(next, profileId) ? next : '';
      if (profile.avatarPublicId && profile.avatarPublicId !== safeNext) {
        orphanedMedia.push({ publicId: profile.avatarPublicId });
      }
      profile.avatarPublicId = safeNext || undefined;
    }
    if (patch.coverPublicId !== undefined) {
      const next = sanitizeText(patch.coverPublicId, 220);
      const safeNext =
        next && isOwnedCloudinaryPublicId(next, profileId) ? next : '';
      if (profile.coverPublicId && profile.coverPublicId !== safeNext) {
        orphanedMedia.push({ publicId: profile.coverPublicId });
      }
      profile.coverPublicId = safeNext || undefined;
    }
    if (patch.availabilityStatus && VALID_AVAILABILITY.has(patch.availabilityStatus)) {
      profile.availabilityStatus = patch.availabilityStatus;
    }

    if (Array.isArray(patch.socialLinks)) {
      profile.socialLinks = patch.socialLinks
        .map((sl) => {
          const url = sanitizeUrl(sl?.url);
          const platform = sanitizeText(sl?.platform, 32);
          if (!url || !platform) return null;
          return {
            id: sanitizeText(sl?.id, 32) || `sl-${crypto.randomUUID().slice(0, 8)}`,
            platform,
            url,
          };
        })
        .filter((x): x is SocialLink => Boolean(x))
        .slice(0, 10);
    }

    if (Array.isArray(patch.experiences)) {
      profile.experiences = patch.experiences
        .map((exp) => {
          const role = sanitizeText(exp?.role, 80);
          const organization = sanitizeText(exp?.organization, 80);
          const period = sanitizeText(exp?.period, 48);
          const description = sanitizeText(exp?.description, 500);
          if (!role && !organization) return null;
          return {
            id: sanitizeText(exp?.id, 32) || `exp-${crypto.randomUUID().slice(0, 8)}`,
            role,
            organization,
            period,
            description,
          };
        })
        .filter((x): x is ExperienceItem => Boolean(x))
        .slice(0, 12);
    }

    if (Array.isArray(patch.disciplines)) {
      this.replaceProfileRelation(
        profileId,
        patch.disciplines,
        this.db.disciplines,
        'disc',
        12,
        (disc, sortOrder) => {
          this.db.profileDisciplines.push({
            profileId,
            disciplineId: disc.id,
            sortOrder,
          });
        },
        () => {
          this.db.profileDisciplines = this.db.profileDisciplines.filter(
            (pd) => pd.profileId !== profileId,
          );
        },
        () => ({ description: 'Custom creative discipline.' }),
      );
    }

    if (Array.isArray(patch.skills)) {
      this.replaceProfileRelation(
        profileId,
        patch.skills,
        this.db.skills,
        'sk',
        20,
        (sk, sortOrder) => {
          this.db.profileSkills.push({ profileId, skillId: sk.id, sortOrder });
        },
        () => {
          this.db.profileSkills = this.db.profileSkills.filter(
            (ps) => ps.profileId !== profileId,
          );
        },
      );
    }

    if (Array.isArray(patch.materials)) {
      this.replaceProfileRelation(
        profileId,
        patch.materials,
        this.db.materials,
        'mat',
        20,
        (mat, sortOrder) => {
          this.db.profileMaterials.push({
            profileId,
            materialId: mat.id,
            sortOrder,
          });
        },
        () => {
          this.db.profileMaterials = this.db.profileMaterials.filter(
            (pm) => pm.profileId !== profileId,
          );
        },
      );
    }

    if (Array.isArray(patch.tools)) {
      this.replaceProfileRelation(
        profileId,
        patch.tools,
        this.db.tools,
        'tool',
        20,
        (tl, sortOrder) => {
          this.db.profileTools.push({ profileId, toolId: tl.id, sortOrder });
        },
        () => {
          this.db.profileTools = this.db.profileTools.filter(
            (pt) => pt.profileId !== profileId,
          );
        },
      );
    }

    if (Array.isArray(patch.achievements)) {
      const cleaned: Achievement[] = [];
      for (const rawAch of patch.achievements.slice(0, 24)) {
        const normalized = this.sanitizeAchievementInput(profileId, rawAch);
        if (normalized) cleaned.push(normalized);
      }
      this.db.achievements = [
        ...this.db.achievements.filter((a) => a.profileId !== profileId),
        ...cleaned,
      ];
    }

    this.save();
    return {
      profile: this.hydrateProfile(profile),
      ...(orphanedMedia.length > 0 ? { orphanedMedia } : {}),
    };
  }

  private sanitizeAchievementInput(
    profileId: string,
    raw: Partial<Achievement>,
    existingId?: string,
  ): Achievement | null {
    const title = sanitizeText(raw.title, 160);
    if (title.length < 2) return null;
    const institution = sanitizeText(raw.institution, 120);
    const yearOrDate =
      sanitizeText(raw.yearOrDate, 40) ||
      (raw.year ? String(raw.year) : String(new Date().getFullYear()));
    const parsedYearMatch = yearOrDate.match(/(19|20)\d{2}/);
    const year = parsedYearMatch
      ? Number(parsedYearMatch[0])
      : Number(raw.year) || new Date().getFullYear();

    return {
      id: existingId || sanitizeText(raw.id, 32) || `ach-${crypto.randomUUID().slice(0, 8)}`,
      profileId,
      title,
      achievementType:
        raw.achievementType && VALID_ACHIEVEMENT_TYPES.has(raw.achievementType)
          ? raw.achievementType
          : 'award',
      institution: institution || 'Independent / Self-Issued',
      year,
      yearOrDate,
      description: sanitizeText(raw.description, 600),
      evidenceUrl: sanitizeUrl(raw.evidenceUrl),
      certificateUrl: sanitizeUrl(raw.certificateUrl),
    };
  }

  createAchievement(
    profileId: string,
    payload: Partial<Achievement>,
  ): { achievement: Achievement; profile: Profile } | { error: string } {
    const profile = this.db.profiles.find((p) => p.id === profileId);
    if (!profile) return { error: 'Profile not found.' };
    const ach = this.sanitizeAchievementInput(profileId, payload);
    if (!ach) {
      return { error: 'Achievement title (2+ characters) is required.' };
    }
    this.db.achievements.unshift(ach);
    this.save();
    return { achievement: ach, profile: this.hydrateProfile(profile) };
  }

  updateAchievement(
    profileId: string,
    achievementId: string,
    payload: Partial<Achievement>,
  ): { achievement: Achievement; profile: Profile } | { error: string } {
    const idx = this.db.achievements.findIndex((a) => a.id === achievementId);
    if (idx < 0) return { error: 'Achievement not found.' };
    if (this.db.achievements[idx].profileId !== profileId) {
      return { error: 'You can only edit your own achievements.' };
    }
    const updated = this.sanitizeAchievementInput(
      profileId,
      { ...this.db.achievements[idx], ...payload },
      achievementId,
    );
    if (!updated) return { error: 'Achievement title (2+ characters) is required.' };
    this.db.achievements[idx] = updated;
    this.save();
    const profile = this.db.profiles.find((p) => p.id === profileId)!;
    return { achievement: updated, profile: this.hydrateProfile(profile) };
  }

  deleteAchievement(
    profileId: string,
    achievementId: string,
  ): { profile: Profile } | { error: string } {
    const existing = this.db.achievements.find((a) => a.id === achievementId);
    if (!existing) return { error: 'Achievement not found.' };
    if (existing.profileId !== profileId) {
      return { error: 'You can only delete your own achievements.' };
    }
    this.db.achievements = this.db.achievements.filter((a) => a.id !== achievementId);
    this.save();
    const profile = this.db.profiles.find((p) => p.id === profileId)!;
    return { profile: this.hydrateProfile(profile) };
  }

  toggleFollow(followerId: string, targetId: string) {
    if (followerId === targetId) return { error: 'Cannot follow yourself.' };
    const target = this.db.profiles.find((p) => p.id === targetId);
    const follower = this.db.profiles.find((p) => p.id === followerId);
    if (!target || !follower) return { error: 'Profile not found.' };
    if (this.isMutuallyBlocked(followerId, targetId)) {
      return { error: 'Cannot follow a blocked profile.' };
    }

    const idx = this.db.follows.findIndex(
      (f) => f.followerId === followerId && f.followingId === targetId,
    );
    let following: boolean;
    if (idx >= 0) {
      this.db.follows.splice(idx, 1);
      target.followerCount = Math.max(0, target.followerCount - 1);
      follower.followingCount = Math.max(0, follower.followingCount - 1);
      following = false;
    } else {
      this.db.follows.push({ followerId, followingId: targetId });
      target.followerCount += 1;
      follower.followingCount += 1;
      following = true;
    }
    this.save();
    return {
      following,
      followerCount: target.followerCount,
      followingCount: follower.followingCount,
    };
  }

  toggleBlock(blockerId: string, blockedId: string) {
    if (blockerId === blockedId) return { error: 'Cannot block yourself.' };
    if (!this.db.profiles.some((p) => p.id === blockedId)) {
      return { error: 'Profile not found.' };
    }
    const idx = this.db.blocks.findIndex(
      (b) => b.blockerId === blockerId && b.blockedId === blockedId,
    );
    let blocked: boolean;
    if (idx >= 0) {
      this.db.blocks.splice(idx, 1);
      blocked = false;
    } else {
      this.db.blocks.push({ blockerId, blockedId });
      blocked = true;
    }
    this.save();
    return { blocked };
  }

  isMutuallyBlocked(a: string, b: string): boolean {
    return this.db.blocks.some(
      (blk) =>
        (blk.blockerId === a && blk.blockedId === b) ||
        (blk.blockerId === b && blk.blockedId === a),
    );
  }

  private syncArtworkRelations(
    artworkId: string,
    artistId: string,
    input: {
      categories?: string[];
      tags?: string[];
      materialsUsed?: string[];
      toolsUsed?: string[];
    },
  ) {
    if (Array.isArray(input.categories)) {
      this.db.artworkCategories = this.db.artworkCategories.filter(
        (ac) => ac.artworkId !== artworkId,
      );
      const seen = new Set<string>();
      let sortOrder = 0;
      for (const rawCat of input.categories.slice(0, 8)) {
        const cat = this.upsertCatalogItem(this.db.categories, 'cat', rawCat, artistId);
        if (!cat || seen.has(cat.id)) continue;
        seen.add(cat.id);
        this.db.artworkCategories.push({
          artworkId,
          categoryId: cat.id,
          sortOrder: sortOrder++,
        });
      }
    }

    if (Array.isArray(input.tags)) {
      this.db.artworkTags = this.db.artworkTags.filter((at) => at.artworkId !== artworkId);
      const seen = new Set<string>();
      for (const rawTag of input.tags.slice(0, 16)) {
        const clean = sanitizeText(rawTag, 36).toLowerCase();
        if (!clean) continue;
        const tg = this.upsertCatalogItem(this.db.tags, 'tag', clean, artistId);
        if (!tg || seen.has(tg.id)) continue;
        seen.add(tg.id);
        this.db.artworkTags.push({ artworkId, tagId: tg.id });
      }
    }

    if (Array.isArray(input.materialsUsed)) {
      this.db.artworkMaterials = this.db.artworkMaterials.filter(
        (am) => am.artworkId !== artworkId,
      );
      const seen = new Set<string>();
      for (const rawMat of input.materialsUsed.slice(0, 12)) {
        const mat = this.upsertCatalogItem(this.db.materials, 'mat', rawMat, artistId);
        if (!mat || seen.has(mat.id)) continue;
        seen.add(mat.id);
        this.db.artworkMaterials.push({ artworkId, materialId: mat.id });
      }
    }

    if (Array.isArray(input.toolsUsed)) {
      this.db.artworkTools = this.db.artworkTools.filter(
        (at) => at.artworkId !== artworkId,
      );
      const seen = new Set<string>();
      for (const rawTool of input.toolsUsed.slice(0, 12)) {
        const tl = this.upsertCatalogItem(this.db.tools, 'tool', rawTool, artistId);
        if (!tl || seen.has(tl.id)) continue;
        seen.add(tl.id);
        this.db.artworkTools.push({ artworkId, toolId: tl.id });
      }
    }
  }

  createArtwork(
    artistId: string,
    payload: {
      title: string;
      description?: string;
      processNotes?: string;
      disciplineSlug?: string;
      categories?: string[];
      mediumType?: Artwork['mediumType'];
      visibility?: ArtworkVisibility;
      tags?: string[];
      materialsUsed?: string[];
      toolsUsed?: string[];
      mediaUrl?: string;
      mediaPublicId?: string;
      mimeType?: string;
      aspectRatio?: ArtworkMedia['aspectRatio'];
      fileName?: string;
      fileSizeBytes?: number;
      width?: number;
      height?: number;
      durationSeconds?: number;
      generativeVariant?: ArtworkMedia['generativeVariant'];
      ownershipDeclared: boolean;
    },
  ): { artwork: Artwork } | { error: string } {
    if (!this.db.profiles.some((p) => p.id === artistId)) {
      return { error: 'Creator profile not found.' };
    }
    if (!payload.ownershipDeclared) {
      return { error: 'Please confirm original authorship or publishing rights.' };
    }
    const title = sanitizeText(payload.title, 140);
    const description = sanitizeText(payload.description ?? '', 1500);
    if (title.length < 2) {
      return { error: 'Please provide a title (2+ characters).' };
    }

    const rawCategories =
      Array.isArray(payload.categories) && payload.categories.length > 0
        ? payload.categories.map((c) => sanitizeText(c, 56)).filter(Boolean)
        : [sanitizeText(payload.disciplineSlug, 56) || 'visual-art'];

    const primaryCategoryInput = rawCategories[0] || 'visual-art';
    const primaryCat =
      this.upsertCatalogItem(this.db.categories, 'cat', primaryCategoryInput, artistId) ||
      this.db.categories[0];

    const matchingDisc =
      this.db.disciplines.find(
        (d) =>
          d.slug === primaryCat.slug ||
          d.slug === slugify(primaryCategoryInput) ||
          d.name.toLowerCase() === primaryCategoryInput.toLowerCase(),
      ) || null;

    const mimeType = sanitizeText(payload.mimeType, 60) || 'image/jpeg';
    let mediumType: Artwork['mediumType'] = 'image';
    if (payload.mediumType && VALID_MEDIUM_TYPES.has(payload.mediumType)) {
      mediumType = payload.mediumType;
    } else if (mimeType === 'image/gif') {
      mediumType = 'animation';
    } else if (mimeType.startsWith('video/')) {
      mediumType = 'video';
    } else if (mimeType.startsWith('audio/')) {
      mediumType = 'audio';
    } else if (mimeType === 'model/gltf-binary') {
      mediumType = '3d_render';
    }

    const aspectRatio =
      payload.aspectRatio && VALID_ASPECT_RATIOS.has(payload.aspectRatio)
        ? payload.aspectRatio
        : '4:3';
    const generativeVariant =
      payload.generativeVariant && VALID_GENERATIVE_VARIANTS.has(payload.generativeVariant)
        ? payload.generativeVariant
        : 'kinetic-grid';

    const visibility: ArtworkVisibility =
      payload.visibility && VALID_VISIBILITY.has(payload.visibility)
        ? payload.visibility
        : 'public';

    const artworkId = `art-${crypto.randomUUID().slice(0, 8)}`;
    const cleanUrl = sanitizeUrl(payload.mediaUrl || '');
    const rawPublicId = sanitizeText(payload.mediaPublicId, 220);
    const cleanPublicId =
      rawPublicId && isOwnedCloudinaryPublicId(rawPublicId, artistId)
        ? rawPublicId
        : undefined;

    const width =
      typeof payload.width === 'number' && payload.width > 0
        ? Math.round(payload.width)
        : undefined;
    const height =
      typeof payload.height === 'number' && payload.height > 0
        ? Math.round(payload.height)
        : undefined;
    const fileSizeBytes =
      typeof payload.fileSizeBytes === 'number' && payload.fileSizeBytes > 0
        ? Math.round(payload.fileSizeBytes)
        : undefined;
    const durationSeconds =
      typeof payload.durationSeconds === 'number' && payload.durationSeconds > 0
        ? Number(payload.durationSeconds.toFixed(2))
        : undefined;

    const record: ArtworkRecord = {
      id: artworkId,
      artistId,
      disciplineId: matchingDisc?.id || primaryCat.id,
      disciplineSlug: matchingDisc?.slug || primaryCat.slug,
      title,
      description,
      processNotes: sanitizeText(payload.processNotes, 1200),
      mediumType,
      yearCreated: new Date().getFullYear(),
      visibility,
      isFeatured: false,
      isCurated: false,
      ownershipDeclared: true,
      likeCount: 0,
      commentCount: 0,
      createdAt: new Date().toISOString(),
    };

    const mediaRecord: ArtworkMedia = {
      id: `med-${crypto.randomUUID().slice(0, 8)}`,
      artworkId,
      mediaUrl: cleanUrl,
      mimeType,
      aspectRatio,
      caption: title,
      fileName: sanitizeText(payload.fileName, 140) || undefined,
      fileSizeBytes,
      width,
      height,
      durationSeconds,
      publicId: cleanPublicId,
      generativeVariant: cleanUrl ? undefined : generativeVariant,
    };

    this.db.artworks.unshift(record);
    this.db.artworkMedia.push(mediaRecord);
    this.syncArtworkRelations(artworkId, artistId, {
      categories: rawCategories,
      tags: payload.tags || [],
      materialsUsed: payload.materialsUsed || [],
      toolsUsed: payload.toolsUsed || [],
    });

    this.save();
    return { artwork: this.hydrateArtwork(record) };
  }

  updateArtwork(
    artistId: string,
    artworkId: string,
    payload: Partial<{
      title: string;
      description: string;
      processNotes: string;
      disciplineSlug: string;
      categories: string[];
      visibility: ArtworkVisibility;
      tags: string[];
      materialsUsed: string[];
      toolsUsed: string[];
      mediaUrl: string;
      mediaPublicId: string;
      mimeType: string;
      mediumType: Artwork['mediumType'];
      aspectRatio: ArtworkMedia['aspectRatio'];
      fileName: string;
      fileSizeBytes: number;
      width: number;
      height: number;
      durationSeconds: number;
      generativeVariant: ArtworkMedia['generativeVariant'];
    }>,
  ): {
    artwork: Artwork;
    orphanedMedia?: Array<{ publicId: string; mimeType?: string }>;
  } | { error: string } {
    const record = this.db.artworks.find((a) => a.id === artworkId);
    if (!record) return { error: 'Artwork not found.' };
    if (record.artistId !== artistId) {
      return { error: 'You can only edit your own works.' };
    }
    const orphanedMedia: Array<{ publicId: string; mimeType?: string }> = [];

    if (payload.title !== undefined) {
      const cleanTitle = sanitizeText(payload.title, 140);
      if (cleanTitle.length < 2) {
        return { error: 'Title must be at least 2 characters.' };
      }
      record.title = cleanTitle;
    }
    if (payload.description !== undefined) {
      record.description = sanitizeText(payload.description, 1500);
    }
    if (payload.processNotes !== undefined) {
      record.processNotes = sanitizeText(payload.processNotes, 1200);
    }
    if (Array.isArray(payload.categories) && payload.categories.length > 0) {
      const firstRaw = sanitizeText(payload.categories[0], 56);
      const primaryCat = this.upsertCatalogItem(
        this.db.categories,
        'cat',
        firstRaw,
        artistId,
      );
      if (primaryCat) {
        const matchingDisc = this.db.disciplines.find((d) => d.slug === primaryCat.slug);
        record.disciplineId = matchingDisc?.id || primaryCat.id;
        record.disciplineSlug = matchingDisc?.slug || primaryCat.slug;
      }
    } else if (payload.disciplineSlug !== undefined) {
      const cat = this.upsertCatalogItem(
        this.db.categories,
        'cat',
        payload.disciplineSlug,
        artistId,
      );
      const disc = this.db.disciplines.find(
        (d) => d.slug === (cat?.slug || slugify(payload.disciplineSlug!)),
      );
      if (disc) {
        record.disciplineId = disc.id;
        record.disciplineSlug = disc.slug;
      } else if (cat) {
        record.disciplineId = cat.id;
        record.disciplineSlug = cat.slug;
      }
    }
    if (payload.visibility && VALID_VISIBILITY.has(payload.visibility)) {
      record.visibility = payload.visibility;
    }
    if (payload.mediumType && VALID_MEDIUM_TYPES.has(payload.mediumType)) {
      record.mediumType = payload.mediumType;
    }

    const existingMedia = this.db.artworkMedia.find((m) => m.artworkId === artworkId);
    if (
      existingMedia &&
      (payload.mediaUrl !== undefined ||
        payload.mediaPublicId !== undefined ||
        payload.mimeType !== undefined ||
        payload.aspectRatio !== undefined ||
        payload.generativeVariant !== undefined)
    ) {
      if (payload.mediaUrl !== undefined) {
        existingMedia.mediaUrl = sanitizeUrl(payload.mediaUrl);
      }
      if (payload.mimeType !== undefined) {
        existingMedia.mimeType = sanitizeText(payload.mimeType, 60) || existingMedia.mimeType;
      }
      if (payload.aspectRatio && VALID_ASPECT_RATIOS.has(payload.aspectRatio)) {
        existingMedia.aspectRatio = payload.aspectRatio;
      }
      if (payload.fileName !== undefined) {
        existingMedia.fileName = sanitizeText(payload.fileName, 140) || undefined;
      }
      if (typeof payload.fileSizeBytes === 'number') {
        existingMedia.fileSizeBytes = Math.round(payload.fileSizeBytes);
      }
      if (typeof payload.width === 'number') {
        existingMedia.width = Math.round(payload.width);
      }
      if (typeof payload.height === 'number') {
        existingMedia.height = Math.round(payload.height);
      }
      if (typeof payload.durationSeconds === 'number') {
        existingMedia.durationSeconds = Number(payload.durationSeconds.toFixed(2));
      }
      if (payload.mediaPublicId !== undefined) {
        const next = sanitizeText(payload.mediaPublicId, 220);
        const safeNext =
          next && isOwnedCloudinaryPublicId(next, artistId) ? next : '';
        if (existingMedia.publicId && existingMedia.publicId !== safeNext) {
          orphanedMedia.push({
            publicId: existingMedia.publicId,
            mimeType: existingMedia.mimeType,
          });
        }
        existingMedia.publicId = safeNext || undefined;
      }
      if (existingMedia.mediaUrl) {
        existingMedia.generativeVariant = undefined;
      } else if (
        payload.generativeVariant &&
        VALID_GENERATIVE_VARIANTS.has(payload.generativeVariant)
      ) {
        existingMedia.generativeVariant = payload.generativeVariant;
      }
    }

    this.syncArtworkRelations(artworkId, artistId, {
      categories: payload.categories,
      tags: payload.tags,
      materialsUsed: payload.materialsUsed,
      toolsUsed: payload.toolsUsed,
    });

    this.save();
    return {
      artwork: this.hydrateArtwork(record),
      ...(orphanedMedia.length > 0 ? { orphanedMedia } : {}),
    };
  }

  deleteArtwork(
    artistId: string,
    artworkId: string,
  ): {
    deleted: boolean;
    orphanedMedia?: Array<{ publicId: string; mimeType?: string }>;
  } | { error: string } {
    const existing = this.db.artworks.find((a) => a.id === artworkId);
    if (!existing) return { error: 'Artwork not found.' };
    if (existing.artistId !== artistId) {
      return { error: 'You can only delete your own works.' };
    }
    const orphanedMedia = this.db.artworkMedia
      .filter((m) => m.artworkId === artworkId && m.publicId)
      .map((m) => ({ publicId: m.publicId as string, mimeType: m.mimeType }));
    this.db.artworks = this.db.artworks.filter((a) => a.id !== artworkId);
    this.db.artworkMedia = this.db.artworkMedia.filter((m) => m.artworkId !== artworkId);
    this.db.artworkCategories = this.db.artworkCategories.filter(
      (ac) => ac.artworkId !== artworkId,
    );
    this.db.artworkTags = this.db.artworkTags.filter((at) => at.artworkId !== artworkId);
    this.db.artworkMaterials = this.db.artworkMaterials.filter(
      (am) => am.artworkId !== artworkId,
    );
    this.db.artworkTools = this.db.artworkTools.filter((at) => at.artworkId !== artworkId);
    this.db.comments = this.db.comments.filter((c) => c.artworkId !== artworkId);
    this.db.likes = this.db.likes.filter((l) => l.artworkId !== artworkId);
    this.db.collections.forEach((col) => {
      col.artworkIds = col.artworkIds.filter((id) => id !== artworkId);
    });
    this.save();
    return {
      deleted: true,
      ...(orphanedMedia.length > 0 ? { orphanedMedia } : {}),
    };
  }

  toggleLike(profileId: string, artworkId: string) {
    const artwork = this.db.artworks.find((a) => a.id === artworkId);
    if (!artwork) return null;
    const idx = this.db.likes.findIndex(
      (l) => l.artworkId === artworkId && l.profileId === profileId,
    );
    let liked: boolean;
    if (idx >= 0) {
      this.db.likes.splice(idx, 1);
      artwork.likeCount = Math.max(0, artwork.likeCount - 1);
      liked = false;
    } else {
      this.db.likes.push({ artworkId, profileId });
      artwork.likeCount += 1;
      liked = true;
    }
    this.save();
    return { liked, likeCount: artwork.likeCount };
  }

  addComment(
    authorId: string,
    artworkId: string,
    bodyInput: string,
    isCritique: boolean,
  ): { comment: ArtworkComment } | { error: string } {
    const artwork = this.db.artworks.find((a) => a.id === artworkId);
    if (!artwork) return { error: 'Artwork not found.' };
    const body = sanitizeText(bodyInput, 1500);
    if (!body) return { error: 'Comment cannot be empty.' };

    const comment: ArtworkComment = {
      id: `com-${crypto.randomUUID().slice(0, 8)}`,
      artworkId,
      authorId,
      body,
      isCritique: Boolean(isCritique),
      createdAt: new Date().toISOString(),
    };
    this.db.comments.unshift(comment);
    artwork.commentCount += 1;
    this.save();
    return { comment };
  }

  createCollection(
    curatorId: string,
    titleInput: string,
    descriptionInput: string,
    initialArtworkId?: string,
  ): { collection: ArtCollection } | { error: string } {
    const title = sanitizeText(titleInput, 120);
    if (title.length < 2) {
      return { error: 'Collection title must be at least 2 characters.' };
    }
    if (initialArtworkId && !this.db.artworks.some((a) => a.id === initialArtworkId)) {
      return { error: 'Referenced artwork not found.' };
    }
    const collection: ArtCollection = {
      id: `col-${crypto.randomUUID().slice(0, 8)}`,
      curatorId,
      title,
      description: sanitizeText(descriptionInput, 500),
      isPublic: true,
      artworkIds: initialArtworkId ? [initialArtworkId] : [],
      createdAt: new Date().toISOString(),
    };
    this.db.collections.unshift(collection);
    this.save();
    return { collection };
  }

  toggleCollectionArtwork(
    curatorId: string,
    collectionId: string,
    artworkId: string,
  ): { collection: ArtCollection } | { error: string } {
    const col = this.db.collections.find((c) => c.id === collectionId);
    if (!col) return { error: 'Collection not found.' };
    if (col.curatorId !== curatorId) {
      return { error: 'Only the curator can modify this collection.' };
    }
    if (!this.db.artworks.some((a) => a.id === artworkId)) {
      return { error: 'Artwork not found.' };
    }
    const idx = col.artworkIds.indexOf(artworkId);
    if (idx >= 0) col.artworkIds.splice(idx, 1);
    else col.artworkIds.push(artworkId);
    this.save();
    return { collection: col };
  }

  openOrCreateConversation(
    senderId: string,
    recipientId: string,
  ): { conversation: Conversation } | { error: string } {
    if (senderId === recipientId) return { error: 'Cannot message yourself.' };
    if (!this.db.profiles.some((p) => p.id === recipientId)) {
      return { error: 'Recipient not found.' };
    }
    if (this.isMutuallyBlocked(senderId, recipientId)) {
      return { error: 'Messaging is unavailable due to a privacy block.' };
    }

    const existing = this.db.conversations.find(
      (c) => c.participantIds.includes(senderId) && c.participantIds.includes(recipientId),
    );
    if (existing) return { conversation: existing };

    const recipientFollowsSender = this.db.follows.some(
      (f) => f.followerId === recipientId && f.followingId === senderId,
    );

    const conversation: Conversation = {
      id: `conv-${crypto.randomUUID().slice(0, 8)}`,
      participantIds: [senderId, recipientId],
      isRequest: !recipientFollowsSender,
      acceptedByRecipient: recipientFollowsSender,
      lastMessageAt: new Date().toISOString(),
      messages: [],
    };
    this.db.conversations.unshift(conversation);
    this.save();
    return { conversation };
  }

  acceptConversation(userId: string, conversationId: string): Conversation | null {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv || !conv.participantIds.includes(userId)) return null;
    conv.isRequest = false;
    conv.acceptedByRecipient = true;
    this.save();
    return conv;
  }

  sendMessage(
    senderId: string,
    conversationId: string,
    payload: {
      body: string;
      sharedArtworkId?: string;
      messageKind?: Message['messageKind'];
      commissionMeta?: Message['commissionMeta'];
    },
  ): { message: Message; conversation: Conversation } | { error: string } {
    const conv = this.db.conversations.find((c) => c.id === conversationId);
    if (!conv || !conv.participantIds.includes(senderId)) {
      return { error: 'Conversation access denied.' };
    }
    const otherId = conv.participantIds.find((id) => id !== senderId);
    if (otherId && this.isMutuallyBlocked(senderId, otherId)) {
      return { error: 'Cannot send messages to a blocked profile.' };
    }
    const body = sanitizeText(payload.body, 4000);
    if (!body) return { error: 'Message cannot be empty.' };

    const messageKind =
      payload.messageKind && VALID_MESSAGE_KINDS.has(payload.messageKind)
        ? payload.messageKind
        : 'text';
    const sharedArtworkId =
      payload.sharedArtworkId && this.db.artworks.some((a) => a.id === payload.sharedArtworkId)
        ? payload.sharedArtworkId
        : undefined;
    const commissionMeta = payload.commissionMeta
      ? {
          projectTitle: sanitizeText(payload.commissionMeta.projectTitle, 120),
          budgetRange: sanitizeText(payload.commissionMeta.budgetRange, 80),
          timeline: sanitizeText(payload.commissionMeta.timeline, 80),
          requirements: sanitizeText(payload.commissionMeta.requirements, 1000),
        }
      : undefined;

    const message: Message = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      conversationId,
      senderId,
      body,
      sharedArtworkId,
      messageKind,
      commissionMeta,
      createdAt: new Date().toISOString(),
    };

    conv.messages.push(message);
    conv.lastMessageAt = message.createdAt;
    if (conv.participantIds[1] === senderId) {
      conv.isRequest = false;
      conv.acceptedByRecipient = true;
    }
    this.save();
    return { message, conversation: conv };
  }

  createCommissionRequest(
    requesterId: string,
    payload: {
      artistId: string;
      projectTitle: string;
      projectBrief: string;
      budgetRange: string;
      timeline: string;
      requirements: string;
    },
  ):
    | { commission: CommissionRequest; conversation: Conversation; message: Message }
    | { error: string } {
    const convResult = this.openOrCreateConversation(requesterId, payload.artistId);
    if ('error' in convResult) return convResult;

    const projectTitle = sanitizeText(payload.projectTitle, 120);
    const projectBrief = sanitizeText(payload.projectBrief, 2000);
    const budgetRange = sanitizeText(payload.budgetRange, 80);
    const timeline = sanitizeText(payload.timeline, 80);
    const requirements = sanitizeText(payload.requirements, 1000);

    if (!projectTitle || !projectBrief || !budgetRange || !timeline) {
      return { error: 'Please complete project title, brief, budget, and timeline.' };
    }

    const commission: CommissionRequest = {
      id: `comm-${crypto.randomUUID().slice(0, 8)}`,
      conversationId: convResult.conversation.id,
      requesterId,
      artistId: payload.artistId,
      projectTitle,
      projectBrief,
      budgetRange,
      timeline,
      requirements,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    this.db.commissionRequests.unshift(commission);

    const msgResult = this.sendMessage(requesterId, convResult.conversation.id, {
      body: projectBrief,
      messageKind: 'commission_brief',
      commissionMeta: {
        projectTitle,
        budgetRange,
        timeline,
        requirements,
      },
    });
    if ('error' in msgResult) return msgResult;

    this.save();
    return {
      commission,
      conversation: msgResult.conversation,
      message: msgResult.message,
    };
  }

  updateCommissionStatus(
    artistId: string,
    commissionId: string,
    status: CommissionRequest['status'],
  ): CommissionRequest | null {
    if (!VALID_COMMISSION_STATUS.has(status)) return null;
    const comm = this.db.commissionRequests.find((c) => c.id === commissionId);
    if (!comm || comm.artistId !== artistId) return null;
    comm.status = status;
    this.save();
    return comm;
  }

  createOpportunity(
    posterId: string,
    payload: {
      kind: Opportunity['kind'];
      title: string;
      organization: string;
      description: string;
      requiredSkills: string[];
      budgetLabel: string;
      locationLabel: string;
      isRemote: boolean;
      deadline: string;
    },
  ): { opportunity: Opportunity } | { error: string } {
    const title = sanitizeText(payload.title, 120);
    const organization = sanitizeText(payload.organization, 100);
    const description = sanitizeText(payload.description, 2000);
    if (!title || !organization || !description) {
      return { error: 'Title, organization, and description are required.' };
    }
    const kind = VALID_OPPORTUNITY_KINDS.has(payload.kind) ? payload.kind : 'commission';
    const parsedDeadline = payload.deadline ? Date.parse(payload.deadline) : NaN;
    const deadlineIso = Number.isNaN(parsedDeadline)
      ? new Date(Date.now() + 30 * 86400000).toISOString()
      : new Date(parsedDeadline).toISOString();

    const opportunity: Opportunity = {
      id: `opp-${crypto.randomUUID().slice(0, 8)}`,
      posterId,
      kind,
      title,
      organization,
      description,
      requiredSkills: Array.isArray(payload.requiredSkills)
        ? payload.requiredSkills
            .map((s) => sanitizeText(s, 40))
            .filter(Boolean)
            .slice(0, 8)
        : [],
      budgetLabel: sanitizeText(payload.budgetLabel, 80) || 'Competitive Stipend',
      locationLabel: sanitizeText(payload.locationLabel, 80) || 'Remote',
      isRemote: Boolean(payload.isRemote),
      deadline: deadlineIso,
      applicantCount: 0,
      createdAt: new Date().toISOString(),
    };
    this.db.opportunities.unshift(opportunity);
    this.save();
    return { opportunity };
  }

  applyToOpportunity(
    applicantId: string,
    opportunityId: string,
    portfolioUrlInput: string,
    proposalInput: string,
  ): { application: Application } | { error: string } {
    const opp = this.db.opportunities.find((o) => o.id === opportunityId);
    if (!opp) return { error: 'Opportunity not found.' };
    if (
      this.db.applications.some(
        (a) => a.opportunityId === opportunityId && a.applicantId === applicantId,
      )
    ) {
      return { error: 'You have already applied to this opportunity.' };
    }

    const portfolioUrl =
      sanitizeUrl(portfolioUrlInput) || `https://artelia.gallery/u/${applicantId}`;
    const proposal = sanitizeText(proposalInput, 2000);
    if (proposal.length < 10) {
      return { error: 'Please include a short proposal (at least 10 characters).' };
    }

    const application: Application = {
      id: `app-${crypto.randomUUID().slice(0, 8)}`,
      opportunityId,
      applicantId,
      portfolioUrl,
      proposal,
      status: 'submitted',
      createdAt: new Date().toISOString(),
    };
    this.db.applications.unshift(application);
    opp.applicantCount += 1;
    this.save();
    return { application };
  }

  updateFeedPreferences(
    profileId: string,
    patch: Partial<UserFeedPreferences>,
  ): { feedPreferences: UserFeedPreferences } | { error: string } {
    if (!this.db.profiles.some((p) => p.id === profileId)) {
      return { error: 'Profile not found.' };
    }
    const current = this.getUserFeedPreferences(profileId);
    const next: UserFeedPreferences = {
      discoverLayout:
        patch.discoverLayout && VALID_DISCOVER_LAYOUTS.has(patch.discoverLayout)
          ? patch.discoverLayout
          : current.discoverLayout,
      communityLayout:
        patch.communityLayout && VALID_COMMUNITY_LAYOUTS.has(patch.communityLayout)
          ? patch.communityLayout
          : current.communityLayout,
      updatedAt: new Date().toISOString(),
    };
    this.db.userFeedPreferences[profileId] = next;
    this.save();
    return { feedPreferences: next };
  }

  createCommunityPost(
    authorId: string,
    payload: {
      postType?: CommunityPostType;
      title: string;
      body: string;
      imageUrl?: string;
      disciplineSlug?: string;
      topic?: string;
    },
  ): { post: CommunityPost } | { error: string } {
    if (!this.db.profiles.some((p) => p.id === authorId)) {
      return { error: 'Creator profile not found.' };
    }
    const title = sanitizeText(payload.title, 160);
    const body = sanitizeText(payload.body, 4000);
    if (title.length < 3 || body.length < 6) {
      return { error: 'Please include a title (3+ chars) and post body (6+ chars).' };
    }
    const postType: CommunityPostType =
      payload.postType && VALID_POST_TYPES.has(payload.postType)
        ? payload.postType
        : 'discussion';
    const rawSlug = sanitizeText(payload.disciplineSlug, 48) || 'visual-art';
    const disc =
      this.db.disciplines.find(
        (d) => d.slug === rawSlug || d.name.toLowerCase() === rawSlug.toLowerCase(),
      ) ||
      this.db.categories.find(
        (c) => c.slug === rawSlug || c.name.toLowerCase() === rawSlug.toLowerCase(),
      );

    const post: CommunityPost = {
      id: `cp-${crypto.randomUUID().slice(0, 8)}`,
      authorId,
      postType,
      title,
      body,
      imageUrl: sanitizeUrl(payload.imageUrl) || undefined,
      disciplineSlug: disc?.slug || slugify(rawSlug) || 'visual-art',
      disciplineName: disc?.name || rawSlug,
      topic: sanitizeText(payload.topic, 48) || 'Creative Practice',
      isResolved: false,
      reactionCount: 0,
      viewerReacted: false,
      commentCount: 0,
      createdAt: new Date().toISOString(),
    };
    this.db.communityPosts.unshift(post);
    this.save();
    return { post };
  }

  updateCommunityPost(
    authorId: string,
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
  ): { post: CommunityPost } | { error: string } {
    const post = this.db.communityPosts.find((p) => p.id === postId);
    if (!post) return { error: 'Community post not found.' };
    if (post.authorId !== authorId) {
      return { error: 'You can only edit your own community posts.' };
    }
    if (payload.title !== undefined) {
      const cleanTitle = sanitizeText(payload.title, 160);
      if (cleanTitle.length < 3) {
        return { error: 'Title must be at least 3 characters.' };
      }
      post.title = cleanTitle;
    }
    if (payload.body !== undefined) {
      const cleanBody = sanitizeText(payload.body, 4000);
      if (cleanBody.length < 6) {
        return { error: 'Post body must be at least 6 characters.' };
      }
      post.body = cleanBody;
    }
    if (payload.postType && VALID_POST_TYPES.has(payload.postType)) {
      post.postType = payload.postType;
    }
    if (payload.imageUrl !== undefined) {
      post.imageUrl = sanitizeUrl(payload.imageUrl) || undefined;
    }
    if (payload.disciplineSlug !== undefined) {
      const rawSlug = sanitizeText(payload.disciplineSlug, 48);
      const disc =
        this.db.disciplines.find((d) => d.slug === rawSlug) ||
        this.db.categories.find((c) => c.slug === rawSlug);
      if (rawSlug) {
        post.disciplineSlug = disc?.slug || slugify(rawSlug) || post.disciplineSlug;
        post.disciplineName = disc?.name || rawSlug;
      }
    }
    if (payload.topic !== undefined) {
      const cleanTopic = sanitizeText(payload.topic, 48);
      if (cleanTopic) post.topic = cleanTopic;
    }
    if (typeof payload.isResolved === 'boolean') {
      post.isResolved = payload.isResolved;
    }
    post.updatedAt = new Date().toISOString();
    this.save();
    return {
      post: {
        ...post,
        viewerReacted: this.db.communityReactions.some(
          (r) => r.postId === post.id && r.profileId === authorId,
        ),
      },
    };
  }

  deleteCommunityPost(
    authorId: string,
    postId: string,
  ): { deleted: boolean } | { error: string } {
    const existing = this.db.communityPosts.find((p) => p.id === postId);
    if (!existing) return { error: 'Community post not found.' };
    if (existing.authorId !== authorId) {
      return { error: 'You can only delete your own community posts.' };
    }
    this.db.communityPosts = this.db.communityPosts.filter((p) => p.id !== postId);
    this.db.communityComments = this.db.communityComments.filter(
      (c) => c.postId !== postId,
    );
    this.db.communityReactions = this.db.communityReactions.filter(
      (r) => r.postId !== postId,
    );
    this.save();
    return { deleted: true };
  }

  toggleCommunityReaction(
    profileId: string,
    postId: string,
  ): { reacted: boolean; reactionCount: number } | { error: string } {
    const post = this.db.communityPosts.find((p) => p.id === postId);
    if (!post) return { error: 'Community post not found.' };
    if (this.isMutuallyBlocked(profileId, post.authorId)) {
      return { error: 'Interaction unavailable.' };
    }
    const idx = this.db.communityReactions.findIndex(
      (r) => r.postId === postId && r.profileId === profileId,
    );
    let reacted: boolean;
    if (idx >= 0) {
      this.db.communityReactions.splice(idx, 1);
      post.reactionCount = Math.max(0, post.reactionCount - 1);
      reacted = false;
    } else {
      this.db.communityReactions.push({ postId, profileId });
      post.reactionCount += 1;
      reacted = true;
    }
    this.save();
    return { reacted, reactionCount: post.reactionCount };
  }

  addCommunityComment(
    authorId: string,
    postId: string,
    payload: { body: string; parentCommentId?: string | null },
  ): { comment: CommunityComment; commentCount: number } | { error: string } {
    const post = this.db.communityPosts.find((p) => p.id === postId);
    if (!post) return { error: 'Community post not found.' };
    if (this.isMutuallyBlocked(authorId, post.authorId)) {
      return { error: 'Cannot reply due to a privacy block.' };
    }
    const body = sanitizeText(payload.body, 2000);
    if (!body) return { error: 'Reply cannot be empty.' };

    let parentCommentId: string | null = null;
    if (payload.parentCommentId) {
      const parent = this.db.communityComments.find(
        (c) => c.id === payload.parentCommentId && c.postId === postId,
      );
      if (parent) parentCommentId = parent.id;
    }

    const comment: CommunityComment = {
      id: `cc-${crypto.randomUUID().slice(0, 8)}`,
      postId,
      authorId,
      parentCommentId,
      body,
      createdAt: new Date().toISOString(),
    };
    this.db.communityComments.push(comment);
    post.commentCount = this.db.communityComments.filter(
      (c) => c.postId === postId,
    ).length;
    this.save();
    return { comment, commentCount: post.commentCount };
  }

  deleteCommunityComment(
    authorId: string,
    commentId: string,
  ): { deletedIds: string[]; postId: string; commentCount: number } | { error: string } {
    const existing = this.db.communityComments.find((c) => c.id === commentId);
    if (!existing) return { error: 'Comment not found.' };
    if (existing.authorId !== authorId) {
      return { error: 'You can only delete your own comments.' };
    }
    const toDelete = new Set<string>([commentId]);
    for (const c of this.db.communityComments) {
      if (c.parentCommentId === commentId) toDelete.add(c.id);
    }
    this.db.communityComments = this.db.communityComments.filter(
      (c) => !toDelete.has(c.id),
    );
    const post = this.db.communityPosts.find((p) => p.id === existing.postId);
    const commentCount = this.db.communityComments.filter(
      (c) => c.postId === existing.postId,
    ).length;
    if (post) {
      post.commentCount = commentCount;
    }
    this.save();
    return {
      deletedIds: Array.from(toDelete),
      postId: existing.postId,
      commentCount,
    };
  }

  createCollaborationRequest(
    authorId: string,
    payload: {
      title: string;
      description: string;
      requiredDisciplines?: string[];
      requiredSkills?: string[];
      location?: string;
      isRemote?: boolean;
      deadline?: string;
    },
  ): { collaboration: CollaborationRequest } | { error: string } {
    if (!this.db.profiles.some((p) => p.id === authorId)) {
      return { error: 'Creator profile not found.' };
    }
    const title = sanitizeText(payload.title, 140);
    const description = sanitizeText(payload.description, 2500);
    if (title.length < 3 || description.length < 6) {
      return { error: 'Please provide a title (3+ chars) and project description.' };
    }
    const collaboration: CollaborationRequest = {
      id: `collab-${crypto.randomUUID().slice(0, 8)}`,
      authorId,
      title,
      description,
      requiredDisciplines: Array.isArray(payload.requiredDisciplines)
        ? payload.requiredDisciplines
            .map((d) => sanitizeText(d, 56))
            .filter(Boolean)
            .slice(0, 10)
        : [],
      requiredSkills: Array.isArray(payload.requiredSkills)
        ? payload.requiredSkills
            .map((s) => sanitizeText(s, 56))
            .filter(Boolean)
            .slice(0, 12)
        : [],
      location: sanitizeText(payload.location, 80) || 'Flexible',
      isRemote: payload.isRemote !== undefined ? Boolean(payload.isRemote) : true,
      deadline: sanitizeText(payload.deadline, 40) || undefined,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.db.collaborationRequests.unshift(collaboration);
    this.save();
    return { collaboration };
  }

  updateCollaborationRequest(
    authorId: string,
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
  ): { collaboration: CollaborationRequest } | { error: string } {
    const collab = this.db.collaborationRequests.find((c) => c.id === collaborationId);
    if (!collab) return { error: 'Collaboration request not found.' };
    if (collab.authorId !== authorId) {
      return { error: 'You can only edit your own collaboration requests.' };
    }
    if (payload.title !== undefined) {
      const cleanTitle = sanitizeText(payload.title, 140);
      if (cleanTitle.length < 3) return { error: 'Title must be at least 3 characters.' };
      collab.title = cleanTitle;
    }
    if (payload.description !== undefined) {
      const cleanDesc = sanitizeText(payload.description, 2500);
      if (cleanDesc.length < 6) {
        return { error: 'Description must be at least 6 characters.' };
      }
      collab.description = cleanDesc;
    }
    if (Array.isArray(payload.requiredDisciplines)) {
      collab.requiredDisciplines = payload.requiredDisciplines
        .map((d) => sanitizeText(d, 56))
        .filter(Boolean)
        .slice(0, 10);
    }
    if (Array.isArray(payload.requiredSkills)) {
      collab.requiredSkills = payload.requiredSkills
        .map((s) => sanitizeText(s, 56))
        .filter(Boolean)
        .slice(0, 12);
    }
    if (payload.location !== undefined) {
      collab.location = sanitizeText(payload.location, 80) || 'Flexible';
    }
    if (typeof payload.isRemote === 'boolean') {
      collab.isRemote = payload.isRemote;
    }
    if (payload.deadline !== undefined) {
      collab.deadline = sanitizeText(payload.deadline, 40) || undefined;
    }
    if (payload.status === 'open' || payload.status === 'closed') {
      collab.status = payload.status;
    }
    collab.updatedAt = new Date().toISOString();
    this.save();
    return { collaboration: collab };
  }

  deleteCollaborationRequest(
    authorId: string,
    collaborationId: string,
  ): { deleted: boolean } | { error: string } {
    const existing = this.db.collaborationRequests.find((c) => c.id === collaborationId);
    if (!existing) return { error: 'Collaboration request not found.' };
    if (existing.authorId !== authorId) {
      return { error: 'You can only delete your own collaboration requests.' };
    }
    this.db.collaborationRequests = this.db.collaborationRequests.filter(
      (c) => c.id !== collaborationId,
    );
    this.save();
    return { deleted: true };
  }

  createReport(
    reporterId: string,
    targetType: ModerationReport['targetType'],
    targetId: string,
    reasonInput: string,
  ): { report: ModerationReport } | { error: string } {
    if (!VALID_REPORT_TARGETS.has(targetType)) {
      return { error: 'Unsupported report target type.' };
    }
    const reason = sanitizeText(reasonInput, 500);
    if (reason.length < 4) {
      return { error: 'Please provide a brief reason for your report.' };
    }
    const report: ModerationReport = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      reporterId,
      targetType,
      targetId: sanitizeText(targetId, 64),
      reason,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.db.reports.unshift(report);
    this.save();
    return { report };
  }
}

export const store = new AtelierStore();
