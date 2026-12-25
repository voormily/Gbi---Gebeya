/**
 * Category Search & Relevance Ranking (`search.js`)
 *
 * Client-side multi-token search and scoring algorithm for filtering marketplace categories.
 * Every query token must match somewhere in `name`, `slug`, or `description`; exact and prefix
 * matches on `name`/`slug` rank highest, falling back to alphabetical ordering on ties.
 */

function normalizeText(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scoreCategoryMatch(category, query, tokens) {
  const name = normalizeText(category?.name);
  const slug = normalizeText(category?.slug);
  const description = normalizeText(category?.description);
  const combined = `${name} ${slug} ${description}`.trim();

  // Every search token must appear somewhere in name, slug, or description.
  for (const token of tokens) {
    if (!combined.includes(token)) {
      return -1;
    }
  }

  let score = 0;

  if (name === query || slug === query) {
    score += 1000;
  } else if (name.startsWith(query) || slug.startsWith(query)) {
    score += 700;
  } else if (name.includes(query)) {
    score += 500;
  } else if (slug.includes(query)) {
    score += 400;
  } else if (description.includes(query)) {
    score += 200;
  }

  const nameWords = name.split(' ');
  for (const token of tokens) {
    if (nameWords.some((word) => word.startsWith(token))) {
      score += 120;
    } else if (name.includes(token)) {
      score += 80;
    } else if (slug.includes(token)) {
      score += 50;
    } else if (description.includes(token)) {
      score += 20;
    }
  }

  return score;
}

/**
 * Filters and ranks categories by relevance to the search query.
 * Returns all categories (in original order) when query is blank.
 */
export function searchCategories(categories = [], rawQuery = '') {
  const query = normalizeText(rawQuery);
  if (!query) return categories;

  const tokens = query.split(' ').filter(Boolean);
  if (tokens.length === 0) return categories;

  return categories
    .map((category, index) => ({
      category,
      index,
      score: scoreCategoryMatch(category, query, tokens),
    }))
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const nameCmp = String(a.category?.name || '').localeCompare(String(b.category?.name || ''));
      return nameCmp !== 0 ? nameCmp : a.index - b.index;
    })
    .map((entry) => entry.category);
}
