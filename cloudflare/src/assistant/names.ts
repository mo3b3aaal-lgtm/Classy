/**
 * Arabic/Latin name matching for the assistant.
 *
 * The teacher types names in Arabic ("عبدالرحمن", "خديجة") while the app stores
 * them in Latin ("AbdelRahman Anwar", "Khadija Osama"). Both sides are reduced to
 * a consonant skeleton and compared token by token, with the given name weighted
 * far above the family name, so spelling variants and script differences still
 * find the same student instead of answering "مش لاقي".
 */

const ARABIC_LETTERS: Record<string, string> = {
  'ا': 'a', 'أ': 'a', 'إ': 'a', 'آ': 'a', 'ٱ': 'a',
  'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'j', 'ح': 'h', 'خ': 'kh',
  'د': 'd', 'ذ': 'z', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh',
  'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': '', 'غ': 'gh',
  'ف': 'f', 'ق': 'k', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n',
  'ه': 'h', 'ة': 'h', 'و': 'w', 'ي': 'y', 'ى': 'a', 'ئ': 'y',
  'ؤ': 'w', 'ء': '', 'پ': 'b', 'چ': 'j', 'ڤ': 'f', 'ژ': 'zh',
};

const ARABIC_MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

export function normalizeArabic(text: string): string {
  return String(text || '')
    .replace(ARABIC_MARKS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .trim();
}

/** Rough Latin letters for Arabic, then the consonant skeleton. */
export function latinize(text: string): string {
  const normalized = normalizeArabic(text);
  let out = '';
  for (const ch of normalized) {
    if (ARABIC_LETTERS[ch] !== undefined) out += ARABIC_LETTERS[ch];
    else out += ch;
  }
  return out;
}

function fold(latin: string): string {
  return latin
    .toLowerCase()
    .replace(/sh/g, 'S')
    .replace(/ch/g, 'C')
    .replace(/kh/g, 'K')
    .replace(/th/g, 'T')
    .replace(/dh/g, 'D')
    .replace(/gh/g, 'G')
    .replace(/ph/g, 'F')
    .replace(/[gj]/g, 'J')
    .replace(/[^a-zSCKTDGFJ]/g, '');
}

/**
 * Consonant skeleton: "عبدالرحمن" -> "bdlrhmn", "AbdelRahman" -> "bdlrhmn",
 * "خديجة" -> "KdJ", "Khadija" -> "KdJ".
 */
export function skeleton(text: string): string {
  const folded = fold(latinize(text));
  const noVowels = folded.replace(/[aeiouy]/g, '');
  const base = noVowels.length ? noVowels : folded;
  return base.replace(/(.)\1+/g, '$1');
}

/** Skeleton variants: as-is, without a trailing h (Aisha/عايشة), and the vowel form. */
function variants(text: string): string[] {
  const sk = skeleton(text);
  const out = new Set<string>([sk, fold(latinize(text)).replace(/(.)\1+/g, '$1')]);
  if (sk.endsWith('h') && sk.length > 1) out.add(sk.slice(0, -1));
  if (sk.startsWith('a')) out.add(sk.slice(1));
  return Array.from(out).filter(Boolean);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[b.length];
}

export function similarity(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  if (a === b) return 1;
  return Math.max(0, 1 - levenshtein(a, b) / Math.max(a.length, b.length));
}

function tokens(text: string): string[] {
  const raw = normalizeArabic(text)
    .split(/[\s/\-_.،,]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  // "عبد الرحمن" is one given name written as two words, and the app stores it as
  // "AbdelRahman", so glue the servant prefix onto the word that follows it.
  const out: string[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const t = raw[i];
    if (/^(عبد|ابو|أبو|abd|abu|abdul|abdel)$/i.test(t) && i + 1 < raw.length) {
      out.push(t + raw[i + 1]);
      i += 1;
      continue;
    }
    out.push(t);
  }
  return out;
}

function tokenScore(queryToken: string, candidateToken: string): number {
  let bestSkeleton = 0;
  for (const q of variants(queryToken)) {
    for (const c of variants(candidateToken)) {
      const s = similarity(q, c);
      if (s > bestSkeleton) bestSkeleton = s;
    }
  }
  // The vowel-free skeleton alone cannot tell محمد from محمود, so blend in the
  // vowel-bearing form to keep lookalike names apart.
  const foldedSim = similarity(fold(latinize(queryToken)), fold(latinize(candidateToken)));
  return bestSkeleton * 0.65 + foldedSim * 0.35;
}

/**
 * 0..1 score. The given name dominates: "محمود أسامة" must reach Mahmoud Osama
 * and not a different student whose family name happens to sound like أسامة.
 */
export function scoreName(query: string, candidate: string): number {
  const qTokens = tokens(query);
  const cTokens = tokens(candidate);
  if (!qTokens.length || !cTokens.length) return 0;

  const first = tokenScore(qTokens[0], cTokens[0]);
  const firstAnywhere = Math.max(first, ...cTokens.slice(1).map((c) => tokenScore(qTokens[0], c)));
  const givenScore = Math.max(first, firstAnywhere * 0.92);
  if (givenScore < 0.68) return 0;

  if (qTokens.length === 1) {
    const coverage = 1 / cTokens.length;
    return Math.min(1, givenScore * 0.9 + coverage * 0.1);
  }

  let restSum = 0;
  let restMatched = 0;
  for (const q of qTokens.slice(1)) {
    let best = 0;
    for (const c of cTokens.slice(1).length ? cTokens.slice(1) : cTokens) {
      const s = tokenScore(q, c);
      if (s > best) best = s;
    }
    if (best >= 0.6) {
      restSum += best;
      restMatched += 1;
    }
  }
  const restQuality = restMatched ? restSum / restMatched : 0;
  const coverage = (1 + restMatched) / Math.max(qTokens.length, cTokens.length);
  const score = Math.min(1, givenScore * 0.55 + restQuality * 0.25 + coverage * 0.2);
  // Two typed names where only the first matches is a different person: "محمود أسامة"
  // must not resolve to "Mohamed Adham" just because محمود sounds like Mohamed.
  if (!restMatched) return Math.min(score, 0.6);
  return score;
}

/** How well the family name of a stored name matches the last typed word. */
export function lastTokenScore(query: string, candidate: string): number {
  const q = tokens(query);
  const c = tokens(candidate);
  if (q.length < 2 || !c.length) return 0;
  return tokenScore(q[q.length - 1], c[c.length - 1]);
}

export interface RankedName<T> {
  item: T;
  name: string;
  score: number;
}

export function rankByName<T extends { name?: string }>(query: string, items: T[]): RankedName<T>[] {
  return items
    .map((item) => ({ item, name: String(item.name || ''), score: scoreName(query, String(item.name || '')) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
}

/** Best matches: the top score and everything within `gap` of it. */
export function bestMatches<T extends { name?: string }>(
  query: string,
  items: T[],
  minScore = 0.55,
  gap = 0.08
): RankedName<T>[] {
  const ranked = rankByName(query, items).filter((r) => r.score >= minScore);
  if (!ranked.length) return [];
  const top = ranked[0].score;
  return ranked.filter((r) => r.score >= top - gap);
}
