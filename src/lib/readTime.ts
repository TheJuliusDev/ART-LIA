import type { Artwork, CommunityPost, Opportunity } from '../types/artelia';

export interface ReadTimeResult {
  minutes: number;
  wordCount: number;
  label: string;
}

const WORDS_PER_MINUTE = 180;

export function calculateReadTime(
  ...sections: Array<string | string[] | undefined | null>
): ReadTimeResult {
  const combined = sections
    .flatMap((section) => (Array.isArray(section) ? section : [section]))
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join(' ');

  const words = combined
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0);

  const wordCount = words.length;
  const minutes = Math.max(1, Math.ceil(wordCount / WORDS_PER_MINUTE));

  return {
    minutes,
    wordCount,
    label: `${minutes} min read`,
  };
}

export function getArtworkReadTime(artwork: Artwork): ReadTimeResult {
  return calculateReadTime(
    artwork.title,
    artwork.description,
    artwork.processNotes,
    artwork.categories,
    artwork.materialsUsed,
    artwork.toolsUsed,
    artwork.tags,
    artwork.media.map((item) => item.caption),
  );
}

export function getOpportunityReadTime(opportunity: Opportunity): ReadTimeResult {
  return calculateReadTime(
    opportunity.title,
    opportunity.organization,
    opportunity.description,
    opportunity.requiredSkills,
    opportunity.budgetLabel,
    opportunity.locationLabel,
  );
}

export function getCommunityPostReadTime(post: CommunityPost): ReadTimeResult {
  return calculateReadTime(post.title, post.body, post.topic);
}
