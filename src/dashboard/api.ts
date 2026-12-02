// §10 / W9-W13 — the browser-side client for the server's `/v1/storyline` surface.
//
// THE ONE NETWORK LAYER. The server owns the HTTP contract in the separate `@underload/storyline`
// package (`src/storyline-server.swagger.yaml` there); this module is the dashboard's only
// implementation of it. Components render store snapshots and
// call store methods; neither imports a server module, calls the model provider, opens a harness
// socket, or executes a harness tool. A second transport in the UI would be a second backend, and
// the dashboard is deliberately a client of the Storyline server and nothing else.
//
// Everything the dashboard renders therefore lives here under a name both sides agreed to: the
// method names (T9 imports exactly these), the row/view projections (`StoryRow`, `StoryView`,
// `QueueItem`), and the SSE event names. The record shapes themselves are NOT redefined — they
// come from `src/types.ts` (§4 is normative in name and field), and only the server-computed
// PROJECTIONS are declared here.
//
// PROJECTIONS VS RECORDS: `StoryRow` is not `Story` — it carries the criteria engine's
// rendered strings (`levels`, `progress`, `blocked_on`, §6.7 L-14/W3 "renders as
// `n/m · failing: …` for the current phase only"). The dashboard must never recompute a
// level client-side: W3 owns the engine, and a second implementation would drift from L-14.
//
// ERRORS: every non-2xx response carries `{error: string}` and is thrown as `ApiError`
// with the SERVER's text. This matters beyond plumbing: the 409s are the product's
// sentences — "D-37: pause the Story before editing prose", the L-33 rank refusal on a
// sign-off aimed at a phase the book is not in — and the Author reads exactly what the
// server said (L-13: an explanation, not a log line).
//
// THE EXAMPLE USED TO BE "the Ideas tray still holds 3 proposed Ideas" (L-7a). That refusal is gone:
// `server/api/routes.ts` moved the accept's gate answers into `lock_receipt.signoff_advisories` and then
// dropped the tray from them too ("The Ideas tray is not read here at all any more"), so no route on this
// surface 409s about Ideas. The rule it illustrated stands.
//
// NO `import.meta.env` READ: the root is one constant, `/v1/storyline`, which
// `vite.config.ts` proxies to the gateway in dev. A configurable root would be a second
// source of truth for something the proxy already decides.

import type {
    Cost,
    Criterion,
    CriterionChecker,
    CriterionLevel,
    Chapter,
    Digest,
    Finding,
    Goal,
    Idea,
    LedgerEntry,
    Proposal,
    Revision,
    Run,
    SeedBriefState,
    Story,
    StoryPhase,
    StoryStatus,
    Summary,
    Plotline,
    Task,
    Template,
    PendingKind,
    Trend,
    Verdict,
    // T2 (2026-11-28) — the WORKSPACE knowledge records. `src/types.ts` owns the row shapes (P3: one
    // mirror of the server's §4/§3 vocabulary); this file adds only the read PROJECTION around them.
    // `WorkspaceKnowledgeEntry` is NOT `KnowledgeEntry` (the Researcher's per-Story §3.2 artifact) and
    // not the `StoryKnowledgeTree` below (the 9-section STORY projection on `GET /stories/:id/knowledge`).
    WorkspaceKnowledgeCategory,
    WorkspaceKnowledgeEntry,
    WorkspaceKnowledgeRequest
} from '../types';

/** The one root the UI dials (dev proxy → gateway; see `vite.config.ts`). */
export const API_ROOT = '/v1/storyline';

/** The chunk size the desk asks list routes for; the server caps a chunk at 500. */
export const PAGE_SIZE = 50;

/** A list request's chunk window. Both fields are omitted on the pre-pagination calls. */
export interface PageOptions {
    limit?: number;
    offset?: number;
}

/** SSE topics the server emits (`data:` is the affected story id, empty for workspace-wide). */
export type StreamKind = 'story' | 'runs' | 'queue';

/** Poll cadence for the no-`EventSource` fallback (§10 clients refetch on event; W9). */
const FALLBACK_POLL_MS = 5000;

/**
 * R1 — the key the store's cached lock refusals are filed under, and the pane's lookup reads the same helper.
 *
 * It lives in `api.ts` (not here, not in the contract) because BOTH sides need one spelling: `state.ts` writes
 * `groupLockErrors[groupLockKey(story, group)]` and `SummaryGroupPane` reads it through
 * `story-contract.groupLockError`. A string built in two places is a cache that misses silently.
 */
export const groupLockKey = (storyId: string, groupId: string): string => `${storyId}:${groupId}`;

// ---------------------------------------------------------------------------
// Projections (server-computed; the dashboard renders, never recomputes)
// ---------------------------------------------------------------------------

/**
 * §6.7 L-14 / W3 — the three phase-boundary levels plus the whole-story level, each already
 * rendered as `n/m`, `n/a` (a phase not reached is `n/a`, never `0/n`), or the failing list.
 */
export interface StoryLevels {
    summary: string;
    plotlines: string;
    chapters: string;
    whole: string;
}

/**
 * §10.2 U-1 — one STORIES-panel row. `pending_kind` + `status` drive the two-tone wait
 * (U-1b / L-34); `levels`/`trend` are W3's and W7's rendered output; `active_runs` +
 * `progress` are U-2's "what the crew is doing to it right now" (U-11: prose, not a spinner).
 */
export interface StoryRow {
    id: string;
    title: string;
    phase: StoryPhase;
    status: StoryStatus;
    pending_kind: PendingKind;
    status_reason?: string;
    summary_locked: boolean;
    plotlines_locked: boolean;
    levels: StoryLevels;
    trend: Trend;
    progress?: string;
    blocked_on?: string;
    auto_approve: Cost[];
    active_runs: number;
    completion_proposed: boolean;
    /**
     * T4 / PER-PIECE LIFECYCLE (2026-11-30) — the knowledge shelves whose crew holds are stopped, as the WORKSPACE
     * kind names them (`WorkspaceKnowledgeCategory`: `characters`, `locations`, `items`, `skills`).
     *
     * THE HOLD IS CATEGORY-LEVEL, NOT PER ENTRY. Characters, Locations, Items and Skills each have one independent on/off
     * state: a Stop on a shelf materializes its holds and a Resume on that shelf re-arms only that shelf, so this list
     * is what the rail reads to decide Resume-vs-Stop. The wire always sends an array (`[]` when nothing is held);
     * the desk's row helper defaults it to `[]` so a pre-lifecycle fixture is the honest "no shelf held" frame.
     */
    stopped_knowledge: WorkspaceKnowledgeCategory[];
}

/**
 * T12 — what ONE phase lock did, as the `/lock` response's additive `lock_receipt` (swagger's
 * `PhaseLockReceipt`; the object `server/api/routes.ts:/stories/:id/lock` builds).
 *
 * WHY IT IS ADDITIVE AND OPTIONAL. The pinned client reads the lock response as a `StoryRow`, and every row
 * field is byte-stable across the change — the accept's accounting is a NEW OBJECT beside the row, not a wider
 * row, so a client that ignores it is unaffected. `lock_receipt` is therefore optional on the response type:
 * a body from before the receipt exists is one this client still has to survive.
 *
 * WHY THE THREE OPTIONAL FIELDS ARE OPTIONAL RATHER THAN ZERO-BY-DEFAULT: they are Summary-leg facts. A
 * `plotlines` or `chapters` lock voids no finding, closes no task and starts no phrase, so a `0` there would
 * report a decision the Author never took — absent means "that leg writes no such rows" (L-25b's accounting,
 * recorded from inside the lock commit by `loop/invalidation.ts:lockWrites`). Likewise `phrase_started: false`
 * on the summary leg is a successful NO-OP with its reason beside it, never a failed lock: SINCE S2/R1 THE
 * ACCEPT STARTS NOTHING ON ANY LEG, so the one reason the route prints names the Start verb as the move that
 * opens the next phrase. The arms this field used to answer for — the catalog not carrying Phrase ② (R1), the
 * dial saying classic lane (R11), no Phrase-① text to copy, a start that threw — left the route with its
 * auto-start helpers, which are DELETED rather than parked
 * (`server/api/routes.ts`'s `startPlotlinesFromAcceptedSummary` / `startNarrativeFromAcceptedPlotlines`).
 *
 * T1 / R-T1a (2026-11-28) — `phrase_started` answers the Author's question, not the request's. It is TRUE whenever
 * a Plotlines Phrase row exists at the end of the accept: one this press created, OR one it found already started
 * (the idempotent arm, which now says `true` with a reason naming the row it left alone). `false` therefore means
 * exactly one thing: the row is NOT there, so the book is not in Phrase ②. That is the reading the desk's landing
 * rule and its receipt line both use, and it is why a `true` beside a NON-EMPTY `phrase_start_reason` renders no
 * notice at all — the reason is there to tell "I just started it" from "it was already started", not to report a
 * no-op.
 *
 * THE DESK RENDERS IT, since 2026-11-28 (T4). The surviving reader is the landing proof:
 *   - `shell-binding.ts:lockPhase` → `story-nav.ts:phraseLandingSelection` takes the receipt as the SECOND proof
 *     that Phrase ② opened, so the desk follows the book into Phrase ② even when the projection re-read has not
 *     caught up with the commit that started it — which is what the Author means by "the accept seems to do
 *     nothing".
 *
 * THE RETIRED UNDER-CONTROL RECEIPT (B4-C1, 2026-12-02). The desk used to print a `phaseLockReceiptNotice`
 * paragraph under the phase Accept; that control is gone with the phase coupling, and the copy it carried named
 * buttons that no longer exist, so both the paragraph and its writer were deleted.
 *
 * The confirm line still counts the leftovers off the desk's own phrase read (`summaryAcceptLeftovers`) — that is
 * the BEFORE-click promise; this receipt is the AFTER-click answer the promise is checked against.
 */
export interface PhaseLockReceipt {
    /** The phase the lock closed — the phase the Story was on when the request landed. */
    phase: StoryPhase;
    /** D-36 — the phase's Idea rows the lock deleted, decided rows included. THE ROWS ARE STILL REAL AND SO IS THE
     *  COUNT; what retired on 2026-11-29 is the SURFACE. The desk prints this number as "closed N internal
     *  proposals" (`story-contract.ts:acceptAccounting`) because the Ideas panel is gone from the workspace — a
     *  receipt telling the Author a tray was emptied advertises a place to look that no longer exists. The key
     *  stays exactly as the wire spells it: the count is the point of the clause, and the wire's name for it is
     *  this (`server/loop/types.ts:646`). */
    deleted_ideas: number;
    /** L-7 — the phase the Story moved to; null when the lock IS the completion (L-25a). */
    next_phase: StoryPhase | null;
    /** R3 — findings on the SUMMARY PHRASE the accept voided to `discarded`. Summary leg only. */
    voided_findings?: number;
    /** R3 — queued jobs the accept closed as `wontfix`. Summary leg only. */
    wontfixed_tasks?: number;
    /** R4 / T1 — TRUE WHEN THE BOOK IS IN PHRASE ② WHEN THE ACCEPT FINISHED: either this press created the
     *  Plotlines Phrase from the Summary text the accept just froze, or it found the phrase ALREADY started and
     *  left it alone (R-T1a's truth rule — the field answers "am I in Phrase ② now?", not "did this request
     *  create a row"). `false` means the row is not there, and `phrase_start_reason` says why.
     *  WHICH PHRASE IT REFERS TO: the phrase AFTER the locked phase (`next_phase`), so on a `summary` lock it is
     *  Phrase ② and on a `plotlines` lock it is Phrase ③. The desk only reads it off a `summary` lock, which is
     *  the only lock whose next phrase has a desk surface to land on (T4). */
    phrase_started?: boolean;
    /** `''` when THIS accept created the row; otherwise the sentence the rail shows under a successful accept.
     *  Since R-T1a a `phrase_started: true` body CAN carry a reason — the already-started arm names the row it
     *  left alone — so this field is a CAUSE, never a verdict: the desk reads it only while the phrase is shut
     *  (`story-contract.ts:phaseTwoIsOpen`), and a reason beside a started phrase prints nothing. */
    phrase_start_reason?: string;
    /**
     * S2/R1 (D-6, 2026-11-29) — THE INSTANCE THIS PRESS SIGNED, or `null` when the book had no row of that kind to
     * sign. The route answers `null` rather than omitting the key (a closed contract names its fields in both
     * directions), and the desk prints nothing from it today — it is here so a receipt can be tied to the rail row
     * the Author pressed when a book has several instances of one kind.
     */
    phrase_id?: string | null;
    /**
     * S2/R1 (D-6, 2026-11-29) — WHAT THE TWO REMOVED ACCEPT GATES WOULD HAVE SAID, as lines rather than refusals.
     *
     * THE GATE STOPPED REFUSING. L-7a's undecided Ideas tray and U-16's unmet phase Goal used to 409 an Author's
     * accept; the Goal is the CREW's requirement and an Author's signature outranks it, so the route now signs the
     * instance and returns the sentence it used to throw. `routes.ts:signoffAdvisories` builds it BEFORE the
     * accept's writes (the accept voids the findings and closes the phase's internal proposals, so the same read
     * taken afterwards would answer "clear" about a state the Author pressed through), and
     * `lock_receipt.signoff_advisories` is where it lands (swagger `:1193`, `:1233`, `:3598`).
     *
     * IDEAS (2026-11-29) — AND THE TRAY HAS NO ADVISORY AT ALL. The same change that removed the desk's Ideas
     * surface took the tray out of this list: `routes.ts:4180` says "The Ideas tray is not read here at all any
     * more", and `engine.ts:3887` drops `undecidedIdeas` from the lock's imports. So the field carries ONE
     * possible line — the Goal's — and a desk that recomputed a tray line here would invent an advisory the route
     * never sends (the drift this key exists to prevent).
     *
     * WHY THE DESK MIRRORS IT RATHER THAN RE-DERIVING IT: this file's own preamble forbids a second client-side
     * implementation of a server rule — "a second implementation would drift". Until this key existed the Accept
     * panel printed a LOCAL recomputation (`story-contract.lockCheck`'s reasons) under a heading that read as the
     * route's, which is exactly the drift the rule names: the local list counts the group blockers the route does
     * not, and it used to count the tray the route no longer reads at all. The panel prints THESE lines when the
     * receipt carries them, and `lockCheck` keeps its one remaining consumer — the rail's crew-readiness tick.
     *
     * OPTIONAL, because a receipt from a build before the field answers none, and `[]` is a real answer meaning
     * "the route found nothing to warn about". Absent and `[]` are therefore NOT the same state, and the panel
     * distinguishes them: absent falls back to the local advice, empty prints no warning block at all.
     */
    signoff_advisories?: string[];
}

/**
 * T4 — the accept's receipt, read out of a lock verb's RESULT, TOLERANTLY. It lives in the wire layer because
 * BOTH readers of that body need it: `state.ts:lockPhase` (which files the receipt in the snapshot so the desk
 * can print it) and `shell-binding.ts:lockPhase` (which hands it to the landing rule). Two tolerant reads of one
 * optional field is where a `phrase_started: false` gets invented by one of them.
 *
 * `POST /stories/:id/lock` answers the Story row the desk has always read, and the receipt is an ADDITIVE object
 * beside it (`api.ts:PhaseLockResult`). Three answers have to survive that sentence: a body from before the
 * receipt exists, a body whose `lock_receipt` is `null`, and a body from a phase leg that answers the receipt
 * without the phrase fields. All three mean "this verb produced nothing to report", and all three answer
 * `undefined` here rather than an object with defaulted fields — an invented `phrase_started: false` would put
 * the desk in the "did not start" branch on a server that never stated one, which is the same defect the receipt
 * line exists to fix, wearing the opposite coat.
 *
 * It takes `unknown` because the store's verb surface returns whatever the route answered, and the discriminator
 * here is the nested key itself, never a cast of the whole row.
 */
export function lockReceiptOf(result: unknown): PhaseLockReceipt | undefined {
    const body = result as (PhaseLockResult & { lock_receipt?: PhaseLockReceipt | null }) | null | undefined;
    const receipt = body?.lock_receipt;

    // `phase` is the receipt's own discriminator: the enclosing Story row has a `phase` FIELD, so a body without
    // the nested object must not be mistaken for one, and a nested object without a `phase` string is not a
    // receipt either.
    if (receipt === undefined || receipt === null || typeof receipt.phase !== 'string') return undefined;

    return receipt;
}

/**
 * D-6 (2026-11-29) — THE ROUTE'S OWN SIGN-OFF ADVISORIES, read out of a receipt TOLERANTLY, in one place for the
 * same reason `lockReceiptOf` exists: two readers spelling the same tolerance differently is where an absent list
 * becomes an empty one.
 *
 * THREE ANSWERS AND THEY ARE NOT ALL THE SAME STATE:
 *   - `undefined` — no receipt, a null receipt, or a receipt from a build before the field. The desk has NO server
 *     statement, so the Accept panel keeps the local advice it has always printed;
 *   - `[]` — the route answered, and answered "nothing to warn about". The panel prints no warning block, even
 *     where a local `lockCheck` would still have found reasons. That is the whole point of D-6;
 *   - a non-empty list — those strings, verbatim, and nothing added to them.
 *
 * A non-string member is dropped rather than stringified: a receipt that answered `[42]` is a malformed body, and
 * printing `42` under a heading that says "the route's own advisories" would put words in the route's mouth.
 */
export function signoffAdvisoriesOf(receipt: PhaseLockReceipt | null | undefined): string[] | undefined {
    const lines = receipt?.signoff_advisories;

    if (!Array.isArray(lines)) return undefined;

    return lines.filter((line): line is string => typeof line === 'string');
}

/**
 * `POST /stories/:id/lock` — the Story row the desk already reads, plus the receipt beside it.
 *
 * `null` IS PART OF THE WIRE, not a convenience: §6.3a's response type declares `lock_receipt: PhaseLockReceipt |
 * null`, and `lockReceiptOf`'s own contract names the three answers that have to survive (`null`, an absent key, and
 * a leg whose receipt carries no phrase fields). Declaring only `PhaseLockReceipt` here would make the store's
 * tolerant read a lie about the type it accepts, and a caller that trusts the narrow type gets a `null` it was never
 * told to expect.
 */
export type PhaseLockResult = StoryRow & { lock_receipt?: PhaseLockReceipt | null };

/** §10.2 U-6 — one failing criterion with the smallest change that would clear it (G-2). */
export interface FailingCriterion {
    criterion: string;
    fix_hint: string;
    evidence?: string;
}

/** One Goal level, as the server projects its label, question and criterion set (U-6 / §5.2). */
export interface GoalLevelView {
    key: CriterionLevel;
    label: string;
    question: string;
    criteria: string[];
}

/**
 * The product vocabulary a Story frame carries — every list and default the desk renders that the
 * server owns. The UI does not keep a second copy of these values: the projection sends them, and a
 * test may stand in its own mock (`dashboard/testing/product-values.ts`).
 */
export interface StoryVocabulary {
    finding_costs: Cost[];
    default_auto_approve: Cost[];
    summary_sampling_default: number;
    summary_critics_default: number;
    summary_review_limit: number;
    criterion_checkers: CriterionChecker[];
    goal_levels: GoalLevelView[];
    per_chapter_criteria: string[];
}

/** §5.1 / U-6 — the Goal plus live pass/fail per phase and per chapter (rendered by W3). */
export interface GoalSurface {
    goal: Goal;
    phase_progress: string;
    failing: FailingCriterion[];
    chapter_progress: Record<string, string>;
}

/** U-10a / D-35 — what the dial is currently skipping, and how often the Editor downgraded. */
export interface CostDistribution {
    confirmed_per_cost: Record<Cost, number>;
    downgrades: number;
}

/**
 * U-14 / L-25b — what accepting completion will discard, stated as a count so the Author
 * waves things away with their eyes open rather than pretending they were never raised.
 */
export interface CompletionPreview {
    open_findings: number;
    /**
     * The phase's undecided INTERNAL proposals the completion will close. The key is the wire's (`open_ideas`) and
     * the count is worth printing — L-25b's rule is that the Author sees what goes quietly — but the word on
     * screen is not "Ideas": the surface those rows belonged to is gone, so
     * `story-contract.ts:completionDiscardSentence` names them internal proposals and keeps the number.
     */
    open_ideas: number;
    oldest?: string;
}

/**
 * §10 / §3.3 — the ACCEPTED Seed Brief as the Story view carries it: the Editor's derived,
 * machine-readable projection of the Seed, TRIMMED to the reading surface (the arrays —
 * `world_rules`, `constraints`, `open_questions` — belong to the prompt compiler, not the pane).
 * Read-only by construction: the Seed itself stays `stories.idea` and is never edited (P5).
 */
export interface SeedBriefView {
    id: string;
    /** Hash of the Seed text this brief was derived from; a Seed edit re-arms the structuring (§3.3). */
    seed_hash: string;
    logline: string;
    protagonist: string;
    want: string;
    obstacle: string;
    stakes: string;
    setting: string;
    promise: string;
    /** `accepted` for every brief this projection sends null-less; the state travels for the pane's badge. */
    status: SeedBriefState;
}

/**
 * One sample's screening tally, as the selector ranked it (§6.5: critical, then high, then total),
 * PLUS the half of the record that only the hill-climb audit carries.
 *
 * `outcome` is why a candidate is on this line at all: `accepted` (the one the round installed),
 * `eligible` (it could have been, and lost to a smaller change), or `rejected` (the gate refused it).
 * The selection commit hard-deletes the losing draft AND its `sample_reviews` rows (P13/§6.6), so this
 * field and `reject_reason` are the only surviving answer to "why did the round not install it" — a
 * count tells the Author the draft had a high; the reason says whether it was a regression, an
 * uncertified fix, or a screening leg that never answered.
 *
 * The origin split (`introduced_*` / `inherited_*`) and the minimality counts (`changed_*`) exist only
 * for a candidate measured AGAINST AN ACCEPTED DRAFT: in round 1 there is nothing to inherit and
 * nothing to be minimal about, so their absence is a fact about the round, not a missing value. A
 * history line written before the hill exists omits all of them.
 */
export interface SamplingSample {
    revision_id: string;
    critical: number;
    high: number;
    outcome?: 'accepted' | 'eligible' | 'rejected';
    reject_reason?: string;
    introduced_critical?: number;
    introduced_high?: number;
    inherited_critical?: number;
    inherited_high?: number;
    changed_fields?: number;
    changed_characters?: number;
}

/**
 * One completed sampling round's P11 audit line (`Story.sampling_history`, shared/types.ts §3.6).
 * The losing samples are hard-deleted by the selection commit (P13/D-22), so this row — ids, issue
 * counts, validity, the fixes each one left outstanding, and the selected id — is the only surviving
 * record of what competed (§2 item 5).
 *
 * `unresolved_fixes` is H1's half of that record (H1-C1/F3): the round's rejection is not a count, it
 * is the `fix` task the candidate failed, and the task rows themselves may already be `wontfix` by the
 * time the Author reads this pane. The projection sends it as a list on EVERY row — `[]` means "this
 * candidate owed nothing, or cleared everything it owed", and a history line written before the field
 * existed is normalised to `[]` rather than sent as absent, so a consumer never branches on the build.
 *
 * THE HILL'S LEDGER (H2) is the other half: which WAVE this round ran in, how many attempts the wave
 * spent, how many improvements it proved, the ceiling that bounded it, and the unresolved-blocking bar
 * the install left behind. They are sent as a group and only when the row recorded them: unlike
 * `unresolved_fixes`, a zero here would be a FALSE fact rather than an empty list — a pre-hill row does
 * not know how many attempts it spent — so the absence is the honest payload and the pane renders it as
 * "not recorded" rather than as 0. The wave number is what tells the Author whether the row predates
 * their clear (wave 0) or came after it (wave 1+), which is the difference between a hill that stalled
 * and a hill that was restarted.
 */
export interface SamplingHistoryRow {
    round: number;
    at: string;
    samples: Array<SamplingSample & { valid: boolean; unresolved_fixes: string[] }>;
    selected: string;
    wave?: number;
    attempts?: number;
    improvements?: number;
    ceiling?: number;
    unresolved_blocking?: number;
}

/**
 * §10 / §6.5-§6.6 — phase ①'s sampling state: the last COMPLETED round, the round the loop is
 * working, the sample the last selection installed (with the counts that won it), and the bounded
 * audit history.
 *
 * WHY `round` AND `active_round` ARE BOTH ON THE WIRE (T12/P1) — they are two different questions,
 * and one number cannot answer both:
 *   - `round` is the round whose SELECTION the Story carries (`story.sampling_round ?? 1`, exactly
 *     `records.ts:deepReviewRoundOf`). It is what §10's pane prints and what the deep review is
 *     dispatched for, and it is 0 on a Story whose counter an Author reset (§16.7's backtrack).
 *   - `active_round` is the round the loop is WRITING now (`records.ts:samplingRoundOf`, i.e.
 *     `(sampling_round ?? 0) + 1`). It is what decides whether a `drafted` Summary row is live work
 *     or a loser the loop set aside (`records.ts:isSupersededSummaryDraft`), and a payload that only
 *     carries `round` cannot tell "round 1 never completed" from "round 1 completed" — both say 1.
 * The dashboard is forbidden from recomputing either one (L-14/W3), so the projection sends both.
 */
export interface SamplingView {
    /** Last COMPLETED round (`sampling_round ?? 1`); the round the deep review is owed for (§6.6). */
    round: number;
    /**
     * The round IN FLIGHT (`(sampling_round ?? 0) + 1`, `records.ts:samplingRoundOf`): round 1 before
     * the first selection, R + 1 while nothing of round R + 1 has been written yet. Required whenever
     * `sampling` is present — the shipped server always sends it; a payload without the slice at all
     * is the older-build case `story-contract.ts:summaryScopeContext` documents.
     */
    active_round: number;
    /** The last round's chosen sample and its issue counts. Absent until a selection has happened. */
    selected?: SamplingSample;
    /** The Story's `sampling_history` rows, capped at the last 5, newest first. */
    history: SamplingHistoryRow[];
}

/**
 * `GET /stories/:id` — everything THE STORY region (U-4…U-17) needs in one read, so a
 * refresh is one round trip rather than fifteen. Each slice is the §4 collection as-is.
 */
export interface StoryView {
    story: Story;
    summary: Summary | null;
    plotlines: Plotline[];
    chapters: Chapter[];
    // T2 (2026-11-28) — THE `cast` SLICE IS GONE, and with it the last per-story cast concept on this
    // side of the wire. The cast sheet unifies into the workspace's Knowledge characters
    // (`GET /knowledge`, `WorkspaceKnowledgeSurface` below): a person is one row the whole workspace
    // shares, reachable from every Story and kept when a Story is deleted. A pane that still wants
    // "the story's people" reads the workspace frame — it does not get a story-scoped list back.
    /**
     * §4.6 — the continuity facts. The Continuity folder renders the ledger as it stands; the
     * mechanical checks C-5/C-6 stay on the server (G-3).
     */
    ledger: LedgerEntry[];
    goal: GoalSurface;
    ideas: Idea[];
    revisions: Revision[];
    /**
     * §4.9's verdict rows for this Story. Additive: U-13 (D-21 side-by-side) renders each draft's own
     * verdict, and §6.2a files those against a `revision_N` — the Reader appends the verdict to
     * `revision.verdict_refs` (server/tools/reader.ts), but the rows still travel as their own slice so
     * the dashboard can match them by `target_ref` without joining ref lists client-side (L-14: the
     * dashboard recomputes nothing).
     */
    verdicts?: Verdict[];
    findings: Finding[];
    proposals: Proposal[];
    /**
     * §4.13's rows for this Story. R10 — each row also carries the additive `phrase_key` the crew listing
     * sends (`ProjectedRun`), derived by the same `server/api/projections.ts:projectRunRow`; the field stays out
     * of this interface's row type because the slice has always been typed as the plain record, and a surface
     * reading it must treat an absent key as "not attributed", never as Phrase ①.
     */
    runs: Run[];
    /** The §4.12 template ids assigned to this Story (D-17b: a list, the count is the Author's call). */
    templates: string[];
    cost_distribution: CostDistribution;
    completion_preview: CompletionPreview | null;
    digest: Digest | null;
    /** Server-owned labels, lists and defaults the desk renders (see `StoryVocabulary`). */
    vocabulary: StoryVocabulary;
    /**
     * U-1a — "what the crews tried across rounds", the third thing the stalled screen has to show.
     * The server projects it from the loop's round bookkeeping (`level_history` on the Story row,
     * written by `recordRound` in server/loop/trend.ts, whose `LevelHistoryEntry` is the authority for
     * these fields). Additive and optional: a Story that has never finished a round sends none, and
     * the pane says so instead of inventing history (L-15a bounds the list, oldest first).
     */
    level_history?: LevelHistoryRow[];
    /**
     * §10 / §3.3 — the accepted Seed Brief, or null while the Editor has not structured this Seed
     * (phase ①'s gate 1, §6.4). Optional on the wire consumer's side purely as the additive-field
     * convention: the shipped server always sends the key, and an older payload omits it rather than
     * pretending a brief exists.
     */
    seed_brief?: SeedBriefView | null;
    /**
     * §10 / §6.6 — phase ①'s sampling round, the selected sample and the capped audit history. Same
     * additive convention: the shipped server always sends it (`round: sampling_round ?? 1`).
     */
    sampling?: SamplingView;
    /**
     * T-W4 — PHRASE ②'s per-phrase dial (`story.plotlines_mode`), echoed rather than derived.
     *
     * WHY IT IS A SETTING AND NOT A FACT: the same reason `summary_mode` above is one (`StoryPatch.summary_mode`,
     * R6/D-35) — the Author owns the switch, and rows can exist while a start step is still in flight, so a
     * derived answer would change underneath a dial the Author is looking at. `projections.ts` sends this key
     * ALWAYS and answers `'classic'` when the Story row has no value, so a classic book keeps the records view it
     * has always had; the client types it optional only as the additive-field convention (an older payload omits
     * the key instead of inventing a mode).
     */
    plotlines_mode?: 'groups' | 'classic';
    /**
     * T-W4 — which on-demand phrases have been STARTED (`projections.ts:phrase_started`).
     *
     * This is the rail's tick and the handoff button's after-state: a phrase that has started has a copied Seed
     * that every entry, revision and claim key was written against, so its start is not repeatable (the start
     * route 409s on it). Both current keys are always present on the wire, and `summary` answers `true` for every
     * book the loop wrote, because Phrase ① is not an on-demand phrase.
     *
     * R1 (W2) — TYPED AS THE MAP IT IS ON THE WIRE. The projection builds one entry per phrase KIND the catalog
     * knows (`Object.fromEntries(startable + auto-created definitions)`), so a third phrase arrives as data and a
     * client with a two-key literal would report `undefined` for it — the same P15 failure the phrase selector
     * exists to prevent. A `view.phrase_started[key]` read is unchanged by this: the two keys a desk renders
     * today are still read by name, and an unknown key is honestly `undefined`.
     */
    phrase_started?: Record<string, boolean>;
    /**
     * T-W4 — whether THIS Story has a compiled Summary the Plotlines phrase can be started from.
     *
     * IT IS THE HANDOFF BUTTON'S ENABLE CONDITION, and it has exactly one definition in the build: the projection
     * answers the same predicate the start route copies its seed from (`projections.ts:compiledSummaryOf` — the
     * complete reviewed Overview when the crew produced one, else the Overview as it stands). A button disabled
     * here and a route that would have accepted the start are therefore the same fact, and the desk never
     * re-derives "is the Summary compiled" from group rows on its own (L-14).
     */
    summary_compiled?: boolean;
}

// ---------------------------------------------------------------------------
// SUMMARY PHRASE — the group read (`GET /stories/:id/phrases`), R1-R6
//
// WHY A SECOND READ AND NOT A WIDER `StoryView`: `StoryView` is the PINNED wire contract the whole
// desk renders from, and the group rail is a new surface rather than a field of the old one
// (`server/api/projections.ts`'s phrase section says the same thing from the server's side). The
// shapes below are field-for-field the projection's: this file is the dashboard's copy of the wire,
// so the panes never import a server module and a server that renames a field breaks the client
// contract test rather than a component.
//
// WHAT THE GROUPS ARE (R1): the Summary is five named, separately revisable groups — premise,
// promise, theme, tone, ending — that compose into one Overview. WHICH groups exist, their titles,
// their descriptions and their order is SERVER/product data on the rows; nothing here hardcodes the
// five labels, and `world_rules` is deliberately not one of them (R1 retires it as a group).
//
// NO FULL ARCHIVED TEXT (R2): a group row carries the CURRENT text; `history` is the retained
// ledger of superseded revisions with metadata and a char count only. The one exception is
// `previous_content` — the revision immediately before the latest — which the pane diffs the
// current text against; every older body stays off the wire.
// ---------------------------------------------------------------------------

/** One revision of one group, current or archived. `chars` is its length, never its text (R2). */
export interface PhraseRevisionRow {
    id: string;
    /** 1-based, per group (R2) — the number the detail pane labels its status with. */
    number: number;
    /** `latest` for the row that stands, `archived` for one a later install superseded. */
    state: string;
    at: string;
    /** The run that wrote it, or null for an Author edit / legacy import. */
    run_ref: string | null;
    /** R3: the findings this text was written to answer — the anchor a closure is judged on. */
    finding_refs: string[];
    task_refs: string[];
    chars: number;
    /**
     * D-67 — P11's audit of a verdict: this text closed a cross-group Critic pass with no unresolved defect
     * on it, which is the ONLY thing that makes a revision selectable into the Reviewed Summary.
     *
     * OPTIONAL ON PURPOSE: a payload from before D-67 sends neither key, and `false`/absent are the same
     * claim to the desk (this text was never certified clean). The dashboard reads it for a badge only —
     * the selection itself is the server's (`reviewed.groups[].selected_revision`), never re-derived here.
     */
    clean?: boolean;
    /** The deep-review run whose clean pass earned the stamp; null with no stamp (P11: every verdict names its run). */
    clean_run_ref?: string | null;
}

/**
 * T3 — ONE scoring pass over the Summary's group vector, as the projection attaches it to a group row.
 *
 * WHY THE VALUE IS NOT A LABEL: the rail prints a percentage and the pane prints the Critic's sentence, and
 * both read the SAME row — a score the UI had to re-derive from findings would be a number the desk invented
 * (L-14's rule against the client doing the engine's arithmetic). One run scores ALL FIVE groups at once, so
 * the rows carry the same `vector_hash` and `at` for a given pass, and the rail's header average is a read
 * over those rows rather than a sixth number nobody wrote.
 *
 * ORDER IS NEWEST FIRST (`scores[0]` is the latest pass) — the same direction `history` travels (R2), so a
 * pane that reads the newest row of one field cannot read the oldest of the other.
 */
export interface PhraseGroupScore {
    /**
     * The score, as a 0–100 percentage. `story-contract.ts:phraseScorePercent` is the ONE normalizer the
     * UI reads it through: it also accepts the 0–1 fraction spelling and clamps, so a payload from either
     * side of that convention renders one honest number instead of `0.84%` or `NaN%`.
     */
    value: number;
    /** The group-vector digest this pass scored — ties the number to the exact text it judged. */
    vector_hash: string;
    /** ISO instant the pass ran; the rail's "improves over time" read sorts on this. */
    at: string;
    /** The run that scored it, or `''` when the projection has no run to name. */
    run_ref: string;
    /** The Critic's sentence about this group, when the pass wrote one. Absent ⇒ the pane prints nothing. */
    rationale?: string;
}

/** One group: its current text, its number, its retained history, and the findings it still owes. */
export interface PhraseGroupRow {
    /** The UUID the rail addresses this group by — a selection ref, never an array index (U2). */
    id: string;
    key: string;
    title: string;
    description: string;
    /** Composition order; the rail and the Overview both follow it, and it is NOT an identity. */
    order: number;
    content: string;
    revision: number;
    updated_by: string | null;
    /**
     * R2 / U3 — the revision immediately before the latest one, verbatim, or `''` at revision 1.
     * It is the ONLY archived body on the wire: the pane renders the current text as a diff against
     * it, and every older revision stays metadata.
     */
    previous_content: string;
    /** Newest first, `latest` included. Metadata only — see the note above. */
    history: PhraseRevisionRow[];
    /** Open findings that target this group and have no revision of ITS own answering them (R3). */
    owed_by_findings: string[];
    /**
     * F8 / R4 — a live Writer pass holds this group right now, so the text on screen is about to
     * move. It is the SAME read the revise route refuses with, so a disabled button and a 409 cannot
     * disagree: the control is disabled off this flag, never off a guess from run rows.
     */
    writer_busy: boolean;
    /**
     * T3 — the Critic's score for THIS group, newest pass first (see `PhraseGroupScore`).
     *
     * ADDITIVE AND OPTIONAL ON PURPOSE: a scoring run is a server-side job that has not happened for every
     * book yet, and a rail row whose group has never been scored renders NO number at all — absence is a
     * fact about the book, not a zero. One pass scores all five groups, so the phrase header's overall score
     * appears only when every group carries one (a partial average would be a made-up number).
     */
    scores?: PhraseGroupScore[];
    /**
     * R1 — the Author's (or, with the Setting on, the Editor's) lock-in of THIS group's text.
     *
     * A locked group is settled content: it cannot be revised, its own findings are voided by the lock, and
     * the other groups adapt to it. ABSENT MEANS UNLOCKED — the legacy reading, and the normal state of every
     * group until someone commits to a text — so a payload from before the lock exists renders exactly the
     * pane it rendered before, with no badge and no unlock control.
     */
    locked?: boolean;
    /**
     * The group revision the lock stands on — the number the lock was made AT.
     *
     * It travels rather than being read off `revision`, because the two facts can differ: the lock names the
     * text a person committed to, and `revision` is whatever the loop has installed since. The pane prints
     * this number, so `Locked at Revision 4` can never claim the lock sits on text that has moved.
     */
    locked_revision?: number;
    /** WHO committed the lock. It decides the pane's sentence, and whether the desk offers an unlock. */
    locked_by?: PhraseGroupLockActor;
    /** ISO instant the lock was made, as the wire sent it. The pane keeps it in the badge's tooltip only. */
    locked_at?: string;
}

/**
 * R1 — who may hold a group's lock.
 *
 * The Author always may. The Editor may only when the Story's `editor_group_locking` Setting is on, and it
 * never lifts a lock: `locked_by:'editor'` still unlocks through the Author alone. The token is the wire's,
 * so the desk states who locked a group rather than guessing from `updated_by`.
 */
export type PhraseGroupLockActor = 'author' | 'editor';

/**
 * T3 — the claim type on the wire, as the dashboard READS it: `issue` or `proposal`.
 *
 * WHY NOT the shared `FindingKind` union: that enum is the server's and its proposal token is mid-rename
 * (`improvement` → `proposal`), and the dashboard must render BOTH spellings — a legacy payload whose row
 * says `improvement` and a current one that says `proposal` are the same kind of claim to the Author, and
 * one that says neither is an Issue. `story-contract.ts:findingKindLabel` is the single place that decides
 * the wording, so widening the mirror to `string` costs no type safety the UI was actually using, and a
 * stricter shared union would make this file fail to compile against a payload from the other side.
 */
export type FindingKindWire = string;

/** A finding with its group attribution and R3's resolution against the book as it stands. */
export interface PhraseFindingRow {
    id: string;
    title: string;
    cost: Cost;
    /**
     * T3 — what the row CLAIMS: `issue` (a defect the commitment set is measured against) or `proposal`
     * (a change that would improve the text). ABSENT ⇒ Issue, the legacy reading of a row raised before
     * the field existed, which is also the default of a raise that named no kind.
     */
    kind?: FindingKindWire;
    state: Finding['state'];
    /**
     * U1 (2026-11-29) — the mirror of `Finding.approved_by` (`shared/types.ts:901`): who approved the row, the
     * Author or `auto` (D-35's sweep, the marker `loop/engine.ts` writes when it accepts on the Author's
     * behalf). The entry pane needs it to honour the doctrine — a crew-accepted finding is FINAL and shows no
     * Author control — and a phrase read that has not landed that field yet is answered from the Story-level
     * rows (`story-contract.phraseFindingApprovedBy`), which is why the key is optional here rather than defaulted.
     */
    approved_by?: string | null;
    /**
     * D-6 (2026-11-29) — WHICH INSTANCE the claim belongs to (`Finding.phrase_id`), the mirror of
     * `projections.ts:PhraseFindingRow.phrase_id`. `phrase_key`-style words say WHICH KIND; this says WHICH ONE —
     * Summary 1's open issue and Summary 2's open issue share a kind and are different work, and on a branched
     * book a per-instance pane has no other way to keep them apart.
     *
     * ABSENT IS NOT "THE DEFAULT ROW": the server omits the key for a row written before the field existed and for
     * an unscoped crew claim (`projections.ts`'s own note). A pane that read absence as "this instance's" would
     * attach somebody else's defect to the row under the cursor, so absence means the caller falls back to the
     * kind-level reading — which is what every pre-S2 pin already asserts.
     */
    phrase_id?: string;
    seen_count: number;
    /** The ids on the record; empty is the legacy "the whole Overview" reading. */
    group_refs: string[];
    /** True when the record named none — spelled out so a pane never infers it from an empty array. */
    unscoped: boolean;
    /** Every group this finding is aimed at; `unscoped` means every group of this Story. */
    targeted: string[];
    resolved: string[];
    missing: string[];
    /** R3: every targeted group has a revision written to answer it, so the row may close. */
    resolved_all: boolean;
}

/** A task in the group queue, with what it is waiting on. */
export interface PhraseTaskRow {
    id: string;
    title: string;
    state: Task['state'];
    owner_role: string | null;
    attempts: number;
    finding_ref: string | null;
}

/** The state of the group pipeline: what is written, what is reviewed, and whether the mirror agrees. */
export interface PhraseReviewState {
    /** `story.summary_mode`, echoed — the switch is a Setting, not a derived fact (R6). */
    mode: 'groups' | 'sampling';
    /** Catalog keys with no revision yet; empty means the Overview is fully written. */
    unwritten_groups: string[];
    written_groups: number;
    /** `{groupId: revisionNumber}` — the identity reviews and deferrals are keyed by. */
    vector: Record<string, number>;
    vector_hash: string;
    /** Critic seats the Author's dial asks for on this vector, and how many have reported. */
    review_seats: number;
    reviews_on_current_vector: number;
    deep_reviews_on_current_vector: number;
    open_findings: number;
    /**
     * The open rows at §6.8's critical/major severity bar (unchanged by R6) — the cost band the Reviewer
     * weighs, and the number the desk prints as "N critical/major". A SEVERITY band, not a gate: the Summary
     * accept does not wait on these rows, it voids them in the lock commit (D-78).
     */
    blocking_findings: number;
    open_tasks: number;
    /** R6's compatibility mirror: does the legacy `summaries` prose still say what the groups say? */
    mirror: { summary_id: string | null; in_sync: boolean; locked: boolean; fields: string[] };
}

// ---------------------------------------------------------------------------
// D-67 / D-68 — the REVIEWED Summary and the Author's choose
//
// WHY A WHOLE SECOND BLOCK BESIDE `review`. `review` answers "what is the pipeline doing with the CURRENT
// text"; `reviewed` answers "what text has been READ and passed, what was it scored at, and what did the
// Author take". They disagree during exactly the window the feature exists for — the newest Ending has an
// open defect while the reviewed Ending is the earlier clean one — so the Summary tab shows the reviewed
// reading and leaves the live one to the group panes and the rail. Field-for-field the server's
// `api/projections.ts:PhraseReviewedSummary`; the shapes are duplicated here because the client contract
// lives in this file (the projection imports its own return types from here), so neither side may drift.
// ---------------------------------------------------------------------------

/**
 * One group INSIDE the reviewed block (D-67): the pair of numbers the feature exists to show.
 * `latest_revision: 5` beside `selected_revision: 4` IS "Ending r5 has an issue, so the reviewed Ending is r4".
 */
export interface PhraseReviewedGroup {
    /** The group's UUID — the same address the rail's selection ref carries (U2). */
    id: string;
    key: string;
    /** The Clean revision the reviewed Overview is built from, or null while this group has none. */
    selected_revision: number | null;
    /** The row behind `selected_revision`; carried so a pane can name the row without re-deriving it. */
    selected_id: string | null;
    /** The deep-review run whose clean pass earned the verdict; null with no selection. */
    clean_run_ref: string | null;
    /** The group's newest revision number (0 when unwritten) — the number the selection fell back past. */
    latest_revision: number;
    /** True when the newest text is NOT the reviewed one — the state the Author acts on. */
    superseded: boolean;
    /** An unresolved ISSUE names this group, which holds its clean verdicts out of the selection. */
    issues_open: boolean;
    /** Why there is no selection: `'unwritten'` | `'no_clean_revision'`; null when there is one. */
    gap: string | null;
    /**
     * The scores that judged THIS reviewed vector, newest first — joined on `reviewed.vector_hash` and
     * nothing else, because a Reader's number describes the text it was shown.
     *
     * D-67 moved scoring onto the clean vector, so `groups[].scores` (the live rows' trend list) is EMPTY
     * until a clean selection exists; a pane that printed the live rows in this block would print a number
     * for a combination nobody reviewed.
     */
    scores: PhraseGroupScore[];
}

/** What the Author chose (D-68), read back off the Phrase row, or null when none is valid. */
export interface PhraseChosenSummary {
    /** `{groupId: revisionNumber}` — the vector the choice adopted; its rows are the live `latest` now. */
    vector: Record<string, number>;
    vector_hash: string;
    /** When the choose committed (the Phrase row's `reviewed_at`); `''` when the row carries no instant. */
    at: string;
    /** The composed text that was chosen, recomposed from the rows the vector names. */
    overview: string;
    /**
     * The scores that judged THAT text, per group, newest first — the number the choice was made under.
     *
     * KEYED BY GROUP UUID (`entry.group.id` in the projection), not by catalog key: a lookup by `key`
     * silently misses every row and the pane prints no number. See `story-contract.chosenGroupScores`.
     */
    scores: Record<string, PhraseGroupScore[]>;
}

/** The Reviewed Summary: the Clean selection, the score that judged it, and the Author's choice. */
export interface PhraseReviewedSummary {
    /**
     * `pending` — no complete clean selection and no valid recorded choice;
     * `ready` — a complete reviewed Overview the Author may choose, not the one they chose (this is also
     * the state after a choose once the pipeline reviews a different combination, i.e. `stale: true`);
     * `chosen` — the Author's recorded choice stands, whether or not newer reviewed text exists.
     */
    state: 'pending' | 'ready' | 'chosen';
    /** Every group has a selectable Clean revision — the gate a choose and a scoring pass both hang on. */
    complete: boolean;
    /** The live clean selection, catalog order; PARTIAL when `complete` is false. */
    vector: Record<string, number>;
    vector_hash: string;
    /** The composed reviewed Overview; `''` while the selection is partial. */
    overview: string;
    /** One entry per catalog group, in catalog order — always all five on a grouped book. */
    groups: PhraseReviewedGroup[];
    /** The Author's choice, or null when they never chose or the chosen history is gone (a Seed reset). */
    chosen: PhraseChosenSummary | null;
    /** True when the clean selection has moved PAST what the Author chose: newer reviewed text to take. */
    stale: boolean;
    /** The unresolved issues holding a clean verdict back, with the group KEYS each one scopes to. */
    blocking_issues: Array<{ id: string; title: string; cost: Cost; group_keys: string[] }>;
    /**
     * A live Writer pass holds at least one group, so a choose would refuse — the SAME read the route's 409
     * and `groups[].writer_busy` use, so a greyed-out control and a refusal can never disagree (R4).
     */
    writer_busy: boolean;
}

/**
 * D-76 / S3 — ONE CLEAN COMBINATION this instance has produced, as `GET …/phrases` answers it
 * (field-for-field `server/api/projections.ts:PhraseVectorRow`).
 *
 * WHY THE DESK MIRRORS THIS ROW AT ALL (the Author's request, verbatim): "the Summary overview or Plotline
 * overview should show all the 'Clean' combination have been done, allowing User/Author to choose whichever he
 * liked." One combination used to be the whole surface — `reviewed` named the CURRENT selection and a choose could
 * take nothing else — so a book that had certified three Overviews could only ever take the newest. This list is
 * the enumeration that made the choice real, and it is a WIRE read: `label`, `scored`, `issues_open` and
 * `selectable` are the server's answers, and the desk adds no verdict of its own to a row.
 *
 * THE ORDER IS THE SERVER'S, NOT THE DESK'S: newest first, capped at 50 (`phrase/reviewed.ts:cleanCombinationsOf`).
 * A pane that re-sorted by `created_at` would be a second authority over the list the Author picks from.
 *
 * `unselectable_reason` IS ABSENT RATHER THAN NULL WHEN THE ROW IS CHOOSABLE — the same absent-means-absent rule
 * every additive field here carries — and when it is present it NAMES THE GROUP(S) in the copy's voice. That is the
 * difference the Author has to be able to tell apart: a discarded row is genuinely gone, while every other wait on
 * this desk is the CREW's requirement and never a reason to grey out an Author verb (D-72 / D-67's doctrine).
 */
export interface PhraseVectorRow {
    /** The join key: `groupVectorHash(vector)` — what the scores, the review seats and a child's Seed name. */
    vector_hash: string;
    /** `Premise v5 · Promise v2 · …` — the human pick-list label, composed server-side. Render it verbatim. */
    label: string;
    /** When the combination came to exist — the newest of the rows it names. */
    created_at: string;
    /** The Reader scored THIS combination, not merely one like it. */
    scored: boolean;
    /** LIVE: an unresolved issue scopes to a group this combination names. */
    issues_open: boolean;
    /** The one the Author chose — at most ONE row in the list says `true`. */
    chosen: boolean;
    /** False when a choose over this hash would 409 today; `unselectable_reason` is beside it. */
    selectable: boolean;
    /** Names the group(s) that took this combination out of the running. Absent means choosable. */
    unselectable_reason?: string;
}

/**
 * B4 (2026-12-02) — ONE SELECTABLE CLEAN COMPILED VERSION of a phrase instance.
 *
 * WHY THIS IS NOT `PhraseVectorRow`. That row describes a Summary COMBINATION (five group revisions) and its
 * `selectable` is a judgement about a choose. A phrase's Seed may now be taken from ANY started phrase, and the
 * route `GET /stories/:id/phrases/:phraseId/versions` answers the clean versions that phrase hands on — newest
 * first, only the ones the Author may choose. The two reads share the hash vocabulary and nothing else, so the
 * wire shape is spelled out rather than borrowed (`selectable: true` here is the route's filter, not a flag the
 * desk has to evaluate).
 */
export interface PhraseCleanVersion {
    /** The combination identity — what `startPhrase`'s `from_vector_hash` names. */
    vector_hash: string;
    /** The server-composed pick-list label; render it verbatim. */
    label: string;
    /** When the version came to exist; the route answers newest first, and the desk does not re-sort. */
    created_at: string;
    /** The Reader scored this version, rather than merely one like it. */
    scored: boolean;
    /** An unresolved issue scopes to it. */
    issues_open: boolean;
    /** The version the Author already chose. At most one per list. */
    chosen: boolean;
    /** Always true: the route only lists versions a Start may name. */
    selectable: true;
    /** The whole text the Start copies when this version is chosen. */
    text: string;
    /** `text.slice(0, 240)` — the route's preview, for a surface that has no room for the whole text. */
    preview: string;
}

/** `GET /stories/:id/phrases/:phraseId/versions` — the phrase plus its selectable clean versions, newest first. */
export interface PhraseVersionsResult {
    phrase_id: string;
    versions: PhraseCleanVersion[];
}

/** The whole group surface for one Story — the one read the Summary rail and its panes render (R6). */
export interface PhraseView {
    story_id: string;
    mode: 'groups' | 'sampling';
    phrase_id: string | null;
    /**
     * S2/R4 — the ORDINAL of the instance this read is scoped to (`phrase_id`), or `null` when the book has no row
     * of this kind. The id is what a verb takes; the number is what the Author reads.
     */
    instance?: number | null;
    /**
     * S2/R4 — every live instance of this kind, rail order, first row first. The SAME rows
     * `getStoryPhraseInstances` answers (one wire, two readers — the rail reads it off this object, exactly as the
     * server's `PhraseView.instances` says), so a desk that read only the bare-array envelope would render a rail
     * of one row on a book that has four Summaries going. That was D-1.
     */
    instances?: PhraseInstanceRow[];
    /** The Overview's revision number (the phrase row), or 0 when the book has no phrase row. */
    revision: number;
    /** The composed Overview, from the group rows as they are (R2: the composition is a read). */
    overview: string;
    groups: PhraseGroupRow[];
    findings: PhraseFindingRow[];
    tasks: PhraseTaskRow[];
    review: PhraseReviewState;
    /**
     * D-67/D-68 — the Reviewed Summary and the Author's choice. ALWAYS present on the wire (a book with no
     * groups reports `pending` with nothing in it), so the Summary tab never branches on absence; the
     * panes still read it through `story-contract.phraseReviewed`, which answers the same empty block for
     * a payload from before the feature so an older server cannot crash the desk.
     */
    reviewed: PhraseReviewedSummary;
    /**
     * D-76/S3 — EVERY clean combination this instance has produced, newest first, capped. ALWAYS present, empty
     * when nothing has been certified. It is the LAST key in the projection, exactly as `instance`/`instances`
     * were, so an added key cannot move a field the desk already reads.
     *
     * WHY IT IS OPTIONAL IN THE MIRROR THOUGH THE WIRE ALWAYS SENDS IT: every additive field here is optional so a
     * payload from a build that predates it still parses — that is the only reason, and the panes read it through
     * `story-contract.phraseVectors`, which answers `[]` for the old payload rather than branching on absence in
     * the render.
     */
    vectors?: PhraseVectorRow[];
}

/**
 * `POST /stories/:id/phrases/reviewed/choose` body (D-68, widened by D-76) — the Author takes a reviewed Overview.
 *
 * `note` is optional: the route records it in the attribution line, and an empty one is sent as absent.
 *
 * D-76 — WHICH combination the press takes. Absent `vector_hash` is today's behavior (the current complete clean
 * selection), which is what every pre-D-76 pin asserts. A NAMED hash installs THAT combination out of
 * `view.phrase.vectors`, so the Author who has three certified Overviews can take any of them — the sentence the
 * feature exists for. `phrase_id` names the INSTANCE the choice installs onto; absent is the kind's default row,
 * exactly as before instances existed, and the desk always names the row the rail is focused on so "Summary 2"
 * cannot be chosen onto "Summary 1".
 */
export interface PhraseReviewedChooseInput {
    note?: string;
    /** The clean combination to install (`PhraseVectorRow.vector_hash`). */
    vector_hash?: string;
    /** The instance to install it onto (`PhraseInstanceRow.id`). */
    phrase_id?: string;
}

/**
 * One group's install in the choose's report — same shape as the revise route's, with the group KEY
 * spelled out because the choose installs all five at once and the pane lists them by name.
 */
export interface PhraseReviewedChooseInstallRow {
    group_id: string;
    group_key: string;
    revision_id: string;
    number: number;
}

/**
 * What the choose route answers, including the refreshed `view` so the pane re-reads nothing by hand.
 *
 * `discarded` is the half the Author acted on: every revision the choice passed over is flipped to the
 * terminal `discarded` state (retained for R3's closure join, hidden from every current read), and the
 * pane names them so the drop is not silent.
 */
export interface PhraseReviewedChooseResult {
    story_id: string;
    phrase_id: string;
    revision: number;
    /** The vector that was adopted — `{groupId: revisionNumber}`. */
    vector: Record<string, number>;
    vector_hash: string;
    /** When the choose committed (the Phrase row's `reviewed_at`). */
    at: string;
    /** The composed Overview the Author took. */
    overview: string;
    installed: PhraseReviewedChooseInstallRow[];
    discarded: PhraseReviewedChooseInstallRow[];
    /** Where each chosen text came from: the source row and the number that now holds it (catalog order). */
    sources: Array<{
        group_id: string;
        group_key: string;
        source_revision: number;
        source_id: string;
        installed_revision: number;
    }>;
    /** What happened to the legacy `summaries` mirror (R6): a `written: false` with a reason is a fact, not a failure. */
    mirror: { summary_id: string | null; fields: string[]; written: boolean; reason?: 'locked' | 'no_summary' };
    view: PhraseView;
}

/**
 * `POST /stories/:id/phrases/groups/:groupId/revise` body (R2) — the Author rewrites ONE group.
 * The route trims `content` and refuses an empty one, and it deliberately claims to resolve no
 * finding: `finding_refs` stay off the row, so a hand edit cannot close a finding on R3's evidence rule.
 */
export interface PhraseGroupReviseInput {
    content: string;
    note?: string;
}

/** One group's install, as the route reports it: which number is current, which one moved to history. */
export interface PhraseGroupInstallRow {
    group_id: string;
    group_key: string;
    revision_id: string;
    number: number;
}

/** What the group revise route answers — including the refreshed `view`, so the pane re-reads nothing by hand. */
export interface PhraseGroupReviseResult {
    story_id: string;
    phrase_id: string;
    revision: number;
    installed: PhraseGroupInstallRow[];
    archived: PhraseGroupInstallRow[];
    /** What happened to the legacy `summaries` mirror (R6): `written: false` with a reason is a fact, not a failure. */
    mirror: { summary_id: string | null; fields: string[]; written: boolean; reason?: 'locked' | 'no_summary' };
    view: PhraseView;
}

/**
 * R1 — what the group lock and unlock routes answer.
 *
 * THE SHAPE IS THE REVISE ROUTE'S, NOT A NEW ONE. `POST …/groups/:id/revise` and `POST …/reviewed/choose` both
 * answer the refreshed phrase `view`, and the store commits it straight away so the rail and the pane move with
 * the write rather than with a later poll (R2/D-68). Lock and unlock are the same kind of verb — they change a
 * group row the phrase read projects — so they carry the same `view`, and the store's `mutate` re-reads the
 * Story and the rail afterwards exactly as it does for a revise.
 *
 * `view` IS OPTIONAL FOR ONE HONEST REASON: these two routes are being landed by another wave, and a body that
 * carries only the lock verdict (or only the Story row) is a body this client must survive. Every field below
 * is therefore read for a badge, never for arithmetic, and the store falls back to `mutate`'s own re-read when
 * the route sends no `view`.
 */
export interface PhraseGroupLockResult {
    story_id?: string;
    phrase_id?: string;
    group_id?: string;
    /** The state the route is leaving the group in: `true` from lock, `false` from unlock. */
    locked: boolean;
    /** The revision the lock was made on, or `null`/absent once the group is open again. */
    locked_revision?: number | null;
    locked_by?: PhraseGroupLockActor | null;
    locked_at?: string | null;
    /** The refreshed phrase read, on the revise route's convention. Absent means "re-read it", not "nothing changed". */
    view?: PhraseView;
}

// ---------------------------------------------------------------------------
// PHRASE ② — the per-phrase read, the Author's start, and a chapter entry's contract (T-W4)
//
// WHY A SECOND PHRASE SHAPE AND NOT A WIDER `PhraseView`: `GET /stories/:id/phrases` is the PINNED Summary
// contract (`phrase-routes.test.ts` asserts the verb responses key for key), so the Phrase ② deltas ride on
// `GET /stories/:id/phrases/:key` instead — the same projection plus `key`, `mode`, `seed_head`, `seed_chars`
// and `brief`, and WITHOUT `review.mirror`, which is the Summary's legacy `summaries` prose check and has no
// meaning for a phrase with no legacy record. Field-for-field the server's (`server/api/projections.ts:
// PhraseDetailView`), because this file is the dashboard's copy of the wire.
// ---------------------------------------------------------------------------

/**
 * The dial word a phrase view echoes (`projections.ts:PhraseMode`).
 *
 * THE TWO PHRASES' OFF WORDS DIFFER ON PURPOSE: the Summary's is `'sampling'` (the pre-redesign sampler that
 * actually ran) and the Plotlines' is `'classic'` (the §4.3 + §8.1 tool path). A client that reads
 * `mode:'classic'` is looking at the classic plotline pipeline, and a rail that conflated the two words would
 * offer a group surface to a book whose Plotlines the group loop never wrote.
 */
export type PhraseMode = 'groups' | 'sampling' | 'classic';

/**
 * The Plotlines phrase's structure decision, as the rail shows it: what the Editor concluded about the phrase's
 * copied Seed, and whether the Author has accepted it. The count is the number the chapter entries were
 * materialized from, and `accepted_at` is present only once the brief is accepted — the full brief (per-chapter
 * seeds, research questions, notes) stays off this read.
 */
export interface PhraseBriefView {
    /** `draft` until the Author accepts it; `accepted` is the moment the chapter entries exist. */
    status: string;
    /** The Editor's chapter count — the number `chapter_1…chapter_N` were materialized from (D-3b). */
    chapter_count: number;
    /** The accept's stamp; absent while the brief is still a draft. */
    accepted_at?: string;
}

/** One phrase's whole surface — the pinned Summary view plus that phrase's deltas. */
export interface PhraseDetailView extends Omit<PhraseView, 'mode' | 'review'> {
    /** The catalog kind this read is scoped to (`phrases.key`). */
    key: string;
    /** THIS phrase's dial; the off word is per-phrase, never one shared word. */
    mode: PhraseMode;
    /** This phrase's pipeline state, with no `mirror` — R6's legacy prose check belongs to the Summary. */
    review: Omit<PhraseReviewState, 'mode' | 'mirror'> & {
        mode: PhraseMode;
        mirror?: PhraseReviewState['mirror'];
    };
    /** A PREFIX of the phrase's copied Seed, never more than `SEED_HEAD_CHARS` of it (`projections.ts`). */
    seed_head: string;
    /** The Seed's true length, so a truncated head still says how much text it stands for. */
    seed_chars: number;
    /**
     * R3 (W2) — THE WHOLE COPIED SEED, the bytes `phrase/catalog.ts:phraseSeedOf` answers with.
     *
     * WHY IT IS ON THE READ NOW. The preview was the whole surface while the rail only had to show WHICH text got
     * copied; the Author's surface is the Seed itself, and a 400-character window inside a several-thousand-character
     * brief reads as a broken copy ("it doesn't copy the complete compile Seed correctly"). The server sends the text
     * through the SAME read the start verb and the phrase's own gates use, so this is the record, not a rendering.
     *
     * OPTIONAL FOR THE SAME REASON EVERY ADDITIVE FIELD HERE IS OPTIONAL: a build that predates the field answers
     * `seed_head`/`seed_chars` only, and the pane then says so instead of pretending it holds the whole text. It is
     * never reconstructed from the head — a prefix is a prefix (R6's absent-means-absent rule).
     */
    seed?: string;
    /**
     * THE TEXT THIS PHRASE HANDS ON when another phrase starts from it — `projections.ts:compiledPhraseOf`'s
     * answer, the same read the start route's `source:'phrase'` arm copies.
     *
     * WHY THE SEED PANE READS IT. The pane's picker lists the workspace's started phrases, and the Author's
     * requirement is that choosing one FILLS the field for review instead of firing an unseen start. The field
     * may not be filled from `seed`: that is the text this phrase was STARTED from, whereas a child copies the
     * phrase's compiled result once one exists (chosen vector → clean selection → composed Overview → Seed).
     * Reading the same field the route copies is what makes the reviewed text and the copied text one string.
     *
     * OPTIONAL UNDER THE STANDING ADDITIVE-FIELD RULE: a build that does not answer it leaves the key off, and
     * the pane falls back to `seed` rather than inventing text (`compiled_text ?? seed ?? ''`).
     */
    compiled_text?: string;
    /** The Plotlines structure brief, or `null` for any other phrase and for a phrase nobody structured. */
    brief: PhraseBriefView | null;
    /**
     * R12 — WHERE THE COPIED SEED CAME FROM, recorded once at the start and never rewritten: `'custom'` is text
     * the Author pressed (with or without a cleanup they confirmed), `'compiled'` is the Overview Phrase ① wrote.
     *
     * ABSENT IS NOT A THIRD VALUE: a phrase row written before the field existed carries no word about its
     * origin, and the projection OMITS the key rather than sending `null` or guessing `'compiled'` — guessing
     * would tell an Author their own typed brief was the crew's Overview. So `undefined` means "legacy, unknown",
     * and the desk must not render a provenance line it cannot stand behind.
     */
    seed_source?: 'custom' | 'compiled';
}

/**
 * `POST /stories/:id/phrases/:key/start` body (`routes.ts:PhraseStartBody`) — WHERE the phrase's Seed comes from.
 *
 * The route treats an absent body as `{source:'compiled'}`, and a stray `text` beside `'compiled'` is IGNORED
 * rather than half-applied: a request that sends both is asking for one of them, and the route refuses to guess
 * which one the Author meant. So this client never sends both keys, exactly as `revisePhraseGroup` never sends
 * an empty `note`.
 *
 * S2 (2026-11-29) — THE BODY NOW NAMES AN INSTANCE, NOT A KIND.
 *   - `source:'phrase'` + `from_phrase_id` says "copy THAT instance's compiled result as this one's Seed", which is
 *     the act the Author has always performed by pressing the handoff button on whichever pane they stood on and
 *     could never state. The seed-source picker (`PhraseSeedPane` / `PlotlinesHandoff`) is what fills it.
 *   - The start ALWAYS creates a new instance and never 409s because a row of that kind exists — "already started"
 *     stopped being a refusal the moment a kind could have dozens of instances — and `summary` is now startable
 *     on demand so "Summary 2" with a fresh Seed is a press rather than a new book.
 *
 * D-8 (2026-11-29) — THE `vector_hash` FIELD IS GONE, AND IT WAS NEVER WIRED. An earlier revision of this mirror
 * typed a `vector_hash` beside `from_phrase_id` and this client sent one when the caller knew it. The route's body
 * (`routes.ts:PhraseStartBody`) declares only `source` / `text` / `from_phrase_id`, and the hash the row records is
 * the one the PARENT READ composes (`routes.ts`'s `compiledPhraseOf` → `lineage.seed_from_vector_hash`) — a hash the
 * browser had would have been a second answer to "which combination", and the route would have ignored it. A field
 * the client advertises and the server never reads is the arm that looks supported and is not, so it is removed
 * rather than marked: the clean-combination choice lives on the Reviewed-Summary choose
 * (`PhraseReviewedChooseInput.vector_hash`), where the route does read it.
 *
 * B4 (2026-12-02) — `from_vector_hash` IS THE ONE THE ROUTE DOES READ NOW, and it belongs to the phrase arm alone.
 * The B1 route grew `{source:'phrase', from_phrase_id, from_vector_hash}` so the Author chooses a SPECIFIC clean
 * compiled version of the source instance rather than "whatever that phrase compiles right now". It is valid ONLY
 * with `source:'phrase'`; the body builder below sends it with that arm and no other, because a `compiled` or
 * `custom` body carrying a third phrase's hash would be the route guessing which of the arms was meant.
 */
export interface PhraseStartInput {
    source?: 'compiled' | 'custom' | 'phrase';
    /** The instance whose compiled result becomes this phrase's Seed (`PhraseInstanceRow.id`). */
    from_phrase_id?: string;
    /**
     * B4 — WHICH clean compiled version of `from_phrase_id` is copied (`PhraseCleanVersion.vector_hash`).
     *
     * Optional: an older pick or a source with a single implicit result sends no hash and the route copies the
     * instance's current compiled result. When present it travels ONLY with `source:'phrase'` (see above).
     */
    from_vector_hash?: string;
    text?: string;
    /**
     * WORKSPACE LABEL (2026-11-30) — the Author's OWN name for the row being started, sent once at the Start.
     *
     * It is OPTIONAL and the route TRIMS it: a blank or omitted `label` means an unlabeled row, and an unlabeled row
     * answers its phrase `key` as the display name (see `PhraseInstanceRow.label`). The desk therefore OMITS the key
     * when the box is empty rather than sending `''` — the wire's two states stay distinguishable, and a body that
     * sends an empty string for every start would be the desk claiming it labeled a row it did not. Labels are
     * PER INSTANCE, never per kind: two `summary` rows started in one workspace can carry two different names.
     */
    label?: string;
}

/**
 * `PATCH /stories/:id/phrases/:phraseId/label` body (WORKSPACE LABEL, 2026-11-30).
 *
 * ONE FIELD, and its emptiness is a decision: a blank `label` CLEARS the row's name and it falls back to displaying
 * its phrase `key`. There is no per-kind label map behind this — the route addresses ONE instance row (`phraseId`),
 * which is the only address the desk has (`PhraseInstanceRow.id`).
 */
export interface PhraseLabelInput {
    label: string;
}

/**
 * S2 (2026-11-29) — ONE PHRASE INSTANCE ROW, as `GET /stories/:id/phrases` answers it.
 *
 * WHY THE DESK NEEDS A NEW ROW SHAPE AT ALL: `key` used to be the whole address, because a Story had at most one
 * row per kind. It is no longer an identity — "the Author and User could have dozens of summary going" — so the
 * rail, the seed-source picker and every write body address the row's `id`, and the ordinal is what the Author
 * reads. `label` is the projection's own display name ("Summary 1", "Plotlines 3") and the desk renders it
 * VERBATIM: the server deliberately never spells "Phrase 2", and a desk that re-derived the label from `key` +
 * `instance` would be a second authority over the one string the Author reads.
 *
 * `parent_phrase_id` + `seed_from_vector_hash` are the family-tree edge: the instance whose compiled result became
 * this one's Seed. Absent means seeded from outside the tree (the Story Idea, the Author's paste, or a pre-instance
 * row), and the rail renders that instance at the TOP level — the old fixed nesting ("Plotlines always under
 * Summary") is the claim the user retired: "In term of logic, There is no linkage".
 */
export interface PhraseInstanceRow {
    /** THE address. Every read's `?phrase=` and every write's `phrase_id` carries this. */
    id: string;
    /** The catalog KIND this instance is a copy of (`summary`, `plotlines`, an author lane). */
    key: string;
    /** The kind's title, as the row carried it at creation. */
    title: string;
    /**
     * Catalog composition order — the top-level sort the rail uses before creation order.
     *
     * D-3 / U4 (2026-11-29) — THE WIRE DOES SEND IT, AND THE MIRROR STILL DOES NOT REQUIRE IT.
     * `projections.ts:phraseInstanceRows` answers `order` at line 1872 (`order: row.order`, the definition's rank
     * copied onto the row at creation), and `storyline-server.swagger.yaml:4713` names it in the schema's
     * `required` list. This mirror keeps the key OPTIONAL for one reason only, and it is the package's standing
     * R6 rule rather than a stale read of the projection: a desk bundle runs against whatever server is deployed,
     * and an absent field must read as "the older book", never as a defaulted new one.
     *
     * WHAT MAY NOT HAPPEN IS THE SORT READING IT AS A NUMBER. `left.order - right.order` over an absent field is
     * `NaN`, and a `NaN` comparator is an UNSPECIFIED order — the rail would shuffle two Summaries between two
     * renders of one payload. `story-contract.phraseInstancesInOrder` therefore treats an absent order as "no
     * opinion" and falls through to the ordinal and the id, which keeps the comparator TOTAL for a payload from
     * either side of S4. Tightening the key to required is a separate call, and its cost is named in the U4
     * report (two row literals in `api.vectors.test.ts`, and `phraseSeedCandidates`'s order-by-kind borrow).
     */
    order?: number;
    /** The per-Story, per-kind ordinal (1-based). Never an identity: `(key, instance)` is not an address. */
    instance: number;
    /** THE rail's display name, projected server-side. Render it; never rebuild it.
     *
     * WORKSPACE LABEL (2026-11-30) — THE AUTHOR'S NAME IS NOW THE NAME, AND AN UNNAMED ROW ANSWERS ITS KEY. The
     * projection used to synthesize `"Summary 1"` from the kind and the ordinal; the desk's rule now is that this field
     * carries the trimmed label the Author typed for THIS row, and its phrase `key` (`summary`) when they typed
     * nothing. Nothing on the desk re-derives a name from `key` + `instance` — that was the second authority over the
     * one string the Author reads, and the ordinal is still carried separately (`instance`) for the places that need it.
     * The fallback in `story-contract.phraseInstanceLabel` and `story-nav.phraseLabel` is therefore the KEY, so an
     * older build that answers no label still names the row by something the wire itself asserts.
     */
    label: string;
    /**
     * Whether this instance has been started (its Seed is copied). Optional for the same reason `order` is, and
     * the server's answer is the same shape: `projections.ts:1873` sends `started: true` on EVERY row the list can
     * carry — a `phrases` row IS the start — and `storyline-server.swagger.yaml:4714` makes it required. The row
     * the desk may still meet from an older build carries `entries` instead, and a pane that trusted `started`
     * would read "not started" off a phrase with text in it, so `story-contract.phraseInstanceStarted` treats it
     * as one proof among four rather than the gate.
     */
    started?: boolean;
    /** Whether THIS instance is signed off — the accept's per-instance half. */
    signed_off: boolean;
    /**
     * T4 / PER-PIECE LIFECYCLE (2026-11-30) — whether THIS phrase instance's crew hold is stopped.
     *
     * THE ROW ID IS THE ADDRESS. Two Summary instances may carry opposite states, so the rail's Stop/Resume control
     * reads this boolean off the row it is drawn for and posts to `/phrases/:phraseId/stop|resume` with that same id.
     * Optional for the additive-field convention: an older payload omits it, and the rail then treats the row as
     * running (Stop), never as stopped-by-default.
     */
    stopped?: boolean;
    signed_off_at?: string | null;
    signed_off_by?: 'author' | 'auto' | null;
    /** This instance's own Seed provenance (`'custom'` paste | `'compiled'` copy). */
    seed_source?: 'custom' | 'compiled' | null;
    /** THE instance this one was seeded FROM; absent/null means seeded from outside the tree. */
    parent_phrase_id?: string | null;
    /** Which compiled combination of the parent this Seed was composed from. */
    seed_from_vector_hash?: string | null;
    /**
     * D-3 — what the server's row DOES carry today: the entry count, the phrase row's revision, its timestamp, and
     * whether THIS row is the one the surrounding read is scoped to. Mirrored so the desk can answer "does this
     * instance have text" from the wire rather than from an `order`-shaped guess.
     */
    entries?: number;
    revision?: number;
    updated_at?: string;
    focused?: boolean;
}

/**
 * What the start verb answers — the receipt of ONE new phrase instance.
 *
 * `seed_head`/`seed_chars` are read back off the phrase row AFTER the commit (the projection's own fields), so the
 * receipt and the rail cannot disagree about what was copied. `view` is the refreshed `PhraseDetailView`, which is
 * what the store commits; the desk re-reads nothing by hand. `instance`, `parent_phrase_id` and
 * `seed_from_vector_hash` name the row that was minted and the lineage edge it carries, so a rail can focus the new
 * instance without waiting for the list read.
 *
 * B4 (2026-12-02) — THE PHASE HALF IS A LEGACY REPORT. A Start no longer signs off a phase or moves the pointer,
 * so `phase_opened` is `false` on every new receipt and `phase_opened:false` is the ordinary answer, not a no-op.
 */
export interface PhraseStartResult {
    story_id: string;
    phrase_id: string;
    key: string;
    /** Which arm actually supplied the Seed — the route echoes the resolved source, not the request. */
    source: 'compiled' | 'custom' | 'phrase';
    /** The per-Story, per-kind ordinal of the NEW row (the receipt names the instance it minted). */
    instance: number;
    /** The instance this one was seeded from, or `null` when the Seed came from outside the tree. */
    parent_phrase_id: string | null;
    /** Which clean compiled combination of the parent was copied, or `null` for the other arms. */
    seed_from_vector_hash: string | null;
    seed_chars: number;
    seed_head: string;
    /**
     * B4 (2026-12-02) — THE START LANDED. A BOOLEAN, because a phrase starts independently now: the receipt
     * no longer carries the journal row (nothing in the desk reads it), and the field the desk needs is whether
     * the new instance exists. It is always `true` on a 2xx; a refusal is a non-2xx and never reaches this type.
     */
    started: boolean;
    /**
     * B4 — STARTING A PHRASE NO LONGER MOVES THE LOOP'S POINTER, so this is `false` on every new receipt.
     *
     * THE OLD MEANING IS RETIRED. Through T1 a start signed off the unsigned phase below its phrase
     * (`routes.ts:lockAndOpenPhaseOnStart` → `loop/engine.ts:signOffPhase`) and this field said whether that
     * happened. B4 removes the coupling: phrases are independent instances, a Start stops nothing and signs
     * nothing off, and `/lock` remains the only legacy phase accept. A desk must therefore treat
     * `phase_opened:false` as the ORDINARY answer — never as a no-op or a failure of the Start.
     */
    phase_opened: boolean;
    /** The reason no phase moved: the route's own sentence for the legacy phase model (not an error strip). */
    phase_open_reason: string;
    view: PhraseDetailView;
}

/**
 * R7 — THE CODE the cleanup pass answers with when it has no proposal: the model replied and a guard decided the
 * rewrite was not still the Author's brief. Each one is a RULE, not a mood (`run/seed-cleanup.ts`):
 *
 * - `empty_answer` — the provider returned nothing usable;
 * - `numbers_lost` — a digit the Author wrote is missing from the rewrite, so a chapter count or a deadline would
 *   have been proofread away;
 * - `too_short` / `too_long` — the rewrite left the length envelope of the draft, i.e. it summarised or expanded
 *   instead of correcting.
 *
 * All four are 200 answers with NO `text`, which is what makes AC3's "silently confirmed" unreachable: the desk
 * has no proposal to carry into the Start press.
 */
export type SeedCleanupRefusal = 'empty_answer' | 'numbers_lost' | 'too_short' | 'too_long';

/**
 * R7 — the Editor's one-shot proofread of the Author's pending Seed (`GET …/seed/cleanup`), field-for-field the
 * server's (`storyline-server.swagger.yaml:SeedCleanupProposal`).
 *
 * THE TWO ARMS ARE TOLD APART BY `ok`, and only `ok` and `source_hash` are ever both present:
 *
 * - `ok: true` → `text` (the proposal) + `changed` (whether it differs from the draft). `changed: false` is the
 *   honest "nothing to fix" answer, not a failure, and not a reason to hide the Start button;
 * - `ok: false` → `refusal`, and NO `text`. The desk says which rule fired and keeps the Author's own draft.
 *
 * NOTHING HERE IS WRITTEN ANYWHERE. `source_hash` is `shared/seed-hash.ts` over the TRIMMED draft the pass read —
 * the same 8 hex digits the Start commit journals beside the copied length — so the desk can prove WHICH draft a
 * proposal belongs to and refuse to confirm a proposal onto text it was never computed over. The Seed's text is
 * deliberately not echoed back on the refusal arm: the desk is holding it.
 *
 * THE OPTIONAL `blocker` (server W4/R6) is present ONLY on a refusal that was the SERVER's rather than the
 * Author's: `src/templates/seed-cleanup.md` is refused, so the pass had no instructions and spent no model call.
 * It is the loader's own sentence naming the file and the rule. WHY THE TYPE CARRIES IT: without the key the desk
 * prints `empty_answer`'s line — "the Editor answered with nothing usable" — over an answer the Editor never
 * gave, which is the one reading that sends an Author off editing their brief when the file to open is the
 * server's. The three transports (workspace POST, Story-scoped GET, Story-scoped POST) all answer it, because
 * all three call `routes.ts:seedCleanupBody`, so this ONE type is the whole contract on the client's side.
 */
export type SeedCleanupProposal =
    | { ok: true; source_hash: string; text: string; changed: boolean }
    | { ok: false; source_hash: string; refusal: SeedCleanupRefusal; blocker?: string };

/**
 * The Author's contract fields for ONE chapter entry (`routes.ts:plotpointsFromBody`, whose field type is
 * `phrase/plotpoints.ts:PlotpointFields`).
 *
 * R5 (W2) — THE CONTRACT IS TWO ORDERED LISTS, not prose and not five prose boxes. `beats` is the events the
 * chapter has to deliver IN ORDER (array order IS the content: the beats are chronological, so a redraft that
 * re-orders them is a different contract), and `guardrails` is the things it has to hold to EXACTLY — a line of
 * dialogue, a thought, an event — speaker inline (T4, 2026-11-28). `dialogue` is the ACCEPTED spelling of the same
 * list: the route folds it into `guardrails` (`phrase/plotpoints.ts:plotpointGuardrailsOf`), and this desk sends
 * `guardrails` and never sends the old key. A chapter entry's stored text is a DERIVATION of these fields —
 * `chapterEntryContent` composes `Heading:`, `Beats:` with `- ` items, and `Guardrails:` with `- ` items — so the
 * revise body carries the fields and never the prose, and a `content` key beside `plotpoints` is not read (P4:
 * deriving the text is the point).
 *
 * THE ROUTE'S RULES, MIRRORED ON THE WAY OUT (so the desk never sends a body it knows will be refused):
 *   - `beats` must hold AT LEAST ONE non-blank item — `['', '  ']` is a non-empty array that carries no beat, and
 *     the route 400s on it (`contractListOf` drops blanks and keeps the order, which is what makes "one beat" a
 *     real requirement rather than a type check);
 *   - `heading` and `guardrails` travel ONLY when they say something, because the route folds an absent key, an
 *     empty list and an all-blank list into ONE answer (`routes.ts:plotpointsFromBody`'s `list` returns
 *     `undefined` for all three; a MALFORMED list is `null`, and that is the 400). Omitting is therefore the tidy
 *     spelling of "this chapter carries nothing exact" — it is not a shield.
 *
 * THE SERVER, NOT THE OMISSION, DECIDES WHAT AN EMPTY `guardrails` DOES: it CLEARS. The install writes the
 * `plotlines` row's `guardrails` from `phrase/plotpoints.ts:plotpointGuardrailsOf(fields)` on EVERY path, blank
 * included (`syncPlotlineContract`, whose own header says "EVERY FIELD IS WRITTEN, blank included"), because a
 * revise body is a COMPLETE statement of that chapter's contract: an exact-content line the body does not carry is
 * a line the chapter no longer owes. That is pinned server-side in `phrase/plotlines.test.ts:682-702`, where a
 * redraft with empty exact-content lists leaves BOTH `guardrails` and `dialogue` as `[]`. So the Author who deletes
 * every guardrail line in the editor really does wipe the field, and that is the behaviour the editor relies on
 * (T13/F6 — the desk's first version of this comment claimed the opposite, "an empty guardrails box cannot wipe a
 * contract the loop wrote", which inverted the authority and would have read as a bug to the Author watching the
 * row). The "absent means leave the field alone" rule belongs to the STORE/record-tool patch layer, where only the
 * keys a patch carries are written; it is not the rule on this body.
 *
 * GUARDRAILS, NOT DIALOGUE (T4, 2026-11-28). The Author's word for what a chapter OWES is broader than quoted
 * speech: a guardrail is anything that has to happen EXACTLY — a line of dialogue, a thought, an exchange of
 * tokens — while a beat leaves room for interpretation, which is where unintended elements creep in. So the field
 * the desk SENDS is `guardrails`. `dialogue` stays on the type as the LEGACY SPELLING the server still accepts
 * (it folds those items into the guardrails list), and this desk no longer writes it: sending both would be two
 * names for one list, and the second one wins silently on the way in.
 *
 * THE DEPRECATED PROSE (`must_happen`/`must_change`) is NOT on this type: the route still accepts it from a client
 * that has not caught up and recovers beats from it (`plotlineBeatsOf`), which is compatibility on the server's
 * side of the wire, not a shape this desk writes any more.
 */
export interface PhrasePlotpointsInput {
    heading?: string;
    beats: string[];
    /** The things this chapter has to land EXACTLY. Sent only when the list carries a non-blank item. */
    guardrails?: string[];
    /** LEGACY spelling of `guardrails`; accepted by the route, never written by this desk (see the header). */
    dialogue?: string[];
}

/**
 * `POST …/phrases/groups/:groupId/revise` body for a CHAPTER ENTRY: the contract fields, plus the optional note.
 *
 * It is a SEPARATE type from `PhraseGroupReviseInput` rather than a union inside it, so every existing Summary call
 * site keeps its `{content, note}` shape and the compiler still refuses a Summary revise that forgets the prose.
 */
export interface PhraseEntryReviseInput {
    plotpoints: PhrasePlotpointsInput;
    note?: string;
}

/** What the chapter-entry revise answers: the install report, with the refreshed PHRASE ② read. */
export interface PhraseEntryReviseResult extends Omit<PhraseGroupReviseResult, 'view'> {
    view: PhraseDetailView;
}

// ---------------------------------------------------------------------------
// R1 (W2) — THE PHRASE CATALOG (`GET /phrases`)
//
// WHY THE DESK READS A CATALOG INSTEAD OF NAMING PHRASES. The create form, `POST /stories`' `start_phrase` and
// the two cleanup verbs all address the SAME thing: the phrase kinds an Author may open a book on. That set is
// the SERVER's (`shared/phrase.ts:PHRASE_CATALOG`, filtered to `enabled`), and a picker that spelled out
// 'summary' and 'plotlines' was a fourth copy of the list — which is exactly how a third phrase kind would reach
// the Author as a missing button (P15). One read, three consumers, one definition.
//
// W4 — THE ROW IS THE DEFINITION, NOT A SUBSET OF IT. This list used to be the on-demand kinds only, which left
// the create form unable to name the DEFAULT without naming a key in a component. So the read answers EVERY
// enabled kind, in catalog order, and carries BOTH words: `starts_on_demand` (the Author presses Start and hands
// over a Seed — the pressable options) and `starts_on_create` (the row arrives with the Story — the default the
// Server mints). A selector reads one field for the options it offers and the other for the default it explains;
// neither is derived from the other in the client, because a client that negated a field would be re-running the
// server's rule from an old copy of it.
//
// WHAT DOES NOT FOLLOW FROM BEING LISTED: the START VERB and the two STORY-scoped cleanup legs gate on
// `starts_on_demand`, so naming a `starts_on_create` kind is the plain create stated explicitly, never a press —
// which is why the form offers those rows as the default it explains rather than as an option to send. The form's
// "start nothing" arm is that same create with the key simply omitted (`routes.ts`: "an omitted key is the normal
// create"). THE WORKSPACE CLEANUP LEG IS THE EXCEPTION (server W6, R2): `requestSeedCleanupDraft` takes EVERY key
// on this list, because it is asked before any row exists, of the brief the create turns into that phrase's Seed —
// which is why `NewStoryForm` addresses the proofread at the on-create row when the Author pressed nothing.
// ---------------------------------------------------------------------------

/** How a phrase's entry set is decided (`shared/phrase.ts:PhraseEntryPolicy`) — enumerated, or counted by its brief.
 *  T4 widens the union with the `(string & {})` idiom: an Author-created phrase carries whatever entry policy the
 *  workspace's catalog gives it, and a closed union would turn an unknown-but-real wire value into a type error.
 *  The two preset words stay literals; nothing in the desk may branch on a word OUTSIDE them. */
export type PhraseEntryPolicy = 'static_groups' | 'chapter_entries' | (string & {});

/**
 * The structure pass that reads a phrase's Seed (`shared/phrase.ts:PhraseBriefKind`).
 *
 * `'none'` (2026-11-28, T9) is PHRASE ③'s word and it is CATALOG DATA, not an absence: the prose phrase inherits
 * the chapter SET Phrase ②'s accepted brief already declared, so a second structuring seat here would be a second
 * author of `summaries.chapter_count` (D-3b). Every caller that asks "does this phrase need a brief?" asks THIS
 * field server-side (`phrase/controller.ts:phraseStructureSeatOf` reads its empty structure seat the same way), so
 * the desk carries the word rather than casting the row into a two-word union it no longer matches.
 */
export type PhraseBriefKind = 'seed_brief' | 'plotline_brief' | 'none';

/**
 * Where the copied Seed comes from (`shared/phrase.ts:PhraseSeedSource`).
 *
 * `'derived'` (2026-11-28, T9) is PHRASE ③'s word: the server COMPOSES that phrase's Seed at the Start — the
 * compiled Summary plus every chapter's heading, beats and guardrails, in chapter order
 * (`server/phrase/narrative.ts:narrativeSeedOf`) — rather than copying text a caller handed in.
 * WHAT THE FIELD DECIDES ABOUT THE START ARMS, and it is one thing less than it used to be. The desk long read it as
 * "a `'derived'` kind has the compiled arm only" and shut the paste arm and the Seed-source picker on Narrative behind
 * it. Since S3 (2026-11-29) the field describes the DEFAULT arm and nothing else: `routes.ts` takes
 * `source:'custom'` and `source:'phrase'` on a derived definition exactly as on a supplied one, and only a press that
 * names no arm consults the definition (`routes.ts:rawSeed` asks about `source` first). So the desk uses this field to
 * title and explain the default press — never to decide which controls exist, which is what C5 corrected.
 * THE ROW VOCABULARY IS DIFFERENT AND STAYS SEPARATE: `PhraseDetailView.seed_source` is
 * `'custom' | 'compiled'` provenance (`types.ts`), not this definition field.
 */
export type PhraseSeedSource = 'story_idea' | 'supplied' | 'derived';

/**
 * One row of `GET /phrases` — a phrase kind an Author may open a book on, as the catalog states it
 * (field-for-field `server/api/projections.ts:PhraseCatalogEntry`).
 *
 * `enters_phase` is `null` for a phrase whose work lives inside a phase somebody else owns: a real answer, not a
 * missing one, and the create's phase write follows it rather than a hardcoded pair. `enabled` is always `true`
 * here — it is what made the row eligible — and it stays on the wire so a row is the definition rather than an
 * opinion about it.
 */
export interface PhraseCatalogEntry {
    /** The key every phrase-addressable route takes: `POST /stories`' `start_phrase`, `…/phrases/:key/…`. */
    key: string;
    /** The label the selector shows. */
    title: string;
    /** What starting this phrase means, in the phrase's own words — the selector's sub-label. */
    description: string;
    /** Catalog composition order, and the order this list is answered in. */
    order: number;
    enabled: boolean;
    /** Whether the Author's Start press creates the row from a Seed they hand over — the PRESSABLE options. */
    starts_on_demand: boolean;
    /**
     * S4 — whether `POST …/phrases/{key}/start` takes a Seed for this kind at all: THE START BUTTON'S GATE, read
     * from the server rather than re-derived here.
     *
     * IT IS NOT `starts_on_demand`, and neither flag alone is the answer. The server answers the OR
     * (`shared/phrase.ts:phraseIsStartable`, the same predicate the route calls before it writes anything, and
     * the value this row carries — `server/api/projections.ts:phraseCatalogView`). `starts_on_demand` opens a
     * kind the Story never creates (`plotlines`, `narrative`, every custom); `author_startable` additionally
     * opens a kind the Story DOES create and the Author may nonetheless mint another INSTANCE of — `summary`,
     * which is exactly the family-tree case S2/R3 is about: `Summary 2` is a second press, not the 409 a
     * `starts_on_demand`-only reading used to report. A rail that infers startability from `starts_on_demand`
     * therefore keeps offering a press the verb accepts for every kind EXCEPT the Summary, and refuses the one
     * press the Author asked for.
     *
     * OPTIONAL MIRROR, NOT AN OPTIONAL FACT. The server always answers it; the key is optional here so a catalog
     * read from before the field exists still types (R6's absent-means-older rule), and a consumer that needs a
     * decision falls back to `starts_on_demand` while saying nothing about the Summary.
     */
    author_startable?: boolean;
    /**
     * Whether the row arrives WITH the Story (the derived other half of `starts_on_create`, W4). Phrase ① is
     * `true` here, and that is how a create form renders the default from catalog data instead of naming a key.
     */
    starts_on_create: boolean;
    entry_policy: PhraseEntryPolicy;
    brief_kind: PhraseBriefKind;
    seed_source: PhraseSeedSource;
    /** The phase this phrase IS work, or `null` when its work lives inside a phase somebody else owns. */
    enters_phase: StoryPhase | null;
    /**
     * T4 (AC2a) — `true` on a phrase the AUTHOR created with `POST /phrases`; the built-in rows omit the key.
     * The rail renders both kinds, and only the custom rows carry a remove affordance, so the flag is READ
     * (a missing key is `undefined`, which is not `true`) — never inferred from the key or the row's order.
     */
    custom?: boolean;
}

/**
 * T4 (AC2a) — the body of `POST /phrases`: a phrase the AUTHOR adds to their workspace. `key` is the stable
 * rail id every phrase-addressable route takes (it must not collide with a built-in key — the desk refuses
 * the press before sending, and the server owns the final word), `title` is what the rail prints, and
 * `description` is the optional one-line brief the pane shows under the title.
 */
export interface PhraseCreateInput {
    key: string;
    title: string;
    description?: string;
}

// ---------------------------------------------------------------------------
// R4 (symptom 3) — WHICH PHRASE a crew row is working on
//
// THE WORD "PHRASE" HAS MEANT TWO THINGS ON THIS DESK (V-3, specifications.md:106): the rail uses it for a
// pipeline stage (Phrase ① Summary, Phrase ② Plotlines) and the crew panel has used it for one dispatched
// run ("No phrase is running"). The rail's numbering is the one the Author navigates, so a thread that says
// "working" while the rail is lit on Phrase ① reads as Phrase-① work even when the loop dispatched it against
// Phrase ②'s chapter rows. `GET /runs` therefore ATTRIBUTES each row to a phrase, in the rail's own key
// vocabulary, and `CrewPanel` prints that attribution beside the claim key.
//
// WHY IT IS PROJECTED RATHER THAN STORED: `Run` (§4.13) has no phrase field and needs none. The attribution
// is a READ of rows the book already holds — the group rows the run holds (`Run.group_refs`, the
// authoritative answer when present), then the claim key's family (`work_item_ref`) — and a stored field
// would be a second answer that a restart, a back-track or a hand-armed row could leave out of step (P1).
// The derivation lives in `server/api/projections.ts:runPhraseKeyOf`; the type lives HERE because this file
// is the wire contract the server imports its return types from (the file's own preamble rule).
// ---------------------------------------------------------------------------

/**
 * The phrase a crew row belongs to, in the rail's key vocabulary (`shared/phrase.ts` keys).
 *
 * `'unknown'` is AN ANSWER, not a shrug: it means the row carries neither a group set nor a key the desk can
 * read a phrase out of — every shared-family pass (`wi_review_groups_*`, `wi_summary_score_*`,
 * `wi_group_check_*`) whose claim key is a group VECTOR hash that all THREE phrases can mint (T13/F8 — Phrase ③'s
 * prose review seats arm the same family, `server/loop/work.ts:2088-2093`). A surface that got
 * `'unknown'` says so; it may not fall back to Phrase ①, which is the defect R4 names.
 *
 * T6 (2026-11-28) adds `'narrative'` for the same reason the list has every other word: the projection derives the
 * key from the GROUP ROWS a run holds (`runPhraseKeyOf`), and Phrase ③'s prose entries are rows of the `narrative`
 * phrase, so a Writer filling a chapter on the desk's ③ pane attributes as `'narrative'` — which the crew line and
 * the rail print as `Phrase 3 — Narrative` (`story-nav.crewPhraseMarks` resolves the word off the rail's own list,
 * so the number cannot drift when the rail renumbers). A build whose catalog has no Narrative kind never answers
 * this word; adding it to the union is what lets the desk read a phase-③ row WITHOUT misfiling it under Phrase ①.
 *
 * T4 (2026-11-29) WIDENS THE UNION FOR CUSTOM PHRASES (`| (string & {})`). A run dispatched against a phrase the
 * Author created attributes with THAT key, and a closed union would make the wire answer a type error; the
 * widening idiom keeps the preset words as literals for autocomplete while accepting any key. Consumers must
 * resolve a word through `story-nav.ts:phraseTitleFor` (preset → rail label, custom → catalog title, bare key →
 * the key) — never through a lookup that assumes one of the four known words.
 */
export type RunPhraseKey = 'summary' | 'plotlines' | 'narrative' | 'unknown' | (string & {});

/**
 * One `GET /runs` row: the §4.13 record plus the phrase attribution.
 *
 * The field is OPTIONAL on the client because not every route that answers a `Run` is the crew listing —
 * `POST /runs/:id/kill` and `POST …/assistant` answer the plain row, and a desk that read `phrase_key` as
 * always-present would print "Phrase undefined" over a row it killed a second ago. Absent means "this route
 * never attributed it", which the crew panel renders with the same honest line as `'unknown'`.
 *
 * R10 — the two routes that DO attribute are `GET /runs` and `GET /stories/:id`: the Story payload's `runs`
 * slice (declared as `Run[]` on `StoryView` below, because the §4.13 record is what that slice has always
 * carried) ships the same additive `phrase_key` on every row, from the same projection function
 * (`server/api/projections.ts:projectRunRow`). One rule, one answer on both paths — pinned by
 * `server/api/run-phrase-attribution-story-view.test.ts`.
 */
export type ProjectedRun = Run & { phrase_key?: RunPhraseKey };

/**
 * One round of the loop as the stalled screen reads it (U-1a). Field-for-field the server's
 * `LevelHistoryEntry`; declared here because the client contract lives in this file (projections.ts
 * imports its own return types from here, so the server cannot drift from the shape).
 */
export interface LevelHistoryRow {
    round: number;
    at: string;
    phase: StoryPhase;
    /** level -> `passed/total`, the same numbers L-14's `consistency` sentence renders. */
    levels: Record<string, string>;
    fingerprint_closed: string[];
    fingerprint_reopened: string[];
    findings_confirmed_new: string[];
    flat_streak: number;
    trend: Trend;
    runs_closed?: number;
}

/**
 * §10.2 U-10 — the flavours the Author's queue can carry (findings, escalations, tool gaps, structured
 * questions).
 *
 * IDEAS (2026-11-29, final correction) — `'idea'` IS OFF THIS UNION, IN LOCKSTEP WITH THE SERVER. The kind used
 * to stay listed on the theory that an older server might still put one on the list, and the desk carried a
 * filter for it. That theory has no producer: `server/api/projections.ts:queueItems` publishes no idea row, and
 * `server/api/contract.ts:QueueItemKind` — the contract this file mirrors — took the member out of its enum on
 * the same day, along with the swagger enum. It is safe in a way a STORED token is not (`pending_kind`'s
 * `'idea_selection'` stays, because books written before the change carry that word): a queue item is DERIVED
 * from findings, escalations, tool gaps and structured questions at read time and is never stored, so a legacy book
 * contributes no `idea` item and there is no old row to read tolerantly.
 *
 * T12 (2026-11-30) — `'question'` APPENDS without disturbing the three operational kinds. A question is a
 * DERIVED queue row like the others, and its payload is the structured `QueueQuestion` below rather than prose
 * parsed out of `detail`. The member is added last so the existing order (`finding`, `escalation`, `tool_gap`)
 * remains the order older surfaces already pin; the server's `QueueItemKind` contract gains the same member.
 *
 * WHY THE DESK STILL IGNORES A KIND IT CANNOT NAME (`AuthorQueue.tsx`): this list is also the desk's membership
 * test, so a row from an older build is dropped rather than drawn as a title over no controls — the same honest
 * outcome as before the rename, now with no dead `'idea'` branch to maintain.
 */
export const QUEUE_ITEM_KINDS = ['finding', 'escalation', 'tool_gap', 'question'] as const;
export type QueueItemKind = (typeof QUEUE_ITEM_KINDS)[number];

/**
 * T12 — WHO a structured question is addressed to.
 *
 * `'author'` is the only target this desk may answer; the agent targets are carried so a question row can be
 * rendered defensively (`waiting on <target>`) without inventing a second client-side audience model. The
 * server's target-aware delivery and agent answer passes are a separate worker's scope.
 */
export type QuestionTarget = 'author' | 'writer' | 'editor' | 'critic' | 'reader' | 'researcher';

/**
 * T12 — one selectable answer a question offers. `id` is the LITERAL the server validates on the answer route,
 * so the desk submits this value — never the option's array index, which is not an identity.
 */
export interface QuestionOption {
    id: string;
    label: string;
}

/**
 * T12 — the structured question payload a `QueueItem` of kind `'question'` carries.
 *
 * WHY IT IS NOT PARSED FROM THE ROW'S PROSE: the escalation path printed a free-text request and accepted a
 * sentence in reply; a numbered list embedded in `detail` would make the option literals the desk submits depend
 * on client-side parsing. The wire names the prompt, its optional context, the target, and the exact option ids
 * and labels, so the form renders one native radio per option and sends the chosen `id` verbatim.
 *
 * `asker_role` is never `'author'` (an Author does not ask itself), and `asker_role_name` is the server's display
 * string for that role when the row needs to name who asked.
 */
export interface QueueQuestion {
    prompt: string;
    context?: string;
    target: QuestionTarget;
    options: QuestionOption[];
    asker_role?: Exclude<QuestionTarget, 'author'>;
    asker_role_name?: string;
}

/**
 * U-10 / U-10a — one item on the Author's desk, aggregated across Stories. For the operational kinds,
 * `title`/`detail` are the EDITOR's rewrite (D-34a): the claim in the Author's reading surface, not the
 * reviewer's wording, because the queue is the loop-engineering aimed at the human. A `question` row is the
 * exception with its own structured payload (`question`): its prompt and context are rendered from there, not
 * from the operational `title`/`detail` fields.
 */
export interface QueueItem {
    kind: QueueItemKind;
    /**
     * T5 (additive) — the FINDING's claim type, on the `finding` rows only. It cannot be called `kind`:
     * that field is already this row's queue discriminator (`QUEUE_ITEM_KINDS`: 'finding' | 'escalation' |
     * 'tool_gap' | 'question'). Absent on the other flavours, and `'issue'` for a finding raised before the field
     * existed.
     *
     * T3 — typed as the dashboard's `FindingKindWire` rather than the shared enum, for the reason named
     * there: the proposal token is mid-rename server-side, and this row's ONLY consumer is
     * `story-contract.ts:findingKindLabel`, which reads both spellings and defaults absence to Issue.
     */
    finding_kind?: FindingKindWire;
    story_id: string;
    story_title: string;
    id: string;
    title: string;
    detail?: string;
    evidence: string;
    cost?: Cost;
    created_at: string;
    /**
     * T12 — the structured payload of a `kind: 'question'` row. Optional on the type because the queue is a
     * discriminated union carried by a flat record: every other kind answers no `question`, and a question row
     * from an older build may carry none at all. The desk renders a question from THIS field and never parses
     * `title`/`detail` into options; a missing payload is dropped by the queue's served-row filter.
     */
    question?: QueueQuestion;
}

/**
 * T12 — the body of `POST /stories/:storyId/questions/:questionId/answer`.
 *
 * BOTH FIELDS ARE OPTIONAL ON THE WIRE because the answer may be one option, free text, or both. The desk
 * builds the body with the keys it actually has: it OMITS `option_id` when no radio is selected and OMITS
 * `custom` when the trimmed text is blank. An empty body is refused client-side; the server owns literal,
 * staleness and ownership validation.
 */
export interface AnswerQuestionInput {
    option_id?: string;
    custom?: string;
}

/**
 * T12 — what the answer route answers: the settled question, its task, and the answer record the server wrote.
 *
 * `state: 'done'` is the one receipt state this client accepts; `directive_id` is the delivery leg the server
 * owns, and `answer.option_id` is `null` when the Author answered in prose only.
 */
export interface AnswerQuestionReceipt {
    question_id: string;
    task_id: string;
    state: 'done';
    answer: {
        option_id: string | null;
        custom: string;
        answered_by: string;
        answered_by_run?: string;
        answered_at: string;
        directive_id?: string;
    };
    directive_id: string;
}

// ---------------------------------------------------------------------------
// Mutation payloads (bodies are pinned by the route table; the ops are the §5.1 dial verbs)
// ---------------------------------------------------------------------------

/**
 * `POST /stories` body. `chapter_count` is Author truth — declared, never agent-chosen (D-3b).
 * The route lets the server name an untitled Story from its Seed, which is what the Create Story
 * tab's "tell the Editor" path uses; the form still sends all three fields.
 *
 * R4 (W2) — `chapter_count` has a THIRD state now, and it is the OMITTED one. Sending a number declares it (the
 * engine records the same number as `Story.chapter_count_request` in the same commit, so the declaration and the
 * count can never disagree); sending nothing is not a declaration, it is "the Editor decides", and the row says so
 * with `chapter_count_request: null`. The form therefore sends the key ONLY when the Author typed a number —
 * an empty box must not become a `0`, a `NaN` or an invented 1 (R4's honesty rule). The route validates it as an
 * integer ≥ 1, and the form refuses anything else before dialing.
 *
 * R2 (W2) — `start_phrase` opens a book ON a phrase the Author picks, in the create's own commit: the engine starts
 * that phrase's controller and moves the pointer to the phase its catalog row names (`enters_phase`), so there is
 * no follow-up Start press and no window in which a sweep catches a book in phase ① that was created to work
 * somewhere else. The legal values are `GET /phrases`' keys, validated server-side by the same
 * `isStartablePhraseKey` the cleanup verbs and the engine's guard call; omitting the key is the ordinary create.
 *
 * WORKSPACE NAME (2026-11-30) — `idea` IS OPTIONAL, AND AN OMITTED ONE IS NOT A PLACEHOLDER. The desk's create press
 * now makes a WORKSPACE by NAME: `POST /stories` accepts `{ title }` with no `idea` at all, the route stores an empty
 * idea, and the engine invents no sentence for the Author who has not written one yet ("create a Workspace using only
 * its name, no Seed"). A Seed still arrives later on the phrase that needs it (`PhraseSeedPane`, `startPhrase`), which
 * is why the field stays on this type: a create WITH an idea is wire-compatible and the directive bar's one-sentence
 * path still sends one. What must not come back is a client-side stand-in — a blank workspace is a blank workspace
 * (`components/NewStoryForm.tsx` sends only the title).
 */
export interface CreateStoryInput {
    title?: string;
    /** The workspace's Seed. Absent/blank means an empty idea, and the engine mints no placeholder. */
    idea?: string;
    chapter_count?: number;
    /** A startable phrase's catalog key (`PhraseCatalogEntry.key`); absent means the loop's own opening phrase. */
    start_phrase?: string;
    /** Phase ①: Writer samples per Summary (standard 5 when omitted). */
    summary_sampling?: number;
    /** Phase ①: Critic passes per sample (standard 5 when omitted). */
    summary_critics?: number;
}

/**
 * `PATCH /stories/:id` body. `auto_approve` is the D-35 dial, which doubles as the drain
 * threshold (D-35b): including `minor` makes the Story drain later, and the sweep re-reads it.
 */
/**
 * T-W4 — the catalog key the Phrase ② routes address (`phrases.key`), spelled ONCE.
 *
 * The server's phrase catalog owns the word (`server/phrase/catalog.ts`), and every route takes it in the path, so
 * the store, the panes and the fakes all address the same phrase through this constant. A component that typed
 * `'plotlines'` by hand would be a second spelling of a server identifier — the failure mode this file's other
 * aliases exist to prevent.
 */
export const PHRASE_PLOTLINES_KEY = 'plotlines';

/**
 * T6 (2026-11-28) — PHRASE ③'s catalog kind: the NARRATIVE phrase, the chapter PROSE.
 *
 * Same rule as the alias above: the server's catalog owns the word (`shared/phrase.ts:PHRASE_NARRATIVE_KEY` once T3
 * lands it), the routes take it in the path, and the desk's rail row, pane, store slots and fakes all address the
 * phrase through this ONE spelling. `'chapters'` is NOT this key — `chapters` is the loop's PHASE (and the desk's
 * classic-lane panel), while `narrative` is the phrase whose chapter-entry rows are that phase's group loop. Two
 * spellings for what looks like one noun is deliberate, and it is the pair the catalog already states for Phrase ②:
 * kind `plotlines` enters phase `plotlines`, kind `narrative` enters phase `chapters`.
 *
 * IT IS A KEY, NOT A CLAIM THAT THE BUILD HAS THE PHRASE. The desk learns which kinds exist from `GET /phrases`
 * (R1/P15) and learns whether THIS book has the row from `story.phrase_started.narrative`; a build without the
 * catalog entry simply never answers this key, and every read of it falls back to the honest "not started" line.
 */
export const PHRASE_NARRATIVE_KEY = 'narrative';

export interface StoryPatch {
    title?: string;
    idea?: string;
    chapter_count?: number;
    auto_approve?: Cost[];
    /** Phase ①: how many Writer samples one Summary gets (standard 5). */
    summary_sampling?: number;
    /** Phase ①: how many Critics critique each sample (standard 5). */
    summary_critics?: number;
    /**
     * R2 — the Setting that lets the Editor lock a SUMMARY GROUP in, on its own judgement over the Critic's
     * findings for that group and the Reader's score and rationale beside them.
     *
     * ABSENT MEANS OFF, which is what keeps every legacy `PATCH` body and every Story written before the
     * Setting exists behaving exactly as it did: the Editor has no group-lock power, and the Author still
     * locks and unlocks groups by hand. It is a Story setting rather than a derived fact because the Author
     * owns the switch — the same reason `auto_approve` and `summary_mode` are settings (D-35, R6).
     */
    editor_group_locking?: boolean;
    /**
     * T-W4 — PHRASE ②'s dial, on the same `PATCH /stories/:id` route (`routes.ts` validates the two words exactly
     * as `summary_mode`'s are validated).
     *
     * `'groups'` turns the chapter entries into the Author's writable surface (the loop materializes one entry per
     * chapter the Plotlines brief declares); `'classic'` keeps the §4.3 plotline tools' pipeline, which is what
     * every book written before Phrase ② runs. ABSENT MEANS `'classic'` — the projection echoes it that way and the
     * catalog reads an absent value as classic, so a Story from before the dial keeps its records view.
     *
     * THE DIAL CLOSES WHEN THE PHRASE STARTS (`phrase_started.plotlines`): the entry rows and the brief are written
     * against the mode that produced them, so switching it afterwards would leave rows the new mode cannot explain.
     * The route refuses with a 409 that names the two controls the Author CAN still act on; the Settings pane
     * disables the dial from the same projected flag rather than waiting for the refusal.
     */
    plotlines_mode?: 'groups' | 'classic';
}

/** §6.3a L-32 — the two backtrack targets; Phase ③ is the current phase, so only ①/② are reachable. */
export type BacktrackPhase = 'summary' | 'plotlines';

/** §7 / U-6 — one edit to the Goal's criterion list. */
export interface GoalCriterionOp {
    op: 'add' | 'remove' | 'setHard';
    id?: string;
    criterion?: Criterion;
    hard?: boolean;
}

/** `PATCH /stories/:id/goal` — threshold plus the criterion edits, in order (G-1). */
export interface GoalPatch {
    threshold_soft?: number;
    criteria: GoalCriterionOp[];
}

/** D-24 / §8.1 — undo one section write; the pair addresses the §4.4 span. */
export interface UndoTarget {
    chapter_id: string;
    section_id: string;
}

/** §8.6 — the Author-invoked assistant run, aimed at one artifact (never a chat reply). */
export interface AssistantRequest {
    target: 'summary' | 'directive';
    text: string;
}

/** §4.12 / D-17 — `template` for New, `duplicate_of` for Duplicate (built-ins are duplicate-only). */
export interface CreateTemplateInput {
    template?: Template;
    duplicate_of?: string;
}

/**
 * U-13a / D-23 — the Author's merge request, field for field what §8.2's `requestMerge` takes.
 * `parts` is the merge brief ("the opening of revision_1, the ending of revision_2"): the Writer who
 * picks the task up works from that sentence and nothing else, so the Author's taste has to be IN it
 * (D-23: the merged text is a new draft, and the drafts being merged stay competing until it exists).
 */
export interface RevisionMergeRequest {
    unit_ref: string;
    revision_ids: string[];
    parts: string;
    why?: string;
}

/**
 * `GET /stories/:id/knowledge` — the Story's durable knowledge directory.
 *
 * Each section is one harness knowledge article (tags `story:<id>` + `section:<key>`), stored
 * outside every phrase at `<storeRoot>/harness/knowledge/`. The client renders the directory;
 * it never re-derives an entry from the book (the same rule L-14 applies to levels).
 */
export interface StoryKnowledgeEntry {
    key: string;
    title: string;
    body: string;
    tags: string[];
}

export interface StoryKnowledgeSection {
    key: string;
    title: string;
    article_id: string | null;
    updated_at: string | null;
    entries: StoryKnowledgeEntry[];
}

export interface StoryKnowledgeTree {
    story_id: string;
    story_title: string;
    sections: StoryKnowledgeSection[];
    /** True when a section article could not be materialised (the knowledge store is unavailable). */
    degraded: boolean;
}

// ---------------------------------------------------------------------------
// T2 (2026-11-28) / W-DESK (2026-11-29) — THE WORKSPACE KNOWLEDGE SURFACE
//
// FOUR ROUTES, ONE SURFACE, AND ONE WORKSPACE PER CALL:
//   * `GET  /knowledge?story_id=`           → the entries, grouped by canonical kind
//   * `POST /knowledge/requests`            → a request for knowledge the Researcher has not been asked for
//   * `GET  /knowledge/requests?story_id=`  → every request and where it stands
//
// W-DESK — THE SURFACE IS THE WORKSPACE'S, SO EVERY CALL NAMES ITS WORKSPACE. An author-facing Workspace is
// the entity the desk calls a `Story` internally (decision 1: no identifier rename), and knowledge is scoped to
// it: it arrives with the workspace, it is read per workspace, and it disappears with the workspace it belongs
// to. The `?story_id=` query and the POST body's top-level `story_id` are the agreed contract with the backend
// worker (`packages/underload/storyline`), and the desk's cache is keyed by it for the same reason — switching
// workspaces may never show the previous workspace's rows.
//
// WHY THE READ IS GROUPED BY KIND RATHER THAN ONE FLAT LIST. The rail section this feeds is three
// subdirectories (Characters, Locations, Items), and a flat array would make each pane filter one list
// by a `kind` field the server already grouped on — three copies of the same filter, three chances to
// disagree with the wire about which rows are locations. Grouping is also the shape that survives an
// empty kind: `locations: []` says "no locations yet" while an absent key says "the build has no such
// kind", and the pane answers differently for each.
//
// WHY NOTHING HERE IS SHARED BETWEEN WORKSPACES. W-DESK (2026-11-29) retires the host-wide reading of this
// surface: knowledge is workspace-scoped, so a row belongs to the workspace the Author opened and is deleted
// with it. Nothing was renamed to say so — `story_id` IS the workspace's id on the wire — but every call now
// carries one, and `state.ts:workspaceKnowledge` is a per-workspace record rather than one host-wide slot.
//
// WHY NOT `StoryKnowledgeTree` ABOVE. That type is the STORY projection on
// `GET /stories/:id/knowledge` (harness articles, nine sections, one book). Same word "knowledge",
// different surface, different owner — hence `Workspace*` on everything below, so a reader cannot mix
// the two up and a rename of one cannot silently retarget the other.
// ---------------------------------------------------------------------------

/**
 * `GET /knowledge?story_id=` — one WORKSPACE's entries, keyed by the canonical kind.
 *
 * Every key of {@link WorkspaceKnowledgeCategory} is present in the response the desk expects; a kind
 * with no rows answers an empty array rather than dropping its key. `degraded` mirrors the story
 * directory's flag: the store could not answer, which the pane reports as itself rather than as "no
 * knowledge yet".
 *
 * T4 (2026-11-29) RE-CONFIRMED AGAINST THE CANONICAL CONTRACT: the flag is OPTIONAL AND THE SERVER NEVER
 * SENDS IT — an absent `degraded` IS a full read, and the desk keeps its handling exactly as T2 wrote it
 * (`knowledge-pane.tsx` prints a partial-read line only when a row is literally `true`). Dropping the
 * field from the mirror would have been the wrong "cleanup": it costs nothing to carry and a future
 * partial read would need it.
 */
export interface WorkspaceKnowledgeSurface {
    characters: WorkspaceKnowledgeEntry[];
    locations: WorkspaceKnowledgeEntry[];
    items: WorkspaceKnowledgeEntry[];
    /** T11 — the abilities shelf. REQUIRED like its three siblings: a missing key is a broken read. */
    skills: WorkspaceKnowledgeEntry[];
    /** True when the knowledge store could not answer at all (the read is a partial, not an empty). */
    degraded?: boolean;
}

/**
 * `POST /knowledge/requests` — the body the route takes: which workspace the knowledge belongs to, which
 * sheet, which subject, and the optional scope the answer has to be good for.
 *
 * `subject` is required and is free text on purpose: the desk cannot know whether the Author is naming
 * a real place, an invented one, or a living person written as fiction — that is the Researcher's
 * question, not the form's.
 *
 * C7 / W-DESK (2026-11-29) — `story_id` IS REQUIRED, and the optionality this type carried was the desk
 * agreeing with a server rule that no longer exists. R2 (2026-11-29) let the field be absent and let the
 * SERVER choose the book ("an explicit story, else the lowest-id open story"); knowledge is workspace-scoped
 * now, so a request that names no workspace has no shelf to file its answer on and no sweep to work it. The
 * canonical mirror is the server's `KnowledgeRequestBody`
 * (`packages/underload/storyline/src/server/api/contract.ts:402`, S4): the scope is required, a missing one is
 * a 400 and an unknown one a 404, and neither writes a row. An optional field on this side would let a surface
 * file — and show as filed — a request the route turns down.
 *
 * THE HOST THAT USED TO JUSTIFY THE ABSENCE — a read-only shell, or a directive pressed before a workspace
 * exists — has no request to file either, so nothing is lost by asking for it: the pane's press is inside a
 * workspace, and the binding (`shell-binding.ts:requestKnowledge`) supplies the id of the workspace it is bound
 * to. The field is top-level, not nested, because that is the shape of the server contract — a nested or
 * query-only id would be a second answer to "which workspace", and the route would read the wrong one.
 */
export interface KnowledgeRequestInput {
    /** THE workspace this knowledge belongs to — the wire's `story_id`, the desk's Workspace id. */
    story_id: string;
    kind: WorkspaceKnowledgeCategory;
    subject: string;
    /**
     * T11 — the entry the ask is ABOUT, when the Author asked from an open entity. It is the id half
     * of the exact `(kind, target_id)` address: the server records it on the request, and the requests
     * list resolves it against the loaded frame. A shelf-level request omits it entirely.
     */
    target_id?: string;
    brief?: string;
}

/**
 * What a PRESS supplies, as opposed to what the wire receives: the same body with the scope still open.
 *
 * WHY TWO TYPES RATHER THAN ONE OPTIONAL FIELD. The Author's form, the pane's actions and the shell binding all
 * know the question and not the book — the workspace is the shell's scope, and the binding overwrites any id a
 * caller brings (`shell-binding.ts:requestKnowledge`, pinned in `shell-binding.knowledge.test.ts`). The route,
 * after S4, knows nothing else: the scope is required and its absence is a 400. One optional field forced those
 * two facts into one type, which is how the desk ended up posting a body with no scope from the create screen and
 * calling the route's refusal the server's business (C7). Two types say each thing where it is true: this one is
 * what a caller hands over, `KnowledgeRequestInput` is what `ApiClient` posts, and the store is the single place
 * that turns one into the other (`state.ts:requestKnowledge`).
 *
 * `story_id` stays OPTIONAL HERE, and not as the old hedge: a press may name a workspace — the row under the
 * cursor, a restored frame — and when it does, that id wins over the one on screen (the desk re-reads the frame
 * the ask belongs to, not whatever is active when the answer lands).
 *
 * R3 (2026-12-01) — `kind` IS OPTIONAL HERE TOO. The cross-kind Research Requests destination asks a question
 * with no shelf open, and the store resolves the missing kind from the question (`knowledge-request-kind.ts`)
 * before it builds the wire body. An explicit kind always wins and is forwarded untouched; an omitted one is
 * inferred, and if the question names no single shelf the store commits an error and files nothing. The wire body
 * (`KnowledgeRequestInput`) keeps `kind` REQUIRED, because the route still validates one — only the press may
 * leave it open.
 */
export type KnowledgeRequestPress = Omit<KnowledgeRequestInput, 'story_id' | 'kind'> & {
    /** The workspace the press NAMES, when its caller knows one; the store falls back to the one on screen. */
    story_id?: string;
    /** The shelf the press names, when it has one; omitted means "infer this from the question". */
    kind?: WorkspaceKnowledgeCategory;
};

/**
 * R2 (2026-11-29) — the BINDING half of a `POST /knowledge/requests` answer: where the server put the work.
 *
 * The desk renders the REQUEST row, not this, and that is deliberate: the row is what the requests list
 * shows, and the binding is the server's decision about which book research runs against. It is typed and
 * kept anyway, for two honest reasons — the pane's "which book is this research for?" line can come from
 * here without a second read, and a client that did not model it would silently drop the answer the route
 * gives.
 *
 * C7 (2026-11-29) — `story_id` IS NOT NULLABLE, which retires the D4 note that sat here. D4 was right about
 * the server of its day: the field WAS `string | null`, because a request could be filed with no scope and
 * left unbound while no Story was open. S4 removed both arms
 * (`packages/underload/storyline/src/server/api/contract.ts:416-431`): the body's `story_id` is required, the
 * 400/404 refusals run before anything is written, and the route builds this object from the id it validated,
 * so every response that carries a dispatch names the workspace it landed in — `dispatch.story_id` always
 * equals the request's. THE ROW BESIDE IT KEEPS ITS NULLABLE `story_id` (`WorkspaceKnowledgeRequest`, the
 * stored record, which still answers rows written before the scope existed); do not read the two fields as
 * one rule. `note` is REQUIRED here exactly as on the wire, because it is the server's own sentence for the
 * binding rather than an optional aside.
 */
export interface KnowledgeRequestDispatch {
    /** THE workspace the request landed in — the id the Author pressed in, never a server guess. */
    story_id: string;
    /** The queue row the Researcher picked the work up under, or `null` while no row is armed. */
    work_item_ref: string | null;
    /** The server's own sentence for the binding. */
    note: string;
}

/**
 * R2 — THE SHAPE `POST /knowledge/requests` ANSWERS: 201 `{ request, dispatch }`.
 *
 * WHY THE DESK UNWRAPS IT. The store's `requestKnowledge` verb answers the REQUEST, because that is the
 * row the pane confirms and tracks; a client that returned the wrapper would push the unwrap into the
 * store and the pane, which is two places to get the field wrong. The wrapper is exported so a caller that
 * wants the dispatch can ask for it without re-deriving the route's shape.
 */
export interface KnowledgeRequestResponse {
    request: WorkspaceKnowledgeRequest;
    dispatch: KnowledgeRequestDispatch;
}

/**
 * D1 (2026-11-29) — `GET /knowledge/requests` answers an ENVELOPE, not a bare array.
 *
 * The canonical mirror is the server's own `KnowledgeRequestList`
 * (`packages/underload/storyline/src/server/api/contract.ts:358`), and the route builds it that way
 * (`src/server/api/routes.ts:2035`): `{ requests: [...] }` with `requests` REQUIRED — an empty workspace answers
 * `{ requests: [] }`, never a bare `[]`, exactly like the POST's `{ request, dispatch }` above. The desk client
 * used to type this response as `WorkspaceKnowledgeRequest[]`, which is why both desk suites stayed green
 * against a shape no real server sends: every fake answered an array, while the real route hands
 * `state.ts:refreshKnowledgeRequests` an object whose `.length` is undefined and whose `.map` is not a function
 * (`components/knowledge-pane.tsx:264` reads `requests.length`). THIS mirror is the fix, and the unwrap lives in
 * `listKnowledgeRequests` below for the same reason `createKnowledgeRequest` unwraps `.request` — one place
 * reads the envelope, so the store verb and the requests pane keep their plain-array contract.
 */
export interface KnowledgeRequestList {
    requests: WorkspaceKnowledgeRequest[];
}

/**
 * The frame the four knowledge panes and the request bar read: the entries (or `null` while the read
 * has not landed / refused), the requests, and the read's own refusal.
 *
 * WHY A SEPARATE FRAME OBJECT RATHER THAN FIELDS ON `StoryViewData`. `StoryViewData` is one STORY's
 * projection, assembled per book (`shell-binding.storyViewData`); knowledge belongs to the workspace,
 * so threading it through the story frame would make it look like another per-story slice and invite a
 * filter by `story.id`. The shell assembles this from the store's workspace slots and hands it to the
 * rail and to the panes beside the story frame — two sources, named apart, no implied ownership.
 *
 * W-DESK (2026-11-29) — ONE FRAME PER WORKSPACE. `state.ts:workspaceKnowledge` is a record keyed by the
 * workspace id and the shell passes `workspaceKnowledge[activeStoryId]`, so a pane can only ever be handed
 * the rows of the workspace its rail is standing in. The frame itself stays id-free on purpose: the key that
 * selected it is the id, and a second id inside the payload is a second answer that can disagree with the key.
 */
export interface WorkspaceKnowledgeFrame {
    /** The grouped entries; `null`/absent means the read has not landed (or refused — see `error`). */
    entries: WorkspaceKnowledgeSurface | null;
    /** Every request and where it stands, newest first as the server sent it. */
    requests: WorkspaceKnowledgeRequest[];
    /** The entries read's own refusal, in the server's words (L-13) — absent when the read answered. */
    error?: string | null;
    /**
     * T6 correction (2026-12-01) — WHETHER THE REQUESTS ROUTE HAS ANSWERED for this frame.
     *
     * The two knowledge routes are INDEPENDENT reads (`GET /knowledge` and `GET /knowledge/requests`), and
     * `state.knowledge.test.ts` pins the frame they can legally produce together: entries refused while the
     * requests answered, requests refused while the entries answered, and either one still in flight. So request
     * readiness is its own fact and is NEVER inferred from `entries` or from `error` — a pane that did so hid the
     * rows a successful requests read had already delivered, or printed an entries refusal as a request refusal.
     *
     * `true` means a requests read answered successfully (an empty list is a LANDED answer); `false` means the
     * request state is unknown: the read has not landed, or the last one refused (`requestsError` says which).
     */
    requestsLanded: boolean;
    /**
     * T6 correction — the REQUESTS read's refusal, in the server's words (L-13). `null` when the last read
     * answered; a sentence means the last request read refused, even when earlier rows are still on `requests`.
     *
     * Distinct from {@link error} on purpose: `error` is the shelf/entries flight's sentence, and the request
     * pane must not print it (nor a shelf pane print this one).
     */
    requestsError?: string | null;
}

/**
 * THE FRAME A WORKSPACE HAS BEFORE ITS READ LANDS — the value a caller passes when the store has no key for the
 * workspace it is standing in (`state.ts:workspaceKnowledge` is a record, so an absent key is the same answer as
 * `entries: null`: "the desk does not know", not "this workspace knows nothing").
 *
 * WHY A SHARED CONSTANT RATHER THAN A FRESH LITERAL AT EACH CALL SITE. The panes are `React.memo` surfaces and the
 * shell rebuilds this on every render; a new object each time would re-render the Knowledge section on an unrelated
 * tick. The one state that must not be mutated is `requests`, and nothing in the desk writes to a frame — the store
 * replaces the whole frame at commit (`state.ts:patchWorkspaceFrame`), so the shared value is read-only by
 * construction rather than by convention.
 */
export const UNREAD_WORKSPACE_KNOWLEDGE: WorkspaceKnowledgeFrame = {
    entries: null,
    requests: [],
    error: null,
    // Neither route has answered for a workspace the store has never read: both are in flight/unknown, not empty.
    requestsLanded: false,
    requestsError: null
};

/**
 * U-8 — the provider's model catalog (`GET /agents/models`), the only choices the roster's
 * dropdown offers. `base_url` is the provider root the harness engine dials.
 */
export interface AgentModelCatalog {
    base_url: string;
    models: string[];
}

/**
 * S-5 — the loop's live fan-out ceiling, read from `GET /loop`. ONE number across EVERY Story: the
 * sweep fills up to it and no further, so it is the throttle on how many threads the crew may run at
 * once (the per-template `max_concurrent` on a template card is a second, smaller ceiling under it).
 *
 * It is host configuration, not a Story record — remembered with the roster's model choices, and pinned
 * at boot by `STORYLINE_GLOBAL_MAX_CONCURRENT` when an operator set one (`server/loop/ceiling.ts` states
 * the precedence) — which is why the control that edits it sits on the GLOBAL employee rail rather than
 * on a Story pane.
 */
export interface LoopSettings {
    global_max_concurrent: number;
    /** Threads live right now, counted from the durable run rows (S-5, L-2). */
    live_runs: number;
}

/** One closed run row, kept on a tile so a failed thread does not vanish into `idle` (S-3, U-8). */
export interface AgentRecentRun {
    run_id: string;
    story_id: string;
    story_title: string;
    work_item: string;
    state: 'spawning' | 'working' | 'reporting' | 'torn_down' | 'failed' | 'abandoned';
    started_at: string;
    ended_at?: string;
    end_reason?: string;
    no_op: boolean;
    tokens: number;
}

/** One employee on the global roster, with every Story thread it is currently working. */
export interface AgentStatusRow {
    /** `writer` | `editor` | `critic` | `reader` — the Storyline role, shared by every Story. */
    kind: string;
    title: string;
    status: 'idle' | 'running';
    /** The harness rank this employee holds; `A` is a peer, not a lead (V-2, D-38a). */
    rank?:
        | 'A'
        | 'B'
        | 'C'
        | 'D'
        | 'E'
        | 'F'
        | 'G'
        | 'H'
        | 'I'
        | 'J'
        | 'K'
        | 'L'
        | 'M'
        | 'N'
        | 'O'
        | 'P'
        | 'Q'
        | 'R'
        | 'S'
        | 'T'
        | 'U'
        | 'V'
        | 'W'
        | 'X'
        | 'Y'
        | 'Z';
    /**
     * U-8 / T-6b — the roster's model for this employee, or the process model when the Author has
     * set none. Optional on the client contract so an older/fake projection still renders: the
     * tile says "not reported" rather than inventing a model.
     */
    model?: string;
    /** `agent` when the Author set it on this roster; `default` for the process model. */
    model_source?: 'agent' | 'default';
    /**
     * Template roles that name their own model for this kind. A role model wins until the Author
     * sets a roster choice here; listing them is what stops the tile misreporting the crew (T-6b).
     */
    template_models?: Array<{ template: string; role: string; model: string }>;
    working: Array<{
        story_id: string;
        story_title: string;
        phase: 'summary' | 'plotlines' | 'chapters';
        role_name: string;
        work_item: string;
        thread_id: string;
        started_at: number;
    }>;
    /** The newest closed threads of this kind, newest first — the tile's "why did it end" (S-3). */
    recent?: AgentRecentRun[];
}

/** The four states a retained thread bar can read. */
export type AgentThreadState = 'running' | 'torn_down' | 'failed' | 'abandoned';

/**
 * U-8 — one step a RUNNING thread has taken. The Author reads these below the (collapsed)
 * request to see what the employee is doing right now; a closed thread drops them, because a
 * finished bar is judged on its request and its answer only.
 */
export interface AgentThreadActivity {
    /** When the step landed (ISO 8601). */
    at: string;
    /** One line: the tool it called (with its result), or the prose turn it produced. */
    text: string;
}

/**
 * One thread of one employee, as the employee tile's content surface renders it. A thread is the
 * employee acting as an agent for one Run.
 * harness's execution unit: the Story is the harness, the phase is its session, and this row is
 * one conversation inside that session. A closed thread's detail is `request` + `answer`; a
 * running thread also carries `activity`, the steps it is taking right now (U-8).
 */
export interface AgentThreadRecord {
    /** The engine thread id; unique for the life of the record. */
    thread_id: string;
    /** The Storyline Run row this thread belongs to (a panel's N threads share one id). */
    run_id: string;
    story_id: string;
    story_title: string;
    /** The phrase (session) the thread ran in — P1 Summary, P3 Plotlines, P4 Chapters. */
    phase: 'summary' | 'plotlines' | 'chapters';
    role: string;
    /** The role name on the bar (`writer`, `editor#agent_2`, a delegated role). */
    role_name: string;
    /** What the thread was asked to do, in one line. */
    title: string;
    state: AgentThreadState;
    started_at: string;
    ended_at?: string;
    tokens: number;
    request: string;
    answer: string;
    error?: string;
    /**
     * Live steps of a thread that is still RUNNING, oldest first. Absent on a closed thread:
     * when the thread completes the bar shows only Request and Answer (U-8).
     */
    activity?: AgentThreadActivity[];
    /** False for a legacy Run row whose pre-retention transcript is gone. */
    retained: boolean;
}

/** `GET /agents/:kind/threads` — every retained thread of one employee, oldest first. */
export interface AgentThreadList {
    kind: string;
    threads: AgentThreadRecord[];
}

/** The full method set T9 imports — one entry per route in the pinned table. */
export interface ApiClient {
    listStories(options?: PageOptions): Promise<StoryRow[]>;
    createStory(input: CreateStoryInput): Promise<StoryRow>;
    /**
     * §10 / P1 — hard-delete a Story and everything it owns: every §4 record, the knowledge
     * directory, and the Story's harness (its sessions and threads). Answers the id it removed.
     */
    deleteStory(storyId: string): Promise<{ deleted: string }>;
    /**
     * DESK-U5 (2026-11-29, the desk's close-out task — not the group-model U5 the finding pins cite) —
     * `GET /stories/:id`: the Story frame, UNFOCUSED. This verb takes no focus, because the
     * route never reads one: `routes.ts:2213-2221` reads ONLY `c.req.param('id')`, the two routes that read
     * `?phrase=` are the phrase GETs (`routes.ts:2273` and `:2368`), and the published contract declares no query
     * parameter on this path at all (`storyline-server.swagger.yaml:419-422` — `components/parameters/StoryId` only).
     *
     * WHY THERE IS NOTHING TO FOCUS. The frame's Summary slice is the ONE legacy mirror row — `projections.ts:769`
     * (`storySummary`) returned at `:773`, which is `records.ts:119-121`'s first `store.summaries` row for the Story —
     * and the frame has no phrase slice beside it (no `phrase`, no `groups`, in the server's projection OR in this
     * file's `StoryView`). A `?phrase=` here was therefore inert: sent, read by nobody, dropped. Instance focus rides
     * the phrase reads only (`getPhrase`, `getPhraseDetail`); the group rows the panes read as `view.phrase` come from
     * THAT read, merged into the contract frame (`components/story-contract.ts:140-143`).
     */
    getStory(storyId: string): Promise<StoryView>;
    /**
     * S2 (2026-11-29) — THE STORY'S PHRASE INSTANCES: `GET /stories/:id/phrases`.
     *
     * The rail's row list. One row per phrase INSTANCE the Story holds — many rows can share one `key`, and `id`
     * is the only address — each carrying the projected `label` the rail prints, its ordinal, and the lineage edge
     * (`parent_phrase_id` + `seed_from_vector_hash`) that decides where in the tree it renders.
     *
     * THE ENVELOPE IS THE PHRASE VIEW, NOT AN ARRAY (D-1, 2026-11-29). This path is the Summary rail read the desk
     * already calls (`routes.ts:2521` answers `phraseView(...)`, swagger `:612`), so the body is a `PhraseView`
     * object and the rows are its `instances` key. `instanceRowsOf` reads that key first and falls back to the bare
     * array and the `{phrases:[…]}` wrapper only for an older build. The two legs the desk publishes against this
     * one route — this list, and `getPhrase`'s group rows — are the SAME response read for two purposes; they are
     * kept as two client methods because the rail's tree and the group pane consume different rows, not because
     * the server answers two routes.
     */
    getStoryPhraseInstances(storyId: string): Promise<PhraseInstanceRow[]>;
    /**
     * R6 — the SUMMARY PHRASE read: the five groups with their current text, numbers and retained
     * history, the composed Overview, every finding with its group scope and R3's resolution, the open
     * group tasks, and whether the legacy Summary mirror still agrees.
     *
     * A pure read, so it is safe on a legacy book: a Story with no `summary_mode` answers
     * `mode:'sampling'` with empty groups rather than 404, and the rail shows that book its compact
     * upgrade state instead of the group rail (R6's "readable, not migrated").
     *
     * S2 (2026-11-29) — `?phrase=<rowId>` FOCUSES the read on ONE instance. A Story now holds several Summary
     * instances, and the groups the pane shows belong to whichever row the rail has focused; an absent `phraseId`
     * is today's request byte-identical (no query segment), which is what keeps every existing pin on this verb.
     */
    getPhrase(storyId: string, options?: { phraseId?: string }): Promise<PhraseView>;
    /**
     * WORKSPACE LABEL (2026-11-30) — `PATCH /stories/:id/phrases/:phraseId/label`: the Author NAMES one phrase
     * instance, or clears its name.
     *
     * THE ROW ID IS THE ADDRESS, NOT THE KIND. `key` stopped being an identity when a book could hold several rows of
     * one kind (S2), and a label is a fact about ONE row — an Author labels each phrase INSTANCE, and two `summary`
     * rows in one workspace carry two different names. A leg addressed `/phrases/:key/label` would label whichever row
     * the kind resolved to, which is the D-71 defect class (the rail lit on one row while the write landed on another).
     *
     * THE BODY HAS ONE FIELD, AND BLANK IS AN ANSWER: `''` clears the name, and an unnamed row displays its phrase
     * `key` (see `PhraseInstanceRow.label`). The route trims, so a padded name is the same name; the desk trims too
     * rather than round-tripping whitespace into the rail.
     *
     * IT ANSWERS THE UPDATED ROW, which is what `state.ts:renamePhrase` commits into the instance cache before
     * `mutate`'s re-read lands — the rail shows the new name in the frame the Author pressed Save in.
     */
    patchPhraseLabel(storyId: string, phraseId: string, input: PhraseLabelInput): Promise<PhraseInstanceRow>;
    /**
     * R2 — the Author rewrites ONE group by hand. Same install the loop uses, so the group gets a new
     * numbered revision, the text it replaces is archived and retained, its siblings keep their own
     * numbers, the Overview recomposes, and the legacy mirror is rewritten in the same commit (R6).
     *
     * 409 while a Writer holds that group (F8/R4 — `PhraseGroupRow.writer_busy` is the same read, so the
     * control is already disabled), and 409 on a `summary_mode:'sampling'` book, which has no group rows
     * to revise. It answers the refreshed `view`, which is what the store commits.
     */
    revisePhraseGroup(
        storyId: string,
        groupId: string,
        input: PhraseGroupReviseInput
    ): Promise<PhraseGroupReviseResult>;
    /**
     * R1 — the Author locks ONE group in (`POST /stories/:id/phrases/groups/:groupId/lock`).
     *
     * Locked content is settled: the group cannot be revised, its own findings are void, and the other groups
     * adapt to it. The Editor may call the same route when the Story's `editor_group_locking` Setting is on —
     * that is the Setting's whole effect — and the route answers with the refreshed phrase read on the revise
     * route's convention.
     *
     * The refusals are the Author's next action, so they surface verbatim (`ApiError`, L-13): a group nobody has
     * written yet cannot be locked in (there is no text to stand behind), and a group a live Writer is replacing
     * is refused for the same reason revise is (`PhraseGroupRow.writer_busy` is the same read, R4).
     */
    lockPhraseGroup(storyId: string, groupId: string): Promise<PhraseGroupLockResult>;
    /**
     * R1 — the Author opens a locked group again (`POST /stories/:id/phrases/groups/:groupId/unlock`).
     *
     * Only the Author lifts a lock: an Editor that locked a group in cannot release its own decision, so an
     * unlock that arrives from the crew's leg is the refusal a pane would print, not a retry. Same refreshed
     * `view` as the lock route.
     */
    unlockPhraseGroup(storyId: string, groupId: string): Promise<PhraseGroupLockResult>;
    /**
     * D-68 — the Author takes the Reviewed Summary: the clean selection becomes the book in ONE commit.
     *
     * It installs the reviewed text of all five groups as their next revision, flips every revision the
     * choice passed over to the terminal `discarded` state, and records the chosen vector on the Phrase row
     * — so the Summary tab keeps showing the text the Author took after the pipeline moves on. It does NOT
     * lock the phase and claims to resolve nothing (R3's closure rule is untouched).
     *
     * THREE 409 REFUSALS, each an Author-shaped sentence the pane prints verbatim:
     *   - a `'sampling'` book has no group catalog, so there is nothing to choose (the import route first);
     *   - no complete clean selection, naming each group and whether it is unwritten, has `no_clean_revision`,
     *     or is held by an unresolved issue;
     *   - a live Writer holds ANY group — the choice writes five texts at once, so one live pass anywhere
     *     is enough to refuse (R4). `reviewed.writer_busy` is the same read, which is why the control is
     *     disabled rather than clicked into a refusal.
     */
    choosePhraseReviewed(storyId: string, input?: PhraseReviewedChooseInput): Promise<PhraseReviewedChooseResult>;
    /**
     * T-W4 — ONE PHRASE's own read: `GET /stories/:id/phrases/:key`.
     *
     * It is the Summary's pinned group read, scoped to the phrase the path names, plus that phrase's deltas (its
     * `mode`, the copied Seed's head, its structure `brief`). A mistyped key is a 404 rather than the Summary under
     * a new heading — the catalog is the Server's (R1) — and an UNWRITTEN phrase is not: `plotlines` on a book
     * nobody started answers the empty shape with `mode:'classic'` and `brief:null`, because R6's rule for the
     * Summary (readable, never migrated, never gated on having rows) is generalised to every phrase. That is
     * exactly the read the rail's "start this phrase" row needs.
     *
     * D-4 (2026-11-29) — `?phrase=<rowId>` FOCUSES the read on ONE INSTANCE. The route has taken the parameter all
     * along (`routes.ts:2620` passes `c.req.query('phrase')` to `phraseDetailView`, and swagger `:695` declares
     * it); what was missing was the CLIENT half, so the Plotlines and Narrative panes could never follow the rail —
     * with two Plotlines instances on a book the pane always showed the kind's default row while the rail was lit
     * on another. An absent `phraseId` adds no query segment at all, so the request every existing pin asserts is
     * byte-identical.
     */
    getPhraseDetail(storyId: string, key: string, options?: { phraseId?: string }): Promise<PhraseDetailView>;
    /**
     * T-W4 — the Author STARTS a phrase instance: `POST /stories/:id/phrases/:key/start` (R5 / D-76).
     *
     * B4 (2026-12-02) — EVERY PRESS MINTS A NEW INSTANCE. A phrase is a family of independent rows now, so the
     * route no longer refuses a second start: each press writes one new instance whose Seed is copied once (D-72)
     * and never rewritten. `input.source` names where that Seed comes from — `'compiled'` (the default, and what an
     * absent body means), `'custom'` text, or `'phrase'` with a `from_phrase_id` and the `from_vector_hash` of the
     * clean version the Author picked.
     *
     * A START TOUCHES NOTHING ELSE. B1/B2 retired the phase coupling this contract used to carry: the press does
     * not sign off or lock any phase, does not stop, pause or kill another phrase's runs, and does not move the
     * loop's pointer. Plotlines keeps refining until the Author stops or signs it off. The receipt's `started` is
     * `true` and its `phase_opened` is `false` on every new row; `instance`, `parent_phrase_id` and
     * `seed_from_vector_hash` name the row that was minted and where its Seed came from. A desk must treat
     * `phase_opened:false` as the ordinary answer — never as a no-op or a failure of the Start.
     *
     * THE REFUSALS THE DESK PRINTS VERBATIM (L-13): 409 when a `'compiled'` start has no compiled text to copy; 400
     * when `source` is `'custom'` and `text` is empty; 404 for a phrase kind this build does not have; 409 for a
     * phrase the loop writes (Phrase ①), which has no Seed for an Author to hand over. THERE IS NO SIGN-OFF GATE:
     * the verb never answers "phase ① is not locked yet", and it never signs one off on the way.
     */
    startPhrase(storyId: string, key: string, input?: PhraseStartInput): Promise<PhraseStartResult>;
    /**
     * R1 (W2) — THE PHRASE CATALOG: `GET /phrases`, every ENABLED phrase kind in catalog order, and the row that
     * says which kind is a press and which is the default.
     *
     * THE FORM'S ONE SOURCE OF TRUTH FOR "what can a Story start on". The same list is the legal value set of
     * `POST /stories`' `start_phrase` and the `:key` of the workspace cleanup verb, so a third phrase kind shows up
     * as a selector row, a create body and a cleanup address with NO new client code (P15). W4: the Summary IS on
     * it — with `starts_on_create: true` and `starts_on_demand: false`, which is how the form renders it as the
     * phrase the Story arrives with rather than as a press the start verb would refuse. W6 — the two STORY-scoped
     * cleanup legs take the pressable subset only; see this interface's note above.
     *
     * IT IS A CATALOG, NOT A PER-BOOK READ: no `groups`, no rows, no Story. A desk that has not read it yet renders
     * its "start nothing" arm rather than a phrase list it does not have.
     */
    getPhraseCatalog(): Promise<PhraseCatalogEntry[]>;
    /**
     * T4 (AC2a) — the CUSTOM PHRASE ADD: `POST /phrases`, body exactly `{ key, title, description? }`, answered
     * with the created catalog row (a workspace row, so no Story in the path — the same bare `/phrases` target
     * the catalog GET uses). The desk refuses a blank title and a preset key BEFORE sending; the server owns
     * the collision answer, and a refusal arrives as an error like every other write.
     */
    createPhrase(input: PhraseCreateInput): Promise<PhraseCatalogEntry>;
    /**
     * T4 (AC2c) — the CUSTOM PHRASE REMOVE: `DELETE /phrases/:key`, CUSTOMS ONLY. A built-in key is not a
     * deletable row and the server refuses it; the desk renders the affordance on custom rows alone so the
     * refusal is a wire fact the UI never invites. Like the add, it is workspace-scoped: the key is the whole
     * address.
     */
    deletePhrase(key: string): Promise<{ deleted: string }>;
    /**
     * R7 / R6 (W2) — the ONE-TIME Seed cleanup on a Story that exists: `POST /stories/:id/phrases/:key/seed/cleanup`,
     * body `{ seed }`.
     *
     * THE VERB STILL WRITES NOTHING, AND THE DRAFT STILL HAS TO TRAVEL. The pending Seed has no row to read it from
     * (the Start copies it, D-72), so the Author's draft is sent and the answer is a PROPOSAL: text the desk can
     * show, and nothing else. Nothing is written — no Seed, no revision, no journal line — so a cleanup the Author
     * ignores costs one tool-less model turn and no record, which is what keeps it out of the run layer (P10) and
     * out of the Seed's lifecycle (§18.13).
     *
     * WHY A BODY NOW RATHER THAN `?seed=` (R6). The GET is the shape the desk grew with, and its one cost is the
     * request target: a pasted synopsis is routinely larger than a request line can carry (`maxHeaderSize`), so the
     * read stopped being addressable at exactly the moment the proofread mattered most. A body has no such ceiling,
     * and BOTH arms answer a byte-identical `SeedCleanupProposal` because both call one function server-side
     * (`routes.ts`). The GET stays published compatibility on the server for a client that has not caught up; this
     * desk posts.
     *
     * THE CONFIRM IS THE NEXT PRESS, NOT A FLAG ON THIS RESPONSE. The desk puts `text` in the Seed box and the
     * Author's next `source:'custom'` start (or the create) carries it; `StartPhraseRequest` grew nothing, so there
     * is no path by which a cleanup lands on the phrase without a press.
     *
     * `refusal` IS NOT AN ERROR AND COMES BACK 200: `empty_answer` / `numbers_lost` / `too_short` / `too_long` mean
     * the model answered and a guard threw the rewrite away. Such an answer carries NO `text`, so the desk has
     * nothing to confirm and the Author's own draft stands. The refusals that ARE errors (400 no `seed`, 404 no
     * such story or phrase, 409 a phrase that is not Author-seeded / already started / has no transport) arrive as
     * `ApiError` from `request`, and the desk prints the server's sentence (L-13).
     */
    requestPhraseSeedCleanup(storyId: string, key: string, seed: string): Promise<SeedCleanupProposal>;
    /**
     * R2 / R6 (W2) — the SAME proofread BEFORE there is a Story to hang it on: `POST /phrases/:key/seed/cleanup`,
     * body `{ seed }`.
     *
     * WHY IT IS ADDRESSED BY PHRASE KIND: the create form proofreads the brief the Author is about to submit, and a
     * Story id does not exist yet, so the route takes the catalog key (the same key the create will send as
     * `start_phrase`) and the draft in a body. Nothing about the pass changes — `run/seed-cleanup.ts`, one tool-less
     * turn, no `Store`, no write — and the Author's NEXT press (the create, or the Start) is the confirm.
     *
     * THE REFUSALS are the story-scoped verb's minus the Story's: 400 for a missing/blank `seed`, 404 for a key the
     * catalog has never heard of, 409 for a key this build does not offer as a START (a definition switched off —
     * W6 fixed this leg's gate: it used to be `starts_on_demand`, which 409'd the Summary, the very kind the create
     * mints and whose Seed this brief becomes), and 409 for a server with no model transport. A guard refusal stays
     * a 200 with `ok: false`, and carries `blocker` when the reason was the server's own prompt file (W4/R6).
     */
    requestSeedCleanupDraft(key: string, seed: string): Promise<SeedCleanupProposal>;
    /**
     * T-W4 — the Author rewrites ONE CHAPTER ENTRY (`POST …/phrases/groups/:groupId/revise`, the entry leg).
     *
     * Same route as the Summary group's revise, different body: an entry's text is composed from its contract
     * fields, so this verb sends `plotpoints` — the two ORDERED lists, `beats` and `guardrails` (R5, T4) — and the route
     * derives the prose (`phrase/plotpoints.ts:chapterEntryContent`). It refuses a plotlines entry with no
     * plotpoints rather than mirroring a stale `plotlines` contract under new prose (P4), and the refreshed `view`
     * is the PHRASE ② read rather than the Summary's.
     */
    revisePhraseEntry(
        storyId: string,
        groupId: string,
        input: PhraseEntryReviseInput
    ): Promise<PhraseEntryReviseResult>;
    /** The durable knowledge directory for one Story (eight section articles, harness-owned). */
    getStoryKnowledge(storyId: string): Promise<StoryKnowledgeTree>;
    /**
     * T2 / W-DESK — `GET /knowledge?story_id=`: ONE WORKSPACE's knowledge entries, grouped by kind
     * (Characters / Locations / Items).
     *
     * THE WORKSPACE IS AN ARGUMENT NOW, and that is the whole change: knowledge is the workspace's, it is read
     * when the workspace opens, and a deleted workspace's rows are gone with it. The desk keeps one cache slot
     * per workspace id and never renders another workspace's frame (`state.ts:workspaceKnowledge`).
     */
    getWorkspaceKnowledge(storyId: string): Promise<WorkspaceKnowledgeSurface>;
    /**
     * T2 — `POST /knowledge/requests`: ask for knowledge. The Author's pane and the Editor's directive
     * both land here, and it is the desk's ONLY write into the knowledge surface — the desk never edits
     * an entry itself.
     *
     * W-DESK (2026-11-29) — the body carries the workspace (`KnowledgeRequestInput.story_id`), because the
     * entry it eventually lands is that workspace's knowledge and dies with it.
     *
     * The answer is the REQUEST, not an entry: research is asynchronous, so the row that comes back
     * carries a status and the pane shows that status until the entries re-read.
     *
     * R2 (2026-11-29) — THE ROUTE ANSWERS MORE THAN THE ROW, AND THE CLIENT DOES THE UNWRAPPING. The
     * canonical body is `201 { request, dispatch }` (`KnowledgeRequestResponse`): the row, plus the book
     * the SERVER bound the research to. This method still resolves to the REQUEST, because that is what
     * the store's verb, the pane's confirmation line and the requests list all read, and pushing the
     * unwrap into those three surfaces is three chances to read `.state` off a wrapper. The envelope is
     * typed in full rather than cast to the row, so a server that renamed `request` fails the cast here
     * instead of quietly handing every pane an `undefined`.
     */
    createKnowledgeRequest(input: KnowledgeRequestInput): Promise<WorkspaceKnowledgeRequest>;
    /**
     * T2 — `GET /knowledge/requests?story_id=`: one WORKSPACE's requests and where they stand, in the
     * server's order.
     *
     * D1 (2026-11-29) — resolves to the ROWS, but the WIRE answers `{ requests: [...] }`. The route's body is
     * the server's `KnowledgeRequestList` (`contract.ts:358`, built at `routes.ts:2035`), and this method does
     * the unwrap so the store and the pane keep their array contract — the same division of labour as
     * `createKnowledgeRequest` two rows above. See `KnowledgeRequestList` for why typing this as a bare array
     * was a real integration break rather than a paperwork fix.
     */
    listKnowledgeRequests(storyId: string, options?: PageOptions): Promise<WorkspaceKnowledgeRequest[]>;
    /** The global employee roster: Writer/Editor/Critic/Reader, their models and live threads. */
    listAgents(): Promise<AgentStatusRow[]>;
    /** U-8 — the provider's model catalog, the roster dropdown's only choices. */
    listAgentModels(): Promise<AgentModelCatalog>;
    /**
     * U-8 — every thread one employee ran, across every Story and every phrase session, oldest
     * first.
     * This is what clicking the employee tile opens in the content area; `request` and `answer`
     * are the detail of each bar.
     */
    listAgentThreads(kind: string, options?: PageOptions): Promise<AgentThreadList>;
    /**
     * U-8 — set (or clear, with `null`) one employee's model on the global roster. Answers the
     * whole refreshed projection, because every tile's model line is server-owned.
     */
    setAgentModel(kind: string, model: string | null): Promise<AgentStatusRow[]>;
    /**
     * S-5 — the loop's live fan-out ceiling and the threads occupying it right now. Global: it belongs
     * to the process, not to any Story, so it has no Story row to read it off.
     */
    getLoopSettings(): Promise<LoopSettings>;
    /**
     * S-5 — moving that ceiling while the loop runs. The next sweep fills the new capacity; lowering it
     * cancels no thread already in flight. Answers the same projection `getLoopSettings` does, so the
     * control re-renders from the server's number rather than from what was typed.
     */
    setGlobalMaxConcurrent(limit: number): Promise<LoopSettings>;
    patchStory(storyId: string, patch: StoryPatch): Promise<StoryRow>;
    stop(storyId: string): Promise<StoryRow>;
    /**
     * T4 (2026-11-30) — STOP ONE PHRASE INSTANCE (`POST /stories/:id/phrases/:phraseId/stop`).
     *
     * The per-piece half of P8. A Stop on the workspace halts everything, but the Author also stops one row without
     * stopping its siblings: the id is the `PhraseInstanceRow.id`, never the phrase kind, because two instances of
     * one kind carry two independent holds. The route refreshes the normal Story/phrase state; this client types the
     * body as `unknown` because the store's `mutate` re-reads every projection the UI renders.
     */
    stopPhrase(storyId: string, phraseId: string): Promise<unknown>;
    /** T4 — RESUME ONE PHRASE INSTANCE (`POST /stories/:id/phrases/:phraseId/resume`); the other holds stay stopped. */
    resumePhrase(storyId: string, phraseId: string): Promise<unknown>;
    /**
     * B4 (2026-12-02) — SIGN ONE PHRASE INSTANCE OFF (`POST /stories/:id/phrases/:phraseId/signoff`).
     *
     * The per-instance accept. It signs THAT row and nothing else: no pointer moves, no sibling is touched, and
     * `Story.phase`/status/lock flags are unchanged. The route is idempotent and answers the refreshed
     * `PhraseInstanceRow`, which is what the rail's badge and a later Seed picker read.
     */
    signOffPhrase(storyId: string, phraseId: string): Promise<PhraseInstanceRow>;
    /**
     * B4 — HARD-DELETE ONE PHRASE INSTANCE (`DELETE /stories/:id/phrases/:phraseId`).
     *
     * A row delete, not the workspace catalog's `DELETE /phrases/:key` (`deletePhrase` above): siblings are
     * untouched, there is no undo, and a second delete is the route's 404. The answer is `{deleted:<phraseId>}`.
     */
    deletePhraseInstance(storyId: string, phraseId: string): Promise<{ deleted: string }>;
    /**
     * B4 — THE CLEAN COMPILED VERSIONS one phrase instance hands on (`GET …/phrases/:phraseId/versions`).
     *
     * The Seed picker needs a SPECIFIC version to name, not merely a source phrase: the route answers the
     * selectable clean versions, newest first, each with its whole `text`. A phrase with no certified result
     * answers `versions: []`, which the pane renders as "No clean version yet" rather than offering a Start the
     * route would refuse.
     */
    getPhraseVersions(storyId: string, phraseId: string): Promise<PhraseVersionsResult>;
    /**
     * T4 — STOP ONE KNOWLEDGE SHELF (`POST /stories/:id/knowledge/:kind/stop`).
     *
     * `kind` is the workspace category (`WorkspaceKnowledgeCategory`), not an entry id: Characters, Locations and
     * Items and Skills are the four independent holds. Invalid kinds are the route's refusal, never a client-side guess.
     */
    stopKnowledge(storyId: string, kind: WorkspaceKnowledgeCategory): Promise<unknown>;
    /** T4 — RESUME ONE KNOWLEDGE SHELF (`POST /stories/:id/knowledge/:kind/resume`). */
    resumeKnowledge(storyId: string, kind: WorkspaceKnowledgeCategory): Promise<unknown>;
    /**
     * T11 — DELETE ONE KNOWLEDGE ENTRY (`DELETE /knowledge/:kind/:id?story_id=&rev=`).
     *
     * The id is the ENTRY's, never a name: two shelves can hold two rows called "Reading", and a
     * delete addressed by name would remove whichever the server happened to find first. `rev` is
     * optional and, when supplied, is the revision the Author was looking at — the route's own
     * concurrency guard. The answer is `{deleted:<id>}`, which the store uses to re-read the frame
     * and the request list; the desk never removes the row optimistically.
     */
    deleteKnowledge(
        storyId: string,
        kind: WorkspaceKnowledgeCategory,
        entryId: string,
        rev?: number
    ): Promise<{ deleted: string }>;
    clearPending(storyId: string): Promise<StoryRow>;
    /**
     * U-16 / S2 — signs the CURRENT phase (or the named instance). The route refuses NOTHING except L-33's phase
     * rank any more: the Goal answer arrives on the receipt as `signoff_advisories`, and the Ideas tray is not read
     * for this decision at all (`routes.ts:4092,4180`, 2026-11-29) — so the old doc comment's "409 naming the
     * Ideas tray when it is non-empty (L-7a)" describes a refusal this build never answers.
     */
    lockPhase(storyId: string, options?: { phraseId?: string }): Promise<PhaseLockResult>;
    /** L-32 — 409-style text names what would be deleted; the client confirms first. */
    backtrack(storyId: string, phase: BacktrackPhase): Promise<StoryRow>;
    approveFinding(storyId: string, findingId: string, why: string): Promise<StoryRow>;
    /**
     * U-10b — "approve a whole chapter's worth" in one call. The server approves every `confirmed`
     * finding aimed at the chapter (by `target_ref` OR by L-11a `related_refs`), one journaled
     * approval each; it is the chapter-scale move U-10b names next to approving one finding.
     */
    approveChapterFindings(storyId: string, chapterId: string, why: string): Promise<StoryRow>;
    discardFinding(storyId: string, findingId: string, why: string): Promise<StoryRow>;
    selectIdea(storyId: string, ideaId: string, note: string): Promise<StoryRow>;
    discardIdea(storyId: string, ideaId: string): Promise<StoryRow>;
    deferIdea(storyId: string, ideaId: string): Promise<StoryRow>;
    /** P9a / D-37 — an Author prose edit; 409 naming D-37 unless the Story is stopped. */
    editSection(storyId: string, chapterId: string, sectionId: string, content: string): Promise<StoryRow>;
    unapproveChapter(storyId: string, chapterId: string): Promise<StoryRow>;
    acceptProposal(storyId: string, proposalId: string): Promise<StoryRow>;
    rejectProposal(storyId: string, proposalId: string): Promise<StoryRow>;
    /** P11 / U-5 — undo one section write back to the previous revision. */
    undo(storyId: string, target: UndoTarget): Promise<StoryRow>;
    /**
     * U-13 / D-24 — the Author takes one competing draft as the version that stands. `note` lands in
     * the draft's `selection_note`; omitted, the server writes its own "selected by the Author".
     */
    selectRevisionAuthor(storyId: string, revisionId: string, note?: string): Promise<StoryRow>;
    /** U-13a / D-23 — the Author asks for named drafts to be merged; the drafts stay competing. */
    mergeRevisions(storyId: string, request: RevisionMergeRequest): Promise<StoryRow>;
    /** Phase ① — "not final yet": queue another three-draft Summary round from the selected revision. */
    requestSummaryRevision(storyId: string, note?: string): Promise<StoryRow>;
    /**
     * U-9 / D-19 — one line addressed to the Editor; it records a `directives` row and propagates.
     * `refs` names the artifact the Author is looking at, so the Editor updates the focused pane
     * even when the sentence never spells out a chapter or plotline.
     */
    sendDirective(storyId: string, text: string, refs?: string[]): Promise<StoryRow>;
    /**
     * T12 — answer ONE structured question, addressed by the question row's `id`.
     *
     * The body is the wire's own `AnswerQuestionInput`: the caller omits `option_id` when no option was chosen
     * and omits `custom` when the prose box is blank. This route is the question form's only write — it records
     * the answer (and the server's delivery directive) without the client calling `sendDirective`, which stays
     * the operational escalation's channel. The route answers the receipt the form treats as success.
     */
    answerQuestion(storyId: string, questionId: string, input: AnswerQuestionInput): Promise<AnswerQuestionReceipt>;
    /** L-26 — the Author's acceptance is what closes the leftovers (L-25b). */
    acceptCompletion(storyId: string): Promise<StoryRow>;
    /** D-17b — the assignment list, replaceable wholesale (the count is the Author's call). */
    assignTemplates(storyId: string, templateIds: string[]): Promise<StoryRow>;
    patchGoal(storyId: string, patch: GoalPatch): Promise<GoalSurface>;
    /** G-1 / §14 item 2 — per-chapter bar override. */
    setChapterBar(storyId: string, chapterId: string, barOverride: string): Promise<StoryRow>;
    listTemplates(): Promise<Template[]>;
    createTemplate(input: CreateTemplateInput): Promise<Template>;
    patchTemplate(templateId: string, patch: Partial<Template>): Promise<Template>;
    /**
     * §4.13 — `storyId` omitted lists every Story's runs.
     *
     * R4 — every row arrives with its PHRASE ATTRIBUTION (`phrase_key`), which the server derives from the
     * run's own `group_refs` and `work_item_ref`. The desk renders no phrase words of its own, so a crew row
     * standing under a Phrase-① rail cannot silently be Phrase-② work.
     */
    listRuns(storyId?: string, options?: PageOptions): Promise<ProjectedRun[]>;
    /**
     * S-3 — teardown with a recorded reason; the Author's kill (U-7). S-RUNTIME: a run id is LOCAL to one
     * Story's book, so `storyId` names which book's executor aborts the thread. Omit it only when the id is
     * unique across the workspace's books — several Stories holding the same local id answer 409, because
     * stopping one of them by book order would stop a thread the Author never pointed at.
     */
    killRun(runId: string, storyId?: string): Promise<Run>;
    /** U-10 — the cross-Story queue that is the home screen. */
    getQueue(options?: PageOptions): Promise<QueueItem[]>;
    /** §8.6 — the assistant tool the locked panes offer (U-4). */
    requestAssistant(storyId: string, request: AssistantRequest): Promise<Run>;
    /**
     * §10 — the SSE channel. Emits `(kind, storyId?)`; the caller refetches the touched
     * resource rather than trusting a pushed payload (P1/P3: the store is the memory).
     * Returns the teardown. Falls back to a {@link FALLBACK_POLL_MS} poll when `EventSource`
     * is missing or fails, so a proxy that buffers SSE still yields a live dashboard.
     */
    subscribeEvents(onEvent: (kind: StreamKind, storyId?: string) => void): () => void;
}

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------

/** A refused request, carrying the server's own sentence (L-13) and its status code. */
export class ApiError extends Error {
    readonly status: number;
    readonly storyId?: string;

    constructor(status: number, message: string, storyId?: string) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.storyId = storyId;
    }
}

/**
 * One JSON round trip. Failure handling is deliberately loud-but-plain: the `{error}` text
 * is the product copy, so it is re-thrown verbatim; only a body that is not JSON yields the
 * generic line. A 204 (no body) resolves to `undefined as T`.
 */
/** The `?limit=&offset=` suffix a chunked call carries; nothing when no window was asked for. */
function pageParams(options?: PageOptions): Record<string, string> {
    const params: Record<string, string> = {};

    if (options?.limit !== undefined) params.limit = String(options.limit);
    if (options?.offset !== undefined) params.offset = String(options.offset);

    return params;
}

/** A query string from a parameter record, or `''` when it is empty. */
/**
 * S2 / D-4 — the `?phrase=` VALUE, in the one form every phrase read accepts.
 *
 * An EMPTY id is NOT a focus: the store's own rule (`state.ts:phraseReadOptions`) trims the rail's focus and
 * sends nothing when no row is lit, and `?phrase=` for an id that no longer resolves is a 404 on every read.
 * `queryString` only drops `undefined`, so a caller that handed over `''` would put a bare `?phrase=` on the
 * request — a segment that says "focused" while naming nothing. One helper decides it the same way on the group
 * read and the detail read, the two legs that read it (`routes.ts:2273` and `:2368`), so they cannot drift on what
 * "no focus" means. (The Story frame is NOT a caller — see `ApiClient.getStory`.)
 */
function phraseFocus(phraseId: string | undefined): string | undefined {
    const focus = (phraseId ?? '').trim();

    return focus.length === 0 ? undefined : focus;
}

function queryString(params: Record<string, string | undefined>): string {
    const entries = Object.entries(params).filter((entry): entry is [string, string] => entry[1] !== undefined);

    if (entries.length === 0) return '';

    return `?${new URLSearchParams(entries).toString()}`;
}

function pageQuery(options?: PageOptions): string {
    return queryString(pageParams(options));
}

/**
 * WORKSPACE (2026-11-29) — the `?story_id=` suffix every Knowledge call now carries.
 *
 * Knowledge is WORKSPACE-SCOPED: an answer belongs to the workspace that asked for it and dies with it, so the scope
 * is no longer something the desk filters client-side after a global read. The wire takes it as a query parameter
 * (GETs) or as a top-level body field (the POST — see `KnowledgeRequestInput.story_id`), and one helper builds the
 * suffix for both reads so the list and the request log cannot drift on what "this workspace" means.
 *
 * `queryString` drops `undefined` rather than `''`, so a caller handing over an unset id puts NO bare `?story_id=`
 * on the request — the same rule `phraseFocus` applies to the phrase focus, and for the same reason: an empty scope
 * segment reads as "filtered" while naming nothing.
 */
function knowledgeQuery(storyId?: string, options?: PageOptions): string {
    const scope = (storyId ?? '').trim();

    return queryString({ ...pageParams(options), story_id: scope.length === 0 ? undefined : scope });
}

/**
 * T11 — the scope plus optional revision for the entry DELETE.
 *
 * KEY ORDER IS THE CONTRACT: `story_id` first, then `rev` only when a finite number was supplied.
 * `rev` is deliberately not folded into `PageOptions` (it is a row revision, not a window) and is
 * never coerced from a string: a caller with no revision sends no `rev`, which is the route's
 * unconditional delete rather than a guess at `0`.
 */
function knowledgeDeleteQuery(storyId?: string, rev?: number): string {
    const scope = (storyId ?? '').trim();

    return queryString({
        story_id: scope.length === 0 ? undefined : scope,
        rev: typeof rev === 'number' && Number.isFinite(rev) ? String(rev) : undefined
    });
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${API_ROOT}${path}`, {
        ...init,
        headers: {
            accept: 'application/json',
            ...(init?.body ? { 'content-type': 'application/json' } : {}),
            ...init?.headers
        }
    });

    if (!response.ok) {
        let message = `request refused (${response.status} ${response.statusText})`;
        try {
            const body = (await response.json()) as { error?: string };
            if (typeof body?.error === 'string' && body.error) {
                message = body.error;
            }
        } catch {
            // A non-JSON error body (a proxy's HTML 502 page) is exactly the case the
            // generic message above is for — nothing to log, the status already says it.
        }
        throw new ApiError(response.status, message);
    }

    if (response.status === 204) {
        return undefined as T;
    }
    return (await response.json()) as T;
}

/** `POST` with an optional body — most of the surface is verbs, not documents. */
function post<T>(path: string, body?: unknown): Promise<T> {
    return request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
}

/** `PATCH` with a partial document. */
function patch<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
}

/** `DELETE` — the Author's hard delete; the server answers the id it removed. */
function del<T>(path: string): Promise<T> {
    return request<T>(path, { method: 'DELETE' });
}

/** Story-scoped prefix — kept as a function so no path is assembled twice. */
const storyPath = (storyId: string, suffix = ''): string => `/stories/${encodeURIComponent(storyId)}${suffix}`;

/**
 * EventSource with a polling fallback.
 *
 * WHY A FALLBACK AT ALL: the gateway sits in front of the stream, and a proxy that buffers
 * `text/event-stream` (or a browser extension that blocks it) would otherwise leave the
 * dashboard frozen on a page that looks healthy. Degrading to a 5s refetch cadence keeps
 * U-2's "right now" honest enough without pretending it is the transport (L-24: the UI
 * should not lie about what it is doing, so the degraded mode is a real, slower poll).
 */
function subscribeEvents(onEvent: (kind: StreamKind, storyId?: string) => void): () => void {
    let timer: ReturnType<typeof setInterval> | null = null;
    let source: EventSource | null = null;
    let closed = false;

    const startPoll = (): (() => void) => {
        if (closed) {
            return () => undefined;
        }
        timer = setInterval(() => {
            // A poll re-reads everything, so it announces all three topics in order: the
            // store's handler is idempotent and refetches, which is the same work an event
            // would have triggered.
            onEvent('story');
            onEvent('runs');
            onEvent('queue');
        }, FALLBACK_POLL_MS);
        return () => {
            if (timer !== null) {
                clearInterval(timer);
                timer = null;
            }
        };
    };

    if (typeof EventSource === 'undefined') {
        return startPoll();
    }

    try {
        source = new EventSource(`${API_ROOT}/stream`);
    } catch {
        return startPoll();
    }

    const handlers: Array<[StreamKind, EventListener]> = (['story', 'runs', 'queue'] as StreamKind[]).map((kind) => [
        kind,
        (event: Event) => {
            // `data` is the story id, or empty for a workspace-wide change (runs/queue
            // aggregate across Stories, so the server may omit it).
            const data = (event as MessageEvent).data;
            onEvent(kind, typeof data === 'string' && data.length > 0 ? data : undefined);
        }
    ]);
    for (const [kind, listener] of handlers) {
        source.addEventListener(kind, listener);
    }

    // A stream that errors is retried by EventSource itself; if it errors again the socket
    // is not usable in this environment, so switch once to polling rather than retrying
    // forever behind a spinner the spec forbids (U-11).
    source.onerror = () => {
        if (closed || timer !== null) {
            return;
        }
        const dead = source;
        source = null;
        dead?.close();
        startPoll();
    };

    return () => {
        closed = true;
        if (timer !== null) {
            clearInterval(timer);
            timer = null;
        }
        source?.close();
        source = null;
    };
}

// ---------------------------------------------------------------------------
// The client
// ---------------------------------------------------------------------------

/**
 * S2 — the instance list off EITHER envelope the route may answer with, in the order the wire actually answers:
 *
 *   1. `body.instances` — THE REAL ANSWER. `GET /stories/:id/phrases` is the phrase rail
 *      (`routes.ts:2521` answers `phraseView(store, story, c.req.query('phrase'))`, and swagger `:612-632` says
 *      this path IS that read). A `PhraseView` is an OBJECT, and its instance list is under `instances`
 *      (`projections.ts:PhraseView.instances`). Reading any other key here returns nothing, and nothing is not an
 *      empty rail — it is the whole multi-instance feature switched off: `state.ts:phraseReadOptions` validates the
 *      rail's focus against this list, so an empty list means `?phrase=` is never sent on ANY read and every pane
 *      stays on the kind's default row however many Summaries the Author starts. That was D-1.
 *   2. a bare array, and 3. a `{ phrases: […] }` wrapper — both kept, because a desk pointed at an older build
 *      must keep working, and a null/absent answer is an EMPTY list rather than a crash ("unknown is not empty").
 *
 * The order is load-bearing: `instances` is checked FIRST because a `PhraseView` also carries `groups`, and a
 * reader that looked at `phrases` first would keep answering `[]` on the payload the server really sends.
 */
function instanceRowsOf(
    body: PhraseInstanceRow[] | { instances?: PhraseInstanceRow[] | null; phrases?: PhraseInstanceRow[] | null } | null
): PhraseInstanceRow[] {
    if (Array.isArray(body)) return body.filter((row) => row !== null && row !== undefined);

    const live = body?.instances;

    if (Array.isArray(live)) return live.filter((row) => row !== null && row !== undefined);

    const rows = body?.phrases;

    return Array.isArray(rows) ? rows.filter((row) => row !== null && row !== undefined) : [];
}

/** The pinned surface, as data — injected wholesale by `state.ts` and by the tests. */
export const api: ApiClient = {
    listStories: (options) => request<StoryRow[]>(`/stories${pageQuery(options)}`),
    createStory: (input) => post<StoryRow>('/stories', input),
    deleteStory: (storyId) => del<{ deleted: string }>(storyPath(storyId)),
    // DESK-U5 (2026-11-29) — the story frame, with NO focus segment. `GET /stories/:id` never reads a query
    // (`routes.ts:2213-2221`), and its swagger declares none (`storyline-server.swagger.yaml:419-422`), so the
    // `?phrase=` this leg used to append was inert. The plain path is the request the route actually answers.
    getStory: (storyId) => request<StoryView>(storyPath(storyId)),
    // S2 — the instance list, normalized through ONE rule. The route is the phrase RAIL and answers a
    // `PhraseView` OBJECT whose list sits under `instances` (see `instanceRowsOf`); the bare-array and
    // `{phrases:[…]}` forms are the older builds this client still has to survive. `null` rows are dropped rather
    // than rendered — a row with no id has no address, and the rail cannot select it.
    getStoryPhraseInstances: (storyId) =>
        request<PhraseInstanceRow[] | { instances?: PhraseInstanceRow[] | null; phrases?: PhraseInstanceRow[] | null }>(
            storyPath(storyId, '/phrases')
        ).then(instanceRowsOf),
    // R6 — the group read. One route per Story, because the rail is one read of the whole Summary Phrase.
    // S2 — `?phrase=` picks the INSTANCE the groups belong to. NOTE, REPORTED NOT INVENTED: this is still the path
    // `getStoryPhraseInstances` reads (`routes.ts:2459` answers the GROUP here today); when S2 makes that route
    // answer instances, this leg has to move (`GET /stories/:id/phrases/summary` is the leg
    // `getPhraseDetail(storyId,'summary')` already speaks), and the desk switches this one line.
    getPhrase: (storyId, options) =>
        request<PhraseView>(
            `${storyPath(storyId, '/phrases')}${queryString({ phrase: phraseFocus(options?.phraseId) })}`
        ),
    // R1 — the STARTABLE PHRASE CATALOG. A bare array in catalog order, no Story in the path, and no wrapping key:
    // the route answers `phraseCatalogView()` directly (`routes.ts`), so a client that unwrapped `{phrases: []}`
    // would be inventing an envelope the server never sends.
    getPhraseCatalog: () => request<PhraseCatalogEntry[]>('/phrases'),
    // T4 (AC2a) — the custom add. Bare `/phrases`, like the catalog GET: the row is WORKSPACE-owned, and a
    // path under a Story would claim the phrase belongs to one book when every book's rail lists it.
    createPhrase: (input) => post<PhraseCatalogEntry>('/phrases', input),
    // T4 (AC2c) — the custom remove. The KEY is the address (same encodeURIComponent rule as every uuid
    // leg in this file), and customs-only is the server's refusal, not a client-side guess.
    deletePhrase: (key) => del<{ deleted: string }>(`/phrases/${encodeURIComponent(key)}`),
    // R2 — the Author's hand edit of ONE group. The group is addressed by its UUID, so a refetch that
    // reorders the catalog cannot move the write onto a sibling group.
    revisePhraseGroup: (storyId, groupId, input) =>
        post<PhraseGroupReviseResult>(
            storyPath(storyId, `/phrases/groups/${encodeURIComponent(groupId)}/revise`),
            input.note === undefined ? { content: input.content } : { content: input.content, note: input.note }
        ),
    // R1 — the lock pair. The GROUP is addressed by its UUID in the path, exactly as revise does, so a catalog
    // reorder cannot move the write onto a sibling row. No body: the verdict is "this text stands", and who made
    // it is the route's own attribution (the Author, or the Editor while the Setting is on), never a field the
    // desk asserts about itself.
    lockPhraseGroup: (storyId, groupId) =>
        post<PhraseGroupLockResult>(storyPath(storyId, `/phrases/groups/${encodeURIComponent(groupId)}/lock`)),
    unlockPhraseGroup: (storyId, groupId) =>
        post<PhraseGroupLockResult>(storyPath(storyId, `/phrases/groups/${encodeURIComponent(groupId)}/unlock`)),
    // D-68 / D-76 — the Author's choose. No group id in the path: the choose addresses the WHOLE reviewed
    // Overview (five installs, one commit). Every body key is optional and an absent one sends NO key rather than
    // an empty string the attribution line would print: `note` absent is the route's own default sentence,
    // `vector_hash` absent is today's press (the current complete selection), and `phrase_id` absent is the kind's
    // DEFAULT INSTANCE. The desk always names the focused instance, because on a book with two Summaries a press
    // that names no row installs "Summary 2's" combination onto "Summary 1".
    choosePhraseReviewed: (storyId, input) =>
        post<PhraseReviewedChooseResult>(
            storyPath(storyId, '/phrases/reviewed/choose'),
            input === undefined
                ? {}
                : {
                      ...(input.note === undefined || input.note === '' ? {} : { note: input.note }),
                      ...(input.vector_hash === undefined || input.vector_hash === ''
                          ? {}
                          : { vector_hash: input.vector_hash }),
                      ...(input.phrase_id === undefined || input.phrase_id === '' ? {} : { phrase_id: input.phrase_id })
                  }
        ),
    // T-W4 — the PHRASE ② read. The key is a catalog word, not a UUID, but it still goes through
    // `encodeURIComponent`: a route parameter is a route parameter, and a client that interpolated raw text into
    // a path segment would be one mistyped selection away from addressing the wrong resource.
    //
    // D-4 (2026-11-29) — THE FOCUS TRAVELS AS `?phrase=`, the same spelling `getPhrase` uses (both phrase GETs read
    // it — `routes.ts:2273` and `:2368`), and `queryString` adds NO segment when it is absent. Without this the
    // Plotlines and Narrative panes answer the kind's DEFAULT row no matter which instance the rail is lit on, so
    // the rail and the pane name two different artifacts on the same book — the defect class this package has
    // always called a drift.
    getPhraseDetail: (storyId, key, options) =>
        request<PhraseDetailView>(
            `${storyPath(storyId, `/phrases/${encodeURIComponent(key)}`)}${queryString({
                phrase: phraseFocus(options?.phraseId)
            })}`
        ),
    // T-W4 — the on-demand start. The body carries exactly the keys the Author chose: `'custom'` sends its text,
    // `'compiled'` sends NO text (the route ignores a stray one, and this client does not make it ignore one), and
    // an absent input sends `{}` — which the route resolves to `'compiled'`, the same default it documents.
    //
    // S2 (2026-11-29) — THE `'phrase'` ARM IS THE PICKER'S ARM: it names the upstream INSTANCE (and optionally the
    // compiled combination of it) whose result becomes this instance's Seed. Like the other two arms it sends one
    // arm per request: `from_phrase_id` rides ONLY with `'phrase'`, because a `compiled`/`custom` body that also
    // named an instance would be the route guessing which of the two the Author meant.
    //
    // B4 (2026-12-02) — AND SO DOES `from_vector_hash`. It is valid only on the phrase arm, and the desk only sends
    // it when the Author actually picked a clean version; an absent hash means "that phrase's current compiled
    // result", which is the route's own phrase-arm default.
    startPhrase: (storyId, key, input) => {
        // WORKSPACE LABEL (2026-11-30) — THE NAME RIDES THE ARM, IT IS NOT A THIRD ARM. The route reads `label`
        // alongside whichever Seed arm the press chose, so the label joins the body of all three (and of the empty
        // compiled press a derived kind answers by default). A blank or absent label sends NO key at all: the wire's
        // "unlabeled" state is an omitted field, and `label: ''` here would be the desk claiming it named a row the
        // Author left unnamed. Trimming is the desk's, so the rail's row and the stored row cannot differ by spaces.
        const label = (input?.label ?? '').trim();
        const hash = (input?.from_vector_hash ?? '').trim();
        const arm =
            input === undefined
                ? {}
                : input.source === 'custom'
                  ? { source: 'custom', text: input.text ?? '' }
                  : input.source === 'phrase'
                    ? {
                          source: 'phrase',
                          from_phrase_id: input.from_phrase_id ?? '',
                          // B4 — the chosen clean version, and ONLY on this arm. A blank hash is omitted rather than
                          // sent as `''`, which the route would read as a version nobody named.
                          ...(hash.length === 0 ? {} : { from_vector_hash: hash })
                      }
                    : { source: 'compiled' };

        return post<PhraseStartResult>(
            storyPath(storyId, `/phrases/${encodeURIComponent(key)}/start`),
            { ...arm, ...(label.length === 0 ? {} : { label }) }
        );
    },
    // WORKSPACE LABEL (2026-11-30) — the row's name. `phraseId` is the ROW ID and goes through `encodeURIComponent`
    // like every uuid leg here; the body carries one field, and `''` is the Author clearing the name rather than a
    // blank the route would trim away into a different state.
    patchPhraseLabel: (storyId, phraseId, input) =>
        patch<PhraseInstanceRow>(storyPath(storyId, `/phrases/${encodeURIComponent(phraseId)}/label`), {
            label: input.label
        }),
    // R7 — THE SEED CLEANUP, and the reason the draft rides in a BODY rather than the request line: a pasted brief
    // is routinely larger than a request target can carry (`maxHeaderSize`), which is exactly when the proofread
    // matters (R6/W2). The verb still writes NOTHING (P10) — the body is how an unwritable draft travels, not how a
    // row is written. `refusal` comes back 200 (see `SeedCleanupProposal`), so the desk reads the arm off `ok` and
    // never off a status code; the 400/404/409 arms arrive as `ApiError`, whose `message` is the server's sentence.
    requestPhraseSeedCleanup: (storyId, key, seed) =>
        post<SeedCleanupProposal>(storyPath(storyId, `/phrases/${encodeURIComponent(key)}/seed/cleanup`), { seed }),
    // R2 — the SAME proofread with no Story to address yet: the create form's brief is proofread before the create
    // exists, so the route is addressed by the PHRASE KIND the create will name as `start_phrase`. One body key, the
    // same proposal, the same no-write rule.
    requestSeedCleanupDraft: (key, seed) =>
        post<SeedCleanupProposal>(`/phrases/${encodeURIComponent(key)}/seed/cleanup`, { seed }),
    // T-W4 — ONE CHAPTER ENTRY's hand revision. The body carries `plotpoints`, never `content`: the entry's prose
    // is composed from the contract fields server-side, and a `content` key beside them is not read (P4). The group
    // is addressed by its UUID, exactly as the Summary group's revise does, so a refetch that reorders the entries
    // cannot move the write onto a sibling chapter.
    revisePhraseEntry: (storyId, groupId, input) =>
        post<PhraseEntryReviseResult>(
            storyPath(storyId, `/phrases/groups/${encodeURIComponent(groupId)}/revise`),
            input.note === undefined
                ? { plotpoints: input.plotpoints }
                : { plotpoints: input.plotpoints, note: input.note }
        ),
    getStoryKnowledge: (storyId) => request<StoryKnowledgeTree>(storyPath(storyId, '/knowledge')),
    // T2 / W-DESK — THE WORKSPACE KNOWLEDGE ROUTES. `?story_id=` is the workspace: `/knowledge` is that
    // workspace's Characters/Locations/Items surface, and `storyPath(storyId, '/knowledge')` above is a
    // different thing entirely — the STORY projection's 9-section harness article tree. Two routes, two
    // names, and the shape of the reference spells the difference: a query for the workspace, a path for the book.
    getWorkspaceKnowledge: (storyId) =>
        request<WorkspaceKnowledgeSurface>(`/knowledge${knowledgeQuery(storyId)}`),
    // The POST answers the REQUEST record with its status, never an entry: the research pass is a separate
    // thread, and the pane shows the status until the entries re-read (see `state.ts:requestKnowledge`).
    // R2 (2026-11-29) — THE UNWRAP LIVES HERE. The route answers `201 { request, dispatch }`; every caller
    // of this method wants the request row, and a client that handed back the envelope would make the
    // store's verb, the pane's confirmation line and the requests list each reach for `.request` (three
    // places to read a status off the wrong object). `KnowledgeRequestResponse` is typed in full, so the
    // `dispatch` half is part of the contract even though the desk renders only the row.
    createKnowledgeRequest: (input) =>
        post<KnowledgeRequestResponse>('/knowledge/requests', input).then((answer) => answer.request),
    // D1 (2026-11-29) — THE ENVELOPE, UNWRAPPED HERE. The route answers `200 { requests: [...] }`
    // (`KnowledgeRequestList` in the server's contract, built at `routes.ts:2035`); this client answers the ROWS,
    // so `state.ts:refreshKnowledgeRequests` and the pane's `requests.length` / `requests.map` keep working and
    // only ONE place knows the wire wraps them. Typing the RESPONSE as the envelope is what matters: the fetch
    // stub in `api.knowledge.test.ts` now has to answer the body the route really emits, which is the drift the
    // array-shaped stub hid — and `StorylineApp.knowledge.test.tsx` drives that envelope through THIS method to
    // the pane, so the unwrap is pinned at both ends.
    listKnowledgeRequests: (storyId, options) =>
        request<KnowledgeRequestList>(`/knowledge/requests${knowledgeQuery(storyId, options)}`).then(
            (answer) => answer.requests
        ),
    // T11 — THE ENTRY DELETE, and the address is `(kind, id)`, never a name. The path carries the
    // shelf and the row (both encoded), and the workspace plus optional revision ride the query
    // (`knowledgeDeleteQuery`). The route answers `{deleted:<id>}`; the store uses that answer and
    // then re-reads both workspace reads, so a refusal leaves every row exactly where it was.
    deleteKnowledge: (storyId, kind, entryId, rev) =>
        del<{ deleted: string }>(
            `/knowledge/${encodeURIComponent(kind)}/${encodeURIComponent(entryId)}${knowledgeDeleteQuery(storyId, rev)}`
        ),
    listAgents: () => request<AgentStatusRow[]>('/agents'),
    listAgentModels: () => request<AgentModelCatalog>('/agents/models'),
    listAgentThreads: (kind, options) =>
        request<AgentThreadList>(`/agents/${encodeURIComponent(kind)}/threads${pageQuery(options)}`),
    setAgentModel: (kind, model) => patch<AgentStatusRow[]>(`/agents/${encodeURIComponent(kind)}`, { model }),
    // S-5 — the loop's ceiling. One global pair of routes, because the number is the process's and no
    // Story owns it; the PATCH answers the fresh projection, never what the Author typed.
    getLoopSettings: () => request<LoopSettings>('/loop'),
    setGlobalMaxConcurrent: (limit) => patch<LoopSettings>('/loop', { global_max_concurrent: limit }),
    patchStory: (storyId, body) => patch<StoryRow>(storyPath(storyId), body),
    stop: (storyId) => post<StoryRow>(storyPath(storyId, '/stop')),
    // T4 (2026-11-30) — THE PER-PIECE LIFECYCLE ROUTES. Each one POSTs to the exact row/category it acts on and
    // carries no body: the address IS the payload. The old whole-Story `/resume` verb is deliberately absent — the
    // workspace can be stopped as a whole but resumed only piece by piece.
    stopPhrase: (storyId, phraseId) =>
        post<unknown>(storyPath(storyId, `/phrases/${encodeURIComponent(phraseId)}/stop`)),
    resumePhrase: (storyId, phraseId) =>
        post<unknown>(storyPath(storyId, `/phrases/${encodeURIComponent(phraseId)}/resume`)),
    // B4 (2026-12-02) — THE PER-INSTANCE LIFECYCLE'S TWO NEW ROWS. Both address ONE row by its id; neither touches
    // `Story.phase`, a sibling instance or the workspace catalog. `signOffPhrase` answers the refreshed row (the
    // badge is read off it), and `deletePhraseInstance` answers `{deleted}` — a second delete is the route's 404,
    // which is the honest outcome of a row that is already gone rather than a silent success.
    signOffPhrase: (storyId, phraseId) =>
        post<PhraseInstanceRow>(storyPath(storyId, `/phrases/${encodeURIComponent(phraseId)}/signoff`)),
    deletePhraseInstance: (storyId, phraseId) =>
        del<{ deleted: string }>(storyPath(storyId, `/phrases/${encodeURIComponent(phraseId)}`)),
    // B4 — the clean versions a source instance hands on. The route answers `{phrase_id, versions}`, newest first,
    // only selectable rows; the pane renders the list verbatim (no re-sort, no verdict of its own).
    getPhraseVersions: (storyId, phraseId) =>
        request<PhraseVersionsResult>(storyPath(storyId, `/phrases/${encodeURIComponent(phraseId)}/versions`)),
    stopKnowledge: (storyId, kind) =>
        post<unknown>(storyPath(storyId, `/knowledge/${encodeURIComponent(kind)}/stop`)),
    resumeKnowledge: (storyId, kind) =>
        post<unknown>(storyPath(storyId, `/knowledge/${encodeURIComponent(kind)}/resume`)),
    clearPending: (storyId) => post<StoryRow>(storyPath(storyId, '/clear-pending')),
    // T12 — the row PLUS `lock_receipt` (additive, see `PhaseLockReceipt`). The desk reads the receipt for the
    // landing proof (`story-nav.phraseLandingSelection`) and the accept's advisories (`signoffAdvisoriesOf`).
    //
    // D-5 (2026-11-29) — `?phrase=`-style focus, but in the BODY: `routes.ts:4212` reads `body.phrase_id` and signs
    // THAT instance (`engine.acceptPhase(story.id, phase, instance?.id)`). An absent focus sends NO body at all,
    // which is the pre-S2 press every existing pin on this verb asserts — `post` omits the request body when the
    // argument is `undefined`, and the route treats a missing body as "the kind's default row", not as an empty one.
    lockPhase: (storyId, options) =>
        post<PhaseLockResult>(
            storyPath(storyId, '/lock'),
            options?.phraseId === undefined || options.phraseId === '' ? undefined : { phrase_id: options.phraseId }
        ),
    backtrack: (storyId, phase) => post<StoryRow>(storyPath(storyId, '/backtrack'), { phase }),
    approveFinding: (storyId, findingId, why) =>
        post<StoryRow>(storyPath(storyId, `/findings/${encodeURIComponent(findingId)}/approve`), { why }),
    // U-10b. The chapter's whole approval in one fetch; the server does one commit per finding, so the
    // audit still shows each decision (D-34) rather than one anonymous batch.
    approveChapterFindings: (storyId, chapterId, why) =>
        post<StoryRow>(storyPath(storyId, `/chapters/${encodeURIComponent(chapterId)}/findings/approve-all`), { why }),
    discardFinding: (storyId, findingId, why) =>
        post<StoryRow>(storyPath(storyId, `/findings/${encodeURIComponent(findingId)}/discard`), { why }),
    selectIdea: (storyId, ideaId, note) =>
        post<StoryRow>(storyPath(storyId, `/ideas/${encodeURIComponent(ideaId)}/select`), { note }),
    discardIdea: (storyId, ideaId) =>
        post<StoryRow>(storyPath(storyId, `/ideas/${encodeURIComponent(ideaId)}/discard`)),
    deferIdea: (storyId, ideaId) => post<StoryRow>(storyPath(storyId, `/ideas/${encodeURIComponent(ideaId)}/defer`)),
    editSection: (storyId, chapterId, sectionId, content) =>
        post<StoryRow>(
            storyPath(storyId, `/chapters/${encodeURIComponent(chapterId)}/sections/${encodeURIComponent(sectionId)}`),
            { content }
        ),
    unapproveChapter: (storyId, chapterId) =>
        post<StoryRow>(storyPath(storyId, `/chapters/${encodeURIComponent(chapterId)}/unapprove`)),
    acceptProposal: (storyId, proposalId) =>
        post<StoryRow>(storyPath(storyId, `/proposals/${encodeURIComponent(proposalId)}/accept`)),
    rejectProposal: (storyId, proposalId) =>
        post<StoryRow>(storyPath(storyId, `/proposals/${encodeURIComponent(proposalId)}/reject`)),
    undo: (storyId, target) => post<StoryRow>(storyPath(storyId, '/undo'), target),
    // U-13 / D-24. The note is optional in the body: the server's default is its own sentence, and an
    // empty string is not the same thing as no note (L-13 — the note is what the next run reads).
    selectRevisionAuthor: (storyId, revisionId, note) =>
        post<StoryRow>(
            storyPath(storyId, `/revisions/${encodeURIComponent(revisionId)}/select`),
            note === undefined ? {} : { note }
        ),
    // U-13a / D-23. Same task the Reader's `requestMerge` opens; the desk shows one entry either way.
    mergeRevisions: (storyId, request) => post<StoryRow>(storyPath(storyId, '/revisions/merge'), request),
    requestSummaryRevision: (storyId, note) =>
        post<StoryRow>(storyPath(storyId, '/summary/revise'), note === undefined ? {} : { note }),
    sendDirective: (storyId, text, refs) =>
        post<StoryRow>(storyPath(storyId, '/directives'), refs && refs.length > 0 ? { text, refs } : { text }),
    // T12 — the structured question's ONLY write. The path carries the exact question row id; the body is the
    // caller's discriminated answer (`option_id` and/or `custom`, both omitted when absent), and the route answers
    // the `AnswerQuestionReceipt` the form clears its choice on. No `refs` and no directive body: the server owns
    // delivery, and an operational escalation keeps using `sendDirective` above.
    answerQuestion: (storyId, questionId, input) =>
        post<AnswerQuestionReceipt>(storyPath(storyId, `/questions/${encodeURIComponent(questionId)}/answer`), input),
    acceptCompletion: (storyId) => post<StoryRow>(storyPath(storyId, '/complete')),
    assignTemplates: (storyId, template_ids) => post<StoryRow>(storyPath(storyId, '/templates'), { template_ids }),
    patchGoal: (storyId, body) => patch<GoalSurface>(storyPath(storyId, '/goal'), body),
    setChapterBar: (storyId, chapterId, bar_override) =>
        patch<StoryRow>(storyPath(storyId, `/chapters/${encodeURIComponent(chapterId)}/bar`), { bar_override }),
    listTemplates: () => request<Template[]>('/templates'),
    createTemplate: (input) => post<Template>('/templates', input),
    patchTemplate: (templateId, body) => patch<Template>(`/templates/${encodeURIComponent(templateId)}`, body),
    listRuns: (storyId, options) =>
        request<ProjectedRun[]>(
            `/runs${queryString({
                ...(storyId === undefined ? {} : { story_id: storyId }),
                ...pageParams(options)
            })}`
        ),
    killRun: (runId, storyId) =>
        post<Run>(
            `/runs/${encodeURIComponent(runId)}/kill${storyId ? `?story_id=${encodeURIComponent(storyId)}` : ''}`
        ),
    getQueue: (options) => request<QueueItem[]>(`/queue${pageQuery(options)}`),
    requestAssistant: (storyId, body) => post<Run>(storyPath(storyId, '/assistant'), body),
    subscribeEvents
};

export default api;
