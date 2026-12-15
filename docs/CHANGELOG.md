# FishSpotter: Changelog
# FishSpotter Changelog

> Dated, session-by-session shipping log. Moved out of CLAUDE.md on 2026-06-04 so the
> instruction file stays a stable reference (CLAUDE.md is re-read every session; this is not).
> Entries are roughly chronological (oldest first). Append new milestones at the bottom.

## Current State (May 2026)

- Video playback is working on fish-spotter.vercel.app after H.264 transcode fix
- Feed, browse archive, leaderboard pages all working
- Species quiz with community stats working
- BBox tracking overlay (Catmull-Rom smooth trail) working
- Debug strip has been removed (was temporary diagnostic tool)
- Species image gallery feature **activated 18 May 2026**: `SpeciesImage` table populated (113 rows across 26 species), `CRON_SECRET` set in Vercel, weekly cron live.
- **Invert photo cache populated 2 Jun 2026** (Section 2a, `implementation/2026-06-02/section-2-invert-content.md`), ran `db:refresh-images --stale-only` so all 26 Workstream-C inverts (crab/squid/starfish/gastropod/jellyfish) now carry 3-5 `SpeciesImage` rows each (iNat, with Wikimedia top-up where iNat was thin). 0 inverts with zero rows; verified via the `/api/species-images/<sci>` route. This unblocks invert MCQ thumbnails + reveal gallery. Invert *snippets/footage* in the feed are still outstanding (Section 2b, footage-dependent). Photos live in the DB, not git.
- **Landing page redesigned 2 Jun 2026** (`implementation/2026-06-02/landing-redesign.md`), the flat text-only `/` page became an "underwater" hero: a real looping snippet with a self-playing species-pick overlay, drifting CC0 silhouettes + light shafts + bubbles, a live clips/species/spotters count-up, a real-photo species marquee, and visual Spot→Compare→Streak step cards. Server component pulls live Prisma data; distractors are shape-class-aware; all motion is reduced-motion-safe and pauses off-screen (`src/lib/useInView.ts`). Verified: `tsc` clean, `lint:tokens` exit 0, `build` clean. Known follow-up: only 2/54 species have a curated reference photo, so marquee/MCQ photo quality is editorial debt (tracked separately).
- **Visual/UX design audit + fixes + marine auth background, 2 Jun 2026** (`implementation/2026-06-02/design-audit.md`, commit `4a74a2d`), a multi-agent audit (12 finder lenses, per-finding adversarial verification, 61 confirmed findings → 21 themes) drove three things, all shipped + `tsc`/`build` green: (1) the one **P1**, a shared `src/lib/useModalFocus.ts` hook (trap + restore + scroll-lock) applied to `MapModal`, which previously let keyboard users tab onto the live feed behind the open map; (2) **8 quick wins**: Unicode status glyphs → stroked SVGs (profile/RarityPanel/SnippetPlayer/browse/admin), verdict + `danger` tokens for semantic pills, `white/35`→`/60` contrast lifts on the dark feed panels, `motion-reduce:animate-none` on every skeleton, deterministic browse "Open" badge contrast, leaderboard+signin CSS-var→Tailwind-alias, `teal-800` (lighter than 600) renamed to `teal-hover`, cookie button "Dismiss"→"Got it"; (3) **core-loop hierarchy**: demoted the duplicate "Help me identify" CTA so "Spot It" is the single guided entry, separated the "Where is this?" utility action, and moved the feed panel + MCQ tiles to `rounded-card`/`rounded-modal`. Plus a **WhatsApp-doodle marine background** behind all `/auth` pages (`src/app/auth/layout.tsx` + `MarinePattern`): a seamless tile of **21 UK** CC0/PD PhyloPic silhouettes (non-UK like turtle + ink-blobs excluded), tinted teal via `mask` + `currentColor`, gentle `fs-pattern-sway` wave, 80% translucent card, fixing the audit's bare-auth-page finding (F-EMPTY-AUTH-STATES). Remaining systemic P2s (full glyph/radius/touch-target sweeps, type-token + editorial-auth work) tracked in the audit doc.
- **Wikimedia top-up false-positive found + remediated 2 Jun 2026**: while curating for 2c, the `Aurelia aurita` cache held a Wikimedia photo of a *person* (file `Aurelia_Aurita_..._Fnac` named after someone called Aurélia, not the species). Root cause: `fetchPhotosFromWikimedia` searches by filename/description text, so it can return wrong-subject photos, historical engravings (Haeckel/Iconographia plates) and non-web `.tif`s. Fixes: (1) added `looksNonPhotographic()` to `src/lib/biodiversity/wikimedia.ts` (rejects `.tif/.svg/.pdf/...` + plate/engraving/print/lithograph/old-year titles; 3 unit tests); (2) **purged all 40 Wikimedia invert rows** so every shipped invert photo is now iNat research-grade (content-verified by community ID), every invert still has >=1 iNat photo. The text-match filter still cannot catch a wrong-subject *modern photo*, which is why teaching content (`DiagnosticMark`) is gated to `curated` photos. Going forward, prefer **viewed curated overrides** in `species-images.json` for inverts over the Wikimedia top-up.
- **2c invert DiagnosticMark pilot started 2 Jun 2026**. Proved the full pipeline on Moon Jellyfish: pinned a viewed CC-BY-SA Luc Viatour photo as a `curated` override, then seeded 3 starter marks (four gonad rings / four frilly oral arms / short tentacle fringe) via `scripts/seed-invert-marks.ts` (sibling of `seed-gadoid-marks.ts`; attaches to the lowest-ordering *curated* photo, idempotent). Verified the `/api/species-images/Aurelia aurita` route returns the curated photo first with all 3 marks (so `AnnotatedSpeciesPhoto` renders them in the wizard). - **Jellyfish tile fully marked 2 Jun 2026**. Extended the pilot to the whole tile: viewed iNat candidates and pinned a curated lead photo for all 6 jellyfish (Moon = Luc Viatour CC-BY-SA; the other 5 = curated CC-BY-NC iNat observations in `species-images.json` overrides), then seeded draft marks via `seed-invert-marks.ts` (Moon 3, Compass 3, Lion's Mane 2, Barrel 2, Blue 2, Mauve 3 = 15 marks). All 6 verified via `/api/species-images` returning the curated photo first with its marks. Coords are starter drafts for `/admin/species` tuning.
- **Fish DiagnosticMarks: 21 species seeded, 2 Jun 2026** (commits `e2d8933`, `3229c46`, `057d8de`, `e3246de`), `scripts/seed-fish-marks.ts` authored draft marks for 4 batches: **gadoids** (Saithe, Bib/Pouting, Poor Cod, Atlantic Cod, completing the S9-T1 pilot), **wrasses** (Ballan, Cuckoo, Corkwing, Goldsinny), **gobies/benthic** (Two-spotted Goby, Common Goby, Rock Goby, Sand Goby, Butterfish, Shanny, Long-spined Sea Scorpion), and **pelagic/schooling** (Horse Mackerel, Atlantic Mackerel, Sprat, Sand Smelt, Sea Bass, Thick-lipped Grey Mullet). Each batch required curated iNat photo overrides in `species-images.json`. Draft mark coords are starters; tune in `/admin/species/[name]`. Combined with the S9-T1 gadoid pilot (Pollack seeded earlier) this brings the admin-authored fish set to **22 species** with draft marks in the DB.
- **Remaining 20 inverts (crab/squid/starfish/gastropod) follow the same steps:** view cached photos -> pin the best as a curated override in `species-images.json` -> add a draft to `INVERT_DRAFTS` in `scripts/seed-invert-marks.ts` -> `db:refresh-images --species` -> run the seeder -> tune coords in `/admin/species`.
- Bootstrap kit **shipped 22 May 2026** (`26bbf10`), one-command operator setup for all infra tokens, env vars, DNS, R2, Resend. See `scripts/bootstrap/README.md`.
- Resend email domain `pebl-cic.co.uk` **registered and DNS live 26 May 2026**: DKIM + SPF records added to Wix DNS; domain status `pending` (sending already enabled). Run `npm run bootstrap -- --doctor` to check verification status.
- **S3-01 schema drift fixed 27 May 2026**: `prisma db push` applied the auth-lifecycle columns + tables (`User.emailVerified`, `Account`, `Session`, `VerificationToken`, `PasswordResetToken`) that had been merged in code but never pushed to prod. Backfilled existing users with `emailVerified = createdAt`. Forgot-password + the rest of the S3 flows are now functional in prod.
- **S7-T1 shipped 27 May 2026**: nullable references + points-based scoring + contrast pass. See "Scoring model" section above. UI copy across the onboarding tour, landing page, reveal panel, and rarity panel retired the "PEBL staff" branding in favour of "reference ID (when available)", references can come from PEBL, academic partners, fisheries bodies, or be temporarily absent. The reveal pills (Correct/Wrong/Pending) are solid-bg + dark text so they read against any video background.
- **S7-T3 (IdGuide sheet expansion, 27 May 2026)**: the "How to spot a X next time" / wizard / chat sheet now opens at `96vw × 94vh` (capped at `max-w-7xl` / 1280px) instead of the previous `max-w-2xl × 88vh`. Two-column desktop layout on the field-note view (gallery left, prose + traits right) so the extra real estate gets used; mobile layout unchanged.
- **S8-T1 (per-user random feed ordering, 27 May 2026)**: `/feed` no longer shows everyone the same reverse-chronological list. The default card is now the first **unanswered** snippet for the viewer, with the rest of the list shuffled deterministically.
- Species image gallery feature **activated 18 May 2026**, `SpeciesImage` table populated (113 rows across 26 species), `CRON_SECRET` set in Vercel, weekly cron live.
- **Invert photo cache populated 2 Jun 2026** (Section 2a, `implementation/2026-06-02/section-2-invert-content.md`), ran `db:refresh-images --stale-only` so all 26 Workstream-C inverts (crab/squid/starfish/gastropod/jellyfish) now carry 3-5 `SpeciesImage` rows each (iNat, with Wikimedia top-up where iNat was thin). 0 inverts with zero rows; verified via the `/api/species-images/<sci>` route. This unblocks invert MCQ thumbnails + reveal gallery. Invert *snippets/footage* in the feed are still outstanding (Section 2b, footage-dependent). Photos live in the DB, not git.
- **Landing page redesigned 2 Jun 2026** (`implementation/2026-06-02/landing-redesign.md`), the flat text-only `/` page became an "underwater" hero: a real looping snippet with a self-playing species-pick overlay, drifting CC0 silhouettes + light shafts + bubbles, a live clips/species/spotters count-up, a real-photo species marquee, and visual Spot→Compare→Streak step cards. Server component pulls live Prisma data; distractors are shape-class-aware; all motion is reduced-motion-safe and pauses off-screen (`src/lib/useInView.ts`). Verified: `tsc` clean, `lint:tokens` exit 0, `build` clean. Known follow-up: only 2/54 species have a curated reference photo, so marquee/MCQ photo quality is editorial debt (tracked separately).
- **Visual/UX design audit + fixes + marine auth background, 2 Jun 2026** (`implementation/2026-06-02/design-audit.md`, commit `4a74a2d`), a multi-agent audit (12 finder lenses, per-finding adversarial verification, 61 confirmed findings → 21 themes) drove three things, all shipped + `tsc`/`build` green: (1) the one **P1**, a shared `src/lib/useModalFocus.ts` hook (trap + restore + scroll-lock) applied to `MapModal`, which previously let keyboard users tab onto the live feed behind the open map; (2) **8 quick wins**, Unicode status glyphs → stroked SVGs (profile/RarityPanel/SnippetPlayer/browse/admin), verdict + `danger` tokens for semantic pills, `white/35`→`/60` contrast lifts on the dark feed panels, `motion-reduce:animate-none` on every skeleton, deterministic browse "Open" badge contrast, leaderboard+signin CSS-var→Tailwind-alias, `teal-800` (lighter than 600) renamed to `teal-hover`, cookie button "Dismiss"→"Got it"; (3) **core-loop hierarchy**, demoted the duplicate "Help me identify" CTA so "Spot It" is the single guided entry, separated the "Where is this?" utility action, and moved the feed panel + MCQ tiles to `rounded-card`/`rounded-modal`. Plus a **WhatsApp-doodle marine background** behind all `/auth` pages (`src/app/auth/layout.tsx` + `MarinePattern`): a seamless tile of **21 UK** CC0/PD PhyloPic silhouettes (non-UK like turtle + ink-blobs excluded), tinted teal via `mask` + `currentColor`, gentle `fs-pattern-sway` wave, 80% translucent card, fixing the audit's bare-auth-page finding (F-EMPTY-AUTH-STATES). Remaining systemic P2s (full glyph/radius/touch-target sweeps, type-token + editorial-auth work) tracked in the audit doc.
- **Wikimedia top-up false-positive found + remediated 2 Jun 2026**, while curating for 2c, the `Aurelia aurita` cache held a Wikimedia photo of a *person* (file `Aurelia_Aurita_..._Fnac` named after someone called Aurélia, not the species). Root cause: `fetchPhotosFromWikimedia` searches by filename/description text, so it can return wrong-subject photos, historical engravings (Haeckel/Iconographia plates) and non-web `.tif`s. Fixes: (1) added `looksNonPhotographic()` to `src/lib/biodiversity/wikimedia.ts` (rejects `.tif/.svg/.pdf/...` + plate/engraving/print/lithograph/old-year titles; 3 unit tests); (2) **purged all 40 Wikimedia invert rows** so every shipped invert photo is now iNat research-grade (content-verified by community ID), every invert still has >=1 iNat photo. The text-match filter still cannot catch a wrong-subject *modern photo*, which is why teaching content (`DiagnosticMark`) is gated to `curated` photos. Going forward, prefer **viewed curated overrides** in `species-images.json` for inverts over the Wikimedia top-up.
- **2c invert DiagnosticMark pilot started 2 Jun 2026**, proved the full pipeline on Moon Jellyfish: pinned a viewed CC-BY-SA Luc Viatour photo as a `curated` override, then seeded 3 starter marks (four gonad rings / four frilly oral arms / short tentacle fringe) via `scripts/seed-invert-marks.ts` (sibling of `seed-gadoid-marks.ts`; attaches to the lowest-ordering *curated* photo, idempotent). Verified the `/api/species-images/Aurelia aurita` route returns the curated photo first with all 3 marks (so `AnnotatedSpeciesPhoto` renders them in the wizard). - **Jellyfish tile fully marked 2 Jun 2026**, extended the pilot to the whole tile: viewed iNat candidates and pinned a curated lead photo for all 6 jellyfish (Moon = Luc Viatour CC-BY-SA; the other 5 = curated CC-BY-NC iNat observations in `species-images.json` overrides), then seeded draft marks via `seed-invert-marks.ts` (Moon 3, Compass 3, Lion's Mane 2, Barrel 2, Blue 2, Mauve 3 = 15 marks). All 6 verified via `/api/species-images` returning the curated photo first with its marks. Coords are starter drafts for `/admin/species` tuning.
- **Fish DiagnosticMarks: 21 species seeded, 2 Jun 2026** (commits `e2d8933`, `3229c46`, `057d8de`, `e3246de`), `scripts/seed-fish-marks.ts` authored draft marks for 4 batches: **gadoids** (Saithe, Bib/Pouting, Poor Cod, Atlantic Cod, completing the S9-T1 pilot), **wrasses** (Ballan, Cuckoo, Corkwing, Goldsinny), **gobies/benthic** (Two-spotted Goby, Common Goby, Rock Goby, Sand Goby, Butterfish, Shanny, Long-spined Sea Scorpion), and **pelagic/schooling** (Horse Mackerel, Atlantic Mackerel, Sprat, Sand Smelt, Sea Bass, Thick-lipped Grey Mullet). Each batch required curated iNat photo overrides in `species-images.json`. Draft mark coords are starters; tune in `/admin/species/[name]`. Combined with the S9-T1 gadoid pilot (Pollack seeded earlier) this brings the admin-authored fish set to **22 species** with draft marks in the DB.
- **Remaining 20 inverts (crab/squid/starfish/gastropod) follow the same steps:** view cached photos -> pin the best as a curated override in `species-images.json` -> add a draft to `INVERT_DRAFTS` in `scripts/seed-invert-marks.ts` -> `db:refresh-images --species` -> run the seeder -> tune coords in `/admin/species`.
- Bootstrap kit **shipped 22 May 2026** (`26bbf10`), one-command operator setup for all infra tokens, env vars, DNS, R2, Resend. See `scripts/bootstrap/README.md`.
- Resend email domain `pebl-cic.co.uk` **registered and DNS live 26 May 2026**, DKIM + SPF records added to Wix DNS; domain status `pending` (sending already enabled). Run `npm run bootstrap -- --doctor` to check verification status.
- **S3-01 schema drift fixed 27 May 2026**, `prisma db push` applied the auth-lifecycle columns + tables (`User.emailVerified`, `Account`, `Session`, `VerificationToken`, `PasswordResetToken`) that had been merged in code but never pushed to prod. Backfilled existing users with `emailVerified = createdAt`. Forgot-password + the rest of the S3 flows are now functional in prod.
- **S7-T1 shipped 27 May 2026**, nullable references + points-based scoring + contrast pass. See "Scoring model" section above. UI copy across the onboarding tour, landing page, reveal panel, and rarity panel retired the "PEBL staff" branding in favour of "reference ID (when available)", references can come from PEBL, academic partners, fisheries bodies, or be temporarily absent. The reveal pills (Correct/Wrong/Pending) are solid-bg + dark text so they read against any video background.
- **S7-T3 (IdGuide sheet expansion, 27 May 2026)**, the "How to spot a X next time" / wizard / chat sheet now opens at `96vw × 94vh` (capped at `max-w-7xl` / 1280px) instead of the previous `max-w-2xl × 88vh`. Two-column desktop layout on the field-note view (gallery left, prose + traits right) so the extra real estate gets used; mobile layout unchanged.
- **S8-T1 (per-user random feed ordering, 27 May 2026)**, `/feed` no longer shows everyone the same reverse-chronological list. The default card is now the first **unanswered** snippet for the viewer, with the rest of the list shuffled deterministically.
  - **Signed-in:** shuffle seed = `session.user.id`, so each user has their own stable order. Reload = same first card until they answer something.
  - **Anonymous:** shuffle seed = `fs.anon_seed` cookie minted by `src/middleware.ts` on first hit to `/` or `/feed/*`. Stable per browser, fresh per browser.
  - **Exhausted feed:** once a user has answered everything, the answered snippets remain visible at the back of the shuffle so they can scroll back / edit.
  - Pure ordering logic in `src/lib/feed-ordering.ts` + `src/lib/shuffle.ts` (PRNG lifted out of `candidates.ts` and shared). 8 unit tests in `feed-ordering.test.ts`.
  - **Optimistic move-to-back on submit deferred**. Current behaviour: a card answered mid-session stays in its scroll position; reload re-evaluates and pushes it to the answered tail. Wire client-side reorder if user testing surfaces it as a pain point.
- **S9-T1 (admin-authored diagnostic marks, 27 May 2026)**: turns the existing `IdGuideWizard` from a guessing aid into a teaching tool. Admins (`@pebl-cic.co.uk` email suffix) can author "diagnostic marks" via a new `/admin` interface; those marks render as numbered SVG rings on a reference photo in the wizard's final reveal so a spotter sees exactly *where* on the fish to look for the chin barbel / pectoral spot / projecting jaw / etc.
  - **Optimistic move-to-back on submit deferred**, current behaviour: a card answered mid-session stays in its scroll position; reload re-evaluates and pushes it to the answered tail. Wire client-side reorder if user testing surfaces it as a pain point.
- **S9-T1 (admin-authored diagnostic marks, 27 May 2026)**, turns the existing `IdGuideWizard` from a guessing aid into a teaching tool. Admins (`@pebl-cic.co.uk` email suffix) can author "diagnostic marks" via a new `/admin` interface; those marks render as numbered SVG rings on a reference photo in the wizard's final reveal so a spotter sees exactly *where* on the fish to look for the chin barbel / pectoral spot / projecting jaw / etc.
  - **DiagnosticMark schema** (`prisma/schema.prisma`): one row per labelled ring. Normalised (0..1) `overlayX` / `overlayY` and `overlayRadius` (radius is fraction of `min(width, height)` so rings stay circular across aspect ratios). FK to `SpeciesImage`. `createdBy` audit field. No separate status flag, a species counts as published once it has >=1 mark.
  - **Admin gate** (`src/lib/admin.ts`): suffix check on `@pebl-cic.co.uk`, derived from a one-shot DB lookup so the JWT token surface stays unchanged. `requireAdminSession()` redirects non-admins to `/`. Admin routes carry `robots: noindex` via `src/app/admin/layout.tsx`.
  - **/admin/species** list (`src/app/admin/species/page.tsx`): all 26 catalogue species, joined with mark-count from a `groupBy(scientificName)`. Pilot gadoids pinned at top with a "Pilot" badge. Pilot is **3 species** (pollack, bib, cod); whiting and haddock were in the original spec but are not in the trait catalogue, so they were dropped from PILOT per Q3A-T3 to match reality. Status pill: Not started (0) / In progress (1-2) / Published (>=3).
  - **Authoring UI** (`src/app/admin/species/[name]/SpeciesAnnotator.tsx`): img + absolute SVG overlay. Click empty space to drop a mark with default 6% radius. Click a ring to select; drag body to move, drag corner handle to resize. Sidebar shows ordered list with up/down reorder arrows, plus a label (60 char) + description (280 char) editor that saves on blur. Optimistic local updates; server actions persist behind `useTransition` so the UI stays responsive.
  - **Server actions** (`src/app/admin/species/[name]/actions.ts`): `createMark` / `updateMark` / `deleteMark` / `swapMarkOrder`. All gated by `requireAdminSession()`. Coords clamped to 0..1 and radius to 0.01..0.5 before persisting. `createMark` verifies the `speciesImageId` belongs to the species being edited (no cross-species mark assignment via tampered IDs). `swapMarkOrder` runs in a Prisma transaction so the list can't end up with duplicate `order` values mid-swap.
  - **Wizard integration** (`src/components/AnnotatedSpeciesPhoto.tsx` + `IdGuideWizard.tsx`): the species-images API now includes `marks` per photo (Prisma `include`, no new round-trip). `AnnotatedSpeciesPhoto` renders the first photo with marks as numbered rings + a legend listing label + description. Returns null when no marks exist, so the existing thumb-strip + field-note path keeps working for the unauthored long tail.
  - **"Why ask this?" hints**: each `STEPS` entry in `IdGuideWizard.tsx` now carries a `whyHint` surfaced behind a small disclosure under the question. Explains the marine biologist's rationale at each rung, body shape locks family, size eliminates lookalikes, habitat is often as diagnostic as morphology, single marks settle three-way ambiguity, behaviour is the clincher.
  - **Authoring is the bottleneck, not the build**: the framework + admin UI ship in this release but mark content is editorial work in `/admin/species`, no further deploys required. Author the remaining gadoid pilot (bib, pollack, cod, haddock) first, then expand to the wider catalogue.
  - **Authoring is the bottleneck, not the build**, the framework + admin UI ship in this release but mark content is editorial work in `/admin/species`, no further deploys required. Author the remaining gadoid pilot (bib, pollack, cod, haddock) first, then expand to the wider catalogue.
- **S9-T1 follow-up (27 May 2026, evening session)**: fins/tail wizard step, image preload hardening, and the gadoid pilot is partially seeded.
  - **IdGuideWizard Stage 2 (fins/tail)**: new step inserted between `size` and `habitat` in `src/components/IdGuideWizard.tsx`. Asks about dorsal layout and tail shape with four options (split-dorsal, single-dorsal, forked-tail, rounded-tail). `lyre-shaped` and `long-anal` from `FIN_SHAPE` stay in the predicate engine but are not surfaced as wizard options (too niche for citizen-science phrasing). Carries the same "Why ask this?" disclosure pattern as the other steps. Note: whiting (`Merlangius merlangus`) and haddock (`Melanogrammus aeglefinus`) are listed in the pilot in `/admin/species/page.tsx` but are NOT in the 26-species `src/data/species-traits.json` catalogue, so the pilot effectively reduces to 3 species (pollack, bib, cod).
  - **MCQ candidate picker preload** (`src/components/MCQCandidatePicker.tsx`): after the `/api/snippets/[id]/quiz` fetch resolves, the picker now warms every thumbnail via `new Image()` and only flips to `ready` once all have loaded (capped at 1500ms so a dead URL can't stall). `<img>` switched from `loading="lazy"` to `loading="eager"` + `decoding="async"`. Candidates with no `thumbUrl` (typically the staff slot when a species like jellyfish has no `SpeciesImage` row cached) now render a fish silhouette placeholder instead of an empty grey box.
  - **Feed UX polish** (`src/components/FeedCard.tsx`): the bottom-gradient overlay that darkens the lower video to make the panel readable now only renders on mobile, where the panel is bottom-anchored. On desktop the panel sits mid-screen so the gradient was just obscuring the seabed. The minimize affordance on the open panel changed from a 7x7 ghost chevron to a labelled "Hide" pill (icon + text on >=sm) at higher opacity so users can actually find it. Added an `H` keyboard shortcut to toggle the panel from anywhere on the active card (skipped when focus is in an input). Tooltip + aria-label on the collapsed pill hint at the shortcut.
  - **Gadoid pilot status**: 3 pollack marks live in prod DB and rendering via `AnnotatedSpeciesPhoto`. Bib and cod marks were seeded but the cached iNat reference photos are unsuitable for teaching (bib is a mixed school of ~7-8 fish; cod is a dead beach-cast specimen with no live ID features). Seed marks for both species deleted via `scripts/adjust-gadoid-marks.ts`. To author bib and cod, curate a clean single-specimen lateral photo for each, add an entry to the `overrides` block in `src/data/species-images.json`, run `npm run db:refresh-images -- --species "Trisopterus luscus"` (and again for `Gadus morhua`), then re-run `npm run db:seed-gadoid-marks`.
  - **Photo-curation gap surfaced**: iNat's "research grade" filter sorts by community species-ID agreement, not by photo composition. Useful for OBIS but not for ID teaching. The `curated=true` flag in the existing `species-images.json` manifest is the escape hatch. Recommendation for future authoring passes: vet primary reference photos manually before running the seed script.
  - **Post-push smoke checklist**: run `implementation/2026-05-27/smoke-checklist.md` after any push that touches feed, wizard or picker code. Takes ~60 seconds and catches the obvious regressions (broken H toggle, missing wizard step, stuck candidate fetch).
- **Q3B-T1 (CI URL-parse fix, 27 May 2026)**: `next.config.mjs` was crashing in GH Actions for 10+ commits because `new URL(SUPABASE_URL)` threw on a malformed secret value, killing `next dev` before Playwright / Lighthouse / Codec guard could start. Wrapped in try/catch so unparseable URLs degrade gracefully (no host whitelisted; image loads from that host would fail but the app boots). No production behaviour change when the URL is valid.
- **Q3A-T4 (photo-quality gate, 27 May 2026, evening)**: diagnostic marks now only render on `SpeciesImage` rows with `curated = true`. Three enforcement points:
  - `/api/species-images/[scientificName]` strips marks from non-curated photos before responding.
  - `createMark` server action throws if the target photo is non-curated. The admin UI surfaces this proactively: species with photos cached but none curated get an amber notice + curation instructions instead of the annotator.
  - Migration: `scripts/migrate-curated-flag.ts` (run via `npm run db:migrate-curated-flag`) flips any photo that already hosts authored marks to `curated = true`. Run once on 27 May; flipped 1 photo (pollack's iNat reference) so the existing 3 marks didn't go dark when the gate shipped. Idempotent.
  - Net effect: iNat photos can't be silently promoted to "this is the canonical reference for teaching" just because they were the first thing the cron fetched. Add to `src/data/species-images.json` overrides (with `curated: true`) and re-run `db:refresh-images` before authoring marks.
- **Rung 2 as a draggable dark gate + "Examples" (3 Jun 2026)** (`implementation/2026-06-03/rung2-bodyshape-examples-plan.md`, commit `f15a780`, merged to main), the body-shape sub-split (Rung 2) was lifted out of the inline `CandidateStrip` box and made a draggable dark card that matches the Rung-1 shape gate. The gate chrome (draggable floating card, drag-from-grip, "Hide", focus trap, body-scroll lock, tile grid + Not-sure/Skip footer) was **extracted into a reusable `src/components/idflow/TileGate.tsx`** (+ `MaskSilhouette`); `ShapeGate` now renders from it (Rung 1 behaviour unchanged) and the new `src/components/idflow/BodyShapeGate.tsx` renders Rung 2 from it. Each Rung-2 tile is a body-form silhouette (the existing PhyloPic `public/silhouettes/forms/<value>.svg` assets, tinted via mask-image; **bespoke art drops in over the same filenames, no code change**: the 2 forms without an asset, `flat-dorsoventral` + `no-shell`, show a neutral placeholder) with a per-tile **"Examples" button** → `src/components/idflow/BodyFormExamples.tsx`, a focus-trapped portaled popup of real CC-attributed photos of catalogue species with that body form (reuses `SpeciesGallery`; teaching aid only, never commits a guess; the gate `suspendKeyboard`s while it's open so the two focus traps don't fight). The `SUB_SPLITS` table + helpers were lifted to **`src/lib/idflow/body-forms.ts`** (one source of truth; `bodyFormConfigFor`, `exampleSpeciesForForm`). `FeedCard` routes Rung1 → Rung2 (only for classes whose sub-split discriminates, i.e. not crab/flatfish/scooter) → strip, `seed`ing the chosen form into the strip's narrowing and suppressing its now-redundant inline sub-split. Validated: tsc, lint, lint:tokens, prod build, 205 tests (4 new in `body-forms.test.ts` prove every form maps to ≥1 photographed species so no Examples button is ever empty). NB the live interactive preview couldn't be driven (the feed's IntersectionObserver scroll container doesn't respond to the eval harness); static gates + the user's on-device check are the verification path.

- **Rung 3 species-tile guide popup (3 Jun 2026)**: tapping a species tile in the Rung-3 `CandidateGate` no longer commits the guess instantly. It now opens **`src/components/idflow/SpeciesGuidePopup.tsx`**, a portaled focus-trapped "flash card" that surfaces, in one place, the three things we author per species: (1) the diagnostic guide (`AnnotatedSpeciesPhoto` numbered circles on the curated photo, renders nothing if the species has no marks), (2) a `SpeciesGallery size="large"` photo gallery + lightbox, (3) the `fieldNote` prose from the trait catalogue. A **"This is my pick"** button commits via the existing `onPick` path; "Back"/"Keep looking" dismisses without committing. This is what makes the diagnostic-mark guide reachable in the live app (previously only the post-submit reveal + the wizard's FinalReveal rendered it, so most users never saw it). Focus management is inline (mirrors `useModalFocus`) but **guards Escape/Tab while the gallery's own lightbox (z-[100], `aria-modal="true"`) is open** so one keypress can't close both; `CandidateGate` passes `suspendKeyboard` to the gate so it goes `inert` underneath. Decided entry point = the live ID-flow tiles (not a separate dex page); MCQ tiles still commit instantly (fast path preserved). Validated: tsc, eslint, prod build, `/feed` route compiles + 200. Interactive tap-through is on-device (harness can't drive the feed's IntersectionObserver). Photo-quality curation to feed better gallery images is gated on Gemini quota (see the image-analysis tool section: free tier ~20 req/day).
- **Marks-on-bad-photo fix (3 Jun 2026, `scripts/reauthor-quality-flagged-marks.ts`)**: the Gemini sweep found 7 species whose CURATED, mark-bearing photo was a dead/poor/multi specimen (so the wizard drew rings on a dead fish). Each already had a good curated lead photo at `ordering=1` with 0 marks; `AnnotatedSpeciesPhoto` renders "the first photo WITH marks", so it showed the bad one. The script moves each species' marks onto the good lead photo with fresh coordinates (placed by viewing each photo, orientation-verified, then render-checked), keeps the label/description text, and deletes the old dead photo (all 7 are already in `photo-blocklist.json`, so deletion is durable). Species: Bib, Shanny, Poor cod, Veined squid, Painted top shell, Barrel jelly, Cuckoo wrasse. Verified via `/api/species-images` (each now returns the good lead photo with its marks first). Idempotent (skips a species whose good photo already has marks). DB changes are live on prod. (Two borderline species, Common Limpet + Moon Jelly, "usable" multi-specimen, left as acceptable.)
- **Diagnostic-ring polish + alignment fix + Gemini verification (3 Jun 2026)**. Three things: (1) `AnnotatedSpeciesPhoto.tsx` rings are now thinner (`ringStroke` `S*0.006`→`S*0.004`) and the numbered badge sits just OUTSIDE the ring on the first in-frame diagonal (UR→UL→LR→LL) instead of on the ring edge, so a number never covers the feature and never clips off-frame near an edge. (2) **Latent alignment bug fixed**: `AnnotatedSpeciesPhoto` builds its SVG viewBox from the stored `width`/`height` and falls back to a 1000×1000 square (4/3 container) when null, skewing every ring on non-square photos. `scripts/backfill-image-dims.ts` (`npm run db:backfill-image-dims`) reads true pixel size from each JPEG/PNG header and backfilled **33 SpeciesImage rows** that had null dims (incl. portrait crab/whelk/limpet photos that were badly skewed). The admin annotator places coords as fractions of an `object-cover` container at the stored aspect, so once true dims are set the public component matches the authoring intent. (3) **Verification via Gemini 3.5 Flash**: rendered each annotated photo with the exact component geometry and had Gemini check, per mark, that the ring is centered on its labelled feature and the badge doesn't obscure it; iterated coords until clean. The 7 re-authored species verify 19/20 (the one residual (Barrel jelly's frilly arms) is `onFeature=True`, badge just clips a frame-filling feature). NB the **parallel-authored marks on the other ~14 null-dim species** (Edible Crab pie-crust, Horse Mackerel eye, Dog Whelk aperture-not-visible-in-dorsal-view, Hyas ring clutter, etc.) have their own pre-existing placement imprecision that the dim fix surfaced; they want the same Gemini verify+fix pass. The reusable verify recipe: render with component geometry, send to Gemini with a per-mark `{onFeature, badgeClear, note}` schema.
- **Reference galleries built out to 6-8 vetted photos/species (4 Jun 2026, `scripts/build-species-galleries.ts`)**: the photo strip a user sees when they tap a species at the Rung-3 decision point (`SpeciesGuidePopup` → `SpeciesGallery`) was previously whatever the iNat cron grabbed unfiltered (1-5 rows/species, some dead/mixed-school). The new builder fills each gallery to a TARGET of 8 Gemini-vetted teaching photos: the `curated` diagnostic-mark reference stays first (marks intact), then the best alive/in-frame/single-specimen CC photos from a pooled iNat-vote + Wikimedia top-up sweep, ordered by Gemini teachingScore. It deletes the non-curated mark-free junk that didn't make the cut and blocklists the dead/wrong/drawing rejects. **First full run: 57 species, +306 photos, 86 rows deleted, 392 new `photo-blocklist.json` entries (490 total), 385 gallery rows (~6.75 avg).** Verified end-to-end (API returns curated-first 8-photo payloads, all photo URLs 200, all CC-licensed with attribution intact). Photos live in the DB (not git). Genuine open-source ceilings left short (mostly-dead-specimen food fish, 20+ rejects each): Sprat (2), Atlantic mackerel (2), Barrel jelly (3); several more at 4 (saithe, conger, horse mackerel, poor cod, veined squid, dragonet, sand smelt). The builder is idempotent + re-runnable, so coverage improves as iNat gains live photos.
- **Catalogue-wide diagnostic-mark verification + fix (4 Jun 2026)**: ran the Gemini-3.5-Flash verify recipe across ALL 42 marked species (render each curated lead photo with the exact `AnnotatedSpeciesPhoto` geometry; per-mark `{onFeature, badgeClear, featureVisible, correctX, correctY}` schema; sort flags by how far Gemini wants to move each ring). Outcome on **98 marks**: auto-applied Gemini's corrected centre for **17 clear misplacements** (delta ≥0.13, with a backup + re-verify gate; 7 species went green), hand-fixed the egregious ones by viewing the photo (Pollack's lateral-line ring was floating in open water on the murky pilot photo; catshark "dorsal fins" ring was on sand), and **deleted 6 feature-not-visible marks** (octopus ×2 sucker rows on the hidden underside, dog-whelk aperture under a dorsal-up shell, catshark nostril flaps, and 2 male-only dragonet marks on a female photo). Restored Dog Whelk after mistakenly deleting its curated marks (re-authored "Pointed spire" + "Colour varies"). Final state: **only sub-0.15 noise-level flags remain** (Gemini's single-run spatial verdict is noisy (e.g. Bib/Poor cod flip OK↔BAD between runs), so chasing 100% green is a moving target; ground-truth is viewing the render). All DB changes live on prod. KEY LESSON: trust the categorical flags (featureVisible / drawing / dead) and large position deltas; treat small deltas as noise; always view the render before/after a hand-fix (orientation footgun).
- **Gallery quality re-check + photo-provenance 'i' popover (4 Jun 2026)**: second pass over every gallery photo with the builder now ranking on a 50/50 `teachingScore`+`diagnosticFeaturesVisible` blend (the user ask: images must "show off the key traits"); it re-assessed all + swapped in trait-richer photos -> **403 rows (~7/species)**, only Sprat + Atlantic mackerel still short (genuine dead-specimen ceilings). Added two nullable `SpeciesImage` columns `observedOn` + `placeGuess`, captured from iNat at fetch time and backfilled onto older/curated rows by `scripts/enrich-image-meta.ts` (322 rows enriched; 320/320 iNat obs had date+place). The `/api/species-images` payload now carries them, and `SpeciesGallery` renders a per-thumbnail **'i' button** -> portaled `InfoPopover` (reference + location + year + subject + source link + license chip); the lightbox shows a location·year line too. Verified end-to-end in the dev preview (popover renders the real provenance), `tsc` + `eslint` + `lint:tokens` + prod `build` all green. Fixed a latent crash found during verification: the 'i' handler must capture `getBoundingClientRect()` before `setInfo` (reading the synthetic event inside the updater throws on React's reducer replay). Photos + metadata live in the DB; schema + code committed.

## Activation history: 18 May 2026
- **Rung 2 as a draggable dark gate + "Examples" (3 Jun 2026)** (`implementation/2026-06-03/rung2-bodyshape-examples-plan.md`, commit `f15a780`, merged to main), the body-shape sub-split (Rung 2) was lifted out of the inline `CandidateStrip` box and made a draggable dark card that matches the Rung-1 shape gate. The gate chrome (draggable floating card, drag-from-grip, "Hide", focus trap, body-scroll lock, tile grid + Not-sure/Skip footer) was **extracted into a reusable `src/components/idflow/TileGate.tsx`** (+ `MaskSilhouette`); `ShapeGate` now renders from it (Rung 1 behaviour unchanged) and the new `src/components/idflow/BodyShapeGate.tsx` renders Rung 2 from it. Each Rung-2 tile is a body-form silhouette (the existing PhyloPic `public/silhouettes/forms/<value>.svg` assets, tinted via mask-image; **bespoke art drops in over the same filenames, no code change**, the 2 forms without an asset, `flat-dorsoventral` + `no-shell`, show a neutral placeholder) with a per-tile **"Examples" button** → `src/components/idflow/BodyFormExamples.tsx`, a focus-trapped portaled popup of real CC-attributed photos of catalogue species with that body form (reuses `SpeciesGallery`; teaching aid only, never commits a guess; the gate `suspendKeyboard`s while it's open so the two focus traps don't fight). The `SUB_SPLITS` table + helpers were lifted to **`src/lib/idflow/body-forms.ts`** (one source of truth; `bodyFormConfigFor`, `exampleSpeciesForForm`). `FeedCard` routes Rung1 → Rung2 (only for classes whose sub-split discriminates, i.e. not crab/flatfish/scooter) → strip, `seed`ing the chosen form into the strip's narrowing and suppressing its now-redundant inline sub-split. Validated: tsc, lint, lint:tokens, prod build, 205 tests (4 new in `body-forms.test.ts` prove every form maps to ≥1 photographed species so no Examples button is ever empty). NB the live interactive preview couldn't be driven (the feed's IntersectionObserver scroll container doesn't respond to the eval harness); static gates + the user's on-device check are the verification path.

- **Rung 3 species-tile guide popup (3 Jun 2026)**, tapping a species tile in the Rung-3 `CandidateGate` no longer commits the guess instantly. It now opens **`src/components/idflow/SpeciesGuidePopup.tsx`**, a portaled focus-trapped "flash card" that surfaces, in one place, the three things we author per species: (1) the diagnostic guide (`AnnotatedSpeciesPhoto` numbered circles on the curated photo, renders nothing if the species has no marks), (2) a `SpeciesGallery size="large"` photo gallery + lightbox, (3) the `fieldNote` prose from the trait catalogue. A **"This is my pick"** button commits via the existing `onPick` path; "Back"/"Keep looking" dismisses without committing. This is what makes the diagnostic-mark guide reachable in the live app (previously only the post-submit reveal + the wizard's FinalReveal rendered it, so most users never saw it). Focus management is inline (mirrors `useModalFocus`) but **guards Escape/Tab while the gallery's own lightbox (z-[100], `aria-modal="true"`) is open** so one keypress can't close both; `CandidateGate` passes `suspendKeyboard` to the gate so it goes `inert` underneath. Decided entry point = the live ID-flow tiles (not a separate dex page); MCQ tiles still commit instantly (fast path preserved). Validated: tsc, eslint, prod build, `/feed` route compiles + 200. Interactive tap-through is on-device (harness can't drive the feed's IntersectionObserver). Photo-quality curation to feed better gallery images is gated on Gemini quota (see the image-analysis tool section: free tier ~20 req/day).
- **Marks-on-bad-photo fix (3 Jun 2026, `scripts/reauthor-quality-flagged-marks.ts`)**, the Gemini sweep found 7 species whose CURATED, mark-bearing photo was a dead/poor/multi specimen (so the wizard drew rings on a dead fish). Each already had a good curated lead photo at `ordering=1` with 0 marks; `AnnotatedSpeciesPhoto` renders "the first photo WITH marks", so it showed the bad one. The script moves each species' marks onto the good lead photo with fresh coordinates (placed by viewing each photo, orientation-verified, then render-checked), keeps the label/description text, and deletes the old dead photo (all 7 are already in `photo-blocklist.json`, so deletion is durable). Species: Bib, Shanny, Poor cod, Veined squid, Painted top shell, Barrel jelly, Cuckoo wrasse. Verified via `/api/species-images` (each now returns the good lead photo with its marks first). Idempotent (skips a species whose good photo already has marks). DB changes are live on prod. (Two borderline species, Common Limpet + Moon Jelly, "usable" multi-specimen, left as acceptable.)
- **Diagnostic-ring polish + alignment fix + Gemini verification (3 Jun 2026)**, three things: (1) `AnnotatedSpeciesPhoto.tsx` rings are now thinner (`ringStroke` `S*0.006`→`S*0.004`) and the numbered badge sits just OUTSIDE the ring on the first in-frame diagonal (UR→UL→LR→LL) instead of on the ring edge, so a number never covers the feature and never clips off-frame near an edge. (2) **Latent alignment bug fixed**: `AnnotatedSpeciesPhoto` builds its SVG viewBox from the stored `width`/`height` and falls back to a 1000×1000 square (4/3 container) when null, skewing every ring on non-square photos. `scripts/backfill-image-dims.ts` (`npm run db:backfill-image-dims`) reads true pixel size from each JPEG/PNG header and backfilled **33 SpeciesImage rows** that had null dims (incl. portrait crab/whelk/limpet photos that were badly skewed). The admin annotator places coords as fractions of an `object-cover` container at the stored aspect, so once true dims are set the public component matches the authoring intent. (3) **Verification via Gemini 3.5 Flash**: rendered each annotated photo with the exact component geometry and had Gemini check, per mark, that the ring is centered on its labelled feature and the badge doesn't obscure it; iterated coords until clean. The 7 re-authored species verify 19/20 (the one residual, Barrel jelly's frilly arms, is `onFeature=True`, badge just clips a frame-filling feature). NB the **parallel-authored marks on the other ~14 null-dim species** (Edible Crab pie-crust, Horse Mackerel eye, Dog Whelk aperture-not-visible-in-dorsal-view, Hyas ring clutter, etc.) have their own pre-existing placement imprecision that the dim fix surfaced; they want the same Gemini verify+fix pass. The reusable verify recipe: render with component geometry, send to Gemini with a per-mark `{onFeature, badgeClear, note}` schema.
- **Reference galleries built out to 6-8 vetted photos/species (4 Jun 2026, `scripts/build-species-galleries.ts`)**, the photo strip a user sees when they tap a species at the Rung-3 decision point (`SpeciesGuidePopup` → `SpeciesGallery`) was previously whatever the iNat cron grabbed unfiltered (1-5 rows/species, some dead/mixed-school). The new builder fills each gallery to a TARGET of 8 Gemini-vetted teaching photos: the `curated` diagnostic-mark reference stays first (marks intact), then the best alive/in-frame/single-specimen CC photos from a pooled iNat-vote + Wikimedia top-up sweep, ordered by Gemini teachingScore. It deletes the non-curated mark-free junk that didn't make the cut and blocklists the dead/wrong/drawing rejects. **First full run: 57 species, +306 photos, 86 rows deleted, 392 new `photo-blocklist.json` entries (490 total), 385 gallery rows (~6.75 avg).** Verified end-to-end (API returns curated-first 8-photo payloads, all photo URLs 200, all CC-licensed with attribution intact). Photos live in the DB (not git). Genuine open-source ceilings left short (mostly-dead-specimen food fish, 20+ rejects each): Sprat (2), Atlantic mackerel (2), Barrel jelly (3); several more at 4 (saithe, conger, horse mackerel, poor cod, veined squid, dragonet, sand smelt). The builder is idempotent + re-runnable, so coverage improves as iNat gains live photos.
- **Catalogue-wide diagnostic-mark verification + fix (4 Jun 2026)**, ran the Gemini-3.5-Flash verify recipe across ALL 42 marked species (render each curated lead photo with the exact `AnnotatedSpeciesPhoto` geometry; per-mark `{onFeature, badgeClear, featureVisible, correctX, correctY}` schema; sort flags by how far Gemini wants to move each ring). Outcome on **98 marks**: auto-applied Gemini's corrected centre for **17 clear misplacements** (delta ≥0.13, with a backup + re-verify gate; 7 species went green), hand-fixed the egregious ones by viewing the photo (Pollack's lateral-line ring was floating in open water on the murky pilot photo; catshark "dorsal fins" ring was on sand), and **deleted 6 feature-not-visible marks** (octopus ×2 sucker rows on the hidden underside, dog-whelk aperture under a dorsal-up shell, catshark nostril flaps, and 2 male-only dragonet marks on a female photo). Restored Dog Whelk after mistakenly deleting its curated marks (re-authored "Pointed spire" + "Colour varies"). Final state: **only sub-0.15 noise-level flags remain** (Gemini's single-run spatial verdict is noisy, e.g. Bib/Poor cod flip OK↔BAD between runs, so chasing 100% green is a moving target; ground-truth is viewing the render). All DB changes live on prod. KEY LESSON: trust the categorical flags (featureVisible / drawing / dead) and large position deltas; treat small deltas as noise; always view the render before/after a hand-fix (orientation footgun).
- **Gallery quality re-check + photo-provenance 'i' popover (4 Jun 2026)**, second pass over every gallery photo with the builder now ranking on a 50/50 `teachingScore`+`diagnosticFeaturesVisible` blend (the user ask: images must "show off the key traits"); it re-assessed all + swapped in trait-richer photos -> **403 rows (~7/species)**, only Sprat + Atlantic mackerel still short (genuine dead-specimen ceilings). Added two nullable `SpeciesImage` columns `observedOn` + `placeGuess`, captured from iNat at fetch time and backfilled onto older/curated rows by `scripts/enrich-image-meta.ts` (322 rows enriched; 320/320 iNat obs had date+place). The `/api/species-images` payload now carries them, and `SpeciesGallery` renders a per-thumbnail **'i' button** -> portaled `InfoPopover` (reference + location + year + subject + source link + license chip); the lightbox shows a location·year line too. Verified end-to-end in the dev preview (popover renders the real provenance), `tsc` + `eslint` + `lint:tokens` + prod `build` all green. Fixed a latent crash found during verification: the 'i' handler must capture `getBoundingClientRect()` before `setInfo` (reading the synthetic event inside the updater throws on React's reducer replay). Photos + metadata live in the DB; schema + code committed.

## Guide-hero audit + auto-placement fix (4 Jun 2026)

- **Audit (`implementation/2026-06-04/species-image-audit.md`):** validated all 42 annotated guide-hero photos (curated photo + `DiagnosticMark` rings, rendered by `AnnotatedSpeciesPhoto.tsx`) with Gemini 3.5 Flash, scoring a composite of each hero rendered with the live ring geometry. Found only 8/42 well-aligned, 15 species with no hero at all, and 3 on unusable (dead/captive) photos. Root cause: the ring coordinates seeded by `seed-fish-marks.ts` / `seed-invert-marks.ts` were hand-estimated drafts, never tuned.
- **Tooling:** extracted the overlay/compositing/validation into `scripts/lib/mark-overlay.ts`; built `scripts/place-diagnostic-marks.ts`, Gemini localises each feature via its native `box_2d` detection format (converted to a centred ring), then a verify-and-correct loop re-prompts any ring graded off-target. Modes: `relocate` (re-place existing marks; skips already-aligned) and `author` (create from `scripts/data/p2-mark-drafts.ts`). Dry-run default; `--apply` writes; marks tagged `createdBy=gemini-place@pebl-cic.co.uk` (drafts). `scripts/render-hero.ts` renders a hero composite to PNG for human ground-truthing.
- **Results (`implementation/2026-06-04/species-image-fix-report.md`):** guide-heroes 42 -> **57/57** (gap closed); heroes graded keep 8 -> **16**; photo-replacement needed 3 -> **0** (Dragonet + Edible Crab swapped to IDEAL photos, old ones blocklisted); **32 species improved**, 2 regressions reverted to baseline. All marks remain drafts pending expert sign-off. 24 species still have >=1 off ring or redundant marks (many-mark fish, multi-specimen or murky photos, duplicate labels) and are listed for a manual `/admin/species/[name]` pass in the fix report.
- **Continuation (same day):** improved the auto-placer (`scripts/place-diagnostic-marks.ts`), Gemini now classifies each feature point vs region and point features (eye/barbel/spot) are capped to a small ring so they stop reading as oversized; the verify loop corrects every off/near ring over 4 rounds with a final fresh re-localise; `loadImage` retries CDN 429s and one species erroring no longer aborts a sweep. Added `scripts/data/mark-redraft.ts` + an author `--redraft` path that deletes a species' draft marks and recreates a clean set: **trimmed 7 over-marked species** (sea bass, butterfish, rock goby, great spider crab, velvet swimming crab, horse mackerel, dog whelk) to 3 distinct marks each, and **re-anchored 2 photo-limited species** (Flat Top Shell, Dragonet) onto features their photo actually shows. Re-audit: **keep 16 -> 26, aligned 17 -> 28, over-marked species -> 0, total off-marks 47 -> 20 (0.35/hero), stragglers 24 -> 15**. The 15 residual are mostly one borderline ring on a good hero or genuinely-hard photos (Pollack head, Poor cod, Flounder, the spider/velvet crabs); listed for a manual admin pass. `tsc`/`test`/`lint` green.
- **Upside-down photo fix (Ballan wrasse):** the curated Ballan hero (iNat 231750633) was uploaded upside-down with no EXIF flag, so it rendered belly-up in the wizard. Swapped to an upright green-morph shot (iNat 266328776, score 88 IDEAL), demoted + blocklisted the old one, and re-placed the marks. Added `scripts/check-photo-orientation.ts` (Gemini-based) to sweep all heroes for inverted/rotated photos. **Caveat: that checker is noisy**. It false-positived the 3 jellyfish (no fixed "up") + the held-vertical plaice and false-negatived this Ballan, so its flags are human-review candidates only. Visually triaged all 7 of its flags; none were genuine problems. The Ballan fix is DB-backed and already live in prod (verified via the species-images API).
- **Upside-down photo fix (Ballan wrasse):** the curated Ballan hero (iNat 231750633) was uploaded upside-down with no EXIF flag, so it rendered belly-up in the wizard. Swapped to an upright green-morph shot (iNat 266328776, score 88 IDEAL), demoted + blocklisted the old one, and re-placed the marks. Added `scripts/check-photo-orientation.ts` (Gemini-based) to sweep all heroes for inverted/rotated photos. **Caveat: that checker is noisy**, it false-positived the 3 jellyfish (no fixed "up") + the held-vertical plaice and false-negatived this Ballan, so its flags are human-review candidates only. Visually triaged all 7 of its flags; none were genuine problems. The Ballan fix is DB-backed and already live in prod (verified via the species-images API).

## Engagement: play before the signup wall + UX fixes (12 Jun 2026, commit `5180822`)

The acquisition funnel's worst leak, fixed. A signed-out visitor invited to "start
spotting" used to be bounced to a sign-up form the instant they committed their
first ID, before ever seeing the reveal. Now they get the real reveal locally,
then a soft "save your finds" ask.

- New public, read-only `POST /api/answers/preview` grades a guess (same
  alias-aware matcher) and returns the full reveal payload (verdict, points,
  reference, community split) WITHOUT writing a row, so the leaderboard /
  anti-spam path is untouched. `useCreatureQuiz` no longer redirects guests; it
  renders the reveal and queues each guess in localStorage, carried in and
  persisted on sign-up.
- Surfaced the Google/Apple sign-in buttons (wired in `lib/auth.ts` but never
  rendered) on the sign-in page; they appear when the provider env vars are set.
- Fixed the landing "at a glance" stats that served `0/0/0` to SSR / no-JS /
  crawlers (`StatsBand` now SSRs the real values; the count-up is enhancement).
- Feed: moved the depth/location/date HUD to the bottom-left (shown only after
  the first identify tap) and the minimized magnifier bubble to the bottom-right
  corner so they no longer collide; clearer "Tap to name species" prompt.

## Production hardening: observability, env validation, security, CI (12 Jun 2026, commit `c4da1c9`)

- Sentry error monitoring (`instrumentation.ts` + `sentry.{client,edge,server}.config.ts`),
  inert until `SENTRY_DSN` is set so it ships safely unconfigured. Set the DSN in
  Vercel to turn on error capture.
- Fail-fast env validation (`src/lib/env.ts`), validated once at server boot.
- Web-vitals sink: `POST /api/vitals` to a new `Vital` table (10% sampling). The
  table was added to prod via `prisma db push`, then `npm run db:enable-rls`
  re-run (17/17 public tables protected).
- Health route `/api/health`, default OG share image, structured logging, CSRF +
  rate-limit hardening, and a CI workflow.

## Vision-based UX review of the whole app (14 Jun 2026, commit `c94f1ef`)

A comprehensive agent-team visual UX review: a 40-screenshot Playwright capture of
the live app, 7 specialist vision agents, a synthesis pass, and an adversarial
completeness critic. Result: 38 prioritised findings across 6 themes, with a
sequenced 7-wave implementation plan. All artifacts in
`implementation/2026-06-14/ux-vision-review/` (start at `README.md`, then
`02-implementation-plan.md`).

Headline: the bones are strong (credible product; the guest reveal sequence is the
screen to protect), but it leaks at activation to retention: no real-science
contribution narrative anywhere, demotivating empty first-run states (the pokedex
57-tile "Locked" wall, "0% accuracy"), a reward that never accumulates progress,
colour-alone meaning (acute given the colour-blind owner), and auth friction.

## UX plan Wave 0: quick wins + tokens (14 Jun 2026, commit `10adaa0`)

- Landing leads with one dominant "Start spotting" CTA; the deflating "spotters"
  stat becomes "identifications" (answer count). Removed the duplicate identify
  prompt. Rung-gate questions render sentence-case and no longer truncate. The
  minimized resume control is a labelled "Resume" pill (was an unlabelled
  magnifier). The verify-email banner is reframed as an optional perk with a calm
  `notice` token. Legal copy points at the canonical fishspotter.app. Brand
  em-dash sweep of user-facing copy.
- Deferred with notes: T-05 (hero demo) is a content task (curate a clip with a
  visible subject); T-21 verified NOT a real bug.

## UX plan Waves 1+2: reward moment + first-run retention states (14 Jun 2026, commits `6738572`, `82748a0`)

Wave 1 (make the win land and mean something):
- The reward now visibly accumulates: a correct ID surfaces "{species} added to
  your collection, N of 57" + the day-streak tick on the reveal (new `unlock`
  field on `POST /api/answers`, threaded through the quiz hook).
- A coarse "PEBL ID" (e.g. "Fish") is framed as an invitation ("Closest confirmed
  ID", "your guess is logged and counts toward the community ID"). Honest low-n
  community framing (no misleading 50/50), and the user's own guess is always
  shown. Bigger verdict pill.
- The real-science contribution narrative threads through the landing sub-hero,
  onboarding, profile, and a new leaderboard collective banner.

Wave 2 (first-run retention states):
- The pokedex/profile reframes from deficit to momentum: accuracy withheld below
  5 scored answers (no "0%"), the collection header reads "N to discover",
  collected species lead the grid, and the 57-tile "Locked" word-wall is gone.
  The leaderboard leads with the collective contribution. Friendlier collection
  group names. Species pages end with a "Spot it in the feed" loop CTA.
- Deferred (P2 polish, tracked in the plan): collection show-all expander +
  tappable group filters, onboarding per-step visuals, T-32 teaching-link
  prominence. **Waves 3 to 6 remain** (browse, auth, design-system + secondary
  reveal, accessibility sweep).

Every commit above verified: `tsc`, 334 tests, `next lint`, `lint:tokens` green;
the live site re-verified by curl + Playwright after each deploy. Two disposable
prod test accounts (created for signed-in captures) were deleted afterward.


## Fish sub-silhouette redraw (18 Jun 2026)

- **Reviewed + redrew the 7 fish Rung-2 "What kind of fish was it?" tile
  silhouettes** so each reads as its family group and stays mutually
  distinguishable at the flat-mask icon size (~40-64px). One agent reviewed each
  icon against the Gemini-vision baseline (`implementation/2026-06-17/silhouette-scores.json`),
  the field-guide rationale, and the `MaskSilhouette` render constraint; the per-icon
  plans + draft SVGs live in `implementation/2026-06-18/fish-silhouettes/` (README has
  the cross-cutting findings). Applied 6 redraws (shark left as-is, it already scored
  90/"strong"):
  - **cod-like**: three dorsal sails now rise ~7-9 units with deep V-notches of true
    negative space, so the cod give-away ("three separate fins on the back") survives
    downsampling instead of slurring into a "bumpy back" (was readsAs "Fish with fins").
  - **wrasse**: the single long dorsal is lifted off the back (negative-space gap) so it
    reads as ONE continuous fin vs cod's three humps; sharper thick-lipped pointed snout;
    bold rounded (unforked) paddle tail. Targets the cod-confusion that capped it at 73.
  - **silver-shoaler**: switched from the 2-fish shoal (readsAs "Two fish") to a single
    slim fish with a deep symmetric fork, matching the other single-subject fish tiles and
    the "Silver swimmers" relabel.
  - **bottom-sitter** vs **bottom-other**: the 18-Jun split left these two near-identical
  - **cod-like**, three dorsal sails now rise ~7-9 units with deep V-notches of true
    negative space, so the cod give-away ("three separate fins on the back") survives
    downsampling instead of slurring into a "bumpy back" (was readsAs "Fish with fins").
  - **wrasse**, the single long dorsal is lifted off the back (negative-space gap) so it
    reads as ONE continuous fin vs cod's three humps; sharper thick-lipped pointed snout;
    bold rounded (unforked) paddle tail. Targets the cod-confusion that capped it at 73.
  - **silver-shoaler**, switched from the 2-fish shoal (readsAs "Two fish") to a single
    slim fish with a deep symmetric fork, matching the other single-subject fish tiles and
    the "Silver swimmers" relabel.
  - **bottom-sitter** vs **bottom-other**, the 18-Jun split left these two near-identical
    seabed silhouettes; pulled them to opposite poles, bottom-sitter = small/plump/smooth
    two-goby cluster, bottom-other = big/armoured/spiky gurnard with a spread wing pectoral
    + walking finger-rays, so the icon (the sole disambiguator, since labels carry no shape
    hint) actually separates them.
  - **long-skinny**: replaced the potrace "boomerang" (the lone non-hand-authored icon)
  - **long-skinny**, replaced the potrace "boomerang" (the lone non-hand-authored icon)
    with a clean hand-drawn slender eel: gentle S, a negative-space eye, a small symmetric
    tail fin; no longer reads as a boomerang/snake.
  - Attribution: `long-skinny` was a reused PhyloPic potrace and is now a PEBL-original CC0
    hand drawing, updated `bodyform-silhouette-credits.json` accordingly; also corrected two
    stale taxon labels (wrasse was *Abramis brama*, a freshwater bream → Labridae;
    silver-shoaler *Scomber* → Clupeidae/silvery shoalers).
  - Verified: `tsc` clean, **336 tests pass**, `lint` + `lint:tokens` clean, and every tile
    rasterised + eyeballed at a 40px "small render" simulation (the size users actually see).
    Remaining validation: the Gemini re-score (`npm run score:silhouettes`) needs `GEMINI_API_KEY`
    in `.env.local` (not present in CI/remote), run it after merge and diff the baseline; targets
    are cod/wrasse >80 and no `bottom-sitter`↔`bottom-other` `confusableWith` flag.


## End-to-end audit fixes, 8 of 11 findings (17 Jul 2026)

Working from an 11-finding audit report (compiled 16 Jul 2026, published as a
Claude artifact). Branch `fix/audit-findings-jul2026`, 9 commits on top of
`main` at `89112b6`. **Not yet merged** and this branch was never committed
against the main working checkout, so a fresh session needs to know where it
actually lives: see the handoff doc, `implementation/2026-07-17/audit-fixes-handoff.md`,
for the exact path and everything a verification pass should check.

- **Critical: guest to admin privilege escalation, fixed.** `isAdminUser()`
  (was `isAdminEmail()`) now requires a verified email in addition to the
  `@pebl-cic.co.uk` domain match. Previously any signed-in guest could
  `POST /api/guest/claim` with an unclaimed `@pebl-cic.co.uk` address and
  become a full admin instantly, since guest claim writes `User.email`
  without proof of ownership and `emailVerified` stays null. Same gap fixed
  on the private per-user answers view (`/u/[id]`). `src/lib/admin.test.ts`
  added (8 tests); this was the first test to import `admin.ts`, which
  surfaced a separate gap (`npm test` needs `NEXTAUTH_SECRET` from
  `.env.local`, not loaded by a bare `vitest run`), fixed in
  `vitest.config.ts` via Vite's `loadEnv`.
- **`DriftingSilhouettes` hydration mismatch, fixed.** `Math.cos`/`Math.sin`
  are not spec-guaranteed bit-identical across engines, so a returning
  visitor's server and client could disagree on the last float bit of a
  computed offset, tripping a hydration warning on every page load. Rounding
  every computed value to a fixed, coarse precision before stringifying
  fixes it. Cleared 8 of the Playwright suite's 9 failures (25/34 to 34/34
  passing); the 9th was an unrelated cold-compile flake, confirmed by
  rerunning clean.
- **Copy and accessibility nits, fixed.** The species flash card's "Usually
  seen at: Not recorded" placeholder (depth data is a live OBIS cache, not
  always populated) now omits the row instead, matching the pattern
  `SpeciesComparison` already used. Account deletion redirects to
  `/?deleted=1` but nothing rendered that confirmation; added
  `DeletedAccountToast.tsx`. The homepage "How it works" section had three
  `<h3>` step cards with no `<h2>` before them (skips a level after the hero
  `<h1>`), the Lighthouse moderate heading order finding; added a visible
  heading for the section.
- **2020 dated Algapelago archive clip, investigated, not changed.** The
  audit flagged one Bideford Bay clip dated January 2020 as worth a sense
  check against PEBL's Algapelago work (documented elsewhere as starting
  2025). There are actually **9 such clips**, not one, spanning 22 Jan to 10
  Feb 2020, all sharing the same site name and exact lat/lon, with time
  stamps consistent with a real time lapse deployment (09:00:40 /
  12:00:40 capture times). This reads like genuine early footage under the
  Algapelago name predating the eDNA programme's 2025 start, not a typo, but
  Claude does not have the ground truth to say for certain. Needs Christian's
  call; no data was touched.
- **Full source listed CSP, fixed.** Replaces the 4 directive, zero risk
  only policy from the 15 Jul hardening pass with a complete
  `script-src`/`style-src`/`img-src`/`media-src`/`font-src`/`connect-src`
  policy. Every host was confirmed empirically (a live DB query for every
  `SpeciesImage`/`Snippet` URL actually in use, plus reading the Leaflet
  `tileLayer()` call directly), tested first as `Content-Security-Policy-Report-Only`
  across every major page with zero violations, then flipped to enforcing
  and reverified against a real `next build && next start` production
  server.
- **Rate limiter shared store, implemented (opt-in).** Added a pluggable
  Redis backend via `@upstash/redis`, auto-selected when
  `UPSTASH_REDIS_REST_URL`/`UPSTASH_REDIS_REST_TOKEN` are set, falling back
  to the existing in-memory behaviour with zero change otherwise (no Upstash
  account exists yet; provisioning one is an infra step for whoever owns
  deployment). Fails open on any Redis error. All 6 `checkXRateLimit()`
  exports are now `async`; all 13 call sites across 9 files updated. Also
  consolidated 4 duplicated client-IP extraction call sites onto the
  existing `client-ip.ts` helper, which had zero test coverage before this
  despite backing every IP-keyed rate limit in the app (11 tests added).
  Verified live: guest sign-in exercised end to end through the refactored
  `authorize()` (real session created, then the test row deleted).
- **`npm audit` cleanup + Next.js major upgrade scoped, not attempted.** Ran
  `npm audit fix` (non-breaking) plus an isolated `@react-email/components`
  major bump (confirmed `prismjs`'s vulnerable dependency chain was dead
  code via grep before touching it; spot-checked by actually rendering
  `PasswordResetEmail` through the new version and asserting on the real
  HTML output). Production `npm audit`: 36 to 26 vulnerabilities. The
  remaining findings all trace back to the Next.js 14 to 16 and NextAuth 4
  to 5 upgrades, both correctly out of scope for an audit-fixes pass per
  the report's own call (no reachable RCE/auth bypass, several
  Vercel-mitigated). Scoped in
  `implementation/2026-07-17/next-major-upgrade-scope.md`: what actually
  breaks in this codebase specifically, a recommended sequence, and an
  effort estimate.
- **Back/forward cache, fixed.** Root cause: the root layout called
  `readConsent()` (`next/headers` `cookies()`) unconditionally to compute
  the cookie banner's initial state. Calling `cookies()` anywhere in that
  shared tree forces every page in the app into fully dynamic,
  `Cache-Control: no-store` rendering, which disqualifies every page from
  the browser's back/forward cache, exactly the audit's "fails on every
  page" finding. Moving the check to the client restored static/ISR caching
  for `/`, `/privacy`, `/terms`, `/accessibility`, `/auth/signin`,
  `/auth/forgot`, and `/species`; `/feed`, `/feed/browse`, `/leaderboard`,
  `/account`, and `/admin/*` correctly stay dynamic (real per-user
  personalisation, not a bug). While verifying this, found and fixed a
  genuine hydration mismatch it exposed: reading `document.cookie` in a
  `useState` lazy initializer made the server (no cookie access) and a
  returning client (cookie exists) disagree on the first render, and React
  left an orphaned, unmanaged DOM node behind rather than reconciling it,
  so the cookie banner's buttons silently stopped responding to clicks.
  Fixed via the standard defer-to-a-post-mount-effect pattern; the same
  latent pattern existed in `VerificationBanner.tsx` and got the identical
  fix. Also caught and fixed a regression from this session's own copy-nit
  work: `DeletedAccountToast` had been reading `searchParams` server-side,
  which silently broke the homepage's own ISR.

Deliberately not pursued this pass (Christian's call, not essential to the
launch-readiness goal): **homepage image optimisation** and **`/feed`
main-thread blocking (TBT)**. On TBT specifically: the reported 3.3 to 4.0s
did not reproduce locally in the same way, and a plausible, well-reasoned
fix (video `poster` was loading eagerly for all ~73 off-screen feed cards,
since `<video poster>` has no equivalent of `<img loading="lazy">`) produced
a confusing, inconclusive before/after Lighthouse comparison, likely because
another concurrent session's dev server was competing for CPU on the same
machine during measurement. The attempted fix was reverted, not shipped;
`FeedCard.tsx` is unchanged from `main`.

**Operational note:** partway through this session, the shared main working
directory (`C:\Users\Christian Abulhawa\FishSpotter`) was switched to a
different branch (`feat/difficulty-ladder`) by another concurrent Claude Code
session, without this session's knowledge. One commit briefly landed there
by mistake; it was recovered via `git cherry-pick` into an isolated worktree
at `C:\Users\Christian Abulhawa\FishSpotter-recovery-tmp` (checked out to
`fix/audit-findings-jul2026`), which is where the rest of this work happened
and where the branch currently lives. `feat/difficulty-ladder` was left
untouched since it is not this session's branch to rewrite, but it still has
that one stray commit sitting on top of its own work and will want cleanup
(for example `git branch -f feat/difficulty-ladder <their-last-real-commit>`)
by whoever owns that branch.

Every commit above verified: `tsc` clean, vitest green (394 to 400 tests
depending on the commit), `next lint` clean, and a real `next build && next
start` production server reverified after the CSP, back/forward cache, and
dependency changes specifically (not just `next dev`). Playwright 34/34.
Not yet merged to `main`, and Lighthouse has not been rerun as a full,
low-noise, final pass, both intentionally handed to the next session; see
the handoff doc for the exact checklist.


## Spot It close/reopen loop fix (17 Jul 2026)

- **Fixed:** pressing Close (X) on any "Spot It" gate (the shape picker, the
  body-shape picker, or the species photo grid) left the floating
  Identify/Where-is-this?/Skip action panel visible underneath, `panelCollapsed`
  was never reset on close, so dismissing the gate surfaced a second, unlabelled
  box instead of returning to a clean clip, and there was no obvious way back
  in. `src/components/FeedCard.tsx`'s three gate `onClose` handlers now also
  call `togglePanel(true)`, the same call the panel's own Hide button already
  makes, so Close always lands on a bare clip with the tap-to-identify catcher
  as the one consistent way back in: open → close → tap → open now loops
  indefinitely instead of stranding the user.
- Verified: `tsc` clean, full test suite green, `lint` clean, and the actual
  loop driven end-to-end twice in a live preview browser (opened the shape
  gate, closed it, confirmed zero visible floating panel with the tap catcher
  restored, tapped, confirmed the gate reopened).

## Difficulty ladder for the feed (17 Jul 2026, SHIPPED LIVE via PR #105, main `31ddf8b`)

New spotters get clear, easy clips first; harder/more cryptic ones mix in as they gain
experience. Built in two phases (validate the signal, then commit to a schema change) per
experience. Built in two phases, validate the signal, then commit to a schema change, per
Christian's steer.

- **Phase 0 (throwaway validation):** checked whether apparent organism size (median bbox area
  from the existing `bboxJson` track) actually separates clips the way a human would expect
  before building anything durable on it. 73/77 active clips have a usable bbox track, 262x
  spread in area, and the ranking passed a gut check (small crabs/gastropods sink to "hard,"
  larger/closer subjects rise to "easy"). Confusability data (`confusion-matrix.ts`) was also
  considered but is too sparse to trust yet, only 24 wrong answers recorded, half against coarse
  placeholder references ("Fish"/"Crab"), so it's deferred to a later empirical pass once there's
  real per-clip answer volume.
- **Schema:** `Snippet.difficultyScore Float @default(0.5)` (1 = easiest, 0 = hardest,
  corpus-relative percentile). Live on prod DB; 73 clips seeded via `scripts/seed-difficulty.ts`
  (`npm run db:seed-difficulty`, idempotent, safe to re-run after `db:sync` adds clips).
- **Ordering** (`src/lib/difficulty.ts` + `src/lib/feed-ordering.ts`): `orderFeed` gained an
  optional `readiness` param (0 = brand new, ramps to 1 over 15 answered clips) that soft-weights
  the unanswered tier toward easy/medium/hard bands, never a hard filter, so the feed never
  dead-ends into all-hard or all-easy. Omitting `readiness`, or an item missing
  `difficultyScore`, reproduces the exact prior shuffle, so every existing caller/test is
  unaffected. Anonymous visitors and signed-in users with no answer history both start at
  readiness 0.
- **Deliberately deferred, not oversights:** Phase 2 (migrating the score from intrinsic/bbox-size
  to empirical/answer-accuracy-derived, once there's traffic to trust) and a user-facing
  difficulty badge, an invisible pacing curve is arguably the better product call than a visible
  "Level 3!" indicator, but that's Christian's to weigh in on.
- **Bonus fix, same pass:** `main`'s own CI had been failing on every push since PR #103 landed
  (`admin.test.ts`'s import chain hits `src/lib/auth.ts`'s `NEXTAUTH_SECRET` fail-fast guard, and
  CI never had a dummy value for it). Fixed with a one-line addition to `.github/workflows/
  ci.yml`'s existing dummy-env-var block, pre-existing gap, unrelated to this feature.
- **How it shipped, worth knowing given the operational note above:** the original build (commit
  `c1ecce4`) landed on a branch based off the now-merged `fix/audit-findings-jul2026`, and picked
  up one unrelated commit when this shared checkout's branch changed under it mid-session. Since
  the two commits touched disjoint files, the difficulty-ladder diff was cherry-picked cleanly
  into an isolated worktree, pushed as `feat/difficulty-ladder-v2`, and merged via PR #105, no
  content lost.
- **Verified:** `tsc --noEmit` clean, full suite green (400+ tests, 28 directly on this), `lint` +
  `lint:tokens` clean, and separately live-verified against prod: `/feed` renders 200 with real
  content, the `difficultyScore` raw-SQL query executes without error, no console/server errors.

## Seaweed farm mission integration (16-17 Jul 2026, SHIPPED LIVE)

Connects the fish clips to the real UK seaweed farms PEBL monitors under the NLCAF/WWF
"Unlocking the Power of Seaweed" programme, so spotting a fish also surfaces why that farm
exists: mostly biostimulants, a natural fertiliser alternative, for climate-resilient
agriculture. Built across several passes, each shipped and verified independently rather than
held back for one big merge.

- **Research, grounded not guessed:** transcribed all 4 available March 2026 PEBL farmer
  interviews (Adrian/Atlantic Mariculture, Alex & Martin/Kelp Crofters, Beth/Câr-y-Môr,
  Luke/Algapelago; Kaly and Norfolk Seaweed have no interview footage) and researched all 6
  farms' own websites for mission/story copy. Cross-checked the DB rather than assuming: of the
  91 live clips, only Algapelago/Atlantic Mariculture/Kelp Crofters map to a farm by exact
  `Snippet.deployment`; three other deployments (Dale Bay/Project Seagrass, Veerse
  Meer/Netherlands oyster project, East Pickard Bay/BRUV trial) are unrelated PEBL projects
  reusing this app and were deliberately excluded from any farm framing. Blakeney Overfalls =
  Norfolk Seaweed, confirmed by Christian.
- **Content model:** `src/lib/farms/traits.ts` + `catalogue.ts` (zod-validated, mirrors the
  species-catalogue pattern) + `src/data/seaweed-farms.json`, all 6 farms. `catalogue.test.ts` is
  the CI gate (schema strictness, no duplicate deployment claims, every referenced media file
  exists in `public/`).
- **Pages + discovery:** `/farms` hub + `/farms/[slug]` profiles (mission, biostimulant story,
  attributed interview quotes, founding story, live clip/species counts). Three low-friction
  discovery routes, not a hard gate: a `SideMenu` nav entry, a landing-page thumbnail strip, and
  a visual "Filmed at [farm]" card on the feed reveal (only on clips actually from a mapped farm).
- **Real photography:** scraped each farm's own website (permission confirmed by Christian) for
  operational imagery, 36 photos total, optimised to local WebP via
  `scripts/farm-media/build.mjs` (`sharp`), never hotlinked.
- **Video, added then removed:** three farms briefly had an embedded YouTube/Vimeo film; per
  Christian's steer ("we dont need video... just have the pictures"), all farm video was removed
  and the now-fully-unreachable `FarmVideo` component + its schema field were deleted outright
  rather than left as dead code.
- **Shipped in 5 pushes, each independently verified** (`tsc`, `lint`, `lint:tokens`, full test
  suite, and, for the first two, a full production build) before going out: `5b23c61` (the
  core feature; took 3 merge attempts, since PR #103 and #104 both landed on `main` mid-verification,
  each one handled via a disposable test worktree, never touching another session's checkout and
  never force-pushing), `3782668` (fixed a pre-existing, unrelated local-build error:
  `/opengraph-image` hit a Windows-only bug in Next's bundled `@vercel/og`,
  [vercel/next.js#77164](https://github.com/vercel/next.js/issues/77164); replaced the dynamic
  route with a pre-rendered static PNG via `scripts/build-opengraph-image.mjs`, sidestepping the
  bug entirely since the card's content never varied per-request anyway), `ee21e4f` and `57d40d4`
  (video removal, above).
- **Operational note:** this thread of work hit the shared-repo concurrent-session hazard
  repeatedly (three separate pushes were rejected mid-session by other sessions landing first).
  Every recovery followed the same pattern: disposable worktree, re-fetch, re-verify the actual
  merge target, push immediately.
- **Leaderboard accessibility fix, 20 Jul 2026**: `MIN_ANSWERS_FOR_RANKING` dropped from 10 to 1
- **Leaderboard accessibility fix, 20 Jul 2026**, `MIN_ANSWERS_FOR_RANKING` dropped from 10 to 1
  (`src/lib/leaderboard.ts`): every spotter with at least one submitted answer now qualifies for
  the ranking, including a brand-new guest's very first guess. An audit against the live DB found
  the old 10-answer bar wasn't filtering noise, it was hiding real performance: two spotters (9 and
  8 answers, 210 and 176 Pebbles) outscored a third spotter who WAS visible on the board (15
  answers, 165 Pebbles), and 3 of the 5 people who had ever played were invisible. Also fixed a
  latent inconsistency where `/api/leaderboard` (the public JSON endpoint) hand-rolled its own
  `.sort()` with no minimum-answers floor and no accuracy tiebreak, silently disagreeing with
  whatever renders the ranking on both who qualifies and tie order; it now calls the shared
  `rankSpotters()` helper and includes `rank` in its response, so it's the single source of truth.
  The `leaderboardOptIn` ICO Children's Code gate for declared 13-17 minors is unrelated and
  untouched. `tsc`, full test suite (418 tests), and `lint` all clean; verified live in a dev
  preview against the real DB (5 spotters, all correctly ranked, JSON and the then-current
  `/leaderboard` page matched exactly). **Note:** `/leaderboard` itself was concurrently rewritten
  by separate in-flight work (now a redirect into a new `/pebbles` hub, ranking as a tab via
  `src/components/leaderboard/LeaderboardPanel.tsx`) while this fix was landing, so the page-level
  "N more to qualify" banner cleanup from this pass didn't ship. `MIN_ANSWERS_FOR_RANKING` is a
  shared constant, so the new panel inherits the accessibility fix automatically, but it still
  carries the old "Minimum {N} identifications" copy verbatim, harmless at N=1, worth a pass
  whenever that panel is finished.
- **Pebbles anti-gaming Plan 1 Phase 1, 20 Jul 2026** (commit `6bd41b4`, design record
  `docs/pebbles-anti-gaming-and-prizes-plan.md`), closes the Sybil hole in the crowd-authority
  consensus model: a ring of 3+ colluding accounts could previously self-consensus on a rare
  species and farm the rarity multiplier, since "truth" was an unweighted crowd-of-3
  (`CONSENSUS_THRESHOLD_USERS`). Adds a hidden `trustScore` per user (`User.isTrustSeed` /
  `trustScore` / `trustUpdatedAt`), propagated from a handful of manually-seeded real accounts
  (`christian@pebl-cic.co.uk`, `anjali@pebl-cic.co.uk`, `daniabulhawa@gmail.com`) via personalized
  PageRank over co-occurrence in **winning** consensus camps (`src/lib/trust.ts`, new). Teleport is
  seed-only (not classic PageRank's uniform-everyone teleport), which gives a provable, exact
  property: an isolated ring with zero graph path to any seed earns exactly `0` trust, no matter how
  densely it agrees with itself. Runs daily in the existing `consensus-rescore` cron, right after
  `rescoreConsensus` (sequencing is load-bearing, every reached camp needs a fresh `ConsensusEvent`
  row for decay weighting). `isPrizeEligible` gates on verified email + trust bar + account age +
  non-bursty activity spread; nothing consumes it yet beyond the new read-only `/admin/trust` page
  (trust is never shown to spotters, never removes Pebbles or status, gates upside only). A
  dedicated adversarial review pass caught three real bugs before implementation, all fixed: the
  seed-trust pin has to be the unconditional last step (not fed into the cross-run smoothing blend,
  or re-flagging an existing user as a seed produces a blended ~40 instead of 100); the decay
  formula needed true half-life math (`0.5 ** (age/halfLife)`, not `exp(-age/halfLife)`, which
  reaches 0.5 at the wrong point); and zero seeds must short-circuit rather than divide by a zero
  median (would otherwise write `NaN` into every user's `trustScore` if the code deployed before the
  seed script ran). `src/lib/consensus.ts` gained one new pure export, `pickLeaderGroup` (mechanical
  extraction of the existing inline leader-selection logic, zero behavior change, `rescoreConsensus`
  now calls it too) so the trust graph and the Pebble payout can never disagree about who won a
  clip. Verified two ways: `tsc`/full test suite (456 tests, 39 new)/`lint`/`lint:tokens` all clean,
  **and** a direct run against real production data (bypassing the cron's `CRON_SECRET`, which isn't
  in local `.env.local`) confirmed all 3 seeds pinned at exactly `100.00`, one active guest account
  picked up a genuine non-degenerate `47.57`, everyone else `0.00`, zero `NaN` anywhere. Shipped
  alongside a large concurrent "Pebbles shop" session building `/pebbles`, wallet, and purchases,
  coordinated rather than clashed: confirmed via `git diff` that shared-file edits
  alongside a large concurrent "Pebbles shop" session building `/pebbles`, wallet, and purchases, coordinated rather than clashed: confirmed via `git diff` that shared-file edits
  (`prisma/schema.prisma`'s new `PebblePurchase` model, `consensus.ts`) landed side by side cleanly,
  and staged only this feature's 10 files by explicit path for the commit (never `git add -A`).
  **Not built yet** (later phases per the plan doc): trust-weighting the actual consensus payout,
  the rarity-multiplier cap, coarse taxonomy, collusion-cluster detection, and none of the five
  prizes. **Known gaps:** `PRIZE_TRUST_BAR=40` and the decay/damping/smoothing constants are
  reasonable defaults, not yet calibrated against real accumulated data; Anjali's seed account still
  isn't `emailVerified` (fine as a trust anchor, blocks her personally claiming a prize later); a
  documented, deliberately-accepted burst-loophole in the activity-spread check (see
  `isPrizeEligible`'s docstring).
- **Pebbles shop, 20 Jul 2026** (commit `7b820a2`, LIVE on fish-spotter.vercel.app). A
  Duolingo-style shop layered on the Pebbles economy. Tapping the header pebble bag now opens a
  new `/pebbles` hub with **Shop | Leaderboard** tabs; the old `/leaderboard` route redirects into
  it and its body was extracted to `src/components/leaderboard/LeaderboardPanel.tsx`. The currency
  is split in two so spending never costs a spotter their rank: lifetime **earned**
  (`sum(Answer.points)`) still ranks the leaderboard and never decreases, while a spendable
  **wallet** (`earned - shop spend`) drives the bag and shop (`/api/me/pebbles` now returns
  `{earned, spent, wallet}`). Items live in a code catalogue (`src/lib/shop/catalogue.ts`) backed
  by a new `PebblePurchase` ledger table, not a DB item table. Three items shipped: **Gold
  nameplate** (150) and **Coral accent** (300), one-time cosmetics that render on the public
  `/u/[id]` profile; and **Tide Freeze** (80, hold up to 2), a consumable that protects the
  day-streak. The freeze is correct and one-time: a freeze-aware streak
  (`computeStreakWithFreezes` in `src/lib/streak.ts` + `src/lib/streak-service.ts`) bridges a
  missed day by spending a held freeze and stamps `PebblePurchase.consumedForDate` with the
  protected date, so the bridge stays permanent on recompute and cannot be double-spent;
  `/api/answers` is the single writer, other streak reads (`/api/streak`, profile, hub banner) are
  read-only. Purchases go through `POST /api/shop/purchase` (auth + same-origin + zod +
  `checkShopRateLimit` + server-side affordability/ownership/hold-cap). Also removed the rotating
  SwimLoader captions ("Chasing the shoal", etc.) at Christian's request. Prod DB migrated
  (`PebblePurchase` + `consumedForDate`) with RLS enabled (19/19). Verified: `tsc`, 463 tests
  (new shop/wallet/streak suites), `lint`, `lint:tokens`, production build; real purchase and
  freeze-consumption integration runs against the DB; shop/leaderboard/profile checked at desktop
  1280 and mobile 375 (no horizontal overflow, touch targets >=44px); and confirmed live on prod
  after deploy. Built alongside the concurrent trust session above; staged by explicit path (never
  `git add -A`). **Not built yet:** more shop inventory; a live end-to-end purchase click on the
  deployed build (logic is DB-integration-tested, but no funded account was signed into via the UI).
- **Traffic-source observability, 20 Jul 2026**: prompted by the first Reddit share of
- **Traffic-source observability, 20 Jul 2026**, prompted by the first Reddit share of
  fishspotter.app; goal was to see whether a channel is converting without adding any user-facing
  friction. Added `@vercel/analytics` to the root layout (pageviews/referrers/geo/device, no
  cookies, no consent required). Separately, extended the existing consent-gated `Event` pipeline:
  `session_start` now carries a one-time referrer hostname (`document.referrer`, host only, never
  the full URL) + `utm_source`/`utm_medium`/`utm_campaign` from the landing URL
  (`src/lib/engagement.ts`), stored on 4 new nullable `Event` columns and surfaced as a "Top sources
  (30d)" panel on `/admin/metrics`, so a channel like Reddit can be tied directly to the existing
  funnel (signups, watch time, IDs, consensus accuracy) instead of living in a separate dashboard.
  Zero incremental friction: the capture only fires for spotters who already accepted analytics
  consent; nothing new is asked of anyone. Prod DB migrated (`prisma db push`, additive-only), RLS
  reconfirmed 19/19. Verified: `tsc`, 463 tests, `lint`, `lint:tokens`.
- **Community-launch seeding, 20-22 Jul 2026** (full status in memory `project_community_launch.md`):
  first public outreach push for FishSpotter, honest-builder voice with an AI-tell QA pass on
  every draft (no em/en dashes, no corporate register, a real founder detail like the pipefish
  clip). **Live and verified**: r/uknature, r/CitizenScience, r/WebGames (Reddit, anon account
  u/No-Front-6594; r/WebGames has genuine engagement, a feature-suggestion thread already
  answered), BMLSS and ID Please (Facebook, Christian's real identity, both mod-approved and
  visible). A SciStarter project listing was drafted, filled in across all form sections, and
  submitted by Christian (22 Jul), pending SciStarter editorial review. **Attempted, not yet
  confirmed live**: Fish Identification UK Facebook post (text staged in the composer, submission
  not verified) and a Snorkelling in Britain post (built around the seal clip, not yet drafted in
  the composer). **Still open**: r/UKecosystem modmail sent, awaiting a mod reply before posting;
  the send-yourself outreach drafts (MarineMumbles, The Rock Pool Project, MBS Plymouth, Free Range
  Ocean, Sea Tales, The Marine Biologist Podcast) are written but not sent, per the house rule that
  outbound emails/DMs are always drafted, never sent, by the assistant. **Hard constraint
  discovered**: the browser-automation tool cannot upload local files by any path (OneDrive, a
  session-scratch copy, or a pasted-into-chat attachment all rejected with "only files the user has
  shared with this session"), so any post that needs a specific photo/video attached (not just the
  auto-generated link-preview card) has to be attached by Christian himself.
- **Social share card rebuilt around real footage, 21-22 Jul 2026** (`scripts/og-card.ts`,
  `src/app/opengraph-image.jpg`, `public/og/hero.jpg`, `src/app/og-fonts/`): the previous
  `opengraph-image.png` was a dead text-only card (wordmark on a plain dark box); every link share
  to Reddit/Facebook/directories was leading with it. Replaced with a Playwright-rendered JPEG built
  around a real seabed-camera frame (a velvet swimming crab off Skye, extracted from a Kelp Crofters
  clip) plus the "by PEBL" logo lockup (same asset/treatment as the app header) and the FishSpotter
  wordmark. Iterated with the existing Gemini 3.5 Flash `ui-critique` loop until PASS 95/90. A real
  bug surfaced and got fixed along the way: Facebook's **comment**-level link preview is a small
  center-cropped square, not the full 1200x630 card, and the original left-anchored text sliced
  "FishSpotter" to "hSpotter" in that crop. `og-card.ts` now renders and Gemini-critiques that exact
  square crop on every run (not just the full card), so this class of bug can't ship silently again.
  Also fixed `metadataBase`'s fallback domain in `src/app/layout.tsx` from the stale
  `fish-spotter.vercel.app` to the canonical `fishspotter.app`. **Not yet committed to git** (working
  tree has the new/changed files staged but uncommitted), needs a commit + push to deploy, then a
  Facebook Sharing Debugger re-scrape so the two already-live Facebook posts pick up the new card.

## 2026-08-01: Spider crab generalised from species to group level

`Hyas araneus` / "Great Spider Crab" is now `Majoidea` / "Spider Crab". Christian's call:
the UK spider crabs (great, spiny, scorpion) can't reliably be told apart on a video clip,
so asking a spotter to pick the great one was a distinction the footage doesn't support.
The card no longer claims a species-level ID it can't back.

- **Catalogue** (`species-traits.json`, `species-aliases.json`, `species-images.json`) re-keyed
  to `Majoidea`. Field note rewritten group-wide and now says outright that the UK spider crabs
  are lumped here. Aliases widened to absorb the old label plus `Hyas` / `Maja` / `Inachus` /
  `Majidae` surface forms, so historical and free-text answers still match.
- **New `fetchName` manifest field** + `src/lib/biodiversity/fetch-name.ts`. A superfamily-level
  query to iNaturalist / Wikimedia / OBIS returns the whole clade worldwide (Japanese spider crab,
  Libinia), which would poison the gallery and the distribution map, so photo and OBIS pulls for
  `Majoidea` are pinned to `Hyas araneus`. Applied in `refresh-images.ts`,
  `build-species-galleries.ts`, and `species-cache.ts` (depth + distribution). Rows are still
  stored under the catalogue key.
- **DB migrated** via `scripts/rename-spider-crab.ts --apply` (idempotent, re-runs clean):
  5 `SpeciesImage`, 3 `DiagnosticMark`, 6 `UnlockedSpecies`, 11 `Answer.chosenOption`,
  1 `ConsensusEvent` re-normalised, stale depth/distribution cache rows dropped so they refetch.
  The three authored rings (pear-shaped carapace / two rostral horns / long spindly legs) were
  already worded group-wide, so they carried over unchanged.
- Food web rebuilt (`node food-web/build-foodweb.mjs`, 72 species / 234 links unchanged);
  photo-blocklist annotations re-keyed.
- **Note:** the species profile URL moved from `/species/hyas-araneus` to `/species/majoidea`;
  no redirect was added.

## 2026-08-01: Public clip comments + PEBL feedback inbox (SHIPPED LIVE, PR #119, main `0ad167f`)

Spotters can now leave a comment on a clip after committing their own ID: the species isn't in
the list, the clip is too murky to call, it looks like a juvenile, or anything else. Comments
form a **public thread** per clip, and land in a staff triage + moderation inbox at
`/admin/comments` with instant email to verified `@pebl-cic.co.uk` accounts. Full design record
in `implementation/2026-08-01/user-comments-plan.md`.

- **The load-bearing rule: the thread is invisible until you have answered that clip.** Not
  politeness. `src/lib/consensus.ts` pays Pebbles for INDEPENDENT convergence and
  `src/lib/trust.ts` propagates reputation through the winning camps, so a thread readable
  before you commit would quietly turn consensus into a measurement of copying. Mirrors the
  gate `GET /api/snippets/[id]/stats` already applies to the histogram.
- **New tables** `Comment` + `CommentReport` (pushed to prod, RLS enabled and verified). Also
  carried forward the `Event.label` column DECLARATION: it already existed in production but was
  never committed to `main`, so a `db push` from a fresh branch would have DROPPED it and its
  data. Confirmed purely additive via `prisma migrate diff` first; `--accept-data-loss` never used.
- **One serialisation door.** `toPublicComment()` in `src/lib/comments.ts` names every field
  explicitly and never spreads a Prisma row, so `adminNote` and author emails cannot leak. The
  author's email is not even a parameter to that module. Mutation-tested.
- **Blocklist** merged with the LDNOOBW open-source English list (MIT; basis of the `bad-words`
  npm package): 403 entries filtered to 250. **44 words deliberately excluded** because they
  collide with this app's own content: `sex`/`sexual` ("sexual dimorphism" is standard
  field-guide language), `anus`/`penis` (real crustacean + cephalopod anatomy), `shrimping` (a
  real fishing activity), `xx`/`xxx` (near-universal UK texting sign-off), `sucks`/`sexy` (not
  unambiguous profanity by the module's own bar). Matcher is word-level, so it stays immune to
  the Scunthorpe problem ("bass", "cockle", "assess"). A hit HOLDS for review, never rejects.
- **Minors' names protected.** Declared 13-17 accounts default `leaderboardOptIn: false`, which
  already hid their name from the leaderboard; comments now honour the same signal via
  `publicAuthorName()`, showing an anonymised `Spotter <id6>` handle to other spotters. Staff
  still see the real name for moderation. This closed a real inconsistency, not a hypothetical.
- **Moderation:** report control on every comment (5 reasons, one per person per comment),
  auto-hide at 3 distinct reporters, admin hide/unhide/delete, canned one-tap replies, outcome
  codes on resolve. Hard link rejection at post time. Rate limits 20/hr/user, 3 top-level per
  clip (replies exempt, so a conversation can't be cut off).
- **OSA risk assessments** in `docs/safety/` (illegal-content s.10 + children's s.12 + ICO
  Children's Code cross-reference), written against the actual implementation and **adopted by
  Christian Berger on 2026-08-01**. The children's assessment records an explicit decision NOT
  to build age-segregated comment threads, with reasoning: segregation built on self-declared
  age would only protect users who declared honestly, adding complexity and false assurance
  without reducing real risk. Structural mitigations (no private messaging anywhere, the
  answer-gate, public-only visibility, reactive reports) do not depend on declared age.
- Terms of Service gained a "Comments and discussion" section; Privacy Policy gained a
  collection row + retention line describing the public nature and the anonymisation behaviour.
- **Bug found by live validation, not tests:** the per-clip cap was also blocking REPLIES, so a
  spotter with 3 comments on a clip could never answer anyone there again. Fixed + regression
  tested. Also fixed from a Gemini 3.5-flash visual pass: composer reason chips wrapped to four
  rows and pushed Post off a 390px screen, admin controls were 36px against the repo's 44px rule.
- Verified on the live domain after deploy: anonymous `GET /api/comments` returns exactly
  `{"gated":true}` with no leaked fields, bare GET is 400, anonymous POST refused, RLS 21/21.

## 2026-08-03 - Workshop deck rebuilt: real photography, a narrower farm-built claim, drawn master solutions

Full pass over the "Who lives on a seaweed farm?" workshop deliverables (species cards,
facilitator guide, food-web classification) for the St Davids seaweed festival. Two commits,
plus an unfinished A1-mat thread.

- **Species cards rewritten** (`2d4e1d0`, `food-web/workshop/make-cards.mjs` + `card-photos.json`).
  Removed the Welsh-name field (coverage was inconsistent across the deck, 28 of 40). Replaced
  around 13 bad photos (hand-held, wrong species, dead/beach-cast, occluded) with Gemini-vision-scored
  alternatives found via the DB cache plus fresh iNaturalist/Wikimedia search; every final photo now
  scores USABLE or better on whole-body visibility. Found a real data bug along the way: the cached
  Atlantic cod photo in FishSpotter's own `SpeciesImage` table is a misidentified different fish (no
  cod features at all); the workshop card was re-pointed to a verified genuine cod, but **the live
  app's DB cache still has the wrong photo** (flagged to Christian, not yet fixed, no response yet).
  Corrected "Curled Octopus" to "Common Octopus" after confirming with Christian these are genuinely
  different species (Eledone cirrhosa vs Octopus vulgaris, single vs double row of suckers); the
  card's biology, photo and diet text were rebuilt for the real species, done locally in
  `make-cards.mjs` via a `CARD_OVERRIDE` shim rather than touching the live catalogue. Added the
  scientific name in grey italic under the common name. Rewrote all 40 nicknames from punchy taglines
  to plain factual one-liners. One accepted caveat: the Sprat photo is the only living-specimen
  option in the entire worldwide print-safe pool (8 of 9 candidates were dead or beach-cast); the one
  usable option is a New Zealand observation.
- **Farm-impact classification narrowed, master-solution answer sheets added** (`e68559b`,
  `food-web/build-foodweb.mjs`, `food-web/workshop/guide.html`, new `food-web/workshop/build-mats.mjs`).
  Re-graded the `FARM` map on an attraction-vs-production test: `created` (farm-built) is now
  restricted to animals that cannot physically occupy bare sediment (hard-substrate obligates plus
  small site-attached crevice fish); large mobile animals a farm merely draws in (ballan wrasse,
  cuckoo wrasse, both octopuses) moved to `enhanced`. Baseline flips from 72->47 species / 238->133
  links to **72->51 species / 238->151 links**; the honest claim on feeding connections is now "just
  over a third", not "just under a half". `public/food-web.html` regenerated from the same data;
  `food-web/verify.mjs` clean, 0 errors. Also found and fixed a genuine blocker: the guide's minute-24
  reveal tells people to "turn over the card with the filled circle" but no card printed a farm-status
  symbol at all, so the reveal could not physically run. Cards now carry a farm badge
  (created/enhanced/anyway/harmed) above the QR code. The facilitator guide's page 10 expanded into 5
  master-solution page-pairs, one per table: a generated SVG of the finished A1 mat with every card
  placed and every arrow drawn, a numbered why-this-arrow key, per-card placement reasoning, and a
  second small mat showing the same table after the reveal. Every arrow drawn is cross-checked
  programmatically against the real food-web edge list (a build-time assertion, not a visual guess),
  which caught one real error (table 4 was missing the `plankton -> farmed mussels` arrow) before it
  shipped. Guide grew from 11 to 21 pages, verified page by page against the 271mm printable-height
  limit.
- **A1 print mat: two parallel builds exist, neither committed.** `food-web/workshop/build-mat-a1.mjs`
  (new, untracked) generates a true-size 841x594mm print PDF locally, iterated against a Gemini
  vision critique loop (`scripts/critique-image.ts`, also new, a general local-image counterpart to
  the existing `ui-review.ts`) across 4 rounds to a 96/100 pass. Separately, at Christian's request,
  the same mat was built directly inside the Claude Design portal (claude.ai/design, project
  "diagram seaweed") as `Workshop Mat A1.html`, reusing the actual "Biodiversity Mechanisms"
  diagram's artwork; that build independently found and fixed the same right-edge anchor collision
  the local version had, plus a real pre-existing fill bug in the Mechanisms diagram's anchor symbol.
  The portal version came out over-desaturated relative to the original diagram's character; a
  follow-up prompt to fix saturation was drafted but not sent (the Claude Design session was at 90%
  of its quota, resets 1:10pm). **Open decision: which build becomes the real asset**, or whether to
  reconcile the two. Also still open from the original guide spec: 5 mats printed vs. 6 tables
  planned for at high attendance (the kit budgets a spare card deck for a 6th table but not a 6th
  mat, roughly £20 to close), and the encapsulation gauge is unspecified (250 micron gloss
  suggested, not confirmed).
- Christian test-printed the guide, species-cards and evidence-cards PDFs on 2026-08-03; all three
  were rebuilt from source and byte-verified against the committed versions before sending (result
  of the test print not yet reported back).


## 2026-08-13: End-of-feed state + new-clip notifications

**Triggered by a user report, not a test.** DilutedTea (the app's top spotter) emailed to say they
had "suddenly stopped being able to vote on any video, on any browser". Nothing was broken. They
had answered all **73 of 73** clips the feed serves, and they were the only spotter in that
position (next highest had 43 left). Because `FeedCard` renders the quiz only when the viewer has
no answer for that clip, a spotter with nothing left sees a reveal on every card, no vote
affordance anywhere, and no explanation. Finishing the feed was indistinguishable from a crash.

Ruled out first: last deploy was 1 Aug (12 days earlier), other spotters voted successfully after
their last vote, and the answer path was healthy.

Shipped:

- **End-of-feed card** (`src/components/feed/FeedComplete.tsx`). A final feed section, shown once a
  spotter has identified everything: confirms the count and their Pebble total, says plainly that
  nothing is broken, and carries the notification opt-in inline (the moment they most want it).
  `cleared` is derived live from `unansweredCount - recentlyAnswered.size`, so someone who finishes
  their last clip mid-session gets the card immediately rather than after a reload.
- **New-clip email opt-in**, mirroring the existing `digestOptIn` pattern: `User.newClipsOptIn`
  (default **false**, PECR Reg. 22), `lastNewClipsNotifiedAt` as the outbound watermark, a PATCH
  route, an account-settings checkbox, an HMAC one-click unsubscribe on its own token namespace
  (so it can never silence the weekly digest), a `NewClipsEmail` template, and
  `/api/cron/new-clips` daily at 10:00 UTC. Sends only when something is genuinely new.
- **In-app banner** (`src/components/feed/NewClipsBanner.tsx`): "N new clips since your last visit",
  measured from `User.lastFeedSeenAt` and dismissed explicitly (never stamped on page load, so an
  accidental reload cannot burn the notice). Falls back to `User.createdAt` when null, so nobody is
  greeted with "73 new clips" on their first load.
- **Shared `src/lib/new-clips.ts`** is the single definition of "a new clip" for all three
  consumers. It applies `excludeBlockedSnippetsWhere()`, which is load-bearing: 24 of the 97
  Snippet rows are hidden from every user-facing surface, so counting raw `createdAt` would promise
  footage the spotter can never be shown. 18 unit tests.
- **Fixed an adjacent bug in the weekly digest cron**, which counted new snippets *without* the
  blocklist filter and could therefore advertise hidden clips.

**Deliberately NOT shipped: a "change my ID" button on an answered clip.** It looked like a cheap
way to give exhausted spotters something to do, but `consensus.ts` groups on the CURRENT
`chosenOption` and credits per (clip, name) event via `creditedAnswerIds`. An answer sitting in a
losing camp has never been credited, so switching it to the leader after reading the community
histogram would collect the consensus payout. That defeats the blind-submission anti-herding
design the whole Pebbles economy rests on. Revisit only with the consensus camp frozen at first
submission.

Prod: `prisma db push` applied (3 additive columns, verified by `migrate diff` beforehand as
add-only), RLS re-checked 21/21. `tsc` clean, 576 tests pass, `lint` + `lint:tokens` clean.

**Operational finding:** only **3** accounts are currently verified and non-guest, so only 3 people
can receive this email at all. 19 real accounts are unverified and 44 are guests. DilutedTea is
among the unverified, so they see the verify-your-email prompt rather than the checkbox. Email
verification, not the opt-in, is the binding constraint on this feature's reach.

## 2026-08-28: Fish Rung-2 re-cut to two zone tiles (seabed vs water column)

The fish gate's second rung asked "What kind of fish was it?" and offered **seven**
family-gestalt tiles (Cod-shaped / Wrasses / Silver swimmers / Small bottom fish /
Bigger bottom fish / Long and skinny / Shark-shaped). Two problems with that, both
raised from use: seven tiles is a lot of reading before the first photo, and every
one of them asks a beginner to name a **family** off a short clip, which is the
hardest thing on the screen rather than the easiest.

It now asks **"Where was the fish?"** and offers **two** tiles:

| Tile | Species | What moved in |
|---|---|---|
| Moving along the seabed | 15 | small bottom fish + bigger bottom fish + the catshark (it lies on the sand, it is not a mid-water shark) + the conger and the butterfish (both thread along the bottom) |
| Moving above the seabed | 18 | cod-shaped + wrasses + silver swimmers + the fifteen-spined stickleback (it hangs in the weed above the bottom) + the two-spotted goby (the one goby that hovers in mid-water over the kelp) |

Both tiles then open the Rung-3 photo grid, which is where users are strongest.

- **New trait `fishZone` (`seabed` / `water-column`)** in `src/lib/idguide/traits.ts`,
  on all 33 fish in `species-traits.json`, wired through `narrow.ts`, the catalogue
  zod schema and `trait-questions.ts`. It is its own trait rather than a bundle of
  `fishGroup` values because the `long-skinny` group splits across both zones.
- **`fishGroup` is NOT retired.** It stays the authoritative family grouping behind
  the scenes: silhouettes, comparison sets, the food web, the (orphaned) yes/no
  narrowing engine. `fishZone` is a presentation cut layered over it, so a future
  re-grouping does not need a data migration.
- **Coarse commit** now reads "It's just a fish on the seabed" / "...up in the water"
  (`FISH_ZONE_COARSE_NOUN`), and both nouns resolve to the fish shape class in
  `answer-matching`, so a zone-level commit still earns shape-class credit.
- **Two new tile silhouettes** (`public/silhouettes/forms/seabed.svg`,
  `water-column.svg`, PEBL CC0). They deliberately draw the same seabed line in the
  same place, so the only difference between the icons is the gap of open water
  under the fish.
- **The 10-species Rung-2 ceiling no longer applies to fish.** That rule (17 Jun)
  was about how many *named things* a node may ask a user to choose between; this
  node offers two. The tests now enforce the ceiling where it still means
  something: max 10 options at any node, max 24 species per bucket (the Rung-3
  photo-grid cap, beyond which species become unreachable), and the old 10-species
  ceiling still holds for every non-fish class.
- Verified in the running app: both tiles reachable, every species in each bucket
  renders at Rung 3, breadcrumb and coarse-commit copy correct. `tsc`, 465 tests,
  `lint` and `lint:tokens` all green.

**Two-spotted goby, settled the same day:** it first came over with the whole
bottom-sitter group into "Moving along the seabed", but it is the one goby that
genuinely hovers in mid-water above the kelp (the catalogue already noted this and
the food web places it in the canopy). Christian's call: it moved to "Moving above
the seabed", making the buckets 15 / 18. Its `fishGroup` stays `bottom-sitter`.

## 2026-08-28: Burnt-in detector overlays, 11 clips re-cut and two gates added

**The bug.** Eleven NORF-1 (Blakeney Overfalls) clips exported on 25 Aug shipped with
the ML detector's own output burned into the pixels: a black HUD bar across the
top-left reading `FUSED TRACKS (n) Frame N` on 100% of frames, plus red RT-DETR
boxes on 2 to 82% of frames. A species-ID game showing the player the machine's
answer, drawn on the animal, defeats the point of the exercise.

**Root cause.** TRDesk4's `_resolve_snip_source()` silently falls back to cutting
from the pipeline's own render (`*_unified_tracked.mp4`) when it cannot resolve the
raw footage. TRDesk4's own log said so at the time: `[TRACKBUILD] Original not on
disk; cutting from NORF-1_..._unified_tracked.mp4`. A fix on 26 Aug (DesktopML
`56b42f0`) routed resolution through `data/clip_registry.json`, but **that fix never
worked**: it referenced `REPO_ROOT`, which was not imported in that module, so every
lookup raised `NameError`, was swallowed by a bare `except`, and cached an empty
registry. TRDesk4's log was still printing
`Could not read clip_registry.json: name 'REPO_ROOT' is not defined` on 28 Aug.

**The repair.** The raw sources are frame-for-frame 1:1 with the annotated render
(proved from the HUD's own counter, which reads `clip_start + k` exactly), so all 11
were re-cut from the originals over the same `clip_start..clip_end` ranges via
`reexport_snippets_hq.py`, re-uploaded with `reupload-snippets-hq.ts` (`?v=3`), and
the canonical G: snips folder was brought in step. Verified on every frame at three
stages (local re-cut, G: folder, and the bytes Supabase actually serves): 0 HUD
frames, 0 box frames, 1920x1080, H.264/yuv420p, frame counts identical to the
originals. The 1088-tall render is a vertical *stretch*, not a pad (tested both
hypotheses), so normalised `bboxJson` / `manualTrackJson` coordinates transfer 1:1
and needed no correction.

**Gate 1, FishSpotter (`scripts/lib/burn-in.ts`).** New detector wired into both
`sync.ts` (HOLD, with its own `--allow-burned-in` override kept separate from
`--allow-incomplete`) and `snip-preflight.ts` (HOLD verdict). Two independent
signals: the provenance TRDesk4 now records in `metadata.source_video_used`, and a
pixel check on the top-left band. **A "is the top-left dark?" test is not usable** and
was rejected during development after it false-positived a clean live Skye clip;
a HUD verdict requires a near-black background *and* white glyph pixels together.
Measured populations separated with no overlap (burnt-in black 0.67-0.71 / white
0.047-0.051; clean 0.00 / 0.000). Validated against all 11 burnt-in clips and their
11 clean re-cuts, plus 12 live clips across 8 sites: 0 false negatives, 0 false
positives. Fails open (`unknown`) when ffmpeg is absent.

**Gate 2, DesktopML (`track_review_app.py`).** Fixed the dead `REPO_ROOT` import so
the registry lookup actually resolves (verified: 12/12 of the affected videos now
find their clean original, where every one previously returned `None`). Routed the
snip editor's own source list through the registry too, which the 26 Aug fix had not
covered, and labelled a render-backed entry `[video: BURNED-IN]`. The manual /
track-builder export now stamps `source_video_used` + `source_is_original`, which it
previously never recorded, so an affected snip is self-identifying downstream.

**Scope check.** A sweep of all 163 clips found exactly these 11, all already hidden
via the TRDesk4 exclusion toggle, so nothing burnt-in was ever publicly visible.
`NORF-1_2026-06-18_08-01` was excluded too but was always clean (no pipeline render
existed for it yet), so it was left untouched.

## 2026-08-28: Crab Rung-2 merged to three tiles, and the spider-crab answer merge

**Crab gate.** "Broad oval crab" (2 species) and "Paddle back legs (swimmer)"
(2 species) are now one **"Broad oval crabs"** tile (4). The old cut asked the user
to spot a flattened rear leg on a moving crab in a short clip, which is a detail
rather than a gestalt; all four read as broad oval crabs to a beginner, and the
paddle is better found in the Rung-3 photo comparison. The crab gate is now three
tiles: Broad oval crabs (4) / Triangular, long legs (spider) (1) / In a shell
(hermit) (1).

Implemented as a **presentation bundle, not a data change**: a `SubSplit` option can
now declare `values: string[]`, so one tile covers several trait values while the
species keep their own. `crabForm: swimming` and `crabFeatures: swimming-paddle`
are untouched, so the swimmer distinction survives in the trait data, the
silhouettes and the narrowing engine. Threaded through `FormSeed.values` →
`CandidateGate`'s `mustHave`, and a new test asserts a bundled tile's identity value
is one of the values it covers (it drives the silhouette and the breadcrumb).

**Spider crab.** The catalogue was renamed `Hyas araneus` / "Great Spider Crab" →
`Majoidea` / "Spider Crab" on 1 Aug, but the production `Answer` rows were never
migrated, so the two names were competing as separate community answers on the same
clips. Ran `scripts/rename-spider-crab.ts --apply` against production:

- **7 answers** moved from "Great Spider Crab" to "Spider Crab" (now 18 total on the
  one label, 0 on the old one). Backup of the pre-change rows in
  `backups/spider-crab-merge-2026-08-28.json`.
- 2 stale `Hyas araneus` cache rows (depth, distribution) dropped so they refetch
  under the new key. `SpeciesImage` / `DiagnosticMark` / `UnlockedSpecies` /
  `Snippet.staffAnswer` were already migrated (0 rows each).
- Then ran `rescoreConsensus` by hand rather than waiting for the 07:00 cron, since
  the merge changes who is in which camp: **8 answers credited, 711 pebbles, 6
  species unlocked, 1 new consensus event**. Four answers on the main spider-crab
  clip flipped `isCorrect` false → true, which is the point: people who said "Great
  Spider Crab" had been scored as disagreeing with a community that had settled on
  "Spider Crab" for the same animal.

"great spider crab" stays in `species-aliases.json`, so anyone typing the old name
still matches. The rename is in the working tree but **not yet committed or
deployed**, so the live site still shows the old label until it ships.

## 2026-08-28: snip uploads gated on complete metadata, Ramsey Sound split farm/control

**The failure this fixes.** Twelve NORF-1 clips synced on 25 Aug with `site`,
`deployment`, `depthM`, `lat`, `lon` and `recordingDatetime` all empty, and nothing
noticed for three days. Root cause confirmed by reading the source: TRDesk4's
`metadata.json` carried no deployment record at all (only track and frame data), and
`sync.ts`'s `?? "Unknown"` / `?? null` fallbacks wrote the blanks without complaint.
Blank geo is invisible at upload time and expensive after: `Snippet.deployment` is the
join key to the farm catalogue, so the clips detached from their farm page, and
lat/lon/depth/month are what `bucketFor()` needs for the OBIS probability bucket,
without which the Pebbles consensus payout is stuck at rarity x1. Consensus freezes
each payout permanently on first credit, so the window to fix it silently closes.

**The gate.** `sync.ts` now HOLDS a snip whose `metadata.json` is missing any of
`REQUIRED_META` rather than uploading it, names the missing fields, and deliberately
leaves it out of the manifest so a corrected re-export is retried next run.
`--allow-incomplete` is the override. The gate lives in `sync.ts`, not in the weekly
runner, so a manual `npm run db:sync` is protected too. (Later the same day another
session added a second, independent pixel gate for burnt-in detector overlays; the two
coexist, see the burn-in entry above.)

**New tooling.** `scripts/snip-preflight.ts` (`npm run snips:check`) reports the same
READY / HOLD / SKIP / SYNCED verdicts without touching anything.
`scripts/weekly-snip-sync.ps1` wires the pair into a Windows task
(`PEBL-FishSpotter-SnipSync`, Mondays 07:00) that uploads what is complete and prints
what needs a human, exiting 3 when anything is held so Task Scheduler's last-result
column shows it. It has to be a Windows task rather than a Vercel cron because it needs
the G: Drive snips folder, the local repo and `.env.local`.

**Source repairs** (`scripts/fix-cym-metadata.py`, backs up every file it touches):

- Every Car-y-Mor snip declared `deployment: "Ramsey Sound"` whether it came from the
  farm array or the control site, so the farm-versus-control comparison could not be
  made at all. Split into **"Ramsey Sound Farm" (36)** and **"Ramsey Sound Control"
  (16)**, and `car-y-mor`'s `deploymentNames` went from `[]` to both, attaching 52
  previously orphaned clips to its farm page. Car-y-Mor is now the largest farm on the
  site by clip count.
- Eleven snips had `recording_datetime: null`, exactly those whose name uses an
  underscore after the year (`2026_05-11`) rather than a hyphen (`2026-05-10`).
  **TRDesk4's date parser only handles the hyphen form.** The timestamps were
  recoverable from the filenames so nothing was lost, but the parser bug is still live
  and will recur on the next export.
- The twelve NORF-1 sources were repaired the same way. Their DB rows had been
  backfilled by hand, but the source was still blank, so a re-export would have
  silently re-blanked them.

**Corpus after the run.** 64 snips synced (`processed=64 skipped=101 held=0 failed=0`),
zero missing fields across all live rows, `seed-difficulty` scored 140 of 143 (the 3
have no bbox signal), and `backfill-probability` took bucket coverage from 3 of 13 to
**17 needed / 19 cached / 0 missing**, so rarity multipliers now work corpus-wide
rather than only on Algapelago clips.

**Two diagnostics that were wrong, both worth knowing.** `npm run db:check-apis` probe
D reports GBIF failing, but it queries the vernacular `"pollack"`, which GBIF returns
`matchType: NONE` for; the binomial resolves fine at confidence 99. It is a false alarm
and should query a binomial. Separately, two throwaway verification scripts written
this session gave wrong answers and the data was fine both times: one re-implemented
the depth-bucket rule (`Math.round` instead of `Math.floor`, local instead of UTC
month) rather than importing `bucketFor`, and one split a file on `\n` when Windows had
written `\r\n`, so only the last line ever matched and it wrongly reported clean. Import
the real function; do not re-implement the thing you are checking.

- **Shop removed; the Pebbles page becomes one leaderboard with a real prize (20 Jul 2026)**, the Phase-1 shop (gold nameplate, coral accent, Tide Freeze) was retired the day it shipped,
  per Christian's steer that cosmetics read as gimmicky. In its place: `/pebbles` is now a single
  streamlined page, your totals, a **prize-progress card** (reach **1,000 lifetime earned
  Pebbles** and PEBL posts you the **Seasearch marine life ID guide**), and the community
  leaderboard, no tabs. The prize is a **gift, not a spend**: claiming records a `PebblePurchase`
  row with `pebbleCost 0` via the new `POST /api/prize/claim`, so Pebbles and rank are untouched
  (the whole earned/wallet split is gone, one number rules the bag, the rank, and the progress
  bar; `/api/me/pebbles` now returns lifetime earned). Claims are the first consumer of the
  Plan-1 **`isPrizeEligible` anti-gaming gate** (verified email + trust bar + account age +
  non-bursty activity), enforced server-side and precomputed on the page so the card pre-warns
  ("verify your email") instead of surprising a spotter at 1,000. Fulfilment is manual:
  claimed rows are `PebblePurchase` entries for `seasearch-guide`; PEBL emails the spotter.
  Prize imagery prefers a real photo at `public/shop/seasearch-guide.jpg` (drop-in, no code
  change) over the committed PEBL SVG illustration. Retired shop item ids must never be reused
  (prod may hold their purchase rows); `TIDE_FREEZE_ID` moved into `streak-service.ts`, which
  still honours held freezes. Deleted: `ShopPanel`/`ShopGrid`, `src/lib/shop/*`,
  `POST /api/shop/purchase`. New: `src/lib/prize.ts`, `PrizeCard`, claim route + tests.
  Verified: `tsc`, 461 tests, `lint`, `lint:tokens`.

- **Prize target 1,000 → 2,000 Pebbles; nav renamed to "Stats" (21 Jul 2026)**, the Seasearch
  guide now takes 2,000 lifetime earned Pebbles (`PRIZE_TARGET_PEBBLES`), and the side-menu entry
  + page title for `/pebbles` are simply "Stats".

- **Prize fulfilment desk at `/admin/prizes` (1 Aug 2026)**, the first spotter reached 2,000
  Pebbles and there was no way to find out who, or to reach them. `POST /api/prize/claim` writes a
  zero-cost `PebblePurchase` and returns `{ok:true}`; nothing notified PEBL, no admin view existed,
  and `/admin/trust` sorts by trust score and doesn't show Pebbles at all, so a claim sat unnoticed
  until someone thought to run SQL. New admin page lists everyone at/over `PRIZE_TARGET_PEBBLES`
  ordered by what needs doing (to post → not claimed → unreachable → posted), with the contact
  email + copy button, the `isPrizeEligible` verdict, and a "Mark posted" toggle. Two new nullable
  columns on `PebblePurchase` (`fulfilledAt`, `fulfilledBy`) record who posted a book so a
  two-person team can't send it twice; plus an `@@index([itemId])` since the desk scans claims
  across all users. **Guests are called out as unreachable:** they carry a *synthetic placeholder*
  in `User.email`, so the column looks populated but nothing can be posted to it, the only route
  is the in-app save prompt. Row derivation is pure (`buildPrizeWinnerRows` in `src/lib/prize.ts`),
  10 new unit tests. Requires `npm run db:push` before deploy (the page 500s until the columns
  exist); column adds keep RLS, but re-run `npm run db:enable-rls -- --check` to confirm.
  Verified: `tsc`, 465 tests, `lint`, `lint:tokens`, `build` compiles.

- **Deploy-order hardening: `select`-less Prisma writes on `PebblePurchase` (1 Aug 2026)**, the
  `/admin/prizes` schema change above landed in prod as merge-then-migrate, and a Vercel deploy
  always beats a manual `prisma db push`. In that window the new code talked to a database without
  `fulfilledAt`/`fulfilledBy`, and two writes that passed no explicit `select` emitted
  `RETURNING <every scalar column>` and 500'd: **`POST /api/prize/claim`** (the claim button, for
  the very spotter who had just reached the target) and the **Tide Freeze spend inside
  `settleStreak`**, which runs on `POST /api/answers`. Reads that already passed an explicit
  `select` were unaffected. Both call sites now select `{ id: true }` (the rows were discarded
  anyway) with a comment explaining the `select` is load-bearing, not tidiness. Two integration
  tests drop the two columns, replay those exact query shapes, and restore them, so a future
  `select`-less write fails CI instead of production. Lesson for the next additive column: push the
  schema FIRST, a nullable column add is backward-compatible with the old code, so that ordering
  has no window at all.

- **Streamlined metrics access via Claude Code (1 Aug 2026, PRs #117, #121)**, "what are the
  latest FishSpotter stats?" used to mean opening `/admin/metrics` by hand; that dashboard only
  covers Reach/Engagement/Learning from the consent-gated `Event` log and says nothing about the
  Discovery pillar (First Sighting), retention, or the consensus machinery. Three pieces:
  `npm run db:stats` (`scripts/stats-roundup.ts`) is a read-only CLI one-pager covering all seven
  sections; `src/lib/metrics/roundup.ts` (`computeRoundup()`) is the shared aggregation lib behind
  it, splitting SQL-side totals (`count`/`aggregate`/`groupBy`) from the genuinely order-dependent
  First-Sighting/contested-clip maths, which runs over a narrow 4-column `Answer` projection;
  `GET /api/metrics/summary` exposes the same data remotely, gated on a new `METRICS_TOKEN`
  (deliberately separate from `CRON_SECRET`) and rate-limited at 60/hour. First-Sighting numbers
  needed no new instrumentation, arrival order reconstructs exactly from `Answer.createdAt`
  ordering, since the submit-time award already keys off "count of prior answers on this clip."
  `src/lib/cron-auth.ts` generalised into `isAuthorisedBearer(req, secret)` with `isAuthorisedCron`
  kept as a wrapper, zero behaviour change to the five existing crons.
  **Two real bugs surfaced by testing against a genuine throwaway Postgres, not a mocked Prisma**
  (`src/lib/metrics/roundup.integration.test.ts`): a re-guess test written as two `Answer.create()`
  calls failed on `Answer`'s actual `@@unique([userId, snippetId])` constraint before it even
  reached the code under test, fixed to model the real `upsert().update` path the answers route
  uses; and running this suite alongside `prize-desk.integration.test.ts` (both `TRUNCATE`
  overlapping tables in `beforeEach` against one shared CI database) raced across vitest's parallel
  file workers the moment a second integration suite existed, surfacing as a foreign-key violation, fixed with `--no-file-parallelism` on the CI integration step.
  **Also corrected a standing doc error**: `CLAUDE.md` said `fish-spotter.vercel.app` was canonical
  and to ignore `fishspotter.vercel.app` as "a different deployment", backwards. The actual
  production domain, confirmed by Christian and by checking the Vercel project's Domains tab, is
  the custom domain **`www.fishspotter.app`** (weeks of real traffic; `fishspotter.app` 308s to it).
  Every hardcoded reference in `CLAUDE.md` was corrected.
  **Verified live end-to-end, not just deployed**: since this kind of remote/web Claude Code
  session cannot reach `www.fishspotter.app` directly (its network policy denies the host at the
  proxy, confirmed repeatedly with `curl`/`WebFetch`, both 403), the live check was done via
  Claude in Chrome operating a real browser: `METRICS_TOKEN` generated and set in Vercel
  Production, a redeploy triggered (new env vars don't apply to an already-built deployment, worth remembering for the next one), then `GET /api/metrics/summary` with the correct token
  returned a full payload and a wrong token correctly 401'd.
  **Still open**: the network-policy allowlist for `www.fishspotter.app` was never actually added
  to this kind of session's environment, so "ask Claude Code right here" for the numbers still
  fails from a remote/web session specifically, it works from a local session with `.env.local`,
  or from any session/browser with normal internet access. Full design rationale + the remaining
  phases (`MetricSnapshot` + trend deltas, a weekly push Routine) are in
  `implementation/2026-08-01/metrics-access-plan.md`.

- **Remote-safe prize desk: `GET /api/admin/prize-desk/summary` (1 Aug 2026)**, Christian used the new
  `/admin/prizes` page from his browser via Claude in Chrome and asked to reach the same data from a
  Claude Code session directly (no browser, no DB credentials, network policy blocks the live app, the
  exact gap the metrics roundup endpoint above was built for). Unlike `/api/metrics/summary`, this one is
  **not aggregate-only**: the entire point of the desk is a specific spotter's email, so real PII travels
  in the response. Deliberately asked which posture Christian wanted rather than assuming; he chose a
  token-gated endpoint over a local-only CLI. Mirrors the metrics pattern closely: own secret
  (`PRIZE_DESK_TOKEN`, separate from `METRICS_TOKEN`/`CRON_SECRET`), `checkPrizeDeskRateLimit` in
  `rate-limit.ts` (12 req/hour, tighter than metrics' 60, reflecting the PII stakes of a leaked token),
  `isAuthorisedBearer` for the check. New `toPrizeDeskSummary()` in `src/lib/prize-desk.ts` is an explicit
  allow-list (never `...row`) so a future field added to `PrizeWinnerRow` can't leak into the response
  without a deliberate, reviewed change, pinned by a unit test that snapshots the exact key set and
  asserts a guest's placeholder address never appears anywhere in the serialized body. `CLAUDE.md` gained
  a "Prize desk via Claude Code" section mirroring the stats-roundup one, with explicit PII-handling
  guidance (never paste a spotter's email somewhere public) since this is the first remote-access
  endpoint in the codebase that isn't aggregate-only. Verified against a live dev server + real Postgres:
  401 with no/wrong token, real email in the body for a verified spotter, `null` for a guest with their
  placeholder domain absent from the response entirely, and the rate limit tripping to 429 on exactly the
  12th request. Verified: `tsc`, 546 tests (13 new), `lint`, `lint:tokens`. **Still needs**: `PRIZE_DESK_TOKEN`
  set in Vercel prod env, and, per the metrics entry above, a redeploy after setting it, since new env
  vars don't apply to an already-built deployment.

- **Profile Record: three categories, ranks and milestones, 28 Aug 2026** (PRs #130 `cc065f6`,
  #135 `025f189`, #137 `c93e50f`). The profile now says what a spotter is actually good at, on the
  principle that **rewards follow consensus, not volume**: naming an animal and having other
  spotters independently arrive at the same answer is the thing worth marking, and the profile
  never said so. `/u/[id]` gained a **Record** block with three categories, each showing the count,
  that spotter's **rank on the category's leaderboard**, and a tap-to-open list of the species
  behind it with curated thumbnails. Three milestones each, nine in total: Pioneer 10/25/50,
  Consensus 20/50/100, Pathfinder 30/75/150.
  - **Pioneer is deliberately stricter than the payout tier.** `consensusTier` calls you a pioneer
    for being among the first three to answer a clip at all; the category needs you to be first to
    name the animal the crowd then converged on. Baseline at ship: 48 of 86 spotters had a
    confirmed call, only 19 had ever pioneered one.
  - **Pathfinder is the exploration counterweight.** 72 of 163 clips had no answer at all, and
    consensus alone only ever rewards piling onto clips other people already found.
  - **Unreachable rungs are hidden** (#137). The ladders are long-horizon on purpose, but showing a
    target nobody can reach with today's footage is the same discouraging fiction as "59 to find".
    A rung shows when it is within the category ceiling or the spotter already passed it (a falling
    ceiling must never retract a held milestone). Ceilings derive per render, so rungs reveal
    themselves as clips land: pioneer/consensus are bounded by clips that have reached consensus
    (40 of 163 at ship), pathfinder by unclaimed clips plus the best run anyone holds (72 + 27).
    Four of nine were hidden at ship.
  - **No join-date badge, by decision.** It rewards a calendar accident and permanently shuts the
    door on anyone who finds the app later. Every milestone stays winnable by someone signing up
    today. The same reasoning removed the `N to find` denominator from the collection header: we do
    not know every catalogue species appears in the clips.
  - **Zero-count spotters are excluded from a category's rank field.** Being told you are 48th of 48
    for having done nothing is a punishment, not a credential. Ties share a rank.
  - Derived live from `Answer` plus the reached consensus leader using the same
    `groupPendingAnswers` / `pickLeaderGroup` pair the rescore cron uses, so a milestone can never
    disagree with the Pebbles that were paid. No new tables. Ranks cost nothing extra because the
    whole Answer table is already in memory. New: `src/lib/badges.ts` (pure ladders),
    `src/lib/spotter-record.ts` (derivation), `src/components/profile/SpotterRecord.tsx`.
  - The old **Accuracy tile was stale** and is now the live Confirmed rate: it read persisted
    `Answer.isCorrect`, which only updates when the cron runs, and showed 16 of 21 for a spotter
    whose live figure was 14 of 18.

- **Rarity bug: every invertebrate ID had been paying a 5x legendary multiplier, 28 Aug 2026**
  (PR #130 `3b8ab6e`, `src/lib/rarity-scope.ts`). The OBIS occurrence pull is scoped to
  `FISH_CLASS_NAMES = ["Actinopterygii", "Chondrichthyes"]` (`src/lib/biodiversity/obis.ts`), so no
  invertebrate, seabird or seal is ever requested and none can appear in a `SpeciesProbability`
  bucket. `rarityForProbability` read that absence as a genuinely off-the-charts sighting and
  returned legendary at x5. Measured against prod: 19 populated buckets, 39 distinct species, every
  one a fish; `Aurelia aurita`, `Necora puber` and `Asterias rubens` all absent, as they
  structurally must be. Roughly half the catalogue was affected. The fix does not touch
  `rarityForProbability`, whose contract already says it must not inflate on missing data; it stops
  lying to it about whether data exists. **Not retroactive**: the cron never recomputes a credited
  amount, so Pebbles already paid at x5 stand. Widen `OBIS_VISIBLE_SHAPE_CLASSES` if the OBIS pull
  is ever widened.

- **Profile cosmetics: built, then removed the same day, 28 Aug 2026** (PR #132 `0f94fca` added,
  PR #135 `025f189` removed). Frames, site backdrops and species crests, all as unlocks rather than
  purchases. Removed on sight as gimmicky. Recorded because the reasoning is durable: **do not
  rebuild frames, backdrops or crests without asking.** The `User.crestSpecies` and
  `User.backdropSite` columns were added and then dropped, in that order relative to the deploys, so
  live code never selected a column that was gone; schema and prod verified back in sync and RLS at
  21 of 21.
  - **Trap worth keeping: Tailwind never scans `src/lib`.** `tailwind.config.ts` lists only
    `src/pages`, `src/components` and `src/app`, so a class string written in `src/lib` generates no
    CSS and the styling is silently invisible while the markup still looks completely correct.
    Caught by grepping the built bundle for `.from-navy-600\/25` and finding zero matches. Verify a
    new visual by grepping `.next/static/css/*.css` with `grep -F`, not by trusting the HTML.

- **On-clip speed and play/pause controls, 28 Aug 2026** (PR #141, `851e448`). The zoom capsule in
  `FeedCard` gained two siblings below it: a playback-rate stepper and a play/pause button, three
  capsules rather than one long strip so the stack reads as three tools. Studying an animal on a
  short clip needs more than magnification; a goby darting across frame is unreadable at 1x and
  legible at 0.25x, and holding a frame still is how you read a fin. Speed drives the **existing
  persisted `videoSettings.speed`** rather than a second source of truth, so the clip stepper and
  the side menu always agree (verified: setting 0.25x on the clip lights the 0.25x pill in the
  menu). The ladder widened from `0.5 / 1 / 1.5` to `0.25 / 0.5 / 0.75 / 1 / 1.5 / 2`, three rungs
  being too thin for a stepper and the slow end being the useful one; every previously stored value
  stays valid, guarded by a test. The rate sits between the two presses so the stepper is never
  blind, and both buttons grey out at the ends. `VideoSettingsPanel`'s pills moved to a 3-column
  grid so six of them keep a 44px target at 375px. Visibility matches the zoom control (panel open,
  or zoomed) plus `speed !== 1`, so a feed left at 0.25x always carries the control that undoes it
  and the idle full-bleed feed stays clean at defaults.
  - **`autoplayBlocked` is now split out of `videoPaused`, and the distinction is load-bearing.**
    The big scrim and centre triangle are the right recovery affordance when the browser refused to
    start the clip and the user has nothing else to press. They are wrong over a frame someone
    paused on purpose, because they hide the animal behind the very control just used. The
    tap-to-identify catcher (and its hint) follow the overlay they were mutually exclusive with, so
    a deliberately paused frame can still be named, which is the flow you want: freeze a good
    frame, then say what is on it. Anything gating on "is it paused" must now pick the right one of
    the two.
  - The `<video>` reports its own state via `onPlay`/`onPause`, which keeps every route truthful
    and fixed an existing bug in passing: the space/k key paused the clip without anything on
    screen saying so.

- **Rung-3 tile picture becomes a comparison viewer, 28 Aug 2026.** The species tile in the Spot It
  gate did one thing with the picture: tap anywhere, open the guide. It now does the thing the gate
  is actually for. **Tap the left or right half of the photo to flick through that species' other
  reference shots**, against the clip that is still playing beside it (docked) or above it (phone),
  so a user can compare six angles of a catshark without ever leaving the grid. Up to six photos per
  tile, the same one `?limit=N` request per species that was already being made, and only the
  visible frame is mounted, so a 24-tile grid still loads 24 images rather than 150. Wraps at both
  ends (a dead end on a viewer this small reads as a broken tap), dots show position, Left/Right
  arrows do the same job from the keyboard, and each flick is announced through the existing
  rule-out live region.
  - **The name row underneath is now the select control**, at the 44px mobile minimum. Picture to
    look, name to choose. A species with only one cached photo has nothing to flick to, so its
    picture still selects: a tap that does nothing is worse than a slightly uneven rule.
  - **The rule-out control became a cut-off top-right corner of the photo**, replacing the disc that
    floated over it. The disc had to be opaque to survive dark footage (`7e42060`), which made "I do
    not want this one" the loudest thing on a grid whose whole job is looking at fish. The clip path
    is on the button, not just the fill, so the hit area is exactly the triangle you can see: a
    plain 44px square behind it would put half its area over open photo, an invisible trap sitting
    inside the "next photo" half. Contrast is carried by three separable cues (dark fill, white fold
    line, white glyph) so no single photo can hide it.
  - **Tile photos went 4:3, from square.** Almost every reference photo is landscape and almost
    every animal here is wider than it is tall, so a square centre-crop was cutting off the head and
    tail, exactly what the user is being asked to compare. It also buys back more height than the
    new name row costs, so the phone's default half-and-half sheet still shows a whole tile, name
    included, without scrolling (measured: tile bottom 716px, sheet bottom 716px, with a two-line
    species name).
  - Verified in a real browser on both surfaces, 21 checks: flick forward/back/wrap by mouse and by
    touch, arrow keys, the announcement, the name row opening the guide, the corner ruling a species
    out, that the area under the fold is photo and not a hidden rule-out target, the 44px name row,
    the whole-tile fit, and axe clean in the gate. Eight of those are now a CI test
    (`TileGate.test.tsx`); the rest needed a live browser.
  - **Known gap, unchanged by this work but multiplied by it:** tiles show CC-licensed photos with no
    visible attribution (the credit is one tap away in the guide). One photo or six, the posture is
    the same, but six is a better reason to fix it.

## 2026-08-28: every window becomes a split screen citizen, and the legacy guide goes

The split screen shipped on 28 Aug applied to the Spot It rung tiles and nothing
else. Every other surface was still a floating or full-screen overlay, so the
layout collapsed at exactly the moments it mattered most: the side-by-side
comparison and the species card dimmed the clip and straddled the seam while the
spotter was deciding which of two animals they were looking at, and the reveal
went back to a draggable card centred over the animal they had just named. PR #143.

**The audit.** Every overlay in the app, checked against the split at 1440px and
on a Pixel 7. Six were wrong and are fixed: the reveal panel, the guess panel,
`SpeciesComparison`, `SpeciesGuidePopup`, `MapModal`, and the verification
banner (a bottom-centred toast that landed on the phone sheet's action row).
Three are deliberately left full-screen and that is now written down: the
`SpeciesGallery` lightbox (shrinking "zoom into this photo" into a 500px panel
defeats it), the guest sign-up wall, and `SideMenu` (both are "you are leaving
the flow" moments).

**The contract** now lives in `src/lib/split-screen.ts`, so the width the viewer
drags on the tiles is the width the reveal inherits. Rung 3 turns into the reveal
in place, in the same half, with the clip live beside it. Two new shells:
`SplitPanel` (the working half, used by the reveal and guess panel) and
`PanelOverlay` (a dialog that lands on the working half, used by the comparison,
the species card and the map). Portaled overlays position off `--fs-panel-*`
custom properties, which fall back to the whole viewport when nothing is split,
so an overlay opened from a non-split context needs no branch at the call site.

**Two bugs found only by measuring, both now regression tests.** The frame bus
needs a CACHED snapshot: an overlay that mounts into an already-open split has no
event to wait for, and without the cache renders full screen for its whole life.
And the panel rect must be re-measured until it settles: the panel enters on a
framer-motion transform that moves it 12px without ever changing its size, so a
ResizeObserver alone leaves the rect stale and every overlay 12px low, which
showed up on the phone as the gate's "Full video" button bleeding through the
comparison header.

**Removed: the post-submit "How to spot a [X] next time" button.** It was the only
render site of `IdGuideTrigger` (always `submitted={true}`), so it was also the
only way to reach the old 5-step wizard, the ID chat, the chip fallback and the
group guide. All eight files went: `IdGuideTrigger`, `IdGuideSheet`,
`IdGuideWizard`, `IdGuideChat`, `IdGuideChipFallback`, `GroupGuide`,
`src/data/shape-class-guides.ts`, `src/lib/idguide/shape-class-ref.ts`.

Two consequences worth knowing. For a SPECIES reference nothing is lost: the
reveal already renders the annotated photo with its diagnostic-mark rings plus the
gallery, and `/species/[slug]` carries the full guide. For a COARSE reference
("Crab", "Fish") the group-level guide had no other home and is gone with it.
`POST /api/idguide/chat` still exists but now has no caller.

Verified: type-check, 673 unit tests, both linters, CI green on PR #143, then the
whole flow driven on live production (fish-spotter.vercel.app) at desktop and
phone widths, confirming the split holds from rung 1 through the reveal and that
the removed button is gone.

## 2026-08-28: small pinned markers replace the big rings on "How to spot it"

The diagnostic-mark rings on the species-guide photo (`AnnotatedSpeciesPhoto.tsx`)
were a big semi-transparent circle per feature, which read as visual clutter
rather than a clean numbered pointer. Replaced with a single small numbered
marker pinned exactly on the feature's authored centre, no ring. The reference-
photo gallery moved to sit directly below "How to spot it" instead of the foot
of the page (a real photo is the clearest confirmation of what a species looks
like) and got a proper wrapping grid, ~2.6x the old thumbnail size, with a new
`layout="grid"` / `theme="light"` mode on `SpeciesGallery.tsx` (the component
was built dark-first; the light variant fixes what would otherwise be
white-on-white loading/empty/error chrome on the light species-guide surface).
The redundant field-note paragraph now only renders as a fallback for the
handful of species with no annotated diagram yet, since the diagram's own
legend already covers the same visual-ID ground. Merged as PR #144 (`a11adb4d`).

**A real bug surfaced by the redesign, not by the sweep below.** Two marks that
both describe a whole-body or radiating feature (a starfish's "five stubby
arms" and "pentagon outline"; an urchin's overall shape and its all-over fur)
land on the same or near-identical authored centre, because that kind of
feature genuinely has no single correct point. A drawn ring tolerated the
overlap; a solid dot does not; one can fully hide the other. Confirmed directly
in the Gemini grading output: Sea potato's first marker came back "completely
missing from the image", it was sitting exactly under the second. Fixed with a
deterministic separation pass (`separateOverlaps` in both
`AnnotatedSpeciesPhoto.tsx` and `scripts/lib/mark-overlay.ts`, kept in sync by
hand since the script has no import path to the component) that nudges two
close markers apart by a fixed minimum distance, computed purely at render
time so the stored coordinates stay the untouched ground truth.

**Gemini-verified relocation swept all 67 marked species**, run as 5 parallel
background shards (`place-diagnostic-marks.ts --mode relocate --all --slice a:b
--apply`) after the Workflow tool's multi-agent path hit a machine-wide agent
cap from other concurrent sessions; plain parallel OS processes did the same
job with no orchestration overhead, since the actual "thinking" happens inside
each Gemini call, not in an agent's own reasoning. 45 species were already
correctly placed; 18 were corrected and confirmed aligned by an independent
re-grade. Along the way, found and fixed a live bug in the placement script:
its Gemini caller was still sending `thinkingConfig.thinkingBudget: 0`
unconditionally, which `gemini-3.6-flash` (`.env.local`'s current model)
rejects outright with a 400, silently failing every relocate call. Same
one-retry-without-thinkingConfig fix already shipped in `gemini-vision.ts`,
ported across.

**Three species still need a human look, all content/photo limits, not
placement bugs:**
- **Cushion Star** and **Sea potato**, the whole-body-feature pair described
  above. Legible now (separation fix), but Gemini's strict per-mark grading
  still calls them imperfect since neither mark has a true single point. Would
  need re-authoring the marks (most likely merging the pair into one), not a
  coordinate fix.
- **Velvet Swimming Crab**'s "paddle-shaped rear legs" mark. Tried by the
  automated sweep (5 rounds) and then by hand with a coordinate-grid overlay
  for precision, still never resolved, both "Red eyes" and "Velvety carapace"
  did resolve the same way. The front-facing reference photo doesn't clearly
  show the flattened swimming leg from any angle tried; needs a different
  photo, not another placement attempt.

**A live production collision, worth knowing if this pattern recurs.** Mid-fix
on Velvet Swimming Crab, another concurrent FishSpotter session wrote to the
exact same `DiagnosticMark` rows (a single-transaction update touching a mark
this session had never even queried), overwriting the in-progress fix. Backed
off rather than race it; confirmed via each row's `updatedAt` and the
single-transaction signature that it was a real second writer, not a bug in
this session's own scripts. Separately, `SpeciesGuideContent.tsx`'s edit
turned out to depend on a substantial "grounded species guide" (citations/
provenance) feature that was sitting uncommitted in the shared checkout from a
different session; rather than commit a stale snapshot of someone else's
in-progress work, the redesign was rebased onto that feature once its own
author merged it properly (PR #146, landed independently), so the final merged
diff is only the 5 files above.

Verified: `tsc`, both linters and the full test suite (692 tests) clean on an
isolated worktree build (the primary checkout was under heavy concurrent edits
from other sessions all day), CI green on PR #144 (type-check/lint/tests,
integration against real Postgres, Vercel build), then re-checked directly
against live production (fish-spotter.vercel.app) after merge: marker geometry,
gallery grid, and the field-note fallback in both directions (a marked species
and an unmarked one) all confirmed live.
## 2026-08-28: every species-guide claim traced to a verified open-access source

PRs [#146](https://github.com/christian-pebl/FishSpotter/pull/146),
[#148](https://github.com/christian-pebl/FishSpotter/pull/148),
[#149](https://github.com/christian-pebl/FishSpotter/pull/149), all merged and
verified on production.

The species guide asserted **920 factual statements** about 72 species and sourced
none of them. It now carries a provenance layer: a WoRMS anchor per species, **339
sources (318 verified)**, and **837 claims (91%) bound to one**, of which **318 have
been confirmed against the passage itself**. Sources are FishBase 95, WoRMS 78,
MarLIN 70, **45 peer-reviewed papers**, plus FAO catalogues, SCOS, BTO, PlymSea, BHL
and institutional guides.

**What a reader sees.** A small numbered marker beside a claim opens a card naming
the source, where in it, and the sentence the claim rests on, with a link out. It
opens in place; the first version was an anchor to the foot of the page, which on a
phone loses the reader's place and never says which of six sources is the relevant
one. The numbered bibliography stays at the foot with publisher, licence and
last-checked date. Where a source CONTRADICTS the app the marker says so rather than
rendering a clean citation: **142 claims are in that state** and are editorial work,
not code.

**Two identity traps, both hit, both now guarded.** MarLIN's common-mussel page names
plaice AND dab in its body, so a body-containment match bound two flatfish to a
bivalve; the test is now the page's own `<title>`. FishBase's `FoodItemsList.php`
renders its heading from the URL's genus/species but its rows from the stock code, so
a constructed URL returns a page headed "Food Items - Pollachius pollachius" listing
freshwater African tilapia prey; `refs:diet` only ever follows the link FishBase
itself publishes. A third trap: a page `<title>` test structurally REJECTS
peer-reviewed papers, because a paper's title names its finding, not the species, so
journals verify through Crossref instead.

**Corrections this surfaced, all live before today.**
- The depth tile was computed from OBIS occurrence records and told the public a grey
  seal is "usually seen at ~0 m", which is the depth of the OBSERVER (an air-breather
  is recorded at the surface by construction). It now reads a STATED range from
  FishBase, MarLIN or SCOS for 62 species, and shows nothing for the 10 where no
  source states one. `summariseDepths` refuses a band with no spread or with under
  10% record coverage.
- **The created / enhanced / harmed farm classification is withdrawn**, and with it
  the with/without-farm toggle. Not one of the 21 "created" assignments survived a
  check against the literature: 10 were contradicted by their own source, 9
  unconfirmed, 2 unsourced. `FARM` is now empty with the reasoning in place and a test
  that fails if the field returns. **The "farm builds 21 of 72 species" headline must
  not be quoted.**
- 58 bindings were deleted for not holding up, including 18 feeding links whose diet
  record was about a different animal (`carcinus` matched inside `Liocarcinus`, a
  different family). The matcher now uses word boundaries and strips FishBase's
  category-label columns.
- 222 stored quotes were opening with FishBase navigation ("Identification keys |
  Morphology | ...") instead of the sentence carrying the claim; 130 more now skip the
  leading meristic counts to start at the prose.

**Also shipped:** an "I eat / Eats me" section per species, walkable hop by hop
through the catalogue and cited where evidenced.

**The pipeline** (`docs/runbooks/ground-a-species-claim.md`): `refs:resolve`,
`refs:verify`, `refs:extract`, `refs:diet`, `refs:merge`, `refs:apply-fixes`,
`refs:apply-depth`, `refs:apply-confirmations`, `refs:clean-quotes`, `refs:audit`.
Two trust levels stay strictly apart: `linkVerified` is machine, `claimSupported` only
ever comes from a passage someone read.

**A defect worth remembering.** #149 corrected #148. The confirmation applier globbed
`/challenge|verify/` and swept in the TRAWL pass's `*-verify.json` files, a different
pass about different claims: it matched 26 pairs by coincidence and missed 28 of the
54 verdicts the adversarial challenger returned, so 28 claims shipped marked as
confirmed when the challenger had rejected them. Root cause was upstream: the confirm
agents were told to write a file, the challenge agents were not, so their verdicts
only ever existed as workflow return values. Files are now read BY NAME, and a shard
with no challenge file cannot confirm anything.

**Not done:** the 83 unbound claims are almost all individual feeding links the
literature does not record (an agent judged 66 of 72 genuinely unsourceable rather
than forcing a family-level match). The 318 confirmations rest on agent reading plus
an adversarial challenge, not human review, and deserve a spot-check before being
quoted externally.

## Minimum clip duration: 69 clips widened to >= 7s (28 Aug 2026)

An audit of every live clip found **57 under 6 seconds, the shortest 1.77s**, which
loops before a spotter can look at it. 31 were the Car-Y-Mor batch, about 60% of that
one export. Not a codec or export bug: the frame ranges in the folder names match the
durations exactly, so the manual tracks were simply cut tight around the animal.

Each was widened EQUALLY either side of its tracked window and re-cut from the raw
footage in one `libx264 -crf 16` pass. For the CYM batch that is a quality GAIN, since
those clips were mp4v and then re-encoded to H.264, two lossy passes over a weak
intermediate. Tooling lives in DesktopML: `reexport_snippets_min_duration.py`,
`refine_min_duration_alignment.py`, `verify_min_duration_recut.py`.

**The 6 second audit threshold was itself the bug.** Fixing the 57 left 16 clips
sitting between 6 and 7 seconds that the sweep never looked at, found only by re-running
the check at the real target. Total re-cut: 69. The new `npm run check:durations` takes
`--min` (default 7) so the bar and the audit cannot drift apart again.

**Alignment had to be measured, not computed.** `clip_start_frame` indexes whatever
video a snip was cut from, and for CYM that was an intermediate
(`CYM_Farm_S_2026-05-27_08-00_wrassepollack00006095`, cut from the raw recording near
frame 6095). Parsing that suffix is always 0 to 10 frames out, varying per clip, so it
only seeds a search window; the true offset comes from matching the snip's own frames
against the raw video at four probe points and requiring the same delta at each. That
gate refused 14 clips, and a second pass scanning candidate sources end to end recovered
every one at 4/4 agreement, so the refusals were the gate working rather than bad clips.
Verification compares each re-cut against the BACKUP of the clip it replaced: if aligned,
`new[pad_before + k] == old[k]` for every k. 69/69 passed, worst frame diff 0.009 against
a 0.06 threshold. Backups in `DesktopML/data/snip_backups_20260828_min_duration/`.

**Padding forced a renderer change (PR #147); without it padding actively breaks a clip.**
`FeedCard` had no way to know how far through a clip a track ran, so it stretched the
track across the WHOLE clip. Right for a tight cut, wrong the moment a clip has padding:
the trace smears across frames the animal was never marked in. Every re-cut point now
carries `t_norm`, its position as a fraction of the clip's duration; `src/lib/trackCoverage.ts`
turns those into a coverage window, solid inside, fading over `TRACK_FADE_FRACTION`
outside. Points WITHOUT `t_norm` return null coverage, so the 91 clips never re-cut keep
their exact previous behaviour. `manualTrackToBoxes` was silently dropping `t_norm` by
copying three fields by name, and manual tracks are exactly what re-cut clips use, so
that alone would have left the fix inert.

Live after the work: **139 of 143 clips at >= 7s**, all 163 H.264. The four exceptions are
the honest limit, not a failure: their source IS the extract
(`KEL33_...twospotgobyandstar.mp4` is 85 frames, the clip itself) and the parent recordings
match at only 1 of 4 probes. KEL33 3.55s, KEL37 4.84s, EXO_3 seal 5.03s, plus one
blocklisted ATLMAR that is not user-visible. The fade was confirmed on production by
driving a re-cut clip's first playback: blank through the lead-in, ramp up, solid across
the tracked window, ramp down, blank through the lead-out, while two never-re-cut clips
stayed fully opaque throughout.

**Sequencing mistake worth not repeating:** the re-cut videos were published BEFORE the
renderer change was on main, so production briefly stretched the new padded clips. Ship
the renderer first, or together.

## 2026-08-29: Eight-plus reference photos per species, and four things wrong with the tool that builds them

The species guide's "Reference photos" grid is how a beginner checks what an
animal actually looks like, and most species had only 5 to 7 photos in it,
several of them unvetted cron pulls. The ask was simple: find more good
open-licence photos, verify them, and get every species to at least eight
besides the curated hero.

**Result: 435 -> 559 gallery photos; 54 of 72 species now at 8 or more, up from
17.** 462 added, 181 dropped, 836 durable rejects added to the blocklist.

Getting there meant fixing the tool first. All four of these were live on
`main`, and none of them announced itself.

**1. The builder was scoring nothing at all.** `gemini-3.6-flash` rejects the
`thinkingBudget: 0` the vision tool sends, so every candidate came back 400.
`build-species-galleries.ts` drops candidates it cannot score and then DELETES
the non-curated rows that were not re-chosen, so those two behaviours compose
into a silent gallery wipe: a real run would have emptied every gallery in the
catalogue and reported a clean `+0 new`. The retry that fixes it had been
sitting uncommitted in a working tree since 22 July while `CLAUDE.md` described
it as shipped. **"The doc says it is fixed" is a claim to check against
`git log`.**

**2. `--dry-run` was writing to a committed data file.** Two preview runs had
already added 144 permanent entries to `photo-blocklist.json` before anyone
looked. The reject-collection step sat above the dry-run early return.

**3. iNaturalist was capped at a single page,** which is the whole reason food
fish could not reach eight. Whiting has 223 research-grade CC observations and
the tool only ever saw the top 40 by votes, which for a food fish are all
dead-on-the-slab catch shots: one teaching-grade photo in the entire sample.
Paging the client took whiting from 3 gallery photos to 8. Depth was the
binding constraint, not the filter.

**4. A wrong-species photo was already serving.** *Atherina boyeri*, the
big-scale sand smelt, was in the *Atherina presbyter* gallery. Commons
`gsrsearch` is full-text, so an exact-phrase query still matches a file whose
DESCRIPTION mentions the target, and the vision check cannot save us here
because it is asked the leading question "is this a good photo of X?" about two
near-identical fish. The file's own title is the identity claim, the same test
the species-reference work settled on for MarLIN and FishBase pages.

### Three guards, each added after it fired for real

This script deletes, so every one of these is load-bearing.

- **HOLD on an unreliable vision pass.** Above 40% unscorable candidates a
  species is left exactly as found. It fired 18 times in the full sweep when the
  photo CDNs started rate-limiting, and those 18 galleries survived intact
  instead of being emptied.
- **Never blocklist a species' entire pool.** 100% rejection is a statement
  about the rubric, not the photos. *Echinocardium cordatum*, the sea potato, is
  a burrowing heart urchin whose entire open-licence record is empty tests
  washed up on a beach, so all 41 candidates scored "dead" and a blanket block
  would have permanently barred the only images of the animal that exist.
- **The congener title check is deliberately narrow, because the first version
  was not.** Genus-match alone refused four files and three were honest: it read
  "Conger eel01.jpg" as the binomial *Conger eel*, a Spanish caption as *Sepia
  com*, and treated *Loligo forbesi* as a different animal from *Loligo
  forbesii*. It now also requires a four-letter epithet, an edit distance of two
  or more, and that the title does not name the target species anywhere.
  Precision went from 1-in-4 to 4-in-4 on the same inputs.

### Wikimedia was shipping archive originals into a grid tile

Turning the Commons pull always-on (it used to fire only when iNat came back
thin, which starved exactly the species that needed a second source) exposed
that Wikimedia rows stored the ARCHIVE ORIGINAL. Those average 1.95 MB and one
conger photo is 14.3 MB at 6000x4000, painted into a tile a few hundred pixels
wide. Rows now hold Commons' own 1280px render: **mean payload 1.95 MB -> 0.27
MB**, that conger 14.3 MB -> 117 KB. Existing rows were repointed via the
Commons API rather than by constructing `/thumb/` paths, because Commons
refuses to render at or above a file's own width and answers 404 or 400, so a
constructed URL is a broken image on exactly the small files where it saves
nothing.

### What is not done, and why

**The Gemini prepayment credits ran out mid-job** (`RESOURCE_EXHAUSTED`, "Your
prepayment credits are depleted"), which is what stopped this at 54 of 72
rather than any property of the remaining species. **Top up at
ai.studio/projects and re-run:**

```
node node_modules/tsx/dist/cli.mjs --env-file=.env.local \
  scripts/build-species-galleries.ts --all --extra 9 --min 8 --pool 120 \
  --assess-conc 6 --species-conc 3
```

18 species sit under 8. Most are only one or two short and were held mid-sweep
by rate limiting, so they should clear on a re-run. A few are genuine
open-source ceilings that no amount of credit fixes, and they were already
known: sea potato (0 gallery photos), sprat (1), Atlantic mackerel (1), poor cod
(2). Red gurnard went 3 -> 2, having had a photo judged unsuitable and removed;
its whole iNat record is 23 observations.

Also outstanding: 45 of 74 Wikimedia rows have no PEBL-hosted WebP derivative,
because `db:backfill-webp` needs R2 credentials that were not on this machine
and uploading to Supabase instead would have split storage further. The 1280px
Commons renders are a reasonable interim.

**Throughput note for the next sweep:** this is client-bound, not
rate-limited. Measured 1.47 assessment/s at concurrency 16 and 3.47/s at 32,
zero errors either way. But 50-way concurrency provoked sustained 429s from the
iNat photo CDN and produced 1597 unscored candidates, so concurrency around 20
is the sweet spot.

### 2026-08-29, same day: the verification pass found a live bug the photo work had walked past

Making the post-sweep verification repeatable (`npm run check:photos`, the
sibling of `check:codecs` and `check:durations`) turned up something the photo
work itself never looked at: **21 of the 72 annotated hero photos had no stored
width or height**, so `AnnotatedSpeciesPhoto` fell back to its
`viewBox="0 0 1000 1000"` default and drew a SQUARE coordinate space over a 4:3
photo. Measured on the live Ballan wrasse page: image 500x375, viewBox
0 0 1000 1000. With `xMidYMid meet` that squeezes every ring into the middle
75% of the frame, so all three markers sat bunched on the fish's head instead
of one on the lips, one on the dorsal fin and one on the body.

That is the "How to spot it" feature, the single most instructional thing on a
species guide, wrong on 21 species. `scripts/backfill-image-dims.ts` already
existed for exactly this and reads the real size out of the JPEG/PNG header, no
API and no cost. `fixed=35 failed=0`; **rows with null dimensions are now
zero**, and the wrasse's three markers land on the three features they name.

The lesson is about where the bug was hiding rather than the bug. Nothing in
the gallery sweep touched dimensions, and no test covered them; the defect only
surfaced because the verification script was written to check the whole photo
record rather than the part that had just been edited. Two of the checks in it
were themselves wrong on the first run and are worth not repeating:

- **A byte-count floor is not an image check.** Failing anything under 5KB
  rejected seven perfectly good rows, because WebP compresses a simple 500x281
  subject to 4.4KB. The check now reads the file's magic bytes, which is also
  the only thing that catches a throttled CDN's HTML error page served under a
  200.
- **A 429 from our own checker is not a broken photo.** Fetching 666 URLs in two
  minutes flagged 46, and all 46 returned 200 when asked one at a time. Commons
  now has a serial, delayed lane.

Left as a warning rather than fixed: two curated hero pins still serve Commons
originals over 900KB (shanny 1.23MB, plaice 1.10MB) because they are `manual`
rows with no WebP derivative, and `db:backfill-webp` needs the R2 credentials
that were not on this machine.

## 2026-08-29/30: every species-guide claim rewritten from a source, and the count that was measuring the wrong layer

The guide made 920 factual statements and could stand behind a third of them.
The 28 Aug grounding pass had bound most of them to a citation, but a citation
is not a reading: only 318 rested on a passage anybody had opened, and the page
carried two disclaimers admitting as much. This session read all 72 species and
rewrote the page from what the sources actually say.

**Result: 935 rendered claims, 935 evidenced, 0 unbound.** 211 claims corrected,
5 removed as unsupportable, 146 diagnostic rings rewritten, 396 diet bullets and
288 fact tiles authored from passages. Both disclaimers are gone, because the
page can no longer be in the state they described. PRs #152, #153, #155.

**Two structural changes, both about where a claim came from.**

The four fact tiles were rendering the Spot It wizard's trait tokens. Those
tokens exist to CUT a candidate list off a short clip: `size` has three values,
`habitat` and `behavior` a short controlled vocabulary. They are good questions
and bad facts. The corkwing wrasse read "Small (under 10 cm)" on a page whose
own cited source gives 25 cm, and the harbour crab read "Medium (10-50 cm)" for
an animal MarLIN gives as 8 cm across, out by five times. Tiles now render short
sourced phrases from `src/data/species-facts.json`; the wizard keeps its tokens,
so the ID funnel is unchanged.

"I eat / Eats me" was read off the 72-node farm food web, so every row it could
show had to be another species we happen to carry. The cod ate three catalogue
neighbours instead of "fish, especially herring, capelin and sandeels", and
twelve species had an empty predator column needing a paragraph to explain that
this did not mean nothing ate them. Now `src/data/species-diet.json`: up to three
broad statements a side, each bound to a published account. The farm-web trophic
tier came off the guide with it.

**What the reading found.** The facts were mostly recoverable. The COMPARISONS
between species were where the guide had invented things, and they are what a
beginner leans on hardest. Pollack's lateral line was "the most reliable split
from bib and cod" when FishBase gives cod a curved lateral line too, so the
contrast was wrong rather than unsourced. Bib's chin barbel was "absent in
pollack and saithe"; saithe has one. Every shag-versus-cormorant comparison came
off both pages. Two errors could have got somebody hurt: the moon jellyfish was
"harmless to touch" (its only source for that is bot-blocked and was never read)
and the blue jellyfish had a "mild sting" when it is as venomous as the lion's
mane.

**The defect that shipped, and the layer it was hiding at.** The claim audit
reported 935 of 935 evidenced while the page was rendering fewer, and nothing
compared the two. `payload.ts` hands the page a claim only if one of its sources
ALSO passed the live-web link check, and `refs:verify` needs the network, so 81
sources added without running it had no verification row and every claim resting
on them was silently discarded: 8 fact tiles and 89 diet bullets. The barrel
jellyfish went live with no depth tile and three uncited diet bullets, on a page
whose whole promise is that everything shown is sourced. The audit was counting
`claimSupported` in the data file; the reader needs `claimSupported` AND
`linkVerified`.

New tooling, in the order it runs:

| Script | Purpose |
|---|---|
| `refs/prefetch-sources.ts` | caches all 353 sources as plain text so verification reads from disk, not the network |
| `refs/fetch_pdf_sources.py` | fetches PDFs as BYTES and extracts page by page; a PDF through `fetch().text()` opens and then reports zero pages |
| `refs/build-briefs.ts` | one brief per species: every rendered claim, the words a reader sees, the local path to each source |
| `refs/apply-proposals.ts` | re-checks every quote against the cached page before writing it; 0 failed across 12 shards |
| `refs/recheck-support.ts` | re-checks the WHOLE catalogue, including keys no stage re-proposes |
| `refs/confirm-by-document.ts` | the hand check the verifier asks for, done mechanically: does the document we downloaded name this species |
| `refs/apply-mark-edits.ts` | writes ring corrections to the DB, dry-run by default, after `refs/backup-marks.ts` |

`src/lib/references/payload.test.ts` is the gate that was missing: three checks
against the payload the page is HANDED rather than the file it is built from.
Before the fix it failed on 8 tiles and 89 bullets.

**Sources that turned out not to be sources.** Mortensen 1927 had been cited for
months; the cached file was the Internet Archive's ITEM PAGE and contained none
of the text attributed to it. One quote checked out against the real scan, one
did not. `recheck-support` found the earlier pass had left ~3% of its passages
unverifiable. Four sources remain genuinely unreadable (three MEPS papers behind
HTTP 401, one dead DOI) and nothing on the page rests on them.

Left deliberately: the food-web page and the workshop deck still carry the old
farm-derived claims, and the species-level `diet:eats` / `diet:eatenBy` keys they
use are still in the reference file, unrendered by the guide.
### 2026-08-30: Claude did the vision instead, and saw things the model could not

With the Gemini prepayment credits depleted, the remaining eighteen short
species were vetted by eye instead. `npm run photos:sheet` composites the same
candidate pool the gallery builder assembles into numbered 5x4 contact sheets,
so a reviewer judges twenty photos in one look; `npm run photos:apply-picks`
writes the reviewed picks back. **Species with eight or more reference photos
besides the curated hero: 54 -> 65 of 72.** 127 photos chosen, 62 durable
rejects added to the blocklist, nothing deleted.

**Seeing every candidate at once catches a class of error the vision tool
cannot.** It is asked "is this a good photo of X?", which is a leading
question, and it says yes about a near-identical relative. Side by side:

- **Five SQUID were sitting in the common cuttlefish pool**, some of them
  tropical reef species, long-mantled and obviously not *Sepia*.
- **A flock of auks** among the common eiders.
- **A comb jelly** among the barrel jellyfish, plus two frames whose actual
  subject is a person holding one.
- **Watermarks**, which no rubric question covered: a photographer's signature
  on several purple heart urchins and horse mackerel, and on one catshark a
  trial-software stamp reading "Protected with trial version".

**Two of the four "genuine open-source ceilings" were not ceilings at all.**
Poor cod was sitting at 2 photos and is now at 13, all live in-situ; it had
only ever been held mid-sweep by rate limiting and never assessed. Barrel
jellyfish went 3 -> 10 once swimming animals were preferred over the
beach-stranded ones that dominate its record.

**The other ceilings are real, and now confirmed by looking rather than by a
score.** Sprat: all 24 candidates seen, exactly one live-in-water photograph
exists, four are terns carrying a sprat, two are Victorian engravings. Atlantic
mackerel: one good live shoal in twenty, the rest catch, kitchen and dockside.
Sea potato: **all 21 candidates are bleached empty tests on a beach, not one
live animal**, which is what a burrowing heart urchin's record looks like. That
last one is an editorial question, not a data problem, and is left for a human:
nothing was blocklisted, because refusing the whole record would bar the only
images of the animal that exist.

### The non-photographic filter had been doing nothing at all

Reviewing the spotted dragonet turned up ten scanned BOOK COVERS and marbled
endpapers among its candidates. Every one is a `.pdf`, and
`NON_PHOTO_EXTENSIONS` already names `pdf`. It never fired because **the
Commons API appends `?utm_source=commons.wikimedia.org&utm_campaign=imageinfo`
to every url it returns**, and the pattern is anchored on `\.pdf$`. So the
filter has been silently inert for `pdf`, `tif`, `tiff`, `svg`, `djvu` and
`gif` alike, for as long as the API has sent that tail. Commons helpfully
renders a PDF's first page as a JPEG thumbnail, which is why they arrived
looking like photographs. Fixed by stripping the query before the test, with a
test pinned to the exact URL shape the API returns.

Also added `FMIB` to the title filter: the Freshwater and Marine Image Bank is
a collection of scanned historical book illustrations, and its filenames carry
no other clue, so two Victorian sprat engravings arrived as
`File:FMIB 43639 Sprat.jpeg`.

## 2026-08-30: the feed opened on an empty half-screen panel, 139 times

Loading `/feed` showed the split screen for a beat before the clip: a
half-height blank sheet, the video letterboxed into the half above it, then a
snap to full bleed. Shipped as PR #157 (`0cee448`) and verified on production.

**The cause was an initial state, not a layout bug.** `FeedCard`'s
`panelCollapsed` was `useState(false)`, so the identify panel rendered expanded
on the server and on the first client paint, and a mount effect then collapsed
it. That effect could only ever collapse: at mount `hasCompletedFirstLoop` and
`userHasExpandedManually` are both false and `myAnswer` has not been fetched, so
nothing ever wanted the panel open in that frame. The open state was pure flash.
The panel read as EMPTY rather than half-drawn because its guess UI is
client-only, so the server had nothing to put inside the sheet it had opened.

**It was not one panel.** The feed renders every card, so the server sent one
open, empty panel per clip and hydration mounted and unmounted all of them.
Measured on live production either side of the merge:

| `/feed` server HTML | before | after |
|---|---:|---:|
| split panels (`aria-modal="false"`) | 139 | 0 |
| resize handles | 139 | 0 |
| collapsed identify bars | 0 | 139 |
| document bytes | 595,941 | 466,810 |

That is 21.7% less HTML on the heaviest page in the app, which lands next to the
29 Aug finding that `/feed` is media-bound; this is the document half of it.

The fix is to make the collapse the initial state rather than a correction
applied after paint. `userHasExpandedManually` went with the effect that read
it: it was already write-only once that effect could no longer open anything.
Opening on an explicit tap or `H` is unchanged, and collapsing still REMOVES the
`--fs-panel-*` custom properties rather than zeroing them, per the split-screen
contract.

### A flash is invisible to every test that waits for the page

By the time the DOM has hydrated the mount effect has already corrected it, so a
Playwright `page.goto` assertion passed throughout this bug's life, and so did
`tsc`, vitest and both linters. The regression guard
(`tests/e2e/feed-first-paint.spec.ts`) therefore asserts against the **server
HTML** via `request.get`, which runs no JavaScript and sees exactly the frame the
viewer saw. It was confirmed red on the old initial state and green on the new
one; a gate never seen to fail is not a gate.

`FeedCard` already carried a comment about this same trap for `isDesktop`, where
a `matchMedia` lazy initialiser desynced hydration. State that the server renders
one way and an effect corrects on mount is a repeat offender in this file, and
worth checking for whenever a component reads the viewport or storage.

### Two traps that each produce a false pass

**The Vercel preview deployment is behind deployment protection.** Curling a
PR's preview URL returns HTTP 200 and a substantial page that is the
`<title>Login - Vercel</title>` interstitial, so every marker count comes back
zero and reads exactly like a clean fix. Check for real page content
(`data-feed-index`) before believing a preview measurement, or verify on
production after the merge.

**`grep -c` counts LINES, not occurrences,** and SSR HTML is one enormous line.
The first pass here reported "1 panel" when there were 139, which understated
the bug by two orders of magnitude and nearly filed it as cosmetic. Count
occurrences properly on minified or single-line output.

### The e2e suite does not run in CI

`.github/workflows/playwright.yml` gates the `e2e` job on a `POSTGRES_PRISMA_URL`
repo secret. It is not set, so `check-secrets` resolves `has-db=false` and the
whole suite, including the new spec, is skipped on every PR. The guard is real
but currently local-only. Setting that secret would switch the suite back on.

Locally the suite also has 13 failures that reproduce identically on unmodified
`main`: a dev-only CSP-blocked `va.vercel-scripts.com/script.debug.js` trips
every `nav-smoke` "no console errors" assertion, plus a flaky axe navigation
race on `/leaderboard`. They are not regressions.

## 30 Aug 2026: metrics drill-down, a date range and a day-by-day trend per card

`/admin/metrics` was a wall of ten totals over a hard-coded 30-day window, and
the only way past it was a 90-day CSV. Every card now opens into its own
day-by-day chart, and the whole page is scoped by a range picker (7 days, 30,
90, 12 months, all time, or two dates).

**The range lives in the URL** (`?range=90d`, or `?range=custom&from=..&to=..`),
so the server renders the numbers that were asked for on the first paint, an
admin can bookmark a view, and the CSV export carries the same range instead of
a fixed 90 days. `src/lib/metrics/range.ts` is the one place that parses it;
`query.ts` is the one place that queries it. The screen and the spreadsheet
cannot drift.

**Presets are calendar days inclusive of today, not a rolling N x 24h window.**
That is deliberate: a card's headline is exactly the sum of the bars in its own
chart, and a rolling window would leave part of the oldest day outside the range
so the two would disagree by a few counts. Verified against the live database:
every figure the old page showed is reproduced exactly (89 spotters, 1,913 clip
views, 503 IDs, 1,485 watch minutes at 30 days).

**Each card also shows its change against the equal-length window before it**,
read from the same single pass over the rows, so "check the trend" does not mean
"remember what it said last month".

Three things the charts refuse to draw, each of which would otherwise mislead a
funder report:

- **A zero for a day with no denominator.** Consensus accuracy on a day nobody
  settled an ID is blank, not 0%.
- **Plain zeroes before the analytics log existed.** The Event log starts 27 Jun
  2026 and only covers spotters who accepted analytics. Those days are shaded
  and labelled on the event-derived metrics, because "not measured" and "nobody
  came" look identical otherwise. The rolling-average line starts where
  measurement starts for the same reason.
- **A sum where the aggregate is not a sum.** Active spotters counts a person
  once per day, so the daily bars add up to more than the range figure; the
  panel says so rather than leaving an admin to find the discrepancy.

Chart is hand-drawn SVG, no new dependency, colourblind-safe (the trend line is
separated from the bars by lightness, not hue), keyboard-scrubbable, and
summarised for a screen reader. 148 tests across the four new modules.

**Files:** `src/lib/metrics/{range,series,format,query}.ts` (+ tests),
`src/app/admin/metrics/{page,MetricsDashboard,MetricRangePicker,MetricTrendChart}.tsx`,
`src/app/api/admin/metrics/export/route.ts`.

## The archive opens into the feed, and the sound toggles go (30 Aug 2026)

Tapping a clip in the archive used to land on `/feed/[id]`, a bespoke player
that shared no code with the feed: a letterboxed `<video>` with browser
controls, a details card, and a type-the-name box. It meant the archive led
somewhere strictly worse than the app's main surface, and a spotter who
answered there hit a dead end with nothing to go to next.

That route now renders the feed itself, ordered so the tapped clip is first and
the rest of the archive follows behind it. Answer, and the next archive clip is
already loaded underneath. `SnippetPlayer.tsx` is deleted.

**The ordering is the whole feature, so it lives in one place.** `/feed/browse`
and `/feed/[id]` both build their query from `src/lib/archive-query.ts`. Two
copies of that `where` and `orderBy` would drift, and the drift would be
invisible: the feed would simply serve a different next clip than the grid
showed, with nothing failing. For the same reason `archiveOrderBy` always
tie-breaks on `id`, because `site` puts a whole deployment in one bucket and
Postgres is free to return that bucket in a different order per query.

Three smaller decisions inside it:

- The grid carries its `site`/`q`/`sort` into each card's href, so a walk that
  starts inside a filtered archive stays inside it. `page` is deliberately
  dropped: the feed runs on past the grid's page boundary.
- `rotateToClip` wraps past the end rather than truncating, so a clip opened at
  the bottom of the archive still has somewhere to go. The walk ends one full
  lap later, on the clip just before the one that was tapped.
- A clip can be absent from the FILTERED list without being gone (a link pasted
  out of a filtered grid, a search that matched the page but not this clip), so
  the route falls back to the unfiltered archive before it 404s.

The admin "who answered what" panel that used to sit under the old player is
not carried over. It never belonged on a public page and `/admin/snippets/[id]`
renders the same component.

**Sound is gone, both kinds.** The "UI sounds" toggle and the correct/wrong/
streak MP3s it gated, and the "Video sound" toggle. The clips carry no audio
worth hearing (a camera on a mooring) and every one played muted by default, so
that toggle only ever offered a worse version of the same clip. Removed:
`src/lib/sounds.ts`, `public/sounds/*`, `VideoSettings.soundOn`, and
`SettingsMenu.tsx` (orphaned dead code, imported nowhere, still carrying a
sound toggle and the retired three-rung speed ladder). `FeedCard` now pins
`video.muted = true` rather than deriving it: autoplay is conditional on muted
and React does not reliably reflect the attribute onto the element on first
render, so a card that came back unmuted would refuse to play.

Removing the sounds toggle emptied the side menu's "Tools" section, whose only
other child (`PwaInstallButton`) returns null on most browsers, which would
have left a stray divider with padding under it. The install prompt is now one
piece of state (`useInstallPrompt`) that the menu and the button share, so the
section renders only when there is something in it.

Naming, all user-facing: "Archive" is **"Video archive"** in the nav, the page
title and the heading; the archive card drops its deployment line (the site,
date and depth carry it); and the species guide's two unlabelled shape classes,
which had been falling through to their raw lowercase keys, read **"Birds &
seals"** and **"Urchins"**.

The Spot It gate was then brought into line: its tile said "Birds & Mammals",
its Rung-2 tile for the seal split said "A mammal", and the coarse commit and
plural nouns said "bird or mammal" / "birds and mammals". The class holds three
birds and two seals and no other mammal, and the underlying trait value is
literally `seal`, so every one of those now says seal.

**That rename had a database half, and it is the reason to check before renaming
anything the gate submits.** `SHAPE_CLASS_COMMIT_NOUN` is not only a label:
`FeedCard` submits it verbatim as `Answer.chosenOption` when a spotter taps
"It's just a bird or mammal". Prod held **two** such answers, from two distinct
users, on the shag clip at Pabay, one short of `CONSENSUS_THRESHOLD_USERS`.
Consensus grouping is strict normalised equality, so leaving them behind would
have started a second camp on the new wording that could never reach threshold
while the first sat stranded at two forever. `scripts/rename-coarse-wildlife-noun.ts`
migrates them (and covers `Snippet.staffAnswer` and `ConsensusEvent`, both empty
here), and is idempotent, so re-running it verifies rather than repeats.

Verified against the live database on a dev server: the feed opened at the
tapped clip, cards 2 and 3 were the next two archive clips in `sort=oldest`
order, and the tail wrapped onto the two clips that preceded it.
`tsc --noEmit`, 779 unit tests, `next lint` and the token lint all clean.

**Archive filter by species, and launch the filtered set as a feed, 30 Aug 2026**
(PR #166). The archive's filter row is now **Species -> Location -> Sort**; the
free-text "Search species, site, deployment" box is gone. A **"Launch feed of
current filtered videos"** button opens the live feed holding exactly the
clips the grid was showing.

The load-bearing finding is what "species" had to be built on. There is no
per-clip species column. `Snippet.staffAnswer` looks like one and is not:
measured against the live DB its only values are `""` (69 of 163 clips),
`Fish`, `Crab`, `Scooter`, `Jellyfish`, `Flatfish`, `Gastropod`, `Starfish`,
`hermit`, `jelly`, `large fish`, `small fish`. Those are shape words, and they
were also the only species text the old search box could ever match.

So the species is **the community's settled ID**, the same leader
`consensus.pickLeaderGroup` pays Pebbles on: most distinct spotters on one
`normalizeForMatch` key, once `CONSENSUS_THRESHOLD_USERS` agree. Two
narrowings on top, both in `src/lib/snippet-species.ts`. A leader only becomes
a filter option if it resolves to a catalogue species, so a clip settled on
`"flatfish"` has settled on a shape and is left out rather than forced onto
one of the three flatfish. And the label shown is the catalogue `commonName`,
never whichever surface form won the vote. That covers 39 of 143 visible
clips across 20 species today, and grows with play; a clip nobody has settled
has no species and is reachable only with the filter cleared.

Both surfaces build the where-clause from `src/lib/snippet-filter.ts`, so the
button cannot promise a set the feed does not deliver, and the feed only runs
the species query when a species is actually requested.

**Collided mid-PR with #164** ("The archive opens into the feed"), which was
open on a rewrite of the same block of `browse/page.tsx` into its own
`src/lib/archive-query.ts`. #166 named the other branch in its own PR body and
proposed the split, and #164 followed it: `snippet-filter.ts` owns the SET
(shared by every feed entry point), `archive-query.ts` shrank to the ORDER
(`archiveOrderBy`, `rotateToClip`). `archiveWhere` was deleted rather than
merged. `/feed/[id]` ended up honouring `?species=` too, so a filtered archive
walk stays filtered, not just a filtered launch.

Two smaller things the filter forced. A filtered feed announces itself
(`FeedFilterNotice`) and carries the only route back to the whole feed, since
five hermit-crab clips and a five-clip site are indistinguishable from inside
the player; it hides while a Spot It gate is open. And the end-of-feed
completion card ("that is all N clips, you have genuinely run out") is
suppressed while filtered, since that claim is true of the whole feed and
false of a selection.

Verified against the live database: `tsc` clean, 787 tests, `next lint` and
the token lint clean, every route checked on a dev server and again on
`fishspotter.app` once #164 deployed alongside it, including a card tapped out
of a species-filtered grid carrying the filter through the walk.

**Archive location filter fixed, with counts, share links, and the farm and
species pages joined up, 3 Sep 2026** (PR #171). Christian reported that choosing a
location in the video archive "only orders the videos", never says how many
were kept, and that "Launch feed of current filtered videos" then plays a
random clip. All three were one bug, and it sat in the parser rather than the
query. The filter row was a GET form, a form submits every control, and
choosing a location with "All species" left alone sent
`?species=&site=Dale+Bay…&sort=newest`. `SnippetFilterSchema` was validated as
one bag, the blank `species` failed `min(1)`, and the whole filter was dropped.
`sort` is parsed separately, so the grid visibly re-sorted while the count and
the Launch link described all 139 clips. Measured live before the fix:
`?site=Dale+Bay…` gave 7 clips, and the same URL with the form's blanks
appended gave 139. The feature had been verified at launch with hand-typed
clean URLs only, which is exactly the path the form never takes.

Both parsers (`parseSnippetFilter`, `parseArchiveSort`) now read one field at a
time through a shared `readSearchParam`: blank means unset, and a bad value
drops only itself. The dropdowns apply themselves on change
(`ArchiveFilterBar`, a client component; the GET form remains underneath, and
shows an Apply button until React has taken over the page, so a reader without
JavaScript, or one quicker than the script, is never left with a change that
goes nowhere). The count reads
"7 of 139 clips match", and both dropdowns carry counts faceted under the other
filter (`src/lib/archive-facets.ts`), so no combination they offer dead-ends.
Every archive URL is built by one dependency-free module,
`src/lib/archive-url.ts`, so a selection has one address with no blank params
and no default sort, which is what makes it shareable.

**Share.** A filtered archive offers "Share this selection": the native share
sheet on a touch device, the clipboard elsewhere, and a visible link box if the
clipboard is refused. The link is the selection's canonical archive address, so
it reopens the same grid with its count and its Launch button. The filtered
feed's notice now links back to that grid.

**Joined up.** A farm page's "See clips from this farm" lands on the archive's
own Location filter (`?site=`) instead of the free-text `q` match, so it shows
the set the farm page itself counts (Câr-y-Môr's farm and control lines are one
site, 52 clips, where the old link showed 36) and arrives with the location
pre-selected and shareable. Old `q` links still work and show as a removable
chip. A species guide gains "See N clips spotters identified as X", from the
same community-settled index the archive's Species filter is built on, so it
never lands on an empty grid, and the archive says under a species filter that
the species is the community's identification.

Verified: 58 new or extended unit tests (parsers, URL grammar, facets, the
filter bar, the share button), 952 in the full suite, `next lint` and the
token lint clean, and `tsc` clean against a Prisma client generated from the
current schema (the shared dev client was stale and reported errors in
untouched files). A Playwright spec, `tests/e2e/archive-filter.spec.ts`, walks
the real flow against the database: pick a location, check the count and every
card's site, launch the feed and read its notice, load the exact URL a
no-JavaScript submit produces, copy a species share link and reopen it.
`playwright.config.ts` honours `PLAYWRIGHT_BASE_URL` so the suite can target a
worktree's dev server.

**Locations carry their seaweed farm's name, everywhere, 3 Sep 2026** (PR #172). People
know the places by the farms (Câr-y-Môr, Algapelago, Kelp Crofters), not by
"Ramsey Sound, Pembrokeshire, Wales, UK", so every surface that prints a
location now leads with the farm: "Câr-y-Môr · Ramsey Sound, Pembrokeshire,
Wales, UK". One helper does it, `src/lib/site-label.ts` (`siteLabel`,
`shortSiteLabel`, `farmForSite`), reading a new `siteNames` field on each farm
in `seaweed-farms.json`, the same file that already maps deployments to farms,
so there is one place to update when a site is added. The site string itself
is untouched: it stays the filter key, the URL param and the database value,
so links and filters keep working and only what a reader sees changes. A site
that is not a farm (Dale Bay, the Pembrokeshire shore sites, the Netherlands
oyster lake) prints as it is.

Applied to: the archive's Location dropdown (options now ordered by that
label, so it reads as a list of farms) and its cards, count line and share
copy; the feed's filter notice; the feed card's place pill, its map dialog and
its screen-reader labels; the clip page's title and structured data; the
landing hero's caption; the profile's recent identifications; the new-clips
email's "from …" line (`shortSiteName` now returns "Câr-y-Môr · Ramsey Sound");
the ID-guide chat's site context; and the three admin views. Unit-tested
(`site-label.test.ts` also proves every farm with clips names a site and no
site is claimed twice); the archive's Playwright spec now checks the cards and
the feed notice print the same label the dropdown offered.

## Colour rescue: every clip re-graded and republished (3 Sep 2026)

The blue and green casts on the feed were libcamera's Bayesian AWB flipping
between two poor solutions at depth: at 15 m the illuminant sits far off the
Planckian locus, the likelihood surface flattens into two shallow minima, and
small scene changes tip it from one to the other. Two facts from scanning the
whole archive shaped the fix. **65 percent of clips (108 of 167) have the red
channel clipped to zero**, 93 to 98 percent pure zeros, every Algapelago and
Blakeney clip among them, so on those clips there is no colour to restore, only
legibility. And **the flip happens between clips, not within them**: only 4 of
165 clips show a frame-to-frame jump over 3 Lab units, so a single white-balance
gain per clip removes it, and no deflicker model is needed.

The pipeline (`DesktopML/colour_rescue_snips.py`, CPU only, no model weights):
hqdn3d denoise first (stronger on dark clips, since every later step amplifies
grain), per-frame channel means smoothed through time, Ancuti-2018 channel
compensation (red rebuilt from green, blue from green where blue is weaker),
grey-world gains from the smoothed means, CLAHE on lightness, a chroma cap set
by how much red the sensor actually recorded, and a mild unsharp mask.

Chosen by blind A/B, twice. Round 1 pitted it against grey-world, Ancuti fusion,
MLLE, the open-source Dive Color Corrector and WaterNet (run on a Modal GPU):
19 of 33 clips preferred it, 7 tied, 5 preferred the original. Round 2 tested
two strengths three-way against the original, un-primed A/B/C labels: the
`gentle` profile (white balance only 75 percent of the way to neutral, more
residual hue kept) **won 33 of 33, unanimous**, and is now the script default.
Super-resolution and diffusion enhancers were ruled out on evidence: the
softness is water scatter rather than a pixel shortage, the app never shows
above 1080p, and every learned upscaler invents detail (bicubic scores 4.6 of 5
on the 2025 Hallucination Score, Real-ESRGAN 2.8 to 3.3), which is exactly the
wrong failure mode for a species-ID product.

**Published to all 163 live clips** via `reupload-snippets-hq.ts --all` (note
`--all` is required: the default skip logic only migrates hosts, and everything
was already on Supabase, so a plain run silently no-ops). Verified with
`npm run check:codecs` clean before and after, plus a live check of the feed and
the archive grid. Three source clips in the raw G: archive turned out corrupt
(moov atom missing) but a DB query confirmed none are live rows, they are
superseded duplicate exports of footage that already has a working version.

Findings, the three research briefs, metrics and the full decision trail:
`implementation/2026-09-03/colour-rescue.md`.

## Live metrics API: a public headline endpoint, and the roundup made findable (7 Sep 2026)

Asked for "an API so we can always fetch live metrics", the first finding was that one
already existed: `GET /api/metrics/summary`, token-gated, built 1 Aug 2026 and still live.
It was invisible in practice. `CLAUDE.md` never mentioned it, no skill called it,
`METRICS_TOKEN` was in Vercel but not in the local `.env.local` (so every call from this
machine returned 401), and `npm run db:stats`, the local fallback, had been dropped from
`package.json` by PR #146. There was no one-line way to get the numbers for an email or a
newsletter, which is how figures end up typed from memory.

Shipped: `GET /api/stats` (`src/lib/public-stats.ts`), a public, no-token JSON of the
landing-page figures (clips, species, identifications, spotters, sites, farms with clips,
farms monitored, farm names, countries) with a `definitions` map, CDN-cached five minutes,
CORS open, 120/hour per IP behind the cache, aggregate counts only. The farm roll-up is
pure and tested (`public-stats.test.ts`, real catalogue sites as fixtures so a site rename
fails in CI rather than in production). `db:stats` restored. `CLAUDE.md` gained a "Live
metrics API" section, both routes in Key Files and `METRICS_TOKEN` in the env block. A
machine-level `fishspotter-metrics` skill walks the three paths (public, token, local CLI)
and refuses to estimate. Verified before the PR: tsc, 969 tests, lint and lint:tokens
clean; on a worktree dev server the route returned both headers and the live numbers
(139 clips, 72 species, 660 identifications, 78 spotters, 8 sites, 5 of 6 farms with
clips; Kaly has no clip on the feed yet, which is why the payload separates
`farmsWithClips` from `farmsMonitored`).

Still open: paste `METRICS_TOKEN` into `.env.local` (or rotate it in Vercel and redeploy),
and the remote-session network allowlist for `www.fishspotter.app` from the 1 Aug plan.

## The split opens in its final orientation, and the feed mounts seven cards instead of 139 (7 Sep 2026)

Reported from a laptop and a landscape tablet: tapping a clip opened the identify panel as a
phone bottom sheet, with the clip squashed into the top half, and a beat later it re-laid
itself out as the docked side panel. On every open, and on every clip as you moved through
the menu. Measured with a per-frame recorder on the production build: two to three painted
frames of the sheet (`--gate-bottom: 56%`, video 1280x352) for 80 to 100 ms, then the docked
layout (`--gate-left: 36%`, video 819 wide), on 1280x800 and 1024x768 alike. The docked panel
also slid in on the sheet's y-axis, because that was the framer `initial` it had been given.

The cause was `useDocked()` starting `false` and asking `matchMedia` in a mount effect: the
hydration-safe pattern, and a wrong first frame for anything mounted by a tap. The stored
panel size had the same shape (36% first, the viewer's own width a frame later), and the
frame was published from a passive effect, so the clip resized one paint after the panel
appeared. `FeedCard` carried two more copies of the pattern, one of them (`isLg`) read by
nothing.

Shipped:

- `src/lib/useMediaQuery.ts`: `useSyncExternalStore` over one shared `MediaQueryList` per
  query. Server and hydration render false; anything mounted after hydration reads the real
  match on its first render. `useDocked`, `FeedCard`'s `isDesktop` and the dead `isLg` all
  moved onto it (139 cards used to hold 278 media-query listeners between them).
- `src/lib/split-screen.ts`: the stored size and the frame are stores too, with boolean
  selectors (`useSplitOpen`, `useSplitDocked`) so a resize drag re-renders nothing that only
  needs open/closed. `FeedPlayer` used to re-render every card per drag frame. The frame is
  published from a layout effect, and the clip inset (`--gate-left` / `--gate-bottom`) is
  written ONCE on the document element from the measured panel, in pixels, instead of by 139
  per-card window listeners writing a percentage. That also fixes a real overlap: at 768px the
  panel is clamped to its 20rem minimum (320px) while the inset was 36% (276px), so the panel
  lay 44px over the clip. Now 0px at 768, 900 and 1280.
- The feed mounts a `FeedCard` only within `RENDER_WINDOW` (3) of the active card; every clip
  keeps its full-height section, so scroll positions, snap points and the keyboard/observer
  navigation are untouched. A guest guess whose card is no longer mounted is carried in on
  signup by `drainGuestAnswers` (`src/lib/guestAnswers.ts`, the queue moved out of
  `useCreatureQuiz`), skipping the mounted ids so nothing posts twice; failures on the
  network or the server are put back in the queue.
- Snippet stills go through Next's image optimizer (`src/lib/thumbnail-src.ts`): the feed's
  poster, sharp still and blurred backdrop share one 1080-wide WebP of about 10 KB instead
  of the 170 to 560 KB archive JPEG (170,713 to 10,592 bytes on the first clip measured).
  `images.minimumCacheTTL` is 30 days, since every image URL is immutable (`?v=` on stills,
  content hashes on species photos) and the upstream only says `max-age=3600`.
- `/pebbles`: the five whole-table aggregates behind the leaderboard are cached for a minute
  and invalidated by every answer write (`revalidateTag`), so the spotter's own new total
  never lags.

Measured on a local production build, before and after (medians of three):

| | before | after |
|---|---|---|
| Panel open, laptop and tablet landscape | 2 to 3 frames as a sheet, then docked | docked from the first frame, clip already resized |
| `/feed` HTML, raw | 469 KB | 183 KB |
| `/feed` DOM nodes / `<video>` elements | 2,363 / 139 | 338 / 4 |
| `/feed` load event, desktop | 705 ms | 529 ms |
| `/feed` phone, CPU 4x: blocking time | 932 ms (1,412 ms of long tasks) | 378 ms (661 ms) |
| `/feed` phone, CPU 4x: interactive | 2,598 ms | 1,747 ms |
| JS heap after load | 18 MB | 10 MB |

Verified: tsc, 990 unit tests (17 new: first-render contracts for the hooks, the guest drain,
the thumbnail URL), lint and lint:tokens clean; `tests/e2e/split-orientation.spec.ts` (new,
records frames and asserts the sequence, since a settled-state check passes throughout this
bug's life) and `feed-first-paint.spec.ts` green on both Playwright projects.

Found and not changed: the 3 Sep colour-rescue re-upload ran from a checkout without the
29 Aug `cacheControl` fix, so every live clip and still still serves `max-age=3600` (a HEAD
says `no-cache`, a GET says 3600; the probe object uploaded from the current code stored
`max-age=2592000`). Re-uploading 163 clips is a deliberate production job for the colour-rescue
tooling, not a side effect of this PR. Sentry's `_optionalChain` build warnings (248) are
identical before and after.

## Every live clip and still now caches for 30 days (7 Sep 2026, later the same day)

Christian asked for the media cache re-upload flagged by the benchmark work. All 326 live
objects (163 clips, 163 stills) served `Cache-Control: max-age=3600`: the 3 Sep colour-rescue
re-upload had run from a checkout that predated the 29 Aug `storage.ts` fix, so every
object carried the supabase-js default, and a repeat visitor re-downloaded the archive
every hour. A HEAD on these objects says `no-cache` whatever the metadata, which is why the
29 Aug fix was believed to have taken effect.

Shipped: `scripts/fix-media-cache-control.ts`, run against production. It re-puts the
identical bytes with the driver's 30-day header, changes no URL and writes no database row,
so nothing needed a `?v=` bump and a browser holding the old copy just gets a 304 carrying
the new header. Three fences on the one dangerous step: bytes from the local colour-rescued
mirror only when their MD5 equals the live ETag (one mirror clip did differ from what was
live, and 34 more turned out to differ or be absent), otherwise a download used only when
the length and checksum match; and an origin-side read-back after each put that requires
the new header and an unchanged ETag. 33 larger clips had multipart ETags (`<md5>-2`,
`<md5>-3`), which are the MD5 of the part MD5s rather than of the content; the script
reproduces those from the usual part sizes, and all 33 verified (27 from the mirror, 6
from a download). Result: 323 re-put, 3 already done from the rehearsal, 0 failed, about
1.97 GB uploaded in under ten minutes across two idempotent passes.

Verified afterwards: an origin sweep reports 326 of 326 at `max-age=2592000`;
`npm run check:codecs` still says all 163 clips are H.264; and full GETs of the feed's own
media URLs serve `public, max-age=2592000` through the CDN.

Two Supabase facts worth keeping. An upsert onto an existing key DOES update the
object's metadata, but the CDN in front of the public endpoint keeps serving the old
header for a while afterwards (Supabase purges it, but not synchronously), so the first
rehearsal reported a correctly updated object as failed until the read-back moved to the S3
`HeadObject`. And the S3 protocol's `CopyObject` honours `MetadataDirective: REPLACE` only
when the copy creates a new key, so there is no server-side way to rewrite a header in
place; the bytes have to travel. The S3 protocol authenticates with the project ref, the
anon key and the service-role JWT as a session token, and unlike the public endpoint it
does not rate-limit a tight loop of reads.

## Every feed clip has a 720p rendition, served only to the phones that need it (7 Sep 2026)

Christian asked for the 720p renditions flagged as the next win in the load-performance
benchmark: every live clip was 1920x1080, 3.4 to 10.5 Mbps, ~8.8 MB for a ~7 second clip,
and most feed viewing is a phone that cannot show more than a few hundred CSS pixels of
width.

Shipped: `scripts/lib/video-rendition.ts` encodes a 720p sibling of every clip (CRF 20,
slow preset, no audio, frame-count-verified against the source so the bbox/manual-track
trail never desyncs), a setting chosen by SSIM measurement (0.983-0.991 at CRF 20 on three
real clips) and picked deliberately conservative for an app whose "Spot It" flow needs
small diagnostic features legible. `src/lib/video-rendition-select.ts` decides who gets
which file: desktop keeps the full 1080p master unconditionally, since that is where a
docked panel and comfortable zoom make careful identification more likely; a phone, which
cannot show 1080p detail regardless of which file it downloads, gets the 720p rendition
once one exists. `scripts/sync.ts` now generates the rendition for every future export
automatically, from the local master file already on disk; `scripts/generate-renditions.ts`
did the one-time production backfill.

Published to all 163 live clips: 163 of 163 now have a rendition, 0 failures. Measured
against the live objects directly: masters total 1817.4 MB (avg 11.2 MB), renditions total
458.2 MB (avg 2.9 MB), a 3.97x reduction in what a phone downloads per clip.
`check:codecs` still reports all 163 H.264.

**A real bug was caught by the benchmark script written to prove the feature, before it
shipped.** The first implementation chose the rendition from the split screen's own
`useDocked()` hook, whose server default (assume not-desktop) is free to be briefly wrong
for layout, CSS costs nothing to correct before the next paint. A `<video src>` is not
free: the browser fetches it the instant the server HTML is parsed, before React runs, so
a real desktop visitor's active card downloaded the SD rendition AND the 1080p master,
exactly double the bytes the feature exists to save. Fixed with a server-side
User-Agent guess (`src/lib/device-guess.ts`) seeding a media-query call kept separate from
`useDocked()`, so the server HTML already asks for the right file; verified with `curl -A`
against both a desktop and an iPhone User-Agent, and with a new benchmark script
(`npm run bench:clips`, request-level, real device descriptors) before and after the fix.

Verified: tsc, 1001 unit tests (7 new), lint and lint:tokens clean; `bench:clips` against a
local production build confirms a real desktop context requests only the master and a real
Pixel 7 context requests only the rendition. Full record, including the wrong-first-draft
numbers, in `implementation/2026-09-07/load-benchmark.md` and CLAUDE.md's "720p feed
rendition" section.

## 2026-09-08: verification emails that never came, and a page that tells the story

Prompted by the first proper piece of user feedback, from a new spotter: (1) they kept
being asked to "resend verification", pressed it, and never received anything (spam and
trash checked); (2) the identification flow is "really slick, pleasant for novices"; (3)
they could not find "the story of this project" anywhere and wanted to know whether it is
a partnership between PEBL, WWF and the farms, and who uses the data for what.

**What was actually wrong with the emails.** Three things, all in code, none of them a
typo. `sendEmail()` returns `{ ok: true, skipped: true }` when SendGrid is not configured
and `{ ok: false }` when SendGrid refuses a message, and no caller read either: the
resend endpoint answered 200 regardless, and all three resend buttons said "Email sent"
on any 2xx. So a deployment with no `SENDGRID_API_KEY` or `EMAIL_FROM_ADDRESS`, or a from
address SendGrid has not verified, produced exactly this report, with the only evidence a
line in Vercel's function logs. Second, the signup email was fire-and-forget
(`void sendVerificationEmail(...)`) inside NextAuth's `authorize()`; on a serverless
runtime an un-awaited promise can be frozen with the function the moment the response is
written, which loses the first email even when the provider is fine. Third, no figure
anywhere counted verification links requested against links clicked, so nobody could see
delivery failing without a person writing in. This session's network policy blocks
`www.fishspotter.app`, `api.sendgrid.com` and DNS, so which of the two production causes
applies (unconfigured, or an unverified sender) could not be checked from here; the
change makes both visible in one click and stops the app lying in either case.

**Shipped.** `src/lib/email/outcome.ts` is the result contract: `sendOutcome()` /
`wasSent()` are the honest reading, and every surface that says "check your inbox" now
uses them. `POST /api/auth/verify-request` and `POST /api/auth/forgot` answer **503** with
a message that names `hello@pebl-cic.co.uk` when nothing can be sent (checked before the
rate limit, so five honest 503s never become a 429; for forgot it is the same answer for
every address, so it leaks nothing). The signup email is awaited. A resend no longer
retires earlier links (a slow first email's link used to be dead by the time it arrived).
The verify route no longer moves `emailVerified` on a second click. Guest claim reports
`emailSent` and the prompt says how to finish by hand when it is false. New
`VerificationHelp.tsx` puts "give it a minute, check spam, or email us and we will verify
you by hand" under every resend button, and "Could not send" replaces "Email sent" when
nothing left. `/api/health` reports `email: configured | unconfigured`. New
`/admin/email`: sender config (names, never values), verification links requested vs.
clicked over 7 and 30 days with a verdict (`src/lib/email/verification-stats.ts`, pure;
a click is a consumed token whose owner's `emailVerified` was stamped in the same moment,
so the tokens the old resend retired never count), and a test send to the admin's own
address that quotes SendGrid verbatim on a refusal. Runbook:
`docs/runbooks/transactional-email.md`, including the SQL to verify a spotter by hand
when they have written in from the account's address.

**The story page.** `/about`: real footage from PEBL's cameras, exactly as filmed; PEBL
CIC builds and runs it; the monitoring is a National Lottery Climate Action Fund project
with WWF; the six farms host the cameras; and what identifications are used for (crowd
consensus at three agreeing spotters, anonymised species records for PEBL's monitoring
and UK marine biodiversity science, engagement figures to the funder only with analytics
consent, never sold). Every claim is one the landing page, farms page, privacy policy or
LIA already makes. It is in the side menu as "About the project", because the one
existing telling of the story was a paragraph on the landing page, and a signed-in
spotter never sees the landing page (the middleware sends them to `/feed`); also linked
from the landing footer and "About PEBL" card, the farms page, the account page and the
sitemap. `.env.example` now shows the real from address and site URL.

Verified: `tsc` clean, 1020 unit tests (19 new: sender against a stubbed `fetch`
covering unconfigured / accepted / 403 refused / network error / preview catch-all, the
result contract, and the delivery figures), `lint` and `lint:tokens` clean. Not verified
from here, for the network reason above: the production env vars, SendGrid's sender
authentication, and DNS. The order to check them in is the runbook's TL;DR.

## 2026-09-09: the shape gate stopped cutting itself off at row one

Reported from the live feed with a screenshot: the "What shape is it, roughly?" gate was
showing **four shapes and nothing else**. Fish, flatfish, crab, jellyfish, then clean empty
space and the action buttons. Starfish, snails, cephalopods, urchins and the birds-and-seals
tile were all there in the DOM, one scroll away, and effectively did not exist.

**Why it looked finished.** The panel is a resizable bottom sheet, and its tile area is
whatever is left after the header and the pinned footer. Dragged to its minimum (which is
where the reporter's phone had it) that remainder came to almost exactly one row of compact
tiles, so the grid was being cut at the end of a row. That is the one place a grid must never
be cut: a row boundary with space under it does not read as "there is more", it reads as
"that is all of them". Measured on the production build at the stored 34%: **1 row, 4 tiles
visible of 9**.

**The fix, in `TileGate` so all three rungs get it.** The panel now reserves two rows of
tiles plus a 26px band of the third, whatever the sheet has been dragged to, and a "Scroll
for more" line sits under the grid while anything is still below the fold. Same build, same
stored 34%: **2 rows, 8 tiles, and a visibly cut-off third row**; the sheet grows from 34% to
46% to pay for it.

Three things worth keeping in mind if this area is touched again:

- **The floor is measured, not guessed.** `chromePx` is the card minus its scroll area, so it
  is the real header + footer + padding whatever they happen to contain, and the row height
  comes off a rendered tile, so a compact silhouette row and a 4:3 photo row each size
  themselves. Hard-coding either number would have gone stale at the next chrome change. The
  arithmetic is pure and unit-tested (`tileAreaFloorPx`); the measuring is not, because jsdom
  reports every box as zero and such a test would pass against a panel showing nothing. It is
  verified instead in a real Chromium against a production build.
- **The cue is under the grid, not over it.** The first cut floated a gradient across the
  bottom of the tile area, and it dimmed the last line of the tile it covered ("squid,
  cuttlefish, OCTOPUS") in order to explain a row nobody was struggling with. It also holds
  its space when hidden: the line is inside the measured chrome, so a cue that mounted and
  unmounted would change the floor and jog the whole panel each time you scrolled to the
  bottom and back. Confirmed: panel is 385px at the top of the grid and 385px at the bottom.
- **No screen-reader twin.** Every tile is in the accessibility tree and reachable by Tab
  above the fold or not, so nothing is hidden from a screen reader and "scroll for more"
  would be noise. It must also not become a second `aria-live` region: the dialog already has
  one, and two polite regions in one dialog race each other (the first cut of this shadowed
  the rule-out announcer and broke its test).

The drag is deliberately untouched. Pulling below the floor simply stops shrinking, as
hitting `MIN_HEIGHT_PCT` already does, and the dragged-to value is still stored, so a rung
with fewer tiles really does go that small. The clip behind resizes off the measured panel
rect, not the stored percentage, so it tracks the floor without being told about it.

Verified: `tsc` clean, 1047 unit tests (5 new), `lint` and `lint:tokens` clean, and the
before/after numbers above taken from a real Chromium at a Pixel 7 viewport driving a
production build, plus the desktop docked layout confirmed unaffected (no floor applied,
all three rows already fit).

## 2026-09-15: SendGrid had refused every email since early August; sender moved to Resend

**Found by a live reproduction.** A new spotter's 7 Sep message ("I keep getting asked to
resend verification and never get anything") was answered by #180, which made the app honest
about a send it could not make but could not see WHY production was failing. On 15 Sep
Christian signed up with `craig@pebl-cic.co.uk` and got nothing either. The database put a
date on it: three accounts had ever verified an email, the last on 22 July, and none of the
17 verification links minted in August and September was clicked. A sandbox-mode request
(validated by SendGrid, nothing delivered) with the production key and sender got SendGrid's
answer: `401 {"errors":[{"message":"Maximum credits exceeded"}]}`. SendGrid's free plan had
become a 60-day trial; the account was created 4 Jun, comment notifications still arrived on
1 Aug, and nothing left after that. The pre-#180 code caught the 401, logged it to Vercel and
turned it into "Email sent", so six weeks passed with no signal but a support email. The
restricted "Mail Send" key cannot read the account, so the plan status was never visible
from the app side; the timeline is what dates it.

**What shipped, in order.**

1. **#180 merged and live at 18:59 UTC**: `/about`, the honest 503s, the `email` field on
   `/api/health`, `/admin/email` with the test send.
2. **Two accounts verified by hand** per runbook section 6: the reporting spotter (who wrote
   in from the address on the account) and `craig@pebl-cic.co.uk`.
3. **The sender moved from SendGrid to Resend** (this entry). `send.ts` posts to
   `https://api.resend.com/emails` (`from`, `to[]`, `subject`, `html`, `text`, `reply_to`;
   a 200 carries `{ id }`, a refusal carries `{ statusCode, name, message }`), `client.ts`
   reads `RESEND_API_KEY` instead of `SENDGRID_API_KEY`, and a new `formatSender()` builds
   the RFC 5322 from line, quoted only when the name carries punctuation. The #180 result
   contract is untouched: a 403 (domain not verified) or 429 (Resend's 2 req/s or the free
   tier's 100/day, 3,000/month) is `failed`, never `sent`, and `send.test.ts` now pins the
   quota case by name, because that is the failure SendGrid hid. Copy on `/admin/email`, the
   test email, `.env.example`, `src/lib/env.ts`, the `CLAUDE.md` env block and the runbook
   all name Resend; the privacy policy's processor row is Resend (US company, EU sending
   region) and its date moved to 15 Sep 2026.

**Why Resend and not a paid SendGrid plan.** The app sends about one email a day; a monthly
plan for that is poor value, and Resend's free tier is a year of volume. The June 2026
objection to Resend, that it needs an MX record and Wix's DNS editor could not add one,
ended when `fishspotter.app` moved to Cloudflare DNS.

**Finished the same evening, and verified.** `fishspotter.app` was added in Resend (region
Ireland) and its three records (DKIM TXT on `resend._domainkey`, MX and SPF TXT on
`send.fishspotter.app`) were added in Cloudflare as DNS-only, each read back from Cloudflare's
authoritative nameserver; Resend marked the domain Verified at 20:24 BST. Vercel Production
turned out to hold a `RESEND_API_KEY` already, left from a June attempt, so `/api/health` read
`"email": "configured"` the moment #182 deployed. The end-to-end proof: a password reset
requested on production for `christian@pebl-cic.co.uk` landed in that inbox, not spam, from
`noreply@fishspotter.app` six seconds later. The spotter who reported the fault was replied to
with the `/about` link. The inherited key has full account access and is being swapped for a
sending-only one. The privacy policy's Resend row was then checked against Resend's own DPA
(last updated 27 Aug 2026): its UK transfer safeguards are the UK Addendum to the 2021 SCCs and
Resend's certification under the UK Extension to the EU-U.S. Data Privacy Framework, and the
row now names both and the contracting entity (Plus Five Five, Inc.).

## 2026-09-16: the prize could not be claimed by anyone, so the rules are now shown and the links re-sent

**What was wrong.** A spotter's reply with prize ideas prompted a production check of the one prize
there is (2,000 Pebbles for the Seasearch guide). No public spotter had ever cleared the claim gate.
The one guide sent had been recorded by hand, and its winner's email was still unconfirmed, so the
button would have refused them. Across 95 public spotters: 38 accounts with a real address had never
confirmed it, including five of the top six by Pebbles (the sixth is a guest); only one had spotted on
the five separate days the gate requires; and the card said none of this until a spotter reached
2,000, then offered one generic line. 32 of the 38 were guests who had saved their progress with an
email and never received the "set a password" link, so they could not sign back in either.

**What shipped.**

1. **The rules, visible from the first Pebble.** `src/lib/prize-requirements.ts` turns the gate into a
   checklist (confirmed email, five spotting days, spread over 14 days) using the same constants and
   the same new `measureActivity()` as `isPrizeEligible`, so the card and the claim route cannot
   disagree; a test sweeps inputs to prove it. The trust score is still never shown: when it is the
   only thing left the card says "almost there". The account row carries its own action, "Send me the
   link" for an unconfirmed address and "Add my email" for a guest, which opens the existing save
   prompt (now also mounted on `/pebbles`). Signed-out visitors see the conditions in one sentence
   under the offer.
2. **Setting a password confirms the address.** `POST /api/auth/reset` now stamps `emailVerified`
   when the link is used, because the link was mailed to that address. Never on the admin domain,
   where a confirmed address is admin, and never by moving an existing stamp. So a guest who saves
   their progress needs one email and one click, not two of each.
3. **The set-a-password email says what it is.** The guest-save link used the reset template, "we
   received a request to reset the password", on accounts that had never had one. It now has its own
   wording (`PasswordResetEmail` `variant="setup"`), sent through a new `sendAccountSetupEmail`
   dispatcher.
4. **The catch-up send** (`/admin/email` section 4, `src/lib/email/verification-backlog.ts`). Every
   non-guest account with no confirmed address gets one fresh link with a short apology: a
   set-a-password link (3 days) if it has no password, otherwise a verification link (7 days). An
   admin previews both emails, chooses who gets one and presses send; the page sends one account per
   request, 600 ms apart, stops after two refusals, and the server re-decides every account, with a
   24-hour cooldown against any recent link. Runbook section 8.
5. **Copy.** The verification banner and the account page now say a confirmed address is what prizes
   need.

**Not done here.** The catch-up emails have not been sent; that is an admin action once this is live.
The gate's numbers (five days, 14-day spread, trust bar 40) are unchanged. They were designed as
anti-gaming rules and whether to loosen them is a product call, now easier to judge with the rules in
view.

---

## 2026-09-16: Children on FishSpotter, made safe and legal

**What came to light.** The prize catch-up send the same day went to ten US school addresses, one
a pre-K to 8th grade school. All ten were guests who had saved their progress with an email, and
guest mode had never asked anyone's age. A read-only count found 129 of 135 accounts with no age on
record. Children use FishSpotter, very likely including US under-13s, so COPPA applies alongside the
UK Children's Code, and the "13 and over" rule the privacy policy stated was not enforced.

**Decisions (Christian, 16 Sep).**

- Under-13s may play; a parent's consent unlocks saving and prizes.
- Age is asked before the guest username.
- Accounts with no age are hidden until they answer.
- Prizes go to UK addresses only.
- The existing experience should barely change for adults, and parents get a short, smooth path.

**What shipped.**

1. **One set of age rules**, `src/lib/age.ts`, called everywhere:
   - under-13s get a generated nickname, never give an email, are never named publicly, cannot
     comment, and get no optional email, analytics or AI chat;
   - 13 to 17s are private by default and get no streak reminders;
   - unasked accounts are treated as possibly children.
2. **The age question** (`AgeBandPicker`), neutral by design, in three places:
   - first on the guest start screen;
   - on signup, where "Under 13" now leads to nickname play instead of an error;
   - once for every existing account without an age (`AgeCheck`, mounted in the layout, answerable
     but not dismissable).

   `POST /api/account/age` stores it once. An under-13 answer removes the account's email,
   password, pending links, social sign-ins, comments and usage events at once, and swaps a
   typed display name for a generated nickname.
3. **Parental consent**, COPPA "email plus" (`src/lib/parental-consent.ts`, new `ParentalConsent` and
   `ParentAccessToken` tables):
   - the child asks from the save prompt or the prize card (`AskParentDialog`);
   - the parent reads the notice and decides with one tap on `/parent/consent/[token]`;
   - a confirmation email repeating the notice follows a day later from a new daily cron;
   - `/parent/manage/[token]` lets the parent sign the child in on a device, download their data,
     withdraw, or delete;
   - `/parent` explains everything and emails a manage link.

   Tokens are hashed, short-lived, single-use where it matters, and rate-limited.
4. **Public naming** needs a declared 13+ age and the setting on. This covers the leaderboard, its
   JSON API, profile pages (which now 404 for anyone not publicly named) and comment names. The
   leaderboard headline still counts every spotter.
5. **Prize**:
   - `prizeGate` is shared by the checklist and the claim route, and adds the age, UK-address and
     parent rules;
   - the card shows the new steps and states UK-only posting at the claim button;
   - claims email staff (`prize-notify.ts`);
   - the desk shows the parent's address, never a child's, and holds claims missing an age or a
     parent's OK;
   - new `/prize-rules`.
6. **Retention**: the `child-data-retention` cron (05:00 UTC) sends due confirmations and deletes:
   - unanswered requests after 14 days;
   - expired links;
   - prize consents 90 days after posting;
   - under-13 accounts idle for a year.
7. **Legal and records**:
   - privacy policy: a summary for young spotters, a Children section, and the written retention
     policy;
   - terms: all ages, and a Prizes section;
   - `docs/compliance/children.md`: the requirement-by-requirement record, security programme and
     open items;
   - DPIA section 8;
   - review sections on both Online Safety Act assessments, awaiting re-adoption.
8. **Staff**: `/admin/children` shows age groups, parent requests (addresses masked) and saved
   accounts not yet asked, with school-like domains flagged.

9. **CI was not running the database tests.** The integration job's
   `--testNamePattern=""` swallowed the first file path as a name filter, so the prize-desk suite
   never ran and every other test was reported as skipped, while the job stayed green. The flag
   is gone, the new consent suite is listed, and a follow-up step fails the job unless all three
   files ran with nothing skipped.

10. **The ten school addresses: a notice, then removal** (Christian's call, replacing "delete them
    now"). `/admin/children` gains a sender in the same pattern as the catch-up on `/admin/email`:
    preview to yourself, tick recipients, confirm, then one request per account, spaced, stopping
    after two refusals. The email (`AgePolicyNoticeEmail`) says the rules have changed, explains the
    new process, and gives the date the address comes off the account, 14 days on. It never asks
    for an age or says which answer keeps what. `User.ageNoticeSentAt` records the send. The
    child-data job removes the address on that UK date (`isRemovalDue`, so the 05:00 UTC run lands
    on the morning of the stated day, not the day after; a test walks every hour across the
    October clock change). Removal uses the same code as an under-13 answer (`child-contact.ts`):
    unasked or under-13 accounts lose comments and usage events too, 13+ keep them. Told accounts
    are never sent account links again. Verified locally end to end against a mocked mail API:
    the right recipients, names and date, stamps only on accepted sends, nothing on refusals.

11. **`npm run db:enable-rls` had been broken since 28 Aug.** The repo-wide dash sweep
    (`cc94eb1`) turned two `--` comment lines in `prisma/rls.sql` into `-`, a SQL syntax error, so
    the script failed for everyone. It surfaced at this deploy: the two new tables were created
    with RLS off and stayed that way for a few minutes, empty, before the fixed script ran (all 23
    production tables protected). The CI integration job now runs the real script against its
    throwaway database on every PR.

**Deploy order.** The schema change is additive (two tables, `User.ageDeclaredAt` and
`User.ageNoticeSentAt`). Run `prisma db push`, then `npm run db:enable-rls`, before the code goes
live, because the new pages and the prize route read the new tables.

**Still open** (`docs/compliance/children.md` section 11):

- a solicitor's review;
- a phone number for the COPPA notice;
- director sign-offs;
- the prize closing date and staff exclusion;
- sending the school-address notice from `/admin/children`, then checking Resend for bounces.

## 2026-09-28: the first clip froze after sign-up, and Next could leave an empty screen

Reported: start a new account, skip the welcome tour, and the first clip is frozen.

**What was happening.** Picking a username on the guest gate signs the spotter in and
refreshes /feed. The refreshed page is shuffled on the new user's id instead of the anonymous
cookie, so every card moved under the viewer. The browser kept the clip being watched in view
at its new position, while the IntersectionObserver that picked the active card settled on a
card that had only slid past during the reorder. The card on screen was then `inert`, had no
video attached, and ignored taps: a frozen still behind the tour, still frozen after Skip. The
tour was never the cause; it is just what the spotter was looking at when it happened.

The same fault had a second trigger. Next on a reveal moves the answered card to the back of
the feed 500 ms later. The observer read `data-feed-index` off the moving card, which by then
named the end of the feed, and made it active. The clip on screen went inert and the cards
around it unmounted: an empty dark screen on the very first Next.

**The fix** (`FeedPlayer`, with `src/lib/feed-stage.ts` and two helpers in `feed-ordering.ts`):

- The feed keeps the order it opened with through a refresh of the same feed
  (`keepFeedOrder`). Fresh data still lands on each clip, new clips go on the end, and a track
  the refresh did not re-send is kept, so the clip on stage does not re-centre. `/feed` keys
  `FeedPlayer` on its filter, because "Show all" is a soft navigation that keeps the page
  mounted and would otherwise have carried the filtered order into the full feed.
- The active card is read from the scroll position and held by snippet id, never from an
  observer. After any reorder, a layout effect puts that card back in view before paint.
- An answered card is never moved while it is on stage, and waits for the scroll to Next to
  settle. On a desktop-height card that scroll outlasts the 500 ms delay, and moving a card
  mid-scroll made it land one card too far, silently skipping a clip.

**Verified** in Edge against local production builds and a throwaway local Postgres (no
production writes), at 390x844 and 1280x900. On `main`: after the guest gate and Skip the
active card was index 1 or 5 while index 2 or 7 was on screen, and the first Next made card 11
active over a blank screen. With the fix: the clip being watched keeps playing through sign-up,
tour and Skip (skipped at 300 ms and 1.5 s); four Nexts in a row each land on the next clip,
playing; scrolling down and back up, and the arrow keys, always leave the card on screen
active; "Show all" opens a fresh feed at the top. `bench:load`, `bench:phone` and
`bench:split` are unchanged within noise (`implementation/2026-09-07/load-benchmark.md`).
`tsc` clean, 1173 unit tests (15 new), `lint:tokens` clean.

Not in this change: commit `8eac70e` on the unmerged `fix/feed-video-autoplay` branch fixes a
different freeze (a rejected `play()` that is swallowed, so a card can sit on its poster with
no play button) and has never reached main.

**Live 29 Sep 2026** (PR #186, `a4a674a`). Checked on the live site with anonymous visits
only, because an account cannot be created there for a test. The exact guest sign-up path was
verified on local production builds, not on production. On the live 139-clip feed, at phone
and desktop sizes, the first clip plays at once; five cards down, five back and the arrow keys
always leave the card on screen active and playing; and "Show all" from a filtered feed opens
a fresh feed at the top.

The build before the deploy failed that last check, in the one run made before the merge.
"Show all" left the viewer on card 27 with card 20 active and no video, an empty screen. The
feed stayed mounted, so the browser kept the clip in view as the list changed around it while
the active card went to a different one. That is the same fault as the frozen first clip,
reached without an account. Production numbers are in
`implementation/2026-09-07/load-benchmark.md`.

## 2026-09-29: a clip the browser refuses to start no longer freezes on its poster

A spotter reported on 11 Aug 2026, on Firefox, Vanadium and Edge: "videos occasionally won't
play until I scroll down and back up again". The fix was written that day (`8eac70e`) and
verified, but it sat on the unmerged `fix/feed-video-autoplay` branch and never reached main.
Found again while fixing the first-clip freeze, and re-applied by hand here, because FeedCard
has changed since (the play/pause controls split `videoPaused` from `autoplayBlocked`, and
clips now play a 720p rendition on phones).

**What was wrong**, all in FeedCard's playback effect:

- Only a `NotAllowedError` earned the tap-to-play overlay. Every other refusal was swallowed,
  and the commonest one, `AbortError`, left the clip frozen on its poster with no control.
- Up to three `play()` calls raced on one element (at once, from a `canplay` listener, and
  from the `<video>`'s own `onCanPlay`). Overlapping requests are what produce `AbortError`.
- Nothing retried. Only the card becoming active again re-ran the effect, which is literally
  "scroll away and back".

**Now**: one attempt at a time, never before the element has a frame, retried on `loadeddata`
and `canplay`, and ANY refusal shows the overlay. A later successful retry clears it through
the `<video>`'s `onPlay`. The effect also re-arms when the source changes (a card leaving the
window loses its `src`; a failed 720p rendition swaps to the master).

**Verified** on local production builds of `main` and of this change, Edge at phone and desktop
sizes, forcing the browser to refuse `play()` with `AbortError`. On `main`, three refusals left
the clip frozen on its poster with no control, every time. With the change: one refusal
recovers by itself; more show the overlay, which stays until the clip really plays. A clip
paused to study a frame stays paused through a seek, because the retries stop once playback
has started (the old `onCanPlay` would have restarted it). The first-clip, Next and scrolling
checks from #186 still pass. `tsc`, 1173 unit tests, `lint` and `lint:tokens` clean.

## 2026-09-29: the first-run tour is a spotlight over the real app, at last

The tour every new spotter sees was still the old modal around `TourPreview`, a hand-drawn
replica of a feed card. It had drifted: it taught the retired multiple-choice picker and showed
a "Reference: Velvet crab" badge, though the crowd is the authority and there is no answer key.
The rebuild (a six-step spotlight over the live app, designed and signed off 28 Aug 2026,
`implementation/2026-08-28/onboarding-tour-revision.md`) was committed to a branch that had
already been merged, so it never reached main. This re-applies it by hand to current main.

What it is: the app is dimmed except one real control, a ghost cursor mimes the tap, and the
spotter makes the real tap. It follows the app through the tour bus (clip, shape, crab
sub-split, candidates, species page or side-by-side, reveal) and ends on the consensus, with
a real first answer and real Pebbles. Focus is deliberately NOT trapped (it inverts the 2 Jun
modal contract, because the coach mark points at controls the user has to reach); Escape skips.

What had to change to land it on today's app:

- **The tutorial clip and the guest gate.** The tour teaches on the velvet crab at Pabay,
  pinned to the front for a spotter who still needs the tour. But a newcomer usually meets the
  tour straight after the guest gate, whose refresh now keeps the feed's order (#186), so the
  pin would have been ignored and the cursor would have pointed at "Crab" over another animal.
  `/feed` now passes the pinned clip as `leadClipId`, and FeedPlayer brings it to the front and
  onto the stage when it first appears (`leadWith`), leaving the rest of the order alone.
- **Anchors on today's components.** The comparison and species panels now render through
  `PanelOverlay` (split-screen refactor), which takes a `tourAnchor` prop; `TileGate` has
  three tile renderers (photo, silhouette, list row) and all carry `data-tour-tile`. The drift
  gate (`tour-steps.test.ts`) knows the new spelling.
- **The August QA scripts are not shipped.** They predate the age question and would create
  test guests in whatever database `.env.local` points at.

**Verified** on a local production build against a throwaway database, Edge, 1280x900 and
390x844, as a newcomer really meets it: anonymous feed, scrolled two clips in, then age,
username, Start spotting, with no reload. The crab comes to the front and plays; all six steps
show on screen; the cursor lands on the Crab and broad-carapace tiles; Done clears it, nothing
blocks the feed, and a reload does not bring it back. Reduced motion passes on both sizes.
Skipping at step 1 leaves the clip playing and tappable. Tab reaches the app as well as the
caption, and Escape skips. The #186 and #188 checks still pass. `tsc`, 1182 unit tests
(9 new), `lint` and `lint:tokens` clean.

## 2026-09-29: the codec gate is actually on main now

`CLAUDE.md` has said since 28 Aug 2026 that `npm run db:sync` HOLDS a clip no browser can
decode (`scripts/lib/video-codec.ts`), and that `npm run db:fix-codecs` repairs one. Neither
was true on main: the gate was committed as `12f37dd` to a branch that had already been merged,
so `sync.ts` had no codec check and `db:fix-codecs` pointed at a file that did not exist. Only
the read-only `check:codecs` had landed, which reports a broken clip after the public has seen
it. The next TRDesk4 export made without ffmpeg on its PATH would have published mp4v clips
that show "This clip didn't load.", exactly as the 52 Car-Y-Mor clips did on 28 Aug.

Re-applied by hand: `video-codec.ts` (H.264 only; warns and fails open when ffprobe is absent;
holds a file ffprobe cannot parse), its tests, the hold in `sync.ts` (`--allow-bad-codec` to
override) and `snip-preflight.ts`, and `fix-unplayable-snippets.ts`.

Verified: on real files the gate passes an H.264 clip, holds an mp4v clip with the reason and
the fix, and holds a truncated file. `npm run snips:check` on a throwaway folder of one of each
reports READY 1, HOLD 1. `db:fix-codecs --dry-run` against production reads all 163 live clips
and finds 0 unplayable. `tsc`, 1188 unit tests (6 new), `lint` and `lint:tokens` clean.

## 7 Oct 2026: staff are emailed when a spotter reaches the prize target

- Two spotters (2,309 and 2,154 Pebbles) sat over 2,000 for weeks without anyone noticing. Staff were only emailed when a spotter pressed Claim, and the claim gate (5 spotting days over 14) meant neither could.
- New daily cron `/api/cron/prize-alerts` (07:30, after consensus-rescore) emails every verified admin "send a prize to these people", reading the same rows as `/admin/prizes`. Logic in `src/lib/prize-alerts.ts` (pure, tested). Unreachable winners (guest, under-18 without a parent's OK, age unknown) are listed once, then again when they become reachable. Claimed rows and PEBL staff are skipped. Stamps on `User.prizeAlertedAt` / `prizeSendableAlertedAt`, written only after an admin inbox was reached.
- `/admin/prizes` now shows "Mark posted" on unclaimed rows PEBL may write to. Posting records the claim row on the spotter's behalf; undoing a staff-recorded posting removes it again.
- Guests over the target now see a prize version of the save prompt after each answer ("You've earned the Seasearch guide, add your email so we can post it"), once per tab and separate from the clip-3 nudge's "Not now". A guest's session lapses 7 days after their last visit, after which the account cannot be signed back into, so the moment they cross is the only chance to reach them. `GUEST_PRIZE_EVENT` in `src/lib/guest.ts`, fired from `useCreatureQuiz`.

## 7 Oct 2026: engagement plumbing, so campaigns, groups and returning guests are counted

From the 7 Oct engagement check (`implementation/2026-10-07/next-steps.md`). Five fixes, no schema change.

- **Campaign tags survive the first click.** `session_start` read UTM tags from the feed's URL, but "Start spotting" is a `<Link>` to `/feed` that drops the query, so not one tagged visit had ever been recorded, the Festival of Seaweed flyer included. The root layout now records the landing page's tags and referrer in memory only (`src/lib/landing-attribution.ts`, no cookie or storage, sent only with analytics consent). Accepting the cookie banner on the feed now logs the session and the clip on screen at once (`CONSENT_CHANGED_EVENT`), instead of waiting for the next swipe.
- **A group can start together.** Starting a guest game shared the 5-per-15-minutes auth budget per address, so the sixth child on a school or venue network got "Could not start just now". Guest starts now have their own budget of 40 (`checkGuestStartRateLimit`). Sign-in, signup and claim stay at 5.
- **Guests stay signed in for 90 days.** A guest has no email or password, so when the 7-day login lapsed the account and its Pebbles were lost and a returning player counted as a new spotter. The cookie now lives 90 days and each token carries its own expiry (`src/lib/session-lifetime.ts`): 90 days for guests, 7 for members and staff, as before. Privacy policy cookie table updated.
- **Watch time stops when nobody is watching.** The tracker counted any time a clip was the active card in a visible tab; clips loop, so one tab left open on 28 to 29 Aug logged 1,151 minutes, 41% of the 90-day total. It now stops 2 minutes after the last input and banks at most 30 s per segment, and the metrics cap one tab at 5 minutes per clip, which also cleans the old rows (`src/lib/watch-time.ts`). The 90-day figure falls from 2,837 to 1,419 minutes.
- **The Atlas number is on `/admin/metrics`.** New top card "Active, last 30 days": distinct spotters with an ID in the 30 UTC days up to each day, PEBL staff excluded, the Atlas OP 3.2 measure (goal 40 by 31 Jul 2027). Also in the CSV (`active_30d_id_spotters`, last column) and the roundup (`reach.idSpottersLast30d`, printed first by `db:stats`), through one shared definition (`countActiveIdSpotters`). Reads 85 on 7 Oct 2026.

Verified: `tsc`, the full unit suite, eslint with the repo config, and `next build` clean. The new metrics code run read-only against production reproduces the hand-computed 85 active and 1,419 capped minutes.

## 11 Nov 2026: the crowd's answer was readable before you guessed

From the 11 Nov estate review. One route, no schema change.

- **What was wrong.** `GET /api/snippets/[id]/stats` returned the full community histogram to anyone who asked, signed in or not, before they had answered. A live clip returned "Ballan wrasse 86%". The crowd is the authority and the consensus payout follows it, so that histogram is the answer, and 2,000 Pebbles win a book. The route's own comment said nobody sees the crowd before deciding; the code only held back the consensus summary.
- **The gate.** The histogram and the consensus state now go only to a signed-in spotter who has an `Answer` row for that clip. Everyone else gets `{ gated: true, total: 0, stats: [] }`, the same shape the client already falls back to when the fetch fails. The app only ever calls this route after an answer, so nothing changes for a spotter. Signed-out visitors still get their reveal from `POST /api/answers/preview`, after they commit a guess.
- **No shared caching on this route.** The old response carried `public, s-maxage=30`. Vercel's CDN keys on the URL and not the cookie (a request carrying a cookie was served the anonymous entry, measured 11 Nov), and it will not cache a response whose `Vary` names `Cookie`. A cached gated body would therefore reach a spotter who had just answered and blank their reveal. Every response is now `private, no-store`. The signed-out path returns before any database query, so it costs a function call and nothing else.
- **Test.** `src/app/api/snippets/[id]/stats/route.test.ts` runs the real handler: no histogram for a signed-out visitor (and no query), none for a signed-in spotter who has not answered, the full payload for one who has, and no response that a shared cache may store. Four of its six cases fail against the old route.

## 11 Nov 2026: a gentler picture lift, and no blurb under Sources

- **Clips looked washed out.** Every clip has two treatments: the colour rescue baked into the files on 3 Sep, and a picture lift the feed adds in the browser on every device that has never touched the brightness or contrast buttons. That lift was written in May for murky, uncorrected footage and was +8% brightness and +8% contrast; stacked on the rescue it read as washed out. Each step is now 4% instead of 8% and the range is 10 steps either way instead of 5, so the default (+1 step) is half the lift it was and the strongest and weakest settings a spotter can reach are unchanged (0.6 to 1.4). A device that had moved the controls keeps its step count, so its picture moves halfway back towards neutral too. `src/lib/videoSettings.ts`.
- **The paragraph under "Sources" on every species page is gone.** It explained how the sources were checked and read as boilerplate; each row's labels and "link checked" date already say it. `src/components/species/SpeciesSources.tsx`.

## 11 Nov 2026: the feed waits for the age question, and the cookie notice stops covering it

From the 11 Nov estate review. No schema change.

- **No video behind the guest gate.** A signed-out visitor meets the age question over the feed, but the feed was already downloading clips under it: measured on production on 11 Nov, 35.7 MB on a desktop and 10.9 MB on a phone in the first 12 seconds, before anyone had chosen to watch anything. The server now tells the feed when it rendered for a signed-out visitor (`holdVideoForGuestGate` on `/feed` and `/feed/[id]`), and the feed leaves every clip's `src` off, shows only the one still behind the gate, and starts the clip when the visitor taps "Just watch for now" or starts a guest game. The decision has to be made on the server because a `<video src>` in the HTML starts downloading before any script runs. Signed-in spotters are never held. The gate and the feed share one module for the dismissal key and event (`src/lib/guest-gate.ts`), so they cannot disagree.
- **The cookie notice no longer covers the age question on a phone.** It is fixed to the bottom of the screen above every dialog, so at 390 px it sat over two of the three age answers, "Just watch for now", "I have an account" and both footer links. An age screen with one answer reachable is not a neutral one. `useModalFocus` now marks `<html>` with `data-modal-open` while any dialog is open (counted, so stacked dialogs work), and the notice is hidden under it. It returns when the dialog closes, and nothing is recorded in the meantime.
- **Measured.** `npm run bench:gate -- <url>` opens `/feed` in a fresh signed-out profile at 390 and 1440 px and reports video bytes fetched behind the gate, gate controls under the banner, and that the clip still plays after "Just watch". Production: 10.9 MB and 35.7 MB, six controls covered on the phone. This branch, local build: 0 MB on both, none covered, and the clip plays after the tap. Starting a guest game as an adult and as an under-13 at 390 px both record the age band and start the clip within five seconds.

## 11 Nov 2026: Next 16 and React 19, and Sentry removed

Framework upgrade from Next 14.2.35 and React 18 to Next 16.4.6 and React 19.3.1, with next-auth 4.24.15, zod 4.6.7, ESLint 9 and Storybook 10. No feature change is intended.

- **Request APIs are async.** `cookies()` and `headers()` are awaited in `/feed` and `/feed/[id]`, and `/admin/metrics` awaits its `searchParams` (left as it was, the date range would have silently fallen back to the default).
- **`inert` is a boolean.** React 19 reads the old `{ inert: "" }` spread as false, which would have let keyboard users tab into off-screen feed cards and the suspended tile grid. `FeedPlayer` and `TileGate` now pass `inert={...}`.
- **`middleware.ts` is now `src/proxy.ts`** (Next 16 rename, same matcher). The signed-in redirect from `/` to `/feed` and the consent-gated shuffle cookie behave as before.
- **Leaderboard cache.** `revalidateTag` now needs a profile; `{ expire: 0 }` keeps the old "expire at once" behaviour, so a new answer still shows on `/pebbles` straight away.
- **The env check logs instead of crashing.** Next 16 re-raises an `instrumentation.ts` error on every request, so one missing variable would have turned every page into a 500 (Next 14 only logged it). `reportEnvAtBoot` in `src/lib/env.ts` logs the problem and the site keeps serving.
- **Sentry removed.** It never had a DSN, so it never sent anything, and its build plugin blocked Turbopack. The error pages still log with `console.error`, which Vercel keeps.
- **Lint.** `next lint` no longer exists, so `npm run lint` is `eslint src` with a flat `eslint.config.mjs` (same rules, token guard included). Four new React Compiler rules from eslint-plugin-react-hooks 7 are switched off for now: they flag 45 spots in working code, mostly "setState in an effect". Two plain `<a>` links to the archive became `<Link>`.

Verified on a local production build with a throwaway database, at 390 px: the age gate for an adult and an under-13 (nickname picker), the clip plays, off-screen cards are inert and Tab never enters one, comments stay hidden until the spotter has answered, a guest is told to make a profile and an under-13 cannot post, and the `/pebbles` total rises straight after an answer. `tsc`, the unit suite, `lint`, `lint:tokens`, `next build` and `storybook build` clean.

## 11 Nov 2026: rate limits hold when Redis is down

Production was found with every rate limit open. The Upstash Redis host in the Vercel env no longer resolves, and `src/lib/rate-limit.ts` allowed any request when Redis failed, so sign-in, guest start, comments, answers and the parent-email caps were all unlimited.

- **A Redis error now falls back to the in-memory limiter** instead of allowing the request. It is per instance, so looser than a shared counter, but every limit holds.
- **Redis is skipped for a minute after a failure**, so a dead host does not add a failed lookup to each request, and the outage is logged once a minute rather than on every call.
- Tests cover the auth limit and the parent-email cap through an outage, and the pause and retry.

The dead env vars still need removing in Vercel, or a new free Upstash database setting up, before the shared counter works again. Until then every request tries Redis at most once a minute per instance.

## 12 Nov 2026: the public snippet API names no clip

Measured on production on 12 Nov: `GET /api/snippets` returned the export folder name (`externalId`), the clip URL and the still URL for all 139 live clips to anyone signed out, and 56 of those folder names carry a species label (`..._wrasse00007270_...`). `GET /api/snippets/<id>` returned the whole database row, which also held `staffAnswer`, the label the clip was exported under. Nothing in the app calls either route.

- **Public callers now get where and when a clip was filmed, and nothing that names it.** The list returns `id`, `site`, `deployment` and `recordingDatetime`. One clip adds depth and position. The fields are a fixed `select` in `src/lib/snippet-public.ts`, so a column added to the model later cannot leak through a spread.
- **PEBL staff (a verified @pebl-cic.co.uk account) still get the full row**, which is what these routes are for now.
- **A hidden clip is a 404 for the public** on the single-clip route. It used to be returned.
- **`private, no-store` on both.** The answer differs by caller, so a shared cache must not keep it.
- Tests run the real handlers against a database double that returns only the selected columns, and check the raw response for the folder name, the label and the storage host.

This closes the API half. The clip URLs a player needs still carry the folder name until the clips are renamed in storage, which is a separate change with its own dry run.
## 12 Nov 2026: the home page paints its hero first

Lighthouse mobile on production that morning: performance 74, largest contentful paint 8.5 to 8.7 s, page 3.1 MB, best practices 79. The page's text painted in 1.1 s. The hero poster, the largest thing a phone shows, came last, because everything else on the page started downloading beside it.

- **The hero clip waits for its own poster.** The video has no `autoplay` and `preload="none"`. Once the poster has arrived and the first frame is on screen, the effect that already paused the clip off-screen starts it. The poster is preloaded at high priority and is the 3:4 region the card actually shows: 18 KB of WebP where the 16:9 JPEG was 52 KB.
- **Photos below the fold queue behind the first paint, at tile size.** `DeferredImg` holds a transparent pixel until the page has painted. Pictures PEBL hosts (the farm tiles, the species thumbnails in the storage bucket) go through the image optimizer at 256 or 384 px: a 292 KB farm hero becomes 7 to 15 KB, and the request is first party. Wikimedia thumbnails step from 960 px to 500 px and load without credentials. iNaturalist photos keep their size, because the next one down looked soft.
- **Three photos were being preloaded ahead of the poster.** React preloads an `<img loading="eager">`, and the species strip marked its first three eager: two were 960 px Wikimedia files of 150 to 180 KB. The strip is below the fold on a phone and a laptop, so every card is lazy now.
- **The drifting silhouettes mount after the first paint.** 18 mask files, about 70 KB, were fetched at high priority for decoration that is 5 to 12% opaque.
- **Fonts: 170 KB to 71 KB, with no visible change.** The wordmark font is a 4.5 KB subset of its ten letters (it was a 97 KB TTF, preloaded on every page). And one arrow character in body text made the browser fetch two Roboto subsets, 54 KB, that do not contain an arrow: Chrome then drew it from the system fallback anyway. A fallback face limited to that character, first in the body font stack, gives the same glyph with no download.
- **Third-party cookie gone.** Wikimedia set one on each image; loading those images without credentials means the browser discards it. The storage host (behind Cloudflare, which also sets one) is no longer contacted from the home page at all.
- **`next.config.mjs`:** the optimizer may read `/farm-media`, `/hero` and `/media/snippets` locally and nothing else. Unset, it accepted any local path, API routes included.

Measured with Lighthouse 12.8.2, mobile, two runs each after a warm-up, same machine and same seeded sandbox database. The first pair of rows is through a local HTTP/2 and brotli proxy, which is how Vercel serves the site; on the old build that rig reproduces production (75, 8.3 s, 3.08 MB against 74, 8.5 to 8.7 s, 3.1 MB).

| | Before | After |
|---|---|---|
| Performance (HTTP/2 rig) | 75, 75 | 97, 97 |
| Largest contentful paint (HTTP/2 rig) | 8.31 s, 8.35 s | 2.67 s, 2.65 s |
| First contentful paint | 1.22 s | 0.93 s, 0.91 s |
| Speed index | 2.67 s, 2.70 s | 1.08 s, 0.99 s |
| Page weight | 3.08 MB | 1.05 MB |
| Best practices | 75 | 96 |
| Third-party cookies | 1 | 0 |
| Performance (plain `next start`, HTTP/1.1) | 77, 78 | 90, 90 |
| Largest contentful paint (plain) | 6.17 s, 5.97 s | 3.67 s, 3.70 s |

The 96 for best practices is 100 less one local-only miss (Vercel's analytics script does not exist off Vercel). The largest contentful paint is short of the 2.5 s target by about 0.15 s. What is left before that first paint is about 200 KB of JavaScript, two thirds of it the framework; the one sizeable piece of the app's own is framer-motion (41 KB), loaded on every page because the header's Pebble bag and side menu import it. Splitting that out is its own change.

Checked against production by screenshot at phone and laptop sizes: the wordmark, the headline and the arrow links are pixel for pixel identical, and the hero poster differs only by compression noise. Read-only on the Vercel preview in a signed-in browser: the hero is the largest paint, three font files load, the clip plays, no image is broken. Lighthouse itself could not be pointed at the preview, which sits behind Vercel's login.

## 13 Nov 2026: no animation library in the first download

The home page's largest contentful paint on a phone was 2.66 s, short of the 2.5 s target by 0.16 s. What was left before the first paint was about 200 KB of JavaScript, and the one sizeable piece of the app's own in it was framer-motion (41 KB over the wire). It was in the download of every page, because the site header imports the side menu and the Pebble bag, and the landing page's step cards used it for a scroll reveal. None of the three is visible on a signed-out visitor's first screen.

- **Step cards: a CSS transition, not `whileInView`.** `landing/RevealOnView.tsx` does the same fade and 24 px rise with one IntersectionObserver: 0.3 s ease-out, 0.12 s stagger, once, at 40% visible, hidden in the server-rendered markup as before. `StepCards` is now a server component. Checked against the old build in Chrome: same start state, no reveal at 20% visible, reveal at 45%, the two stay hidden on a phone until they are on screen, and the timeline agrees within a frame or two (about 20 ms). **One deliberate difference:** a visitor with the OS "reduce motion" setting now gets the cards without the fade, because the app's global `prefers-reduced-motion` rule applies to a CSS transition. The framer version animated regardless.
- **The side menu loads after the first paint.** `Header` fetches it through `useLazyComponent` once the page has painted, or at once if the menu button is touched, hovered or focused. A tap that beats the fetch opens the menu the moment it lands. Opening, the scroll lock, the focus on Close, the focus trap, Escape, the backdrop and the focus return were compared against the old build in Chrome and are identical, first open included.
- **The install offer survives the late menu.** Chrome fires `beforeinstallprompt` once, early, and the menu used to be the thing listening. `src/lib/useInstallPrompt.ts` is now a small shared store that `PwaRegister` (every page, no animation library) arms at hydration; the menu reads from it. Tested with the offer arriving while the menu's code was held back for 4 s: the "Install app" entry is there when the menu opens and its button calls the browser's prompt.
- **The Pebble bag split in two.** `PebbleBag.tsx` is the container (session, total, `pebble-bus`, the link) and stays in the header; `PebbleBagView.tsx` is the animated pouch, fetched only once a spotter is signed in, in parallel with the total, so a guest never downloads it. The link appears only when the total and the pouch are both there, so there is never an empty pill. Checked signed in against the sandbox database: same bag, same count-up (0 to 130) and the same fly-in as before, same one `/api/me/pebbles` and one `/api/streak` call per page load.
- **A guard so it stays out.** `first-paint-bundle.test.ts` follows the static imports of `app/layout.tsx` and `app/page.tsx` and fails, printing the chain, if either reaches framer-motion again. The live feed still loads it up front, where the animation is the product.
- **Nothing looks different.** Header element screenshots, phone (390 px at 2x) and laptop (1280 px), on `/`, `/about`, `/species` and `/feed`: 0 pixels differ between the old build and this one in all eight, and `/`, `/about` and `/species` are also 0 pixels from the live site. (The live `/feed` header is transparent over different footage, so that one cannot match.)

Measured with Lighthouse 12.8.2, mobile, through the same local HTTP/2 and brotli proxy and the same seeded sandbox database as the home page speed change, a warm-up then three runs after, five before:

| | Before | After |
|---|---|---|
| Largest contentful paint | 2.66 s, 2.69 s, 2.68 s, 2.66 s, 2.66 s | **2.37 s, 2.39 s, 2.36 s** |
| Performance | 97 (all five) | **98** (all three) |
| Script bytes in the load | 202 KB | 151 KB |
| Page weight | 1,048 KB | 998 KB |
| First contentful paint | 0.91 to 0.92 s | 0.92 s |
| Total blocking time | 53 to 64 ms | 64 to 86 ms |
| Cumulative layout shift, accessibility | 0, 100 | 0, 100 |

The target of under 2.5 s is met, by about 0.12 s. Chrome's network log agrees: for a signed-out visitor on `/` the framer-motion chunk is requested 35 ms after the first contentful paint on a fast connection and 0.9 s after it on slow 4G with a 4x slower CPU, where the old build requested it before. It is still requested up front on `/feed`.

Two costs, both small. Total blocking time rises by about 15 to 20 ms, most likely because the chunk is now parsed just after the paint, still inside Lighthouse's window (not isolated); it stays far under the 200 ms line. And on a throttled connection (slow 4G, 4x CPU), a tap on the menu button in the first second after the page becomes interactive waits for the menu's code (4.1 s from first tap to open against 3.1 s before, measured at the earliest possible tap); after that first second it is instant.
## 12 Nov 2026: a clip's address no longer says what is in it (code; nothing migrated yet)

A clip was stored at `<bucket>/<export folder name>/snippet.mp4`, and for 64 of the 163 rows the folder name has a label where a clip number normally sits (`..._wrasse00007270_track_manual_...`). The player has to be handed that URL, so the address gave the species away before anyone guessed.

- **Content-addressed keys.** `scripts/lib/object-keys.ts`: `clips/<hash>.mp4`, `clips/<hash>-sd.mp4`, `thumbs/<hash>.jpg`, where `<hash>` is 24 hex characters of the file's own SHA-256. `objectKey()` takes a kind and the bytes, so there is no folder name for it to carry.
- **Every upload path uses them:** `sync.ts`, `seed.ts`, `add-anjali-clips.ts`, `generate-renditions.ts`, `fix-unplayable-snippets.ts`, `reupload-snippets-hq.ts`, `transcode-to-h264.ts`. The `?v=N` cache-buster is gone (new bytes are a new address) and the objects are uploaded with a one-year cache header.
- **`scripts/migrate-clip-keys.ts`** (`npm run db:migrate-clip-keys`) moves the existing rows. It is a dry run unless given `--execute`; a dry run builds no storage client and reads the rows in a `READ ONLY` transaction. A real run uploads, checks each new URL answers with the same length, writes a log line with the old and new URLs, and only then changes the row. `--rollback` is a database update from that log. `--delete-old` removes the named objects later, 14 days on by default. `migrate-to-r2.ts` is replaced by it: with `STORAGE_PROVIDER=r2` the same command copies the same keys to R2.
- **Tests:** 40, running the real migration logic against a pretend storage, database and log (dry run writes nothing; a truncated upload, a failed upload and a failed row update all leave the row as it was; rollback and clean-up refuse a row that has changed since). The whole write path was also rehearsed against a stand-in storage server and the local sandbox database.
- **Dry run on production (read-only):** 163 rows, 489 objects, 2,479 MB, none already migrated, none failing. Details and the runbook: `implementation/2026-11-12/opaque-clip-keys.md`.
- **Correction carried:** clips are cached for 30 days. The 11 Nov review's "uncached" reading came from a HEAD request; a real GET says `public, max-age=2592000` and `HIT` (CLAUDE.md, Storage provider).

Not done, and needing a yes each: the three-clip run, the full run, and the later clean-up. Before the next weekly sync, the PC's main checkout has to be on current `main`, or new clips go up under their folder names again.
## 13 Nov 2026: a clip's reference answer no longer ships before a guess

Measured on production on 12 Nov: one signed-out `/feed` page load carried 77 clips' `staffAnswer` in its payload, `/feed/[id]` carried them too, and `GET /api/feed?take=5` returned it on every row. Live values are shape words ("Fish", "Crab", "Jellyfish"), weaker than a species name, but the code says the reference is held back until the spotter has answered, and it was not. The reveal read it from the page props, because the stats and preview routes return none.

- **Gone from the page and the public feed.** `/feed`, `/feed/[id]`, the `FeedSnippet` type and `GET /api/feed` no longer select or send it.
- **Sent after an answer only.** `GET /api/snippets/[id]/stats` returns `staffAnswer` and `hasReference` to a signed-in spotter whose answer is saved (the response is still `private, no-store`). Every other response from that route, signed out or not yet answered, carries neither.
- **The reveal reads it from there only.** `FeedCard` takes the reference name from the stats response. If the stats request fails the reference gallery is skipped; it used to fall back silently to the page prop.
- **Guests are unchanged.** `POST /api/answers/preview` still returns `staffAnswer: null`. A guest's reveal never had the gallery (the species it needs comes from `/api/snippets/[id]/probability`, which withholds it until an answer is saved), and that endpoint needs no proof the clip was watched, so it should not carry a label.
- **Tests.** The stats route (no reference signed out or before an answer, present after; none on a 404), the preview route, `/api/feed`, and the page shape of `/feed` and `/feed/[id]` (the database mock returns only the columns a query selects, so a re-added `staffAnswer` fails). Eight of the new tests fail on the old code.

**Verified** on local production builds of `main` and of this change against a throwaway local Postgres (no production reads or writes), Chrome at 390 x 844. Signed out, on `main` the `/feed` payload held a label for each of the sandbox's 6 clips and `/api/feed?take=5` returned it on 5 of 5 rows; with the change both held none. Signed in, answering the clip whose reference resolves to a species: the reveal and its reference gallery (caption and 4 photos) are the same on both builds, with the reference now coming from the stats response. As a guest the reveal is the same on both (no gallery). `tsc`, 1,279 unit tests, `lint` and `lint:tokens` clean.

## 16 Nov 2026: the reveal's two loose ends, and the home page hero reads only its site

Three small things found while reviewing the 12 Nov change that stopped clips shipping their reference answer.

- **A guest's reveal no longer flips to "0 spotters".** A signed-out visitor's reveal is filled by `POST /api/answers/preview`, which grades the guess and returns the community panel. The quiz hook then fetched `GET /api/snippets/[id]/stats` for every card with an answer, and that route answers a signed-out caller with the gated empty body, so the panel dropped to "0 spotters" a moment after it appeared (since the 11 Nov gating of `/stats`). The hook now fetches it for signed-in spotters only, and refreshes from the saved answer if a guest signs in on that card. Checked in a browser against the same clip (3 other spotters' answers): `main` showed 0 and made the stray call, the branch keeps 3 and makes none.
- **The reveal's species photos now reach a signed-in spotter.** They need the reference's scientific name, which came from `GET /api/snippets/[id]/probability` once an answer was saved. That route is cached at the edge by URL alone: measured on production, a request carrying a session cookie was served the same cached anonymous copy (`X-Vercel-Cache: HIT`), so the name never arrived and the gallery stayed empty. The name now comes from `GET /api/snippets/[id]/stats` (`staffAnswerScientific`), which is `private, no-store` and answered-only, and the `StaffScientificResolver` component is gone. `/probability` is now purely the public payload: it no longer reads the session, the answers or the clip's reference. Checked in a browser: signed in with a saved answer, the reveal shows the community panel and the photo gallery, with no `/probability` call.
- **The home page hero reads one column of one clip.** It selected the pinned clip's label and URLs, and the newest 25 clips', to fall back to "the newest clip that names a species". None of that reached the page, but the fallback would have captioned unrelated footage "Velvet crab" and downloaded a full-size master as the hero. The hero is now the pinned clip only (its `site`), and the card is left out if that row is ever missing. One query fewer on each regeneration.

Tests: the hook (five cases, three of which fail on the old effect), the stats route (name returned only after an answer, null when unmapped), the probability route (identical for any caller, no reference), and the home page (what it reads, what it ships, the missing-clip case).

## 24 Nov 2026: web-vitals samples carry their rating

- **The roundup's web-vitals line no longer reads "good 0 of N".** The reporter sent no rating and `/api/vitals` stored none, so all 466 `Vital` rows had `rating` null and the roundup counted none of them as good. The reporter now sends web-vitals' own rating, and the route stores one with every sample, derived from the value with Google's bands (`src/lib/web-vitals-rating.ts`, checked against the thresholds the installed web-vitals exports) so a stored rating always agrees with its value. The roundup rates the old null rows from their value, so they count too. No data was migrated.
- Checked read-only against production on 24 Nov 2026 (466 rows, 13 Jun to 24 Nov): the roundup read good 0 of 177 (LCP), 0 of 172 (CLS) and 0 of 117 (INP); with the old rows rated it reads 115 of 177, 121 of 172 and 80 of 117. The 75th percentiles (interpolated) are LCP 2,988 ms, INP 256 ms and CLS 0.191, each in the "needs improvement" band.

Tests: the thresholds and tally (`web-vitals-rating.test.ts`), the route (six cases, all of which fail on the old route), and a real-Postgres roundup case with null and rated rows mixed.

## 8 Dec 2026: the non-fish type tiles score as their shape class (#237)

- **The "It's just a ..." tiles now map to their shape class.** They save their on-screen noun ("Snail / slug", "Sea Urchin", "cephalopod", "bird or seal"), and `buildShapeClassByForm` mapped none of them, so the 8 Dec analytics review counted 17 live answers as unmatched. The gate labels live in `src/lib/idguide/shape-class-labels.ts`, which the gate, `FeedCard` and the matcher all read, so a renamed tile cannot drift from the matcher again.
- **No visible behaviour changes.** The map only moves `points`, in `matchAnswer` (no caller since Pebbles) and the admin reference editor (which keeps only `isCorrect`). Consensus grouping does not use it, and a test pins that "Sea Urchin" and "urchin" stay separate camps.

## 8 Dec 2026: the analytics tools say what they measure (#238)

- **The confusion matrix anchors each clip on its community leader by default** and pairs the answers that lost to it. The old reference view is behind `--reference`. It used to read `isCorrect = false` as "missed the reference" (since Pebbles it means "missed the leader") and skipped the 69 blank-reference clips.
- **The roundup adds three fields and keeps every old key**, so `/api/metrics/summary`, `/admin/metrics` and the metrics skill keep working. `community.liveClipsWithConsensus` and `community.liveClipsEligibleForConsensus` count clips, where `consensusReached` counts ConsensusEvent rows (it read 143 against 141 eligible). `learning.leaderAgreementRate` names what `consensusAccuracy` measures. Two new caveats say which field to quote, and the `/admin/metrics` card reads "Agreement with leader" (its URL key stays `accuracy`).

## 8 Dec 2026: returning spotters are asked back at a win (#239)

- **The new-clip alert is offered once, at a win** (a First Sighting or a spotter's fifth ID), and only to an account the new-clip cron could mail: not a guest, a verified email, 13 or over, not already opted in. The box starts unticked and closing it never asks again on that device. A species unlock was not used as the moment, because unlocks settle later in the consensus cron.
- **Clips added since the spotter's last visit carry a "New since last visit" marker** and lead the unanswered part of the feed. The last visit is read from the spotter's own answer times (the last answer before a gap of more than 2 hours), so there is no schema change.
- This answers the 8 Dec analytics review, which found the 30-day active figure had fallen from 85 to 34, 78% of spotters were active on one day only, and 1 of 298 accounts had opted into alerts.

## 8 Dec 2026: a newcomer's feed opens with five easy wins (#240)

- **Until a spotter has five IDs, the feed leads with the clearest settled clips**, one per species. A clip qualifies when its leader has at least 3 spotters and 75% of the clip's spotters and resolves to a catalogue species. Clips rank by the Wilson lower bound on that share, and five are drawn per spotter from the eight clearest species. It is one grouped Answer query, cached for ten minutes. Filtered feeds are left alone, and the first-run tour clip still comes first.
- **A chip reads "2 of 5 spotted"** and counts Pebble awards, so a re-guess does not move it. At five it shows "First 5 spotted" for six seconds.
- This answers the 8 Dec analytics review: 44 spotters made one ID and never came back, and 108 left after four or fewer. `difficultyScore` is seeded from apparent organism size, not from how people do on a clip, so about 3 in 10 opening cards could be medium or hard.
- Verified live, signed out: for two fixed `fs.anon_seed` cookies, the first five clips on `/feed` were exactly the picks computed from production data (29 qualifying clips on 8 Dec).

## 8 Dec 2026: the feed's notices sit under the header (#241)

- **The "2 of 5 spotted" chip and the "N new clips" banner moved into the row under the header** (`src/lib/feed-notice-row.ts`, 3.75rem below the safe area). On a phone the transparent header had drawn its menu button and logo over both. A notice says how much of the row it holds through `--fs-notice-left` and `--fs-notice-right` on `<html>`, set before paint, so cards read it in CSS without re-rendering.
- The "New since last visit" marker and the picture controls step down below whichever notice is showing, and the banner steps aside while the Spot It panel is open.
- Found while checking #239 and #240 signed in, on a local production build against a throwaway database.

## 8 Dec 2026: spotters who cannot comment can flag a clip to PEBL privately (#245)

- **Guests, under-13s and accounts not yet asked their age see "Tell PEBL privately"** where the comment composer turns them away. It offers four reason chips (the species isn't in the list, too unclear to call, the trail follows the wrong animal, juvenile or different life stage), and one tap sends. There is no text box. `offersPrivateFlag` is exactly the set `canPost` refuses for who they are, and a test sweeps every age band and guest state to prove the two agree.
- **A `ClipFlag` row holds the clip, the reason and triage fields, and no userId.** `POST /api/clip-flags` reads the session only to check that the sender cannot comment and has answered the clip, with a per-account limit of 20 an hour.
- **Staff see flags in `/admin/comments` under "Private flags"**, grouped by clip and reason. Resolved and Dismiss close a whole group, each group names the tool that fixes it, and open flags count in the Feedback badge. `docs/compliance/children.md` has a row for it.
- The table was pushed to production before merge, with RLS on and no policies (checked). The signed-in flow was verified on a local throwaway database only.

## 8 Dec 2026: sea gooseberry and long-legged spider crab onboarded

- **Two new catalogue species, 75 in all.** The sea gooseberry (*Pleurobrachia pileus*) sits under Jellyfish with a new `comb-jelly` bell form and tile ("Clear ball, shimmering combs", PhyloPic CC0 silhouette). Its first mark says it is a comb jelly, not a true jellyfish, and that it does not sting, because the guide shows the field note only for species with no marks. The long-legged spider crab is a genus-level entry, `Macropodia`, pinned to *Macropodia rostrata* by `fetchName`, because MarLIN says the species are told apart by the spines on the upper shell, which a clip cannot show. It joins the spider tile.
- **Onboarded on production**: photos, a 10-photo gallery each (checked by eye on a contact sheet), three draft marks each placed by Gemini and checked by eye, image metadata and aliases. Every rendered claim is bound to a read passage. Sources are MarLIN 2050, 1971 and 2108, the NI Marine Biodiversity Data Portal, Naturalis, Snorkel Scotland and VIMS, all link-verified on 8 Dec.
- **`refs:resolve` no longer matches a congener's page for a genus entry.** For a `fetchName` entry it used the catalogue key ("Macropodia") as a name, so any *Macropodia* page title passed the identity test. That bound the slender spider crab's MarLIN page as "Long-legged Spider Crab (Macropodia rostrata)". It now uses only the pinned species and its synonyms.
- **Photos on `thumb.wikimedia.org` load.** Wikimedia's API began returning thumbnails on that host in Nov 2026. The CSP allowed only `upload.wikimedia.org`, so 7 European lobster photos and 1 sea gooseberry photo showed as broken tiles. The host is now in the CSP, the 500 px resize and the cookie-free load, and in `check:photos`' slow lane.

## 8 Dec 2026: comparison marks for the four crabs spotters confuse (#247)

- **One new mark each on velvet, harbour, shore and edible crab**, naming what separates it from the crab it is mistaken for. They are "Toothed brow" (velvet), "Three-lobed brow" (harbour), "Green, orange or red" (shore) and "Spine-tipped legs" (edible). All four were approved in the 9 Dec review of every ring.
- **Chosen from live data.** Of 31 settled crab clips, 6 are contested by `isContested`, and every one is a split between these four species. The brief had said 12.
- Every sentence is bound to MarLIN 1175, 1179, 1181 and 1497 and the NI Marine Biodiversity Data Portal velvet crab account, and all 13 quotes were checked verbatim against their pages. Verified live, signed out: all four marks are served and cited.

## 8 Dec 2026: certified fish spotter badge (#244)

- **A "Certified fish spotter" pill on the profile** for spotters whose calls the community keeps arriving at on its own. A spotter holds it with at least 10 species learned (`UnlockedSpecies`), 20 settled clips called and 65% agreement with the leader. Christian signed off the thresholds on 8 Dec. Nothing new is stored.
- **Agreement is measured independently.** Each clip is re-settled without the spotter's own answer, with the same `groupPendingAnswers` and `pickLeaderGroup` the rescore cron pays on. A clip that settles only with their help counts neither way, and three accounts cannot certify one another. Independent agreement ran about five points below plain agreement for the most active spotters.
- Read only against production on 8 Dec, 7 of the 248 spotters with an answer qualified, 4 of whom may be named in public. Verified live, signed out: 4 of the top 50 public profiles show the pill, and none shows the checklist or the agreement rate. The numbered certificates (#252) build on it.

## 8 Dec 2026: crab mark fixes and the European lobster grounded

- **Harbour crab: the duplicate "Paddle back legs" mark is gone.** It said the same thing as "Flattened swimming paddles", so the guide showed two numbered markers for one feature. Deleted on production (all 192 marks backed up first), the other four renumbered 0 to 3, and its orphan claim dropped from `species-references.json`.
- **Edible crab: "Pie-crust shell edge" now sits on the crimped front edge** (0.355, 0.620), not mid-shell beside "Broad oval shell". The Gemini localiser put it mid-shell on both tries, so it was placed by hand and graded on the full set: all four marks "on". Logged in `implementation/2026-06-04/placement-log.json`.
- **Velvet crab: "Red eyes" left where it is.** By eye it sits on the right eye. The grader calls it off because the marker covers the eye it labels, and it calls the left eye off for the same reason, so moving it gains nothing.
- **`place-diagnostic-marks.ts --mode relocate --labels "A,B"`** moves only the named marks and leaves the rest where they are. With `--apply --from-log` it writes the latest matching dry run instead of asking Gemini again.
- **European lobster: its three marks and its field note are now evidenced.** Until now the guide held them back for want of sources. Sources: MarLIN 1171, The Wildlife Trusts (confirmed against the copy read, because the site refuses automated requests), North Western IFCA, the Southern IFCA key species profile and the FAO lobster catalogue (Holthuis 1991). Three phrases no source supports were dropped: "No crab carries claws this size", "under a ledge" and "at dusk". The mark text was changed on production, with the coordinates untouched. Claim audit: 957 of 957 rendered claims evidenced. The lobster's fact tiles and diet bullets are still empty.

## 9 Dec 2026: numbered Certified Fish Spotter certificates

- **Every certified fish spotter gets a numbered certificate with its own species.** The first time a spotter meets the bar in `src/lib/certified-spotter.ts` they are given the next number, and No. 1 to No. 10 each carry a different catalogue animal (`CERTIFICATE_SPECIES` in `src/lib/certificates.ts`): Ballan wrasse, European lobster, Atlantic mackerel, edible crab, Atlantic cod, common cuttlefish, moon jellyfish, common starfish, common octopus, plaice. From No. 11 the list starts again until more art is added. Number and species are stored (`Certificate` table) and kept, even if the spotter's agreement later dips, so growing or reordering the list never redraws a certificate someone holds.
- **Awarded by the daily consensus-rescore cron**, after the clips are settled, and by hand with `npm run db:award-certificates` (dry run unless `-- --execute`). When several qualify in one run, whoever reached ten species first gets the lower number. Staff accounts are never numbered.
- **The profile shows it.** A certificate card under the header (the seal, the number, the species with a link to its guide page, the award date) wherever the profile itself is visible, and the pill reads "Certified fish spotter No. 007". The seal is `src/components/profile/CertificateSeal.tsx`: navy disc, gold lettering, the species as a plain teal silhouette, and a ribbon whose band, stitching, number and diamonds sit on one curve. Six silhouettes are original PEBL drawings in `public/certificate/`; four reuse CC0 and public-domain catalogue silhouettes already in `public/silhouettes/`.
- **Before this deploys, the table must exist:** `npm run db:push`, then `npm run db:enable-rls`. Until then the profile renders without a certificate and the cron reports the award step as an error without failing.

## 9 Dec 2026: certificate holders are told in the app

- **A one-time "You're a certified fish spotter" message on the feed** (`src/components/CertificateNotice.tsx`) shows the holder's seal, number and species, with a button to their certificate on their profile. Each holder sees it once, ever: `POST /api/me/certificate` stamps the new `Certificate.seenAt` as it hands the message over, conditionally, so two tabs cannot both show it (`src/lib/certificate-ping-server.ts`).
- **In the app, not by email.** Of the first seven holders, four were guests with no email address and none had opted in to optional emails, which the privacy policy requires, so an award email would have reached nobody.
- **It never stacks on another message.** It waits for the age question, gives the arrival messages (such as the 2,000 Pebbles prize) a moment to open, and does not ask at all while a dialog is up, so the stamp is not spent and the message comes on a later page.
- **The seal now renders in client components.** Its artwork data moved to `src/lib/certificate-art.ts` and the profile section to `CertificateCard.tsx`, so the message does not pull the award logic or the species catalogue into the browser.
- **Needs `npm run db:push` for the `seenAt` column.** Until then the endpoint answers "no message" and nothing else changes.

## 9 Dec 2026: hard-to-spot clips wait for experienced spotters

- **Clips that many people watch but few answer now go to the back of the queue for newer spotters.** Christian asked for it on 9 Dec: they are harder to spot and are for experienced spotters, so they should not come up early. `src/lib/hard-to-spot.ts` picks them from data, never from a list of ids: at least 15 distinct viewers (consented `clip_view` events) and answers from 15% of them or fewer. On production that day it picked 4 of 165 live clips, the same ones the 8 Dec analytics review named; a typical clip with 15 or more viewers is answered by 47%.
- **Below 20 IDs they sit behind every other unanswered clip, ahead of the answered ones.** They are never removed, so the end-of-feed card stays true, and they are not marked or led as new. From 20 IDs (31 of 248 spotters that day) the feed orders them like any other clip. The tour can still pin its tutorial clip first.
- **The lookup is cached for ten minutes** (`src/lib/hard-to-spot-pool.ts`, like the easy-start pool) and holds nothing back if it fails. A clip leaves the set by itself once enough people answer it.

## 9 Dec 2026: the expert review of every diagnostic ring is applied

- **Christian reviewed all 191 rings on the reference photos, one by one, on a review page built for it.** 187 are approved: 50 as they were, 122 moved or resized onto the feature they name, and 15 placed on a better photo. 4 are removed, with their source claims: two duplicate Lion's Mane rings ("Yellow-brown to red bell", "Mane of fine tentacles"), the Blue jellyfish "Domed, saucer-shaped bell" and the Velvet crab "Paddle-shaped rear legs". The ring positions and removals are database rows, written by a one-off script with every touched row backed up first; this commit carries the parts that live in code.
- **Six species get a clearer ringed photo.** Cod, Spider Crab, Flat Top Shell and Pollack change their pinned photo in `src/data/species-images.json`. Curled Octopus keeps its hero photo and pins the new ringed one beside it (its old ringed photo had been curated by hand, without a pin). Veined Squid already had the picked photo pinned, so it moves to the front. The old ringed photos stay in the galleries, no longer curated.
- **One Veined Squid gallery photo is blocked** (`src/data/photo-blocklist.json`), because it shows an egg mass, not the animal.
- **One clip is hidden from the app for good** (`src/lib/snippet-blocklist.ts`). It was labelled octopus, but 13 spotters answered and none named one. It is on the code list as well as excluded in the database, because the sync mirrors TRDesk4's exclude flag and would otherwise show it again. Its answers are kept. Three other low-answer clips he checked stay as they are.
- **No species calls on clips.** Where the review page asked what a clip shows, the answer is not written anywhere, because the crowd decides.

## 9 Dec 2026: "How big it is", each species drawn at its real size

- **A new card on every species guide with a sourced size** (74 of 75 species): the animal's silhouette at its usual adult size beside an adult hand, 19 cm long, or an adult person, 1.7 m tall, for anything over 60 cm, at one scale. Under it, "Usually about 25 cm long, up to 42 cm." with the same citation markers as the fact tiles, a line on what is measured where it is not nose to tail (shell width for crabs, mantle for cephalopods, bell for jellyfish, test for urchins, disc for brittlestars), and a credit for any outline PEBL did not draw. Nothing is drawn onto the photos.
- **Every figure is read out of a passage the guide already cites.** `src/data/species-size.json` records, per figure, the source and the verbatim fragment of the `trait:size` passage that states it. `npm run refs:size` binds each to that passage as its own `size:typical` / `size:max` claim and marks it supported only when `readSizes` (`src/lib/species-size/read-size.ts`) reads the same number, in the same role, out of the fragment; `true-size.test.ts` repeats that check in CI. 117 figures, all evidenced. The European lobster has no size passage yet and shows no strip.
- **The plaice's usual size is FishBase's common length (40 cm TL)**, not MarLIN's "usual size limit is about 50-60 cm", which is a usual maximum. Found by looking at the plaice strip, and written into the selection rules.
- **Group entries use their representative species and say so**: the spider crabs (Majoidea) are measured as the great spider crab and drawn as a spider crab seen from above, not the Japanese giant crab the Spot It tile uses; Macropodia as the long-legged spider crab.
- **Silhouettes are scaled by the part the source measures.** Each outline carries a calibration (`strip-layout.ts`) saying where that part lies in the drawing, checked in a test against the SVG's own viewBox. Cuttlefish and squid outlines, drawn standing on end, are laid flat. The round-urchin icon's long spines are cropped to their bases, since a real edible urchin's are short. Two calibrations are approximate and say so: the hermit crab (its shell cannot be seen head on, so the span is the crab's front) and the cormorant (bill to tail through a curved neck).
- **A round scale bar (5 cm, 10 cm, 1 m) in the same place on every species**, a band of its own under the ground line at the left, below a drawing stage of fixed height. It replaced a dark line drawn across the measured part, which sat over crabs' shells and jellyfish bells; Christian asked for the bar to stay put and keep off the animal. The length is the longest round step within 40% of the strip (`scaleBarCm`).
- The silhouette rule the Rung-3 grid used moved to `src/lib/idflow/silhouette.ts` so the strip and the grid always draw the same animal. The claim audit now counts the size figures as a surface (1074 claims, all evidenced).

## 8 Dec 2026: the prize is posted anywhere, not just the UK

**Decision (Christian, 8 Dec).** Lift the UK-only rule set on 16 Sep. The Seasearch guide can now go to any address. Many spotters arrive through SciStarter, which is US-based, and before this none of them could claim. The parent's consent for anyone under 18 is unchanged, and it was never tied to the UK.

- **The claim route no longer reads its body.** `POST /api/prize/claim` used to refuse anything without `{ ukAddress: true }`. A page loaded before the deploy still sends that, and it is ignored.
- **A parent agreeing to a prize no longer confirms a UK address.** `POST /api/parent/consent` still accepts `ukAddress` from an old page and records it in `ParentalConsent.ukAddressConfirmed`; new consents store false. No schema change.
- **Every place that said UK only now says anywhere.** The claim line on the prize card, the parent consent page and its yes line, the parent notice and confirmation emails, the staff claim email, the rules summary for signed-out visitors, the admin prize desk (which now reminds staff a parcel leaving the UK needs a customs form), the prize rules and the terms (both dated 8 December 2026), and the children's and DPIA records.
- **Two rule lines, Christian's calls on 9 Dec.** A change that only adds a prize or lets more people claim one now takes effect straight away, rather than after the 28 days' notice the rules promise for other changes; this change is one. And PEBL refunds any import, customs or handling fee a spotter is charged on delivery, against the receipt, since the rules say postage is free. The staff prize desk says the same. Last updated moves to 9 December 2026.
- **Tests.** New route tests for the claim (empty body, no body, the old body, and a spotter still refused by the gate) and for the parent's yes (no UK address, the old body still recorded, and the parent confirmation still required). Four of them fail on the old routes. The prize card test now checks the new line.

## 9 Dec 2026: 29 gallery photos of the wrong animal removed

- **An audit found them.** Every gallery photo linked to an iNaturalist observation (672) was checked against that observation's identification on iNaturalist today, with renamed species counted as matches. 29 show a different species: horse mackerel 9 of 12 (other jack mackerels), dab 8 of 10 (winter flounder, lemon sole), conger 2 (a green moray among them), common octopus 2, cuttlefish 2 (Caribbean reef squid), and one each for sprat, European squid, harbour seal, barrel jellyfish, eider (a hybrid) and pollack (saithe from Nova Scotia).
- **All 29 are blocklisted** in `photo-blocklist.json` so the image refresh never brings them back, and the barrel jellyfish pin in `species-images.json` is removed. The 27 without teaching rings are deleted from the gallery.
- **Still to do.** The lead teaching photos of dab and horse mackerel are among the 29 and carry rings. They stay until a correct photo is chosen and ringed.

## 9 Dec 2026: dab and horse mackerel lead with the right fish

- The lead teaching photos of dab and horse mackerel were a winter flounder from Massachusetts and a blue jack mackerel from Tarifa (the 9 Dec audit). Dab now leads with Bernard Picton's live dab from Forsand, Norway (CC BY), and horse mackerel with a clear side view from Málaga (CC BY-NC). Both pins in `species-images.json` point at the new photos.
- The three rings on each were moved to the new photo and re-placed by eye (Christian delegated the choice and the placement to Claude). The two wrong photos are deleted and stay blocklisted.

## 15 Dec 2026: the photo search can no longer bring in the wrong species

- **Cause of the 29 wrong photos found on 9 Dec.** `fetchPhotosForSpecies` searched iNaturalist with `taxon_name`, which is a loose text match on their side, so a search for horse mackerel returned other jack mackerels and one for dab returned winter flounder.
- **Fix.** The name is first resolved to iNaturalist's taxon id (`resolveTaxonId`, exact name or an exact renamed-from match, so *Liocarcinus depurator* still finds *Polybius depurator*). The search then uses `taxon_id`, and every observation is checked again with `isSameTaxon` before its photos are kept. A name that cannot be resolved returns no photos instead of a guess.
- **Checked live.** Nine species including dab, horse mackerel, pollack, conger and cuttlefish: 12 photos each, every observation re-read from iNaturalist, none of another species. Tests cover the taxon check and the name picking.

## 15 Dec 2026: the photo refresh no longer tops up from Wikimedia

- The refresh used to fill a thin gallery from Wikimedia Commons, which is searched by text with no species or quality check. On 15 Dec that added a catch chart and a duplicate of the dab lead photo. `WIKIMEDIA_TOPUP_ENABLED` in `refresh-images.ts` is now false (Christian's call), so the unattended refresh leaves a thin gallery thin. Commons photos can still be added by hand through the contact-sheet and gallery scripts. Existing Wikimedia photos stay.
