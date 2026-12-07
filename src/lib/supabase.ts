import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  Achievement,
  AchievementType,
  AvailabilityStatus,
  CatalogOption,
  CollaborationRequest,
  CommunityLayout,
  CommunityPost,
  CommunityPostType,
  DiscoverLayout,
  ExperienceItem,
  Profile,
  SocialLink,
  UserFeedPreferences,
} from '../types/artelia';

const supabaseUrl = import.meta.env?.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl && supabaseAnonKey && supabaseUrl.startsWith('http'),
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!)
  : null;

interface SupabaseCatalogRow {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  is_custom?: boolean | null;
  isCustom?: boolean | null;
  created_by?: string | null;
  createdBy?: string | null;
}

interface SupabaseAchievementRow {
  id: string;
  profile_id?: string;
  profileId?: string;
  title: string;
  achievement_type?: AchievementType;
  achievementType?: AchievementType;
  institution?: string | null;
  year?: number | null;
  year_or_date?: string | null;
  yearOrDate?: string | null;
  description?: string | null;
  evidence_url?: string | null;
  evidenceUrl?: string | null;
  certificate_url?: string | null;
  certificateUrl?: string | null;
}

interface SupabaseJunctionRow<K extends string> {
  sort_order?: number | null;
  [key: string]: unknown;
}

interface SupabaseProfileRow {
  id: string;
  username: string;
  display_name: string;
  bio?: string | null;
  location?: string | null;
  avatar_url?: string | null;
  cover_url?: string | null;
  availability_status?: AvailabilityStatus | null;
  is_emerging?: boolean | null;
  website_url?: string | null;
  social_links?: SocialLink[] | null;
  experiences?: ExperienceItem[] | null;
  creative_notes?: string | null;
  follower_count?: number | null;
  following_count?: number | null;
  created_at: string;
  // View-projected relational fields
  disciplines?: string[] | null;
  discipline_items?: SupabaseCatalogRow[] | null;
  skills?: string[] | null;
  skill_items?: SupabaseCatalogRow[] | null;
  materials?: string[] | null;
  material_items?: SupabaseCatalogRow[] | null;
  tools?: string[] | null;
  tool_items?: SupabaseCatalogRow[] | null;
  achievements?: SupabaseAchievementRow[] | null;
  // Direct table-join fallback fields
  profile_disciplines?: Array<
    SupabaseJunctionRow<'discipline'> & { discipline?: SupabaseCatalogRow | null }
  > | null;
  profile_skills?: Array<
    SupabaseJunctionRow<'skill'> & { skill?: SupabaseCatalogRow | null }
  > | null;
  profile_materials?: Array<
    SupabaseJunctionRow<'material'> & { material?: SupabaseCatalogRow | null }
  > | null;
  profile_tools?: Array<
    SupabaseJunctionRow<'tool'> & { tool?: SupabaseCatalogRow | null }
  > | null;
}

function mapCatalogRow(row: SupabaseCatalogRow): CatalogOption {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description ?? undefined,
    isCustom: Boolean(row.is_custom ?? row.isCustom),
    createdBy: row.created_by ?? row.createdBy ?? null,
  };
}

function mapAchievementRow(
  row: SupabaseAchievementRow,
  fallbackProfileId: string,
): Achievement {
  const year = typeof row.year === 'number' ? row.year : new Date().getFullYear();
  return {
    id: row.id,
    profileId: row.profile_id || row.profileId || fallbackProfileId,
    title: row.title,
    achievementType: row.achievement_type || row.achievementType || 'award',
    institution: row.institution ?? '',
    year,
    yearOrDate: row.year_or_date || row.yearOrDate || String(year),
    description: row.description ?? '',
    evidenceUrl: row.evidence_url ?? row.evidenceUrl ?? '',
    certificateUrl: row.certificate_url ?? row.certificateUrl ?? '',
  };
}

function extractJoinedCatalog<T extends string>(
  junctionRows: Array<SupabaseJunctionRow<T> & Record<string, unknown>> | null | undefined,
  relationKey: T,
): CatalogOption[] {
  if (!Array.isArray(junctionRows)) return [];
  return [...junctionRows]
    .sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0))
    .map((entry) => entry[relationKey] as SupabaseCatalogRow | null | undefined)
    .filter((item): item is SupabaseCatalogRow => Boolean(item && item.id))
    .map(mapCatalogRow);
}

export function mapSupabaseProfileRow(row: SupabaseProfileRow): Profile {
  const disciplineItems = Array.isArray(row.discipline_items)
    ? row.discipline_items.map(mapCatalogRow)
    : extractJoinedCatalog(row.profile_disciplines, 'discipline');

  const skillItems = Array.isArray(row.skill_items)
    ? row.skill_items.map(mapCatalogRow)
    : extractJoinedCatalog(row.profile_skills, 'skill');

  const materialItems = Array.isArray(row.material_items)
    ? row.material_items.map(mapCatalogRow)
    : extractJoinedCatalog(row.profile_materials, 'material');

  const toolItems = Array.isArray(row.tool_items)
    ? row.tool_items.map(mapCatalogRow)
    : extractJoinedCatalog(row.profile_tools, 'tool');

  const achievements = Array.isArray(row.achievements)
    ? row.achievements
        .map((ach) => mapAchievementRow(ach, row.id))
        .sort((a, b) => (b.year || 0) - (a.year || 0))
    : [];

  const disciplines =
    disciplineItems.length > 0
      ? disciplineItems.map((d) => d.slug)
      : Array.isArray(row.disciplines)
        ? row.disciplines
        : [];
  const skills =
    skillItems.length > 0
      ? skillItems.map((s) => s.name)
      : Array.isArray(row.skills)
        ? row.skills
        : [];
  const materials =
    materialItems.length > 0
      ? materialItems.map((m) => m.name)
      : Array.isArray(row.materials)
        ? row.materials
        : [];
  const tools =
    toolItems.length > 0
      ? toolItems.map((t) => t.name)
      : Array.isArray(row.tools)
        ? row.tools
        : [];

  const bio = row.bio ?? '';
  const profileCompleted = Boolean(
    bio.trim() ||
      disciplineItems.length > 0 ||
      skillItems.length > 0 ||
      materialItems.length > 0 ||
      toolItems.length > 0 ||
      achievements.length > 0,
  );

  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    bio,
    location: row.location ?? '',
    avatarUrl: row.avatar_url ?? '',
    coverUrl: row.cover_url ?? '',
    availabilityStatus: row.availability_status ?? 'open_to_commissions',
    isEmerging: Boolean(row.is_emerging),
    websiteUrl: row.website_url ?? '',
    socialLinks: Array.isArray(row.social_links) ? row.social_links : [],
    disciplines,
    disciplineItems,
    skills,
    skillItems,
    materials,
    materialItems,
    tools,
    toolItems,
    experiences: Array.isArray(row.experiences) ? row.experiences : [],
    creativeNotes: row.creative_notes ?? '',
    followerCount: Number(row.follower_count) || 0,
    followingCount: Number(row.following_count) || 0,
    achievements,
    profileCompleted,
    createdAt: row.created_at,
  };
}

const RELATIONAL_PROFILE_JOIN_SELECT = `
  *,
  profile_disciplines(sort_order, discipline:disciplines(*)),
  profile_skills(sort_order, skill:skills(*)),
  profile_materials(sort_order, material:materials(*)),
  profile_tools(sort_order, tool:tools(*)),
  achievements(*)
`;

export async function fetchRelationalProfiles(): Promise<Profile[]> {
  if (!supabase) return [];

  const viewResult = await supabase
    .from('profiles_with_relations')
    .select('*')
    .order('created_at', { ascending: false });

  if (!viewResult.error && Array.isArray(viewResult.data)) {
    return (viewResult.data as SupabaseProfileRow[]).map(mapSupabaseProfileRow);
  }

  const joinResult = await supabase
    .from('profiles')
    .select(RELATIONAL_PROFILE_JOIN_SELECT)
    .order('created_at', { ascending: false });

  if (joinResult.error || !Array.isArray(joinResult.data)) {
    throw joinResult.error || viewResult.error || new Error('Unable to load profiles.');
  }

  return (joinResult.data as SupabaseProfileRow[]).map(mapSupabaseProfileRow);
}

export async function fetchRelationalProfileById(profileId: string): Promise<Profile | null> {
  if (!supabase) return null;

  const viewResult = await supabase
    .from('profiles_with_relations')
    .select('*')
    .eq('id', profileId)
    .maybeSingle();

  if (!viewResult.error && viewResult.data) {
    return mapSupabaseProfileRow(viewResult.data as SupabaseProfileRow);
  }

  const joinResult = await supabase
    .from('profiles')
    .select(RELATIONAL_PROFILE_JOIN_SELECT)
    .eq('id', profileId)
    .maybeSingle();

  if (joinResult.error) {
    throw joinResult.error;
  }

  return joinResult.data
    ? mapSupabaseProfileRow(joinResult.data as SupabaseProfileRow)
    : null;
}

export async function syncProfileRelationsInSupabase(
  profileId: string,
  relations: {
    disciplines?: string[];
    skills?: string[];
    materials?: string[];
    tools?: string[];
  },
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase.rpc('sync_profile_relations', {
    p_profile_id: profileId,
    p_disciplines: relations.disciplines ?? null,
    p_skills: relations.skills ?? null,
    p_materials: relations.materials ?? null,
    p_tools: relations.tools ?? null,
  });

  if (error) {
    throw error;
  }
}

export async function upsertAchievementInSupabase(
  profileId: string,
  achievement: Partial<Achievement>,
): Promise<Achievement | null> {
  if (!supabase) return null;

  const yearOrDate =
    achievement.yearOrDate?.trim() ||
    (achievement.year ? String(achievement.year) : String(new Date().getFullYear()));
  const matchedYear = yearOrDate.match(/(19|20)\d{2}/);
  const year = matchedYear
    ? Number(matchedYear[0])
    : Number(achievement.year) || new Date().getFullYear();

  const payload = {
    ...(achievement.id ? { id: achievement.id } : {}),
    profile_id: profileId,
    title: achievement.title?.trim() || 'Untitled Recognition',
    achievement_type: achievement.achievementType || 'award',
    institution: achievement.institution?.trim() || '',
    year,
    year_or_date: yearOrDate,
    description: achievement.description?.trim() || '',
    evidence_url: achievement.evidenceUrl?.trim() || '',
    certificate_url: achievement.certificateUrl?.trim() || '',
  };

  const { data, error } = await supabase
    .from('achievements')
    .upsert(payload, { onConflict: 'id' })
    .select('*')
    .single();

  if (error || !data) {
    throw error || new Error('Failed to save achievement.');
  }

  return mapAchievementRow(data as SupabaseAchievementRow, profileId);
}

export async function deleteAchievementInSupabase(
  profileId: string,
  achievementId: string,
): Promise<void> {
  if (!supabase) return;

  const { error } = await supabase
    .from('achievements')
    .delete()
    .eq('id', achievementId)
    .eq('profile_id', profileId);

  if (error) {
    throw error;
  }
}

export async function fetchCategoriesFromSupabase(): Promise<CatalogOption[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('name', { ascending: true });
  if (error || !Array.isArray(data)) return [];
  return (data as SupabaseCatalogRow[]).map(mapCatalogRow);
}

export async function fetchCreativeExchangeFromSupabase(): Promise<{
  posts: CommunityPost[];
  collaborations: CollaborationRequest[];
}> {
  if (!supabase) return { posts: [], collaborations: [] };

  const [postsRes, collabRes] = await Promise.all([
    supabase
      .from('community_posts')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('collaboration_requests')
      .select('*')
      .order('created_at', { ascending: false }),
  ]);

  const posts: CommunityPost[] = Array.isArray(postsRes.data)
    ? postsRes.data.map((row: Record<string, unknown>) => ({
        id: String(row.id),
        authorId: String(row.author_id),
        postType: (row.post_type as CommunityPostType) || 'discussion',
        title: String(row.title || ''),
        body: String(row.body || ''),
        imageUrl: row.image_url ? String(row.image_url) : undefined,
        disciplineSlug: String(row.discipline_slug || 'visual-art'),
        topic: String(row.topic || 'Creative Practice'),
        isResolved: Boolean(row.is_resolved),
        reactionCount: Number(row.reaction_count) || 0,
        commentCount: Number(row.comment_count) || 0,
        createdAt: String(row.created_at || new Date().toISOString()),
        updatedAt: row.updated_at ? String(row.updated_at) : undefined,
      }))
    : [];

  const collaborations: CollaborationRequest[] = Array.isArray(collabRes.data)
    ? collabRes.data.map((row: Record<string, unknown>) => ({
        id: String(row.id),
        authorId: String(row.author_id),
        title: String(row.title || ''),
        description: String(row.description || ''),
        requiredDisciplines: Array.isArray(row.required_disciplines)
          ? (row.required_disciplines as string[])
          : [],
        requiredSkills: Array.isArray(row.required_skills)
          ? (row.required_skills as string[])
          : [],
        location: String(row.location || 'Flexible'),
        isRemote: Boolean(row.is_remote),
        deadline: row.deadline ? String(row.deadline) : undefined,
        status: row.status === 'closed' ? 'closed' : 'open',
        createdAt: String(row.created_at || new Date().toISOString()),
        updatedAt: row.updated_at ? String(row.updated_at) : undefined,
      }))
    : [];

  return { posts, collaborations };
}

export async function upsertFeedPreferencesInSupabase(
  profileId: string,
  prefs: Partial<UserFeedPreferences>,
): Promise<void> {
  if (!supabase) return;
  const payload: {
    profile_id: string;
    discover_layout?: DiscoverLayout;
    community_layout?: CommunityLayout;
  } = { profile_id: profileId };
  if (prefs.discoverLayout) payload.discover_layout = prefs.discoverLayout;
  if (prefs.communityLayout) payload.community_layout = prefs.communityLayout;

  const { error } = await supabase
    .from('user_feed_preferences')
    .upsert(payload, { onConflict: 'profile_id' });
  if (error) throw error;
}


