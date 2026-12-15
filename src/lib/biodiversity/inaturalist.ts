/**
 * Thin iNaturalist API client for fetching CC-licensed photos per species.
 *
 * Docs: https://api.inaturalist.org/v1/docs
 *
 * Rate limit: ~60 req/min recommended, 10k/day. We're well below both for
 * a backfill of the catalogue species, but throttle anyway to be polite.
 */

import { SITE_URL } from "@/lib/site-url";

const INAT_BASE = "https://api.inaturalist.org/v1";

// Comma-joined license filter passed to /observations. Project policy is
// "maximise photos for open-access non-commercial use" so we accept all four
// CC licenses; CC-BY-NC dominates iNat for fish, excluding it would halve
// our pool.
export const INAT_LICENSE_FILTER = "cc0,cc-by,cc-by-sa,cc-by-nc";

// Annotation term IDs from https://www.inaturalist.org/pages/annotations
const TERM_LIFE_STAGE = 1;
const TERM_SEX = 9;

// Term value IDs for Life Stage (filtered to fish-relevant only).
const LIFE_STAGE_VALUES: Record<string, number> = {
  adult: 2,
  teneral: 3,
  pupa: 4,
  nymph: 5,
  larva: 6,
  egg: 7,
  juvenile: 8,
  subimago: 16,
};

const SEX_VALUES: Record<string, number> = {
  female: 10,
  male: 11,
};

export type InatPhoto = {
  url: string;        // small (max 240px), we'll rewrite to medium below
  mediumUrl: string;  // medium (max 500px)
  largeUrl: string;   // large (max 1024px)
  attribution: string;
  license: string;
  sourceUrl: string;  // link to the observation
  width: number | null;
  height: number | null;
  lifeStage: string | null;
  sex: string | null;
  observedOn: string | null; // ISO date (or year) the observation was made
  placeGuess: string | null; // human-readable location string
};

// iNat photo URLs are versioned by size, the API returns the `square`
// thumbnail but the same path with `medium` / `large` works.
function rewriteSize(url: string, size: "medium" | "large" | "square"): string {
  return url.replace(/\/(square|small|medium|large|original)\.(jpe?g|png|webp)/i, `/${size}.$2`);
}

/** The identification an observation carries today. */
export type InatObsTaxon = { id?: number | null; ancestor_ids?: number[] | null; ancestry?: string | null };

/**
 * True when an observation's current identification is the wanted taxon or
 * something inside it (a subspecies of our species, a species of our genus).
 *
 * Why this exists: an audit on 9 Dec 2026 found 29 gallery photos of the wrong
 * animal (a winter flounder leading the dab page, jack mackerels from
 * Australia under horse mackerel). `taxon_name` is a loose text match on
 * iNaturalist's side, so the search itself returned other species. Every
 * observation is now checked against the taxon id, and one that carries no
 * taxon at all is refused.
 */
export function isSameTaxon(obsTaxon: InatObsTaxon | null | undefined, wantedId: number): boolean {
  if (!obsTaxon || typeof obsTaxon.id !== "number") return false;
  if (obsTaxon.id === wantedId) return true;
  if (obsTaxon.ancestor_ids?.includes(wantedId)) return true;
  return (obsTaxon.ancestry ?? "").split("/").includes(String(wantedId));
}

type InatTaxonHit = { id: number; name: string; matched_term?: string | null; is_active?: boolean };

/**
 * Pick the taxon a scientific name refers to from a /taxa search. An exact
 * name wins; otherwise a hit iNaturalist matched on that exact term, which is
 * how a renamed species is found (Liocarcinus depurator is now Polybius
 * depurator). Anything looser is refused.
 */
export function pickTaxon(hits: InatTaxonHit[], scientificName: string): InatTaxonHit | null {
  const want = scientificName.trim().toLowerCase();
  const active = hits.filter((t) => t.is_active !== false);
  return (
    active.find((t) => t.name.toLowerCase() === want) ??
    active.find((t) => (t.matched_term ?? "").toLowerCase() === want) ??
    null
  );
}

const taxonIdCache = new Map<string, number | null>();

/** Resolve a scientific name to iNaturalist's taxon id, or null if it has none. */
export async function resolveTaxonId(scientificName: string): Promise<number | null> {
  const key = scientificName.trim().toLowerCase();
  if (taxonIdCache.has(key)) return taxonIdCache.get(key)!;
  const url = new URL(`${INAT_BASE}/taxa`);
  url.searchParams.set("q", scientificName);
  url.searchParams.set("per_page", "10");
  const res = await fetchWithRetry(url.toString());
  if (!res.ok) throw new Error(`iNaturalist ${res.status} ${res.statusText}`);
  const json = (await res.json()) as { results?: InatTaxonHit[] };
  const id = pickTaxon(json.results ?? [], scientificName)?.id ?? null;
  taxonIdCache.set(key, id);
  return id;
}

type InatObservation = {
  id: number;
  uri: string;
  observed_on?: string | null;
  observed_on_details?: { date?: string } | null;
  place_guess?: string | null;
  taxon?: InatObsTaxon | null;
  photos?: Array<{
    url: string;
    license_code: string | null;
    attribution: string;
    original_dimensions?: { width: number; height: number } | null;
  }>;
  annotations?: Array<{
    controlled_attribute_id: number;
    controlled_value_id: number;
  }>;
};

function annotationLabel(termId: number, valueId: number): string | null {
  const table = termId === TERM_LIFE_STAGE ? LIFE_STAGE_VALUES : termId === TERM_SEX ? SEX_VALUES : null;
  if (!table) return null;
  for (const [label, id] of Object.entries(table)) if (id === valueId) return label;
  return null;
}

// Retry behaviour for transient iNat failures (Q3A-T6, 27 May 2026).
// iNat enforces ~60 req/min and 10k/day. A full db:refresh-images run
// across the catalogue species with multiple buckets each can bump up against the
// per-minute ceiling under bursty conditions. Retry on 429 / 503 with
// exponential backoff so a single rate-limit hit doesn't fail the
// whole refresh; for other 4xx (404, 400) fail fast since retrying
// won't help.
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 500;
const MAX_DELAY_MS = 8000;

export function nextRetryDelay(
  attempt: number,
  retryAfterHeader: string | null,
  rng: () => number = Math.random,
): number {
  // Honour the server's Retry-After header (seconds or HTTP-date) when
  // present. iNat sends seconds, but parse defensively.
  if (retryAfterHeader) {
    const asSeconds = Number(retryAfterHeader);
    if (Number.isFinite(asSeconds) && asSeconds > 0) {
      return Math.min(asSeconds * 1000, MAX_DELAY_MS);
    }
    const asDate = Date.parse(retryAfterHeader);
    if (Number.isFinite(asDate)) {
      const delta = asDate - Date.now();
      if (delta > 0) return Math.min(delta, MAX_DELAY_MS);
    }
  }
  // Exponential backoff with 0-25% jitter.
  const exp = Math.min(BASE_DELAY_MS * 2 ** attempt, MAX_DELAY_MS);
  const jitter = exp * 0.25 * rng();
  return exp + jitter;
}

export function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 503 || status === 502 || status === 504;
}

async function fetchWithRetry(url: string): Promise<Response> {
  let attempt = 0;
  while (true) {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        // iNaturalist recommends a User-Agent that identifies the caller so
        // they can contact us if we misbehave.
        "User-Agent": `FishSpotter/1.0 (${SITE_URL})`,
      },
    });
    if (res.ok) return res;
    // Non-retryable 4xx: fail immediately so a 404 doesn't waste 3 attempts.
    if (!isRetryableStatus(res.status)) return res;
    // Out of retries: surface the last response to the caller.
    if (attempt >= MAX_RETRIES - 1) return res;
    const delay = nextRetryDelay(attempt, res.headers.get("Retry-After"));
    await new Promise((resolve) => setTimeout(resolve, delay));
    attempt++;
  }
}

/** iNat caps `/observations` at 200 results per request. */
const INAT_MAX_PER_PAGE = 200;
/** Safety stop so a bad filter can't walk the whole 10k result window. */
const INAT_MAX_PAGES = 6;

async function fetchObservationPage(params: URLSearchParams): Promise<InatObservation[]> {
  const url = new URL(`${INAT_BASE}/observations`);
  for (const [k, v] of params) url.searchParams.set(k, v);
  const res = await fetchWithRetry(url.toString());
  if (!res.ok) {
    throw new Error(`iNaturalist ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as { results?: InatObservation[] };
  return json.results ?? [];
}

function obsToPhotos(obs: InatObservation): InatPhoto[] {
  if (!obs.photos || obs.photos.length === 0) return [];
  // Pull life-stage / sex from observation annotations and apply to all
  // photos in this observation. iNat doesn't annotate per-photo.
  let lifeStage: string | null = null;
  let sex: string | null = null;
  for (const a of obs.annotations ?? []) {
    const lbl = annotationLabel(a.controlled_attribute_id, a.controlled_value_id);
    if (!lbl) continue;
    if (a.controlled_attribute_id === TERM_LIFE_STAGE && !lifeStage) lifeStage = lbl;
    if (a.controlled_attribute_id === TERM_SEX && !sex) sex = lbl;
  }
  const observedOn = obs.observed_on_details?.date ?? obs.observed_on ?? null;
  const placeGuess = obs.place_guess ?? null;
  return obs.photos
    .filter((p) => !!p.url && !!p.license_code)
    .map((p) => ({
      url: p.url,
      mediumUrl: rewriteSize(p.url, "medium"),
      largeUrl: rewriteSize(p.url, "large"),
      attribution: p.attribution,
      license: p.license_code ?? "",
      sourceUrl: obs.uri,
      width: p.original_dimensions?.width ?? null,
      height: p.original_dimensions?.height ?? null,
      lifeStage,
      sex,
      observedOn,
      placeGuess,
    }));
}

/**
 * Batch-fetch observation metadata (date + place) by numeric id. Used to
 * backfill observedOn / placeGuess onto SpeciesImage rows cached before those
 * columns existed. iNat accepts a comma-joined `id` list; cap each call at 30.
 */
export async function fetchObservationMeta(
  ids: number[],
): Promise<Map<number, { observedOn: string | null; placeGuess: string | null }>> {
  const out = new Map<number, { observedOn: string | null; placeGuess: string | null }>();
  for (let i = 0; i < ids.length; i += 30) {
    const chunk = ids.slice(i, i + 30);
    const params = new URLSearchParams({
      id: chunk.join(","),
      per_page: "30",
    });
    const obs = await fetchObservationPage(params);
    for (const o of obs) {
      out.set(o.id, {
        observedOn: o.observed_on_details?.date ?? o.observed_on ?? null,
        placeGuess: o.place_guess ?? null,
      });
    }
  }
  return out;
}

export async function fetchPhotosForSpecies(args: {
  scientificName: string;
  perPage?: number;
  lifeStage?: keyof typeof LIFE_STAGE_VALUES;
  sex?: keyof typeof SEX_VALUES;
}): Promise<InatPhoto[]> {
  // iNat's term_id parameter is single-valued, we can't ask for "adult AND
  // male" in one call. When the caller wants both, query with sex (rarer,
  // more discriminating) and post-filter on the lifeStage annotation
  // returned in each observation. Bump perPage to soak up the rejection
  // rate from the client-side filter.
  const wantBoth = !!args.lifeStage && !!args.sex;
  const perPage = args.perPage ?? 12;
  const apiPerPage = wantBoth ? Math.min(perPage * 3, INAT_MAX_PER_PAGE) : Math.min(perPage, INAT_MAX_PER_PAGE);

  // Search by taxon id, never by name: the name search is a loose text match
  // and returned other species (see isSameTaxon). A name iNaturalist cannot
  // resolve yields no photos rather than a guess.
  const taxonId = await resolveTaxonId(args.scientificName);
  if (taxonId === null) {
    console.warn(`[inaturalist] no taxon for "${args.scientificName}"; fetching no photos`);
    return [];
  }

  const params = new URLSearchParams({
    taxon_id: String(taxonId),
    photo_license: INAT_LICENSE_FILTER,
    quality_grade: "research",
    per_page: String(apiPerPage),
    order_by: "votes",
    order: "desc",
  });
  if (args.sex) {
    params.set("term_id", String(TERM_SEX));
    params.set("term_value_id", String(SEX_VALUES[args.sex]));
  } else if (args.lifeStage) {
    params.set("term_id", String(TERM_LIFE_STAGE));
    params.set("term_value_id", String(LIFE_STAGE_VALUES[args.lifeStage]));
  }

  // Page until the caller has as many photos as it asked for.
  //
  // A single page was enough while callers wanted a handful of thumbnails, but
  // the gallery builder now needs a deep candidate pool: it discards most of
  // what it is shown, and `order_by=votes` puts the most-favourited photos
  // first, which for a food fish means dead-on-the-slab catch shots. Whiting
  // has 223 research-grade CC observations and the first 40 yielded ONE
  // teaching-grade photo, so depth, not the filter, was the binding
  // constraint. Stops early when a page comes back short, so a species with
  // twelve observations still costs one request.
  let photos: InatPhoto[] = [];
  for (let page = 1; page <= INAT_MAX_PAGES; page++) {
    params.set("page", String(page));
    const obs = await fetchObservationPage(params);
    for (const o of obs) {
      if (!isSameTaxon(o.taxon, taxonId)) continue;
      photos.push(...obsToPhotos(o));
    }
    if (obs.length < apiPerPage) break; // last page
    if (!wantBoth && photos.length >= perPage) break;
  }

  if (wantBoth) {
    const wantedStage = args.lifeStage!;
    photos = photos.filter((p) => p.lifeStage === wantedStage);
  }
  return photos.slice(0, perPage);
}
