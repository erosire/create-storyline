// §10 / W9-W13 — the dashboard's read model: one external store over `api.ts`.
//
// WHY `useSyncExternalStore` RATHER THAN A STATE LIBRARY: the dashboard has exactly one
// kind of state — a mirror of the server's store (P1: the durable store is the only memory,
// so the client holds no authoritative state of its own). A context-of-reducers would
// still need manual tearing guarantees once the SSE handler refetches from outside React;
// `useSyncExternalStore` is the primitive that already has that guarantee, needs no
// dependency, and lets a test build a store around a fake `ApiClient` with no mounting at
// all. No external state library, per the wave's constraint.
//
// THE REFETCH MODEL (this is the important part, not the plumbing): the stream events carry
// only WHICH story changed, never the new state (T7's contract). Every handler therefore
// refetches the touched resource — a push that is dropped, duplicated, or reordered is
// harmless, because the store is re-read rather than patched. That is why a poll fallback in
// `api.ts` is a complete degradation path rather than a lossy one.
//
// ONE FLIGHT PER RESOURCE: sweeps commit constantly (W5/W6), so events arrive in bursts.
// `inFlight` collapses concurrent refreshes of the same resource into the call already
// running — the burst resolves into one render per resource instead of one per event.

import { createContext, createElement, useContext, useSyncExternalStore, type ReactNode } from 'react';
import {
    api,
    ApiError,
    type ApiClient,
    type GoalPatch,
    type GoalSurface,
    type QueueItem,
    type StoryRow,
    type StoryView,
    type StreamKind,
    type UndoTarget,
    type BacktrackPhase,
    type CreateStoryInput,
    type StoryPatch,
    type CreateTemplateInput,
    type AssistantRequest,
    type RevisionMergeRequest,
    // T12 — the structured question's answer body and receipt. The store forwards the body verbatim through
    // `mutate`, so both halves are named here rather than inferred from the client method.
    type AnswerQuestionInput,
    type AnswerQuestionReceipt,
    type AgentStatusRow,
    type AgentThreadRecord,
    type LoopSettings,
    type PhraseGroupReviseInput,
    type PhraseGroupReviseResult,
    type PhraseGroupLockResult,
    // D-76 (2026-11-29) — the choose's body now names WHICH combination and WHICH instance, so the store's action is
    // typed against the wire body rather than against a note string it invented.
    type PhraseReviewedChooseInput,
    groupLockKey,
    PHRASE_PLOTLINES_KEY,
    // T6 (2026-11-28) — the third phrase's key, so the store addresses the Narrative read through the SAME spelling
    // the routes and the panes use, and never through a literal it invented.
    PHRASE_NARRATIVE_KEY,
    type PhraseDetailView,
    type PhraseEntryReviseInput,
    // R1 — the create form's phrase arm renders this list, so the store's snapshot has to name it.
    type PhraseCatalogEntry,
    // S2 (2026-11-29) — the rail's TREE rows (`GET /stories/:id/phrases`) and the seed-source picker's candidates
    // are this row shape. The store holds them per Story because the rail, the picker and every write body have to
    // read ONE projection: two caches of the same instance list is how a rail row and a start body end up naming
    // different rows of the same book.
    type PhraseInstanceRow,
    // T4 — the custom-phrase add verb takes the wire body verbatim.
    type PhraseCreateInput,
    type PhraseStartInput,
    type PhraseView,
    // T4 — the accept's receipt: the lock verb files it in the snapshot (`phaseLockReceipts`) so the desk can
    // print what the click did, and `lockReceiptOf` is the one tolerant read of the body that decides whether
    // there is a receipt to file at all.
    lockReceiptOf,
    type PhaseLockReceipt,
    // R7 — the store's cleanup verb hands the PROPOSAL back to the card that asked (see the verb below).
    type SeedCleanupProposal,
    type StoryKnowledgeTree,
    // T2 (2026-11-28) — the workspace knowledge FRAME (the frame the four panes read) and the request BODY the
    // store forwards. Distinct from `StoryKnowledgeTree` above (the per-Story 9-section article tree), which is
    // why nothing here is named just `Knowledge*`. The grouped surface type is not imported: the store only ever
    // handles the whole frame, and `getWorkspaceKnowledge` answers the surface into it.
    type WorkspaceKnowledgeFrame,
    type KnowledgeRequestPress,
    PAGE_SIZE
} from './api';
// R4 — `ProjectedRun` is the crew listing's row shape (the §4.13 record plus its phrase attribution); `Run`
// itself no longer appears in this file, because every run this store holds came from that listing.
import type { ProjectedRun } from './api';
// T2 (2026-11-28) — `WorkspaceKnowledgeRequest` is the record `POST /knowledge/requests` answers with, and it
// lives in the wire mirror (`../types`), not in `./api` — `./api` only declares the SURFACE shapes it assembles
// from it. The kind list (`WORKSPACE_KNOWLEDGE_CATEGORIES`) is likewise not imported here: the store does not
// re-validate a kind the panes and the contract already enumerate.
import { type Cost, type Template, type WorkspaceKnowledgeCategory, type WorkspaceKnowledgeRequest } from '../types';
// SEED-ONE-PRESS (2026-11-30) — the ONE predicate that decides whether a Seed press has to write the workspace's
// premise before it may start a phrase. It lives in the contract module (`components/story-contract.ts`) because the
// desk's other phrase rules live there, and that module imports only `./api` and `../../types` — so this edge cannot
// cycle back into the store. The store is its only caller: the pane never re-decides the plan.
import { isFirstSummarySeedPress } from './components/story-contract';
// R3 (2026-12-01) — the pure question→shelf resolver. It is imported here, in the store, because both callers
// that can omit a kind (the shell binding and the generic Research Requests composer) go through this one verb,
// so inference cannot drift into two implementations.
import { knowledgeKindFromQuestion } from './knowledge-request-kind';

/** Everything a render may read. One immutable object, replaced wholesale on every change. */
export interface DashboardSnapshot {
    /** U-1 — the STORIES panel's rows, unsorted (the panel owns the awaiting→ready→done order). */
    stories: StoryRow[];
    /** True while the server holds a chunk after the last row loaded. */
    storiesHasMore: boolean;
    /** The Story THE STORY region shows; `null` is the Author's queue (U-10 home view). */
    activeStoryId: string | null;
    /** `story_id -> the last full read`, refetched on every event and every local mutation. */
    storyViews: Record<string, StoryView>;
    /**
     * `story_id -> the last SUMMARY PHRASE read` (R6): the five groups, the composed Overview, the
     * findings' group scope and the review state. A SEPARATE cache from `storyViews` because the wire is
     * a separate read (`GET /stories/:id/phrases`), and the group rail must not look like it loaded while
     * only the Story payload landed. Absent means "not loaded" (or it failed — see `phraseErrors`), which
     * is what the panes render as their loading/unavailable state rather than an empty Summary.
     */
    phrases: Record<string, PhraseView>;
    /**
     * `story_id -> the phrase read's last refusal`, the server's own sentence (L-13). A failed phrase read
     * keeps its `storyViews` entry — the rest of the desk is still current — so the Summary pane needs its
     * own honest error line instead of silently rendering the empty state.
     */
    phraseErrors: Record<string, string>;
    /**
     * `story_id -> the last refusal of the Reviewed-Summary choose` (D-68), the server's own sentence.
     *
     * WHY IT IS CACHED RATHER THAN LEFT TO THE SHELL'S `error` LINE. Every mutation already raises its
     * refusal there (L-13), but the three choose refusals are long, group-shaped sentences ("premise
     * (unwritten), ending (an unresolved issue names it) …"), and the decision was made on the Summary tab:
     * the Author needs the sentence beside the Choose button that produced it, and it has to survive the
     * refresh the refusal triggers. It is cleared by the next successful choose and by deleting the Story,
     * so a stale refusal can never sit on a Summary the Author has since chosen.
     */
    reviewedErrors: Record<string, string>;
    /**
     * R1 — `"<story_id>:<group_id>" -> the last refusal of THAT group's lock or unlock`, the server's own sentence.
     *
     * WHY A CACHE RATHER THAN THE SHELL'S `error` LINE. `mutate` already raises every refusal there (L-13), but a
     * lock refusal is about one row of one Summary — "the Writer is rewriting this group", "nothing is written to
     * lock in yet" — and the Author made the decision standing on that group's pane, where the badge and the
     * button are. The shell-wide line is gone the moment anything else succeeds; the cached entry survives the
     * refresh the refusal triggers, so the pane can keep saying WHY the group is not locked instead of showing an
     * unlocked group as if the click had never happened. Keyed by group as well as Story, because a refusal on
     * Tone must not follow the Author into Premise's pane.
     */
    groupLockErrors: Record<string, string>;
    /**
     * T-W4 — `story_id -> the last PHRASE ② read` (`GET /stories/:id/phrases/plotlines`): the chapter entries, the
     * copied Seed's head, the structure brief and that phrase's own review counts.
     *
     * A SECOND CACHE, keyed like `phrases`, because it is a second route and a second phrase. One slot would force
     * the two surfaces to overwrite each other: the rail can be standing on Phrase ② while the Summary's handoff
     * line still reads the Summary's compiled state, and both frames are true at once. Absent means "not loaded"
     * (or it failed — see `phraseDetailErrors`), which is what the Plotlines pane renders as its loading line
     * rather than "this Story has no chapter entries".
     */
    phraseDetails: Record<string, PhraseDetailView>;
    /**
     * T-W4 — `story_id -> the last refusal of THAT phrase's read`, the server's own sentence (L-13). It is kept
     * apart from `phraseErrors` because the two failures are about different surfaces: the Plotlines pane may not
     * print the Summary read's 503 over its chapter entries, and a Phrase ② failure leaves the Summary current.
     */
    phraseDetailErrors: Record<string, string>;
    /**
     * T6 (2026-11-28) — `story_id -> the last PHRASE ③ read` (`GET /stories/:id/phrases/narrative`): the chapter
     * PROSE entries, the copied Seed, and that phrase's own review counts, findings and Reader marks.
     *
     * A THIRD CACHE for the same reason Phrase ② got its own: it is a third route over a third phrase, and the three
     * surfaces are true at once — the rail can be lit on Narrative while the Plotlines pane still lists its chapter
     * contracts and the Summary line still reads its own compiled state. Two phrases in one slot means the second
     * read to arrive overwrites the first one's rows, and the desk cannot even see that it happened. Absent means
     * "not loaded" (or it failed — see `narrativeErrors`), which the Narrative pane renders as its loading line
     * rather than "this Story has no chapters".
     *
     * IT IS NOT A GENERALISED `Record<phraseKey, read>`, and that is deliberate. A nested map would rename the two
     * slots every existing test and caller address (`snapshot.phraseDetails[storyId]`), for a shape three call sites
     * consume; the phrase vocabulary is the server's and may grow again, and each phrase the DESK gives a surface to
     * arrives with its own pane, its own pending line and its own failure sentence anyway. Two named slots beside the
     * Summary's is the same shape the desk already reasons in.
     */
    narrativeDetails: Record<string, PhraseDetailView>;
    /**
     * T6 — `story_id -> the last refusal of the Narrative read`, the server's own sentence (L-13), kept apart from
     * both other read errors: three routes fail about three different surfaces, and a prose pane may not print the
     * Summary's or Phrase ②'s 503 over its chapters.
     */
    narrativeErrors: Record<string, string>;
    /**
     * T4 — `story_id -> the last PHASE LOCK'S RECEIPT`, the route's own account of what that lock did
     * (`api.ts:PhaseLockReceipt`, the additive `lock_receipt` on `POST /stories/:id/lock`).
     *
     * WHY THE STORE HOLDS A RESPONSE FIELD AT ALL. The projection reports the STATE and the receipt reports the
     * ACT, and only the second one can answer "what did my click do": the voided claims, the closed jobs, the
     * deleted tray rows, whether the next phrase opened, and the route's sentence when it did not. The lock
     * answers that once, in its own body, and `mutate`'s refetch fan-out then replaces every row it describes —
     * so a surface that wanted the receipt had to be given it, which is the same reason `reviewedErrors` and
     * `groupLockErrors` exist beside the shell-wide line: the Author pressed a control on THIS Story and the
     * answer has to survive the refresh the press causes.
     *
     * IT IS OVERWRITTEN BY THE NEXT LOCK and deleted with the Story. A receipt is not a journal — it is the last
     * answer to one question — and a stale one would describe an accept this book has since moved past. A lock
     * whose body carried NO receipt CLEARS the entry rather than leaving the old one standing: "this verb
     * reported nothing" is the truth about the frame, and the desk prints nothing on the strength of it.
     */
    phaseLockReceipts: Record<string, PhaseLockReceipt>;
    /**
     * S2 (2026-11-29) — `story_id -> the Story's PHRASE INSTANCES` (`GET /stories/:id/phrases`): one row per
     * instance the book holds, each with the projected `label` the rail prints and the `parent_phrase_id` edge
     * that says where in the tree it hangs.
     *
     * WHY A SLOT OF ITS OWN AND NOT A FIELD ON the Story payload: the rail lists ROWS, and a Story now holds
     * several instances of one kind ("the Author and User could have dozens of summary going"), which the single
     * `story.phrase_started` map cannot express. Absent means "the read has not landed" and the rail falls back to
     * the kind rows it already renders (the standing "unknown is not empty" rule), so a failed instance read never
     * empties the rail.
     */
    phraseInstances: Record<string, PhraseInstanceRow[]>;
    /**
     * S2 — `story_id -> the last refusal of the instance read`, the server's own sentence (L-13), kept apart from
     * `phraseErrors`: the two routes fail about different things, and the rail's fallback line may not print the
     * group read's 503 over a tree it never received.
     */
    phraseInstanceErrors: Record<string, string>;
    /**
     * S2 — `story_id -> the INSTANCE the desk is focused on`. This is the value every phrase read's `?phrase=`
     * carries (`api.ts:getPhrase` / `getPhraseDetail`), so the rail row, the Summary groups and the Seed pane are
     * three readings of ONE selection rather than three guesses. The Story frame is not one of those readings:
     * `GET /stories/:id` ignores the query, so the frame stays the single unscoped read (see `refreshStory`).
     * Absent means the server's default instance, i.e. the frame before instances existed.
     */
    activePhraseIds: Record<string, string>;
    /** `story_id -> the durable knowledge directory`, one article per section. */
    knowledge: Record<string, StoryKnowledgeTree>;
    /**
     * T2 (2026-11-28) / WORKSPACE (2026-11-29) — ONE WORKSPACE'S knowledge: the Characters/Locations/Items
     * entries and every research request, read from `GET /knowledge?story_id=` and
     * `GET /knowledge/requests?story_id=`.
     *
     * IT IS A RECORD NOW, NOT ONE HOST-WIDE SLOT, and that is the whole change: knowledge belongs to the workspace
     * the Author created, it is read through that workspace's id, and deleting the workspace deletes the knowledge
     * with it. The old single slot was the desk's answer to a different question ("every Story reads the same
     * surface"), and once that surface had a scope the slot became a leak — open Workspace B and Workspace A's
     * Characters were still on screen until B's read landed, and a slow flight from A could land on top of B's.
     *
     * WHY THE FRAME IS NEVER `null` BUT `entries` CAN BE. `entries: null` is "this workspace's read has not landed,
     * or refused — see `error`", and the pane renders its loading/unavailable line from it; an empty array inside a
     * landed surface is "this workspace has no rows of that kind". Collapsing the two (committing
     * `{characters:[],locations:[],items:[]}` after a 503) would tell the Author the workspace is empty when the
     * desk merely does not know — the same `phraseCatalog: null` rule R1 pins.
     *
     * WHY AN ABSENT KEY IS THE SAME STATE AS `entries: null`. A workspace with no key has had no read asked for it
     * (not open yet, or its frame dropped by `deleteStory`), which the shell hands to the pane as an unread frame
     * rather than as a landed empty one (`StorylineApp.tsx` passes `workspaceKnowledge[activeStoryId] ?? UNREAD`).
     */
    workspaceKnowledge: Record<string, WorkspaceKnowledgeFrame>;
    /** U-10 — the cross-Story queue, in the server's order (already triaged by W3/W4f). */
    queue: QueueItem[];
    /** True while the server holds another queue chunk. */
    queueHasMore: boolean;
    /**
     * U-7 — runs for the active Story, or every Story when none is selected.
     *
     * R4 — these are the PROJECTED rows (`api.ts:ProjectedRun`): each one carries the phrase it belongs to, which
     * is what the desk prints so a Phrase-② thread cannot read as Phrase-① work (`StoryView.tsx`'s crew line,
     * and `CrewPanel`'s row mark).
     * R10 — BOTH fills now label. `refreshRuns` takes the labelled crew listing, and `refreshStory` below parks
     * the Story payload's `runs` slice in this same slot — a slice that used to carry the plain §4.13 rows, which
     * is why a desk fed by `GET /stories/:id` could only print "phrase not named". `server/api/projections.ts`'s
     * `storyView` runs the identical rule (`projectRunRow`), so the slot reads alike whichever route answered.
     * The field stays OPTIONAL because other routes still answer bare rows (`POST /runs/:id/kill`, the assistant
     * spawn) and the desk renders those with the same honest line rather than inventing a phrase.
     */
    runs: ProjectedRun[];
    /** True while the server holds another runs chunk for the current scope. */
    runsHasMore: boolean;
    /** U-8 — the §4.12 catalogue. */
    templates: Template[];
    /**
     * R1 (W2) — the STARTABLE PHRASE CATALOG (`GET /phrases`), in the server's catalog order, or `null` while it
     * has not landed (or failed — see `phraseCatalogError`).
     *
     * WHY `null` INSTEAD OF `[]`: those two answers reach the Author differently. `null` is "the desk does not know
     * which kinds a Story may start on", and the create form then shows only its "start nothing" arm; `[]` is a
     * server whose catalog offers no on-demand phrase at all, which is a fact about the build, not a missing read.
     * An empty array invented from a failed read would render the second sentence over the first.
     *
     * WHY IT IS CACHED IN THE STORE AND NOT FETCHED BY THE FORM: the same list is the legal `start_phrase` value
     * set and the target of both cleanup verbs, and the store is the desk's only mirror of the server (P1). A form
     * that owned its own fetch would be a second cache with a second idea of "loaded".
     */
    phraseCatalog: PhraseCatalogEntry[] | null;
    /** R1 — the catalog read's own refusal, the server's sentence (L-13), so the form says WHY it offers no phrase. */
    phraseCatalogError: string | null;
    /**
     * R1 (W2) — ONE PENDING LANDING after a create that started a phrase: the Story the create returned, and the
     * phrase key the Author picked.
     *
     * WHY THE STORE HOLDS A NAVIGATION HINT AT ALL: the shell resets the rail to the Summary whenever
     * `activeStoryId` changes (`StorylineApp.tsx`), and a book created straight onto Phrase ② is the one case where
     * that default is a lie — the Author is standing in the phrase's work, not on the Summary. The hint is written
     * by the create and CONSUMED once by the shell, on the frame that proves the phrase started
     * (`story-nav.phraseLandingSelection`), so it never moves the desk on a guess and never outlives the create
     * that asked for it.
     */
    phraseLanding: { story_id: string; phrase_key: string } | null;
    /** The global employee roster and every Story thread each employee is working right now. */
    agents: AgentStatusRow[];
    /**
     * U-8 — the employee whose retained threads the content area is showing, or null for the Story
     * (or the Author's queue). Selecting a tile IS this value; the detail lives in the centre.
     */
    selectedAgent: string | null;
    /** `employee kind -> every retained thread, oldest first` (the tile-opened content surface). */
    agentThreads: Record<string, AgentThreadRecord[]>;
    /** `employee kind -> true while the server holds another thread chunk`. */
    agentThreadsHasMore: Record<string, boolean>;
    /**
     * U-8 — the provider's model catalog (`GET /agents/models`). The employee tiles offer exactly
     * these ids; an empty list means the catalog has not answered yet, never that typing is allowed.
     */
    agentModels: string[];
    /**
     * S-5 — the loop's fan-out ceiling and its live count (`GET /loop`). `null` until the first read
     * lands: the control renders no number rather than the engine's default, because a default the
     * server never reported is a guess about a setting the Author is about to change.
     */
    loop: LoopSettings | null;
    /** U-1c — "work the leftovers" jumps the queue to one Story without leaving the panel. */
    queueStoryFilter: string | null;
    /** U-11 / L-13 — the last refusal, shown as the server wrote it, never swallowed. */
    error: string | null;
    /** True while the first read of a resource is outstanding (the shell shows text, no spinner). */
    loading: boolean;
}

const EMPTY_SNAPSHOT: DashboardSnapshot = {
    stories: [],
    storiesHasMore: false,
    activeStoryId: null,
    storyViews: {},
    phrases: {},
    phraseErrors: {},
    reviewedErrors: {},
    groupLockErrors: {},
    phraseDetails: {},
    phraseDetailErrors: {},
    // T6 — the Narrative read starts unread, like Phrase ②'s: absent means "no prose rows on this frame", which the
    // pane renders as its loading line, and its error slot means "the read answered and refused".
    narrativeDetails: {},
    narrativeErrors: {},
    // T4 — no lock has been answered on this frame yet, which is what "print nothing about an accept" means.
    phaseLockReceipts: {},
    // S2 (2026-11-29) — the instance list starts UNREAD (`withoutKey`-absent, not `[]`), which is the state the rail
    // renders as its kind-level fallback; the focus starts unset, which is the server's default instance.
    phraseInstances: {},
    phraseInstanceErrors: {},
    activePhraseIds: {},
    knowledge: {},
    // T2 / WORKSPACE — the per-workspace frames start EMPTY, which is "no workspace has been read yet". A workspace
    // with no key is UNREAD, not "a workspace with no knowledge": the pane's loading line and its empty state are
    // different answers, and `entries: null` inside a frame is the first one (R1's rule).
    workspaceKnowledge: {},
    queue: [],
    queueHasMore: false,
    runs: [],
    runsHasMore: false,
    templates: [],
    // R1 — the catalog starts UNREAD, not empty: `null` is the state the create form renders as "no phrase offered
    // yet", and only a read that answered `[]` may say the build offers no on-demand phrase at all.
    phraseCatalog: null,
    phraseCatalogError: null,
    phraseLanding: null,
    agents: [],
    selectedAgent: null,
    agentThreads: {},
    agentThreadsHasMore: {},
    agentModels: [],
    loop: null,
    queueStoryFilter: null,
    error: null,
    loading: true
};

/** Server-sent sentence for a failure; a non-`ApiError` still has to say something (L-13). */
function failureText(error: unknown): string {
    if (error instanceof ApiError) {
        return error.message;
    }
    if (error instanceof Error) {
        return error.message;
    }
    return `request failed: ${String(error)}`;
}

/**
 * What a commit may carry: a field bag, or a FUNCTION that derives its field bag from the snapshot that is
 * current AT COMMIT TIME. Only one pair of reads needs the function form — see `commit`.
 */
type SnapshotPatch = Partial<DashboardSnapshot> | ((current: DashboardSnapshot) => Partial<DashboardSnapshot>);

/**
 * The store. Built over an injected `ApiClient` so the whole shell is testable without a
 * network (`createDashboardStore(fakeClient)`), while the app uses the real one.
 */
export function createDashboardStore(client: ApiClient = api) {
    let snapshot: DashboardSnapshot = EMPTY_SNAPSHOT;
    const listeners = new Set<() => void>();
    /** Resource key -> an already-running refresh, so an event burst refetches once. */
    const inFlight = new Map<string, Promise<void>>();

    /**
     * Shallow-merge and notify. Always a NEW object: `useSyncExternalStore` compares by identity.
     *
     * WHY A PATCH MAY BE A FUNCTION (T2, 2026-11-28). `GET /knowledge` and `GET /knowledge/requests` are two
     * routes filling ONE snapshot slot (`workspaceKnowledge`), and `refresh` commits a tick after a read's
     * patch object is built. So the slower flight can be holding a spread of the slot taken BEFORE the faster
     * one committed, and its commit then erases rows that landed in between — the desk showed the request list
     * and an unread entry surface forever, which is a state no pane can explain. Deriving the merge from the
     * CURRENT snapshot at commit time is what makes the two writes order-independent. No other slot needs it:
     * every other refresh owns its key alone.
     */
    const commit = (patch: SnapshotPatch): void => {
        snapshot = { ...snapshot, ...(typeof patch === 'function' ? patch(snapshot) : patch) };
        for (const listener of listeners) {
            listener();
        }
    };

    /** Coalesced read: one call per resource key at a time, and its result lands in the snapshot. */
    const refresh = (key: string, work: () => Promise<SnapshotPatch>): Promise<void> => {
        const running = inFlight.get(key);
        if (running) {
            return running;
        }
        const flight = work()
            .then((patch) => {
                commit(patch);
            })
            .catch((error) => {
                // A failed read is reported, not retried blindly: the next event or the poll
                // fallback re-reads it, and the Author sees why the panel looks stale.
                commit({ error: failureText(error) });
            })
            .finally(() => {
                inFlight.delete(key);
            });
        inFlight.set(key, flight);
        return flight;
    };

    /** How many rows to ask for on a refresh: at least one chunk, and every chunk already on screen. */
    const loadedLimit = (loaded: number): number => Math.max(PAGE_SIZE, loaded);

    const refreshStories = (): Promise<void> =>
        refresh('stories', async () => {
            const limit = loadedLimit(snapshot.stories.length);
            const stories = await client.listStories({ limit, offset: 0 });

            return { stories, storiesHasMore: stories.length === limit, loading: false };
        });

    const refreshQueue = (): Promise<void> =>
        refresh('queue', async () => {
            const limit = loadedLimit(snapshot.queue.length);
            const queue = await client.getQueue({ limit, offset: 0 });

            return { queue, queueHasMore: queue.length === limit };
        });

    const refreshTemplates = (): Promise<void> =>
        refresh('templates', async () => ({ templates: await client.listTemplates() }));

    /**
     * R1 (W2) — the STARTABLE PHRASE CATALOG, read once with the rest of the desk rather than by the create form.
     *
     * THE FAILURE KEEPS THE SLOT `null` AND CACHES ITS OWN SENTENCE, the `refreshPhrase` pattern one resource over
     * (`state.ts:refreshPhrase`): the form must be able to tell "the desk does not know what a Story can start on"
     * from "this build offers no on-demand phrase", and an empty array committed from a 503 would print the second
     * sentence over the first. The server's sentence rides `phraseCatalogError` (L-13) AND the shell's `error`, the
     * same two channels every other cached refusal uses.
     */
    const refreshPhraseCatalog = (): Promise<void> =>
        refresh('phraseCatalog', async () => {
            try {
                return {
                    phraseCatalog: await client.getPhraseCatalog(),
                    phraseCatalogError: null
                };
            } catch (error) {
                return {
                    // Absent is the honest word: the read did not answer, so the catalog is unknown, not empty.
                    phraseCatalog: null,
                    phraseCatalogError: failureText(error),
                    error: failureText(error)
                };
            }
        });

    const refreshAgents = (): Promise<void> => refresh('agents', async () => ({ agents: await client.listAgents() }));

    /**
     * U-8 — the selected tile's retained threads. One read per employee kind, invalidated by the
     * `runs` event and by every mutation, because a thread closes on the run's own schedule.
     */
    const refreshAgentThreads = (kind: string): Promise<void> =>
        refresh(`agentThreads:${kind}`, async () => {
            const loaded = snapshot.agentThreads[kind] ?? [];
            const limit = loadedLimit(loaded.length);
            const list = await client.listAgentThreads(kind, { limit, offset: 0 });

            return {
                agentThreads: { ...snapshot.agentThreads, [kind]: list.threads },
                agentThreadsHasMore: { ...snapshot.agentThreadsHasMore, [kind]: list.threads.length === limit }
            };
        });

    /** U-8 — the provider's catalog. Read once per page; a provider restart is a later reload's job. */
    const refreshAgentModels = (): Promise<void> =>
        refresh('agentModels', async () => ({ agentModels: (await client.listAgentModels()).models }));

    /**
     * S-5 — the loop's ceiling, with the live count that gives it meaning. Read at first paint and
     * after the one write that changes it; NOT on the `runs` event, because a thread closing does not
     * move the ceiling and the rail's own tile badges already show what is live (the panel-wide
     * running count is deliberately absent from the employee header).
     */
    const refreshLoop = (): Promise<void> => refresh('loop', async () => ({ loop: await client.getLoopSettings() }));

    const refreshKnowledge = (storyId: string): Promise<void> =>
        refresh(`knowledge:${storyId}`, async () => {
            const tree = await client.getStoryKnowledge(storyId);

            return { knowledge: { ...snapshot.knowledge, [storyId]: tree } };
        });

    /**
     * WORKSPACE (2026-11-29) — the frame one workspace has in the cache, or the UNREAD frame when it has none.
     *
     * An absent key and `entries: null` are the SAME answer ("the desk does not know this workspace's knowledge
     * yet"), and both have to stay different from a landed surface whose arrays are empty ("this workspace knows
     * nothing"). Returning a fresh unread frame for an absent key is what keeps the two refreshes below from
     * spreading `undefined`, which would have produced `{entries: undefined}` — the state the pane cannot tell
     * apart from a refusal.
     */
    const workspaceFrame = (current: DashboardSnapshot, storyId: string): WorkspaceKnowledgeFrame =>
        current.workspaceKnowledge[storyId] ?? {
            entries: null,
            requests: [],
            error: null,
            // T6 correction — the frame an absent key stands for has answered NEITHER route. The two flags are part
            // of the default so a patch that writes only one route's state still leaves the other route's state
            // explicit ("unknown"), rather than undefined and therefore indistinguishable from a stale build.
            requestsLanded: false,
            requestsError: null
        };

    /** Writes one workspace's frame without touching any other workspace's (`current` is read at commit time). */
    const patchWorkspaceFrame = (
        current: DashboardSnapshot,
        storyId: string,
        patch: Partial<WorkspaceKnowledgeFrame>
    ): Partial<DashboardSnapshot> => ({
        workspaceKnowledge: {
            ...current.workspaceKnowledge,
            [storyId]: { ...workspaceFrame(current, storyId), ...patch }
        }
    });

    /**
     * T2 (2026-11-28) / WORKSPACE (2026-11-29) — ONE WORKSPACE's entries (`GET /knowledge?story_id=`), merged into
     * THAT workspace's frame without touching its request list, because the two arrive from two routes and the
     * slower one must not erase what the faster one answered.
     *
     * THE FAILURE KEEPS `entries: null` AND CACHES ITS OWN SENTENCE (the `refreshPhraseCatalog` rule): the panes
     * have to tell "no knowledge yet" from "the knowledge could not be read", and an empty surface committed from a
     * 503 would print the first sentence over the second. The server's words go in the FRAME's `error` — the slot
     * the panes print over their entry list — and in the shell's `error` like every other cached refusal.
     *
     * THE SHELL-LEVEL LINE IS THE ONLY PART THAT CARES WHO IS LOOKING. The frame is keyed by the workspace, so a
     * late answer for a workspace the Author switched away from is still that workspace's truth and belongs in the
     * cache; `snapshot.error` is one host-wide line, and a refusal about a workspace nobody is looking at must not
     * overwrite the line about the one they are. That is the stale-response rule, applied to the half of the patch
     * that is actually global.
     */
    const refreshWorkspaceKnowledge = (storyId: string): Promise<void> =>
        refresh(`workspaceKnowledge:${storyId}`, async () => {
            try {
                const entries = await client.getWorkspaceKnowledge(storyId);

                // A FUNCTION patch on purpose (see `commit`): the request list arrives from another route into the
                // same frame, and this flight's spread has to be taken at commit time rather than at the moment its
                // own read answered.
                return (current) => patchWorkspaceFrame(current, storyId, { entries, error: null });
            } catch (error) {
                const sentence = failureText(error);

                return (current) => ({
                    ...patchWorkspaceFrame(current, storyId, { entries: null, error: sentence }),
                    ...(snapshot.activeStoryId === storyId ? { error: sentence } : {})
                });
            }
        });

    /**
     * T2 — ONE WORKSPACE's research REQUESTS (`GET /knowledge/requests?story_id=`), merged into the same frame.
     *
     * A refusal here clears NOTHING about the entries: the request row is what the Author pressed, and the
     * entries are what the workspace knows — two reads, two honest answers. The failure is recorded in the frame's
     * OWN request state (`requestsError`, so the Research Requests pane can print it with the entries landed or not)
     * while the frame's `error` — the sentence shelf panes print over their entry list — stays untouched. It also
     * rides the shell's one-line `error` for the workspace the Author is standing in, exactly as every other cached
     * refusal does.
     *
     * D1 (2026-11-29) — THIS READ GETS ROWS, NOT THE ROUTE'S ENVELOPE. `GET /knowledge/requests` answers
     * `{ requests: [...] }` and `api.ts:listKnowledgeRequests` unwraps it, so the frame's `requests` slot and
     * `components/knowledge-pane.tsx`'s `requests.length` / `.map` keep their array contract. A fake of THIS
     * client method therefore answers rows too; the envelope is pinned at the wire (`api.knowledge.test.ts`)
     * and driven through the real client leg in `StorylineApp.knowledge.test.tsx`.
     */
    const refreshKnowledgeRequests = (storyId: string): Promise<void> =>
        refresh(`knowledgeRequests:${storyId}`, async () => {
            try {
                const requests: WorkspaceKnowledgeRequest[] = await client.listKnowledgeRequests(storyId);

                // The same functional merge as the entries flight, from the OTHER direction: had this patch spread the
                // frame at the moment its own read answered, a slower `GET /knowledge` would still have been erased by
                // the later commit (the desk then showed a request list over an unread entry surface — a state no pane
                // can render honestly).
                //
                // T6 correction — THE READ'S OWN OUTCOME IS STORED. `requestsLanded: true` is the proof a pane may draw
                // an EMPTY queue; an unread frame stays false so "nothing requested yet" is never inferred from a route
                // that has not answered. The entries flight's `error` is untouched here: the two reads fail separately.
                return (current) =>
                    patchWorkspaceFrame(current, storyId, {
                        requests,
                        requestsLanded: true,
                        requestsError: null
                    });
            } catch (error) {
                const sentence = failureText(error);

                // T6 correction — A REQUEST REFUSAL IS THE REQUEST PANE'S OWN SENTENCE. It rides `requestsError` (so
                // the pane can say the queue is unread with the entries landed or not) and it keeps the shell's
                // one-line rule unchanged: the host-wide `error` carries it only for the workspace on screen. The
                // rows an earlier successful read delivered are NOT voided — the failure is about the latest read,
                // not about what the workspace already knows.
                return (current) => ({
                    ...patchWorkspaceFrame(current, storyId, {
                        requestsLanded: false,
                        requestsError: sentence
                    }),
                    ...(snapshot.activeStoryId === storyId ? { error: sentence } : {})
                });
            }
        });

    /** The two coalesced read keys that fill ONE workspace's knowledge frame. */
    const knowledgeRefreshKeys = (storyId: string): string[] => [
        `workspaceKnowledge:${storyId}`,
        `knowledgeRequests:${storyId}`
    ];

    /**
     * T15 — WAIT FOR READS THAT WERE ALREADY RUNNING BEFORE STARTING THEIR REPLACEMENT.
     *
     * `refresh` collapses a second call into the flight already in the map. After a successful delete that is
     * exactly wrong: a pre-delete `GET /knowledge` still in flight is returned to the delete, its stale patch
     * commits (re-adding the deleted row), and no genuinely new read ever starts. Awaiting the map's current
     * flights first makes their commits land BEFORE the replacement read is issued; only then does the delete
     * call `refresh*` again, so the new request starts after the server's delete and its commit is the last word.
     *
     * This is a ONE-SHOT snapshot, not a loop: a flight that starts after this barrier was started after the
     * delete response, so it is already a post-delete read and may legitimately coalesce with the replacement.
     * A caller must not await a flight that has already settled and left the map — `refresh`'s `finally` removes
     * entries only after their patch committed, which is the ordering this barrier relies on.
     */
    const settleKnowledgeReads = async (storyId: string): Promise<void> => {
        const running = knowledgeRefreshKeys(storyId)
            .map((key) => inFlight.get(key))
            .filter((flight): flight is Promise<void> => flight !== undefined);

        await Promise.allSettled(running);
    };

    /**
     * WORKSPACE (2026-11-29) — the two knowledge reads OF THE WORKSPACE THE AUTHOR IS STANDING IN.
     *
     * Both reads now name a workspace, so "no workspace open" is not a question they can answer: `?story_id=`
     * absent means unscoped rows, which is exactly the leak the upgrade closes, and the desk sends nothing rather
     * than a scope-less read. Every place that used to pull the host-wide surface — first paint, the `runs` thread
     * event, an unscoped stream event, the manual reload — goes through here and simply does nothing on the desk's
     * create-a-workspace screen, where there is no Knowledge pane on screen to answer.
     */
    const refreshActiveWorkspaceKnowledge = (): void => {
        const storyId = snapshot.activeStoryId ?? '';

        if (storyId === '') return;

        void refreshWorkspaceKnowledge(storyId);
        void refreshKnowledgeRequests(storyId);
    };

    const refreshRuns = (): Promise<void> =>
        refresh('runs', async () => {
            const limit = loadedLimit(snapshot.runs.length);
            const runs = await client.listRuns(snapshot.activeStoryId ?? undefined, { limit, offset: 0 });

            return { runs, runsHasMore: runs.length === limit };
        });

    const refreshStory = (storyId: string): Promise<void> =>
        refresh(`story:${storyId}`, async () => {
            // DESK-U5 (2026-11-29) — THE FRAME IS READ UNFOCUSED, AND NOTHING WAS LOST WHEN THE INERT QUERY WENT. The
            // route does not read a query: `routes.ts:2213-2221` touches only `c.req.param('id')`, the ONLY routes
            // that read `?phrase=` are the two phrase GETs (`routes.ts:2273`, `:2368`), and the contract declares no
            // parameter on this path (`storyline-server.swagger.yaml:419-422`). Nor is there a phrase slice to focus:
            // the frame answers the single legacy mirror row (`projections.ts:769` → `records.ts:119-121`, the desk's
            // `api.ts:StoryView.summary`), while the groups the Summary pane reads arrive from `refreshPhrase` as its
            // own read. So instance focus applies to the PHRASE reads only (`refreshPhrase`, `refreshPhraseDetail`,
            // `refreshNarrativeDetail`), and this call stays the plain one-argument read it was before instances.
            const view = await client.getStory(storyId);
            const storyViews = { ...snapshot.storyViews, [storyId]: view };
            // The active Story's runs are the crew panel's content (U-7); the view already
            // carries them, so a story refresh keeps `runs` honest without a second request.
            // R10 — that carried slice is LABELLED at the source (`projections.ts:storyView` → `projectRunRow`),
            // so this shortcut cannot leave the crew slot with unlabelled rows while `GET /runs` has labels.
            return storyId === snapshot.activeStoryId
                ? { storyViews, runs: view.runs, runsHasMore: false, loading: false }
                : { storyViews, loading: false };
        });

    /** Drops one key from a cached record without mutating the previous snapshot object. */
    const withoutKey = <T>(cache: Record<string, T>, key: string): Record<string, T> => {
        const next = { ...cache };
        delete next[key];
        return next;
    };

    /**
     * S2 (2026-11-29) — the FOCUS a read of ONE PHRASE KIND carries: `{phraseId}` when the rail's focused row IS a row
     * of that kind, and `undefined` (no query segment at all) when it is not. One helper, because the Summary's group
     * read and the per-kind detail reads must ask about the SAME instance — several call sites spelling the rule
     * separately is how a rail row and its pane drift onto different rows of the same book. The Story frame is NOT a
     * caller: `GET /stories/:id` ignores the query (see `refreshStory`).
     *
     * WHY THE KIND HAS TO BE PART OF THE QUESTION. The desk holds every kind's rows at once (the Summary's five
     * groups beside the chapter entries), while the focus is ONE row. Sending `?phrase=<a Plotlines row>` on the
     * Summary's group read asks one kind's route about another kind's row, and the server REFUSES it rather than
     * quietly re-resolving it — both phrase GETs ask `phraseFocusRefusal` (`routes.ts:2274`, `:2369`):
     *   - a row of ANOTHER KIND is a 409 that names the row it refused and the rail that would take it
     *     (`projections.ts:2620`, answered by `routes.ts:1490-1493`);
     *   - an id the book does not hold, or one ANOTHER Story holds, is the shared 404 (`projections.ts:2616`,
     *     answered by `routes.ts:1488-1489` → `missing()` at `:1472-1473`).
     * (The same pair is what the published contract documents, `storyline-server.swagger.yaml:646-649`.) With no
     * focus of this kind the read asks for the kind's default row, which is exactly the request the desk made before
     * instances existed — so a book with one Summary is unaffected.
     */
    const phraseReadOptions = (storyId: string, phraseKey: string): { phraseId?: string } | undefined => {
        const phraseId = (snapshot.activePhraseIds[storyId] ?? '').trim();

        if (phraseId.length === 0) return undefined;

        const row = (snapshot.phraseInstances[storyId] ?? []).find((candidate) => candidate.id === phraseId);

        return row !== undefined && row.key === phraseKey ? { phraseId } : undefined;
    };

    /**
     * S2 (2026-11-29) — the PHRASE INSTANCE list, on the same coalesced path as every other read.
     *
     * WHY THE FAILURE KEEPS ITS OWN SLOT (the `refreshPhraseCatalog` rule): the rail falls back to the KIND rows it
     * already renders when the list is absent, so the desk must be able to tell "this book has no instances" (a
     * landed, empty answer) from "the read refused" (an error line over a fallback rail). Committing `[]` from a 503
     * would print the first sentence over the second, which is how a rail comes to look empty on a book that has
     * four Summaries.
     */
    const refreshPhraseInstances = (storyId: string): Promise<void> =>
        refresh(`phrase-instances:${storyId}`, async () => {
            try {
                const rows = await client.getStoryPhraseInstances(storyId);

                return {
                    phraseInstances: { ...snapshot.phraseInstances, [storyId]: rows },
                    phraseInstanceErrors: withoutKey(snapshot.phraseInstanceErrors, storyId)
                };
            } catch (error) {
                return {
                    // Absent, not empty: the rail's fallback list is the honest frame, and its error line is the reason.
                    phraseInstances: withoutKey(snapshot.phraseInstances, storyId),
                    phraseInstanceErrors: { ...snapshot.phraseInstanceErrors, [storyId]: failureText(error) },
                    error: failureText(error)
                };
            }
        });

    /**
     * D-5 (2026-11-29) — WHICH INSTANCE the Accept press signs, or `undefined` for a body-less press.
     *
     * `POST /stories/:id/lock` reads `body.phrase_id` (`routes.ts:4212`'s `PhraseLockBody`) and signs THAT row —
     * `engine.acceptPhase(story.id, phase, instance?.id)` — and with several instances of one kind on a book the
     * row the accept signs IS the decision the Author made ("sign off Summary 2"). Absent focus is the pre-S2 press
     * byte-for-byte, which is what every existing pin asserts.
     *
     * THE FOCUS IS FILTERED BY PHASE, NOT JUST READ. When a body names a row, the route takes that row's OWN kind
     * as its claim on a phase (`phraseEntersPhase(instance.key)`), so sending a Plotlines id while the book's work
     * is the Summary would sign phase ② and leave phase ① standing — the accept would land on a different artifact
     * than the one under the Author's cursor. The desk therefore sends the focus only when the catalog says that
     * kind's `enters_phase` IS the phase the control offers, and both halves are wire reads: `enters_phase` from
     * `GET /phrases`, the phase from the Story row (`story-contract.lockCheck` reads the same field, which is why
     * the confirm line and this body cannot name different phases).
     */
    const lockPhaseTarget = (storyId: string): string | undefined => {
        const view = snapshot.storyViews[storyId];
        const focus = (snapshot.activePhraseIds[storyId] ?? '').trim();

        if (view === undefined || focus.length === 0) return undefined;

        const row = (snapshot.phraseInstances[storyId] ?? []).find((candidate) => candidate.id === focus);

        if (row === undefined) return undefined;

        const enters = (snapshot.phraseCatalog ?? []).find((entry) => entry.key === row.key)?.enters_phase;

        return enters !== undefined && enters === view.story.phase ? row.id : undefined;
    };

    /**
     * R6 — the SUMMARY PHRASE read, on the same coalesced path as every other resource, so the group rail
     * moves with the stream and with every mutation rather than with a component's own `useEffect`.
     *
     * WHY THE FAILURE IS CAUGHT HERE RATHER THAN LEFT TO `refresh`: a phrase refusal must not blank the
     * desk — the Story payload, the queue and the crew are still current — but it must not look like an
     * unloaded Summary either. So the refusal is CACHED PER STORY (`phraseErrors`, the server's own
     * sentence, L-13) AND raised into the shell-wide `error`, and the cache entry stays absent, which is
     * what the Summary pane renders as "the Summary Phrase read failed" instead of "nothing is written".
     * The next event or poll retries it, exactly as it retries every other failed read.
     */
    const refreshPhrase = (storyId: string): Promise<void> =>
        refresh(`phrase:${storyId}`, async () => {
            try {
                // S2 (2026-11-29) — the read is FOCUSED on the instance the rail picked. Absent focus adds no
                // query segment, so a book with one Summary (every fixture that predates instances) asks exactly
                // the request it always did. This is the Summary's group read, so it carries the focus of a SUMMARY
                // row only - a focused Plotlines instance is another kind's row and belongs on another route.
                const focus = phraseReadOptions(storyId, 'summary');

                const phrase = await client.getPhrase(storyId, ...(focus === undefined ? [] : [focus]));

                return {
                    phrases: { ...snapshot.phrases, [storyId]: phrase },
                    phraseErrors: withoutKey(snapshot.phraseErrors, storyId)
                };
            } catch (error) {
                return {
                    phrases: withoutKey(snapshot.phrases, storyId),
                    phraseErrors: { ...snapshot.phraseErrors, [storyId]: failureText(error) },
                    error: failureText(error)
                };
            }
        });

    /**
     * T-W4 — the PHRASE ② read, on the same coalesced path as every other resource (`refreshPhrase`'s shape, for
     * the same reasons): the chapter entries must move with the stream and with each mutation, and a refusal must
     * not blank the desk.
     *
     * WHY IT IS LOADED ON DEMAND RATHER THAN WITH THE STORY. `mutate` and `selectStory` refresh this read only when
     * the surface is ALREADY open (`phraseDetails[storyId]` is cached, or a Phrase ② verb just ran), because the
     * desk's default frame is the Summary and a Story whose Plotlines are classic can never show the entries. A
     * poll that fetched the Phrase ② rows for every Story on the desk would be paying for a surface nobody is
     * looking at — and `story.plotlines_mode` already answers the mode question without the rows.
     *
     * The failure is cached per Story in its own slot (`phraseDetailErrors`), never in `phraseErrors`: the two
     * routes fail about different surfaces, and the Plotlines pane may not print the Summary read's sentence.
     *
     * R1 (W2) — THE PHRASE KEY IS AN ARGUMENT, NOT A DEFAULT THE CALLER FORGOT. `POST /stories`' `start_phrase` can
     * name any startable kind, and the create that opens a book on a phrase has to read THAT phrase's surface — a
     * client that quietly re-read `'plotlines'` for a create that started something else is the same hardcoded pair
     * the catalog read exists to remove (P15). The parameter defaults to Phrase ② because that is the kind this slot
     * belongs to: a Narrative read has its OWN cache and its own refresher
     * (`refreshNarrativeDetail`/`refreshDetailForKey`), and going through the wrong one is how prose rows land in the
     * contract surface — the mis-slot `surfaceOfLockView` exists to stop.
     */
    const refreshPhraseDetail = (storyId: string, phraseKey = PHRASE_PLOTLINES_KEY): Promise<void> =>
        refresh(`phrase-detail:${storyId}:${phraseKey}`, async () => {
            try {
                // D-4 (2026-11-29) — the read carries the rail's focus, through the SAME one-rule helper the Summary
                // group read uses (`phraseReadOptions`). Before this the parameter the ROUTE has always taken had no
                // client: with two Plotlines instances on a book the pane listed the kind's DEFAULT entries while the
                // rail was lit on another row, so the rail and the pane named two
                // different artifacts of the same book — the drift this desk calls a drift.
                const focus = phraseReadOptions(storyId, phraseKey);

                const phrase = await client.getPhraseDetail(
                    storyId,
                    phraseKey,
                    ...(focus === undefined ? [] : [focus])
                );

                return {
                    phraseDetails: { ...snapshot.phraseDetails, [storyId]: phrase },
                    phraseDetailErrors: withoutKey(snapshot.phraseDetailErrors, storyId)
                };
            } catch (error) {
                return {
                    phraseDetails: withoutKey(snapshot.phraseDetails, storyId),
                    phraseDetailErrors: { ...snapshot.phraseDetailErrors, [storyId]: failureText(error) },
                    error: failureText(error)
                };
            }
        });

    /**
     * T-W4 — does this Story's Phrase ② read belong in the frame at all?
     *
     * TWO HONEST REASONS, and nothing else: the dial says the entries are the surface (`story.plotlines_mode`), or
     * the surface is already open in this session and has to keep up with the stream. A classic book therefore pays
     * for no Phrase ② reads — its Plotlines pane renders the §4.3 records off the Story payload it already has —
     * and a Story whose dial the Author just turned on starts fetching them with that write (see `setPlotlinesMode`).
     */
    const phraseDetailWanted = (storyId: string): boolean =>
        snapshot.phraseDetails[storyId] !== undefined || snapshot.storyViews[storyId]?.plotlines_mode === 'groups';

    /**
     * T6 (2026-11-28) — the PHRASE ③ read, on the same coalesced path as the other two (`refreshPhraseDetail`'s
     * shape, for the same reasons): the chapter prose must move with the stream and with each mutation, and a refusal
     * must not blank the desk.
     *
     * LOADED ON DEMAND, and its gate is `narrativeDetailWanted` — the phrase ROW, not a Setting. Nothing here asks
     * for a Narrative read a book cannot have, which matters more than it did for Phrase ②: this route exists only
     * on a build whose catalog carries the kind, and a desk pointed at an older server should show its Open card
     * rather than a failed read on every Story.
     */
    const refreshNarrativeDetail = (storyId: string): Promise<void> =>
        refresh(`phrase-detail:${storyId}:${PHRASE_NARRATIVE_KEY}`, async () => {
            try {
                // D-4 (2026-11-29) — the same focus rule as Phrase ②'s read, asked of the NARRATIVE kind.
                const focus = phraseReadOptions(storyId, PHRASE_NARRATIVE_KEY);

                const phrase = await client.getPhraseDetail(
                    storyId,
                    PHRASE_NARRATIVE_KEY,
                    ...(focus === undefined ? [] : [focus])
                );

                return {
                    narrativeDetails: { ...snapshot.narrativeDetails, [storyId]: phrase },
                    narrativeErrors: withoutKey(snapshot.narrativeErrors, storyId)
                };
            } catch (error) {
                return {
                    narrativeDetails: withoutKey(snapshot.narrativeDetails, storyId),
                    narrativeErrors: { ...snapshot.narrativeErrors, [storyId]: failureText(error) },
                    error: failureText(error)
                };
            }
        });

    /**
     * T6 (2026-11-28) — the phrase read for WHATEVER KIND the caller names, in the cache that kind owns.
     *
     * `refreshPhraseDetail`'s `phraseKey` parameter exists precisely so a create that started an arbitrary catalog
     * kind can read THAT kind's surface (R1/P15), and since T6 one of those kinds has a cache of its own. A
     * dispatcher rather than a branch in `createStory`: the same choice comes up wherever a phrase kind arrives as
     * data — the create, the verb that slots a route's answer, and a forced read to find out where a row lives.
     */
    const refreshDetailForKey = (storyId: string, phraseKey: string): Promise<void> =>
        phraseKey === PHRASE_NARRATIVE_KEY ? refreshNarrativeDetail(storyId) : refreshPhraseDetail(storyId, phraseKey);

    /**
     * T6 (2026-11-28) — does this Story's PHRASE ③ read belong in the frame at all? `phraseDetailWanted`'s shape,
     * with the condition that fits a phrase that has no Story dial.
     *
     * TWO HONEST REASONS, and nothing else: the phrase ROW exists (`story.phrase_started.narrative`, the projection's
     * read of the row), or the surface is already open in this session and has to keep up with the stream. There is
     * no third reason, and specifically no `narrative_mode` reason: unlike Phrase ②, this phrase has no Setting the
     * Author can turn on (the prose loop is the only thing that kind writes), so a book nobody has opened Narrative
     * on pays for NO phrase-③ reads — its ③ row shows the Open card, which needs the Story row and nothing else.
     *
     * THE FLAG IS ENOUGH TO START FETCHING, and it arrives with the Story payload: `startPhrase` commits the read the
     * start route answers with, so the cache is warm from the first frame the surface exists on. An un-started book
     * whose plotlines were signed off before this feature has no row to read and gets no request — which is the same
     * discipline that keeps a classic book from paying for Phrase ② rows.
     */
    const narrativeDetailWanted = (storyId: string): boolean =>
        snapshot.narrativeDetails[storyId] !== undefined ||
        snapshot.storyViews[storyId]?.phrase_started?.narrative === true;

    /**
     * Every mutation follows the same choreography: send, then re-read what the server may
     * have changed. The re-read is not caution, it is the design — a `lock` also empties the
     * Ideas tray (D-36), a `select` hands the Idea to the next Writer's brief (D-29), a
     * leftover approval returns the Story to `ready` (L-37) — side effects only the server
     * knows, and the Author must see them in the same frame they clicked in.
     */
    const mutate = async <T>(work: () => Promise<T>, touchedStoryId?: string): Promise<T | null> => {
        try {
            const result = await work();
            const refetch: Array<Promise<void>> = [refreshStories(), refreshQueue(), refreshRuns(), refreshAgents()];
            if (touchedStoryId) {
                // R6: the group rail is part of "what the server may have changed". An approval changes a
                // finding's scope, a Writer install moves a group's number, a dispatched pass sets
                // `writer_busy` — all of it rows the phrase read projects, so the Author sees the group
                // rail answer in the same frame they clicked in.
                refetch.push(
                    refreshStory(touchedStoryId),
                    refreshKnowledge(touchedStoryId),
                    refreshPhrase(touchedStoryId)
                );

                // S2 (2026-11-29) — the rail's TREE is part of "what the server may have changed": a start adds a row,
                // an accept moves a tick, and the Author watching the rail needs the new instance in the frame they
                // clicked in. Unconditional (like `refreshPhrase`), because the rail lists it on every Story.
                refetch.push(refreshPhraseInstances(touchedStoryId));

                // T-W4 — Phrase ② is part of "what the server may have changed" WHILE ITS SURFACE IS OPEN. The
                // entries move under the same writes the groups do (a Writer install, a finding's scope, a lock), and
                // an Author standing on a chapter entry has to see it move in the frame they clicked in. The cache
                // check is what keeps the desk from fetching a surface nobody opened: `phraseDetails[storyId]` is
                // present from the moment the rail selects Phrase ② or a Phrase ② verb runs, and absent for every
                // classic book, whose Plotlines pane needs no rows.
                if (phraseDetailWanted(touchedStoryId)) {
                    refetch.push(refreshPhraseDetail(touchedStoryId));
                }

                // T6 — and the same rule one phrase over: the prose entries move under the same writes the contracts
                // do (a Writer install, a finding's scope, a lock, a Reader pass), and an Author standing on a
                // chapter's prose has to see it move in the frame they clicked in. `narrativeDetailWanted` is the
                // gate, so a book nobody has opened Narrative on — and every classic-lane book — pays for nothing.
                if (narrativeDetailWanted(touchedStoryId)) {
                    refetch.push(refreshNarrativeDetail(touchedStoryId));
                }
            }
            if (snapshot.selectedAgent) {
                refetch.push(refreshAgentThreads(snapshot.selectedAgent));
            }
            await Promise.all(refetch);
            // Cleared only after the refetch, so a refusal from the refresh still surfaces.
            commit({ error: null });
            return result;
        } catch (error) {
            commit({ error: failureText(error) });
            return null;
        }
    };

    // Declared outside the object literal because `stopAll` below reuses it: a method that
    // referenced `store.stop` would be a self-reference inside the initializer, which TS
    // cannot infer (implicit-any error 7022).
    const stopStory = (storyId: string) => mutate(() => client.stop(storyId), storyId);

    /**
     * AUTO-RESUME (2026-12-02) — ONE SHELF'S scoped resume, declared here for the same reason `stopStory` is:
     * `requestKnowledge` below has to run THE SAME VERB the rail's Resume button runs, and a
     * `store.resumeKnowledge` self-reference inside the object initializer is the TS7022 cycle the comment
     * above describes.
     *
     * `mutate`'s choreography is the point, not a bare `client.resumeKnowledge`: its re-reads move the rail's
     * Resume back to Stop and let the next sweep pick up the request in the frame the press happened in. A
     * refusal lands on the shell's one error line and answers `null`, exactly like the rail's own press.
     */
    const resumeKnowledgeOf = (storyId: string, kind: WorkspaceKnowledgeCategory) =>
        mutate(() => client.resumeKnowledge(storyId, kind), storyId);

    /**
     * R1 — the refreshed phrase read out of a lock/unlock response, TOLERANT BY CONSTRUCTION.
     *
     * The revise and choose routes both answer `{…, view}` and the store commits that object (R2/D-68). The lock
     * routes are being landed by another wave, so the client accepts either of the two bodies that wave can
     * honestly send — the `{…, view}` envelope, or the phrase read itself — and falls back to `undefined` for
     * anything else. `undefined` is not "nothing changed": it means the response carried no rows, so `mutate`'s
     * own `refreshPhrase(touchedStoryId)` is what puts the new lock state on screen. A cache entry invented from
     * a body that never carried group rows WOULD be a lie, so nothing is written in that case.
     */
    const lockViewOf = (result: unknown): PhraseView | undefined => {
        const body = result as (PhraseGroupLockResult & Partial<PhraseView>) | undefined;
        const candidate = (body?.view ?? body) as PhraseView | undefined;

        // `groups` is the phrase read's own discriminator (`api.ts:PhraseView`), so this cannot mistake a Story
        // row or an install report for group rows.
        return candidate !== undefined && Array.isArray(candidate.groups) ? candidate : undefined;
    };

    /**
     * T-W4 — WHICH PHRASE a group row belongs to, read off the caches rather than guessed from the verb.
     *
     * The lock and unlock routes address a group ROW by its UUID, and every phrase's rows carry their own UUIDs, so
     * the row itself decides which surface a write lands on — and the route answers with THAT phrase's read
     * (`routes.ts:phraseVerbView`: the Summary's `PhraseView`, Phrase ②'s `PhraseDetailView`). Committing a chapter
     * entry's refreshed read into `phrases[]` would put chapter rows in the Summary's slot, so the store asks its
     * own caches which one holds the id.
     *
     * R5 — THE `'summary'` FALLBACK IS GONE. It used to answer Summary for a row neither cache held, on the
     * theory that `mutate`'s own re-read would sort it out afterwards. That guess is how a chapter entry ended
     * up rendered inside the Summary surface: a Phrase-② read that has not landed yet — or a stale copy written
     * before the entry existed — reports no such row, so the row's phrase was decided by ABSENCE, and the
     * Summary slot was left holding five sections plus a chapter. The answers now are the ones the desk can
     * defend:
     *
     *   1. `'plotlines'` / `'narrative'` / `'summary'` — one of the caches HOLDS the row. Present is present;
     *   2. `'unassigned'` — no cache holds it and the refreshed read names no phrase either, so NOTHING is
     *      committed into either slot: a row the desk has not read is a row it may not file;
     *   3. before (2) is reached, a phrase read this Story wants but has not landed (or has landed without the
     *      row) is fetched ONCE — `refresh` is coalesced, so that is at most one flight per phrase — because
     *      "not loaded" is exactly the state the mis-slot came from.
     *
     * T6 (2026-11-28) adds the THIRD cache and does not change the rule. A chapter's PROSE row and a chapter's
     * CONTRACT row are different UUIDs in different phrases, and the Author's lock click addresses one of them by
     * id alone, so "which surface" is still a question the caches answer rather than a guess from the verb name.
     *
     * A classic book, whose Plotlines pane needs no entry rows, is never asked (the same `phraseDetailWanted`
     * gate every other Phrase-② read uses, and since T6 the same `narrativeDetailWanted` gate for the prose), and
     * the Summary path does not move: a Summary section IS in the Summary cache, so rule (1) answers it before any
     * of this runs.
     */
    type PhraseSurface = 'summary' | 'plotlines' | 'narrative' | 'unassigned';

    const groupSurfaceOf = (storyId: string, groupId: string): PhraseSurface => {
        if (snapshot.phraseDetails[storyId]?.groups.some((row) => row.id === groupId) === true) return 'plotlines';
        // T6 — the prose rows, asked third because a Narrative entry can share a chapter NUMBER with a contract row
        // (both phrases call the same chapter): the UUID is what decides, and the order here only decides which
        // cache answers when the id is in more than one, which no wire state produces.
        if (snapshot.narrativeDetails[storyId]?.groups.some((row) => row.id === groupId) === true) return 'narrative';
        if (snapshot.phrases[storyId]?.groups.some((row) => row.id === groupId) === true) return 'summary';

        return 'unassigned';
    };

    /**
     * R5 — the phrase the ROUTE'S OWN ANSWER names, the most authoritative witness available.
     *
     * `routes.ts:phraseVerbView` picks the refreshed read from the GROUP ROW's phrase, so a chapter entry's lock
     * answers with the Phrase-② read — and that read carries `key:'plotlines'` (`api.ts:PhraseDetailView`), the
     * catalog kind it is scoped to. The Summary's `PhraseView` has no `key` field at all, so the ABSENCE of one is
     * itself the Summary's signature. Either way the store is reading an answer rather than inferring from which
     * cache happens to be warm. A key naming a phrase this desk does not slot stays `'unassigned'`: filing it under
     * the Summary would be the same invention R5 removes.
     *
     * T6 — `'narrative'` joins the list because the desk now HAS a Narrative slot to file it in, and the read the
     * prose verbs answer with carries `key:'narrative'`. Nothing about the rule changed: before T6 this store had
     * no phrase-③ cache, so a Narrative answer would correctly have gone unfiled.
     *
     * WHY THE PARAMETER IS A UNION. The verbs answer with the read of the phrase they wrote, and the two wire shapes
     * are not assignable to each other (`PhraseDetailView` widens `mode` to the per-phrase word set,
     * `api.ts:PhraseDetailView`), so a signature naming only `PhraseView` would reject a Narrative start's own
     * answer at compile time. The rule is unchanged: the `key` field decides, and its ABSENCE is the Summary's
     * signature — which is also what makes the cast in `phraseViewPatch`'s summary branch an answer rather than a guess.
     */
    const surfaceOfLockView = (view: PhraseView | PhraseDetailView): PhraseSurface => {
        const key = (view as Partial<PhraseDetailView>).key;

        if (key === undefined) return 'summary';
        if (key === PHRASE_PLOTLINES_KEY) return 'plotlines';
        if (key === PHRASE_NARRATIVE_KEY) return 'narrative';

        return 'unassigned';
    };

    /**
     * T6 (2026-11-28) — the PATCH that files one refreshed phrase read in the cache its surface names, so the five
     * verbs that receive a phrase read (the two group revises, the two group locks, and a phrase start) all file it
     * the SAME way.
     *
     * WHY A HELPER AND NOT FIVE BRANCHES. Every one of these verbs answers the read of the phrase the row belongs
     * to, and a site that hardcodes its own slot is how a chapter's prose ends up rendered inside the Summary
     * surface — the exact defect R5 removed for chapter contracts, one phrase later. `'unassigned'` produces an
     * EMPTY patch rather than a guess: the rows are not lost, because `mutate` re-reads every surface the Story
     * wants after the verb, so the cache fills from the read instead of from an invented key.
     */
    const phraseViewPatch = (
        storyId: string,
        view: PhraseView | PhraseDetailView,
        surface: PhraseSurface
    ): Partial<DashboardSnapshot> => {
        // `surfaceOfLockView` answered `'summary'` by finding NO `key` on this very view, which is the Summary's
        // signature (`PhraseView` has no such field) — so the cast below reads a wire shape rather than forcing one.
        if (surface === 'summary') return { phrases: { ...snapshot.phrases, [storyId]: view as PhraseView } };
        // The refreshed read a phrase-route answers with IS a `PhraseDetailView` — `surfaceOfLockView` proved it by
        // reading that view's own `key`, which is what makes these two casts an answer rather than a guess.
        if (surface === 'plotlines')
            return { phraseDetails: { ...snapshot.phraseDetails, [storyId]: view as PhraseDetailView } };
        if (surface === 'narrative')
            return { narrativeDetails: { ...snapshot.narrativeDetails, [storyId]: view as PhraseDetailView } };

        return {};
    };

    /**
     * R5 — the slot a lock/unlock response belongs in, in the order the answers arrive: the response's own `key`,
     * then the cache that holds the row, then one forced read per phrase this Story has a surface for, then "nowhere".
     */
    const phraseSurfaceFor = async (
        storyId: string,
        groupId: string,
        view: PhraseView | PhraseDetailView
    ): Promise<PhraseSurface> => {
        const named = surfaceOfLockView(view);

        if (named !== 'unassigned') return named;

        let cached = groupSurfaceOf(storyId, groupId);

        if (cached !== 'unassigned') return cached;
        if (!phraseDetailWanted(storyId) && !narrativeDetailWanted(storyId)) return 'unassigned';

        // T6 — the forced read now asks BOTH surfaces a row can live on, each behind its own gate, and stops at the
        // first one that turns the row up. Order is the surfaces' own: Phrase ②'s contracts exist on more books than
        // Phrase ③'s prose (a book reaches ② before it ever reaches ③), so asking that one first answers the common
        // case in one flight.
        if (phraseDetailWanted(storyId)) {
            await refreshPhraseDetail(storyId);
            cached = groupSurfaceOf(storyId, groupId);
            if (cached !== 'unassigned') return cached;
        }
        if (narrativeDetailWanted(storyId)) {
            await refreshNarrativeDetail(storyId);
            cached = groupSurfaceOf(storyId, groupId);
        }

        return cached;
    };

    /**
     * R1 — one group lock/unlock write, in `chooseReviewedSummary`'s exact choreography (see the two verbs
     * below for what each route is for). `verb` is the cache's own name for the failure line, never a claim
     * about what the route did.
     */
    const groupLockWrite = (
        verb: 'lock' | 'unlock',
        storyId: string,
        groupId: string,
        run: () => Promise<PhraseGroupLockResult>
    ): Promise<PhraseGroupLockResult | null> =>
        mutate(async () => {
            const key = groupLockKey(storyId, groupId);

            try {
                const result = await run();
                const view = lockViewOf(result);
                // R5 — the slot is decided from the ANSWER, and only when there is one. A route that sent no group
                // rows (`lockViewOf` → `undefined`) commits nothing either way, so there is no surface to work out
                // and no Phrase-② read to chase in order to work it out.
                const surface = view === undefined ? 'unassigned' : await phraseSurfaceFor(storyId, groupId, view);

                commit({
                    // T6 — one helper files the read for every surface, including the new one. The branch this
                    // replaced could only answer Summary or Phrase ②, so a Narrative lock would have committed the
                    // prose rows into the SUMMARY slot — five sections plus a chapter, which is R5's defect again.
                    ...(view === undefined || surface === 'unassigned' ? {} : phraseViewPatch(storyId, view, surface)),
                    // Cleared on the way through, so a stale refusal from an earlier click on THIS group cannot
                    // outlive the write that answered it.
                    groupLockErrors: withoutKey(snapshot.groupLockErrors, key)
                });

                return result;
            } catch (cause) {
                // The server's own sentence, verbatim (L-13) — and the verb named, so a pane printing it says
                // which click refused even after the Author has moved to another group.
                const sentence = failureText(cause);

                commit({
                    groupLockErrors: {
                        ...snapshot.groupLockErrors,
                        [key]: `${verb === 'lock' ? 'Locking' : 'Unlocking'} this group was refused: ${sentence}`
                    }
                });
                throw cause;
            }
        }, storyId);

    /**
     * T-W4 — `POST /stories/:id/phrases/:key/start`, the write itself, declared OUTSIDE the object literal because
     * SEED-ONE-PRESS's `submitPhraseSeed` below composes it with a PATCH and a method that referenced `store.startPhrase`
     * would be a self-reference inside the initializer (TS error 7022, the same reason `stopStory` sits above).
     *
     * THE ROUTE ANSWERS THE PHRASE'S OWN READ, so the store commits it straight away: the rail's tick, the copied
     * Seed's head and the entry rows come from the server's receipt rather than from a later poll, and `mutate`
     * then re-reads the Story (whose `phrase_started` flag is what disables the handoff) and the desk (P1 — the
     * durable store is the only memory).
     *
     * THE REFUSAL IS THE SHELL'S LINE, NOT A PHRASE CACHE ENTRY. The three start refusals (already started, no
     * compiled Summary, empty custom text) are about the handoff control, and the Plotlines pane's own error slot
     * (`phraseDetailErrors`) means "the READ failed" — writing a 409 there would render a failed read over rows
     * that arrived fine. So the server's sentence goes up verbatim through `mutate`'s `error` (L-13) and a
     * success clears the slot.
     */
    const startPhraseRow = (storyId: string, phraseKey: string, input?: PhraseStartInput) =>
        mutate(async () => {
            const result = await client.startPhrase(storyId, phraseKey, input);

            // T6 (2026-11-28) — the read the start answers with is filed under the KIND THAT STARTED, read off
            // the read's own `key` rather than off the `phraseKey` argument: the route returns the phrase row it
            // wrote, and the two agreeing is the contract. Filing a Narrative start's prose rows into Phrase ②'s
            // cache would overwrite the chapter contracts and leave the pane that just opened with nothing to
            // render — the mis-slot R5 removed, arriving again the moment the desk grew a third phrase.
            const surface = surfaceOfLockView(result.view);

            commit((current) => ({
                ...phraseViewPatch(storyId, result.view, surface),
                // B4 (2026-12-02) — THE NEW INSTANCE BECOMES THE FRAME'S FOCUS. A start mints a row; the rail and
                // every focused read (`?phrase=`) must name THAT row, or the pane behind a successful start shows
                // the kind's default instance while the Author watches their new phrase appear. The receipt carries
                // the id (`PhraseStartResult.phrase_id`), so the focus is the server's answer rather than a guess.
                ...(result.phrase_id.trim().length === 0
                    ? {}
                    : { activePhraseIds: { ...current.activePhraseIds, [storyId]: result.phrase_id } }),
                // The failure slot that kind owns is cleared by the success, on the standing rule: a read that
                // has just answered is not a read that failed, and a stale sentence would keep the pane saying
                // "the read failed" over rows that are on screen.
                ...(surface === 'narrative'
                    ? { narrativeErrors: withoutKey(current.narrativeErrors, storyId) }
                    : { phraseDetailErrors: withoutKey(current.phraseDetailErrors, storyId) })
            }));

            return result;
        }, storyId);

    /**
     * SEED-ONE-PRESS (2026-11-30) — `PATCH /stories/:id`, the write itself, extracted for the same 7022 reason as
     * `startPhraseRow`: the composed verb below needs to await it, and every `patchStory` member keeps calling it
     * with the same `mutate` choreography and the same re-read it has always run.
     */
    const patchStoryRow = (storyId: string, body: StoryPatch) =>
        mutate(() => client.patchStory(storyId, body), storyId);

    const store = {
        // ---- external-store contract -------------------------------------------------
        subscribe(listener: () => void): () => void {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        getSnapshot(): DashboardSnapshot {
            return snapshot;
        },

        /** The selected Story's full read, or `null` on the home view (U-10). */
        selectedStory(): StoryView | null {
            return snapshot.activeStoryId ? (snapshot.storyViews[snapshot.activeStoryId] ?? null) : null;
        },

        /**
         * The selected Story's SUMMARY PHRASE read (R6), or `null` on the home view. `null` while the read
         * is in flight or has failed is the honest state the Summary panes render — they never fall back to
         * the legacy `view.summary` fields for a group-managed book.
         */
        selectedPhrase(): PhraseView | null {
            return snapshot.activeStoryId ? (snapshot.phrases[snapshot.activeStoryId] ?? null) : null;
        },

        /**
         * The selected Story's PHRASE ② read (T-W4), or `null` on the home view and `null` while that read is in
         * flight or has failed. Its cache is per-Story like every other one here, and the Plotlines pane renders the
         * two nulls apart through `phraseDetailError` — a read still on its way is not "this Story has no entries".
         */
        selectedPhraseDetail(): PhraseDetailView | null {
            return snapshot.activeStoryId ? (snapshot.phraseDetails[snapshot.activeStoryId] ?? null) : null;
        },

        /**
         * The selected Story's PHRASE ③ read (T6, 2026-11-28), or `null` on the home view and `null` while that read
         * is in flight or has failed. The same three-state honesty as its sibling above: an absent slot is not "this
         * Story has no chapters", and the Narrative pane says which of the three frames it is standing in.
         */
        selectedNarrativeDetail(): PhraseDetailView | null {
            return snapshot.activeStoryId ? (snapshot.narrativeDetails[snapshot.activeStoryId] ?? null) : null;
        },

        /** Reads STORIES rows for the queue jump without re-reading the server. */
        storyRow(storyId: string): StoryRow | undefined {
            return snapshot.stories.find((row) => row.id === storyId);
        },

        // ---- lifecycle ---------------------------------------------------------------
        /**
         * First paint + the stream. Called from the shell's effect; safe to mount twice
         * (React StrictMode) because the teardown really does unsubscribe.
         */
        start(): () => void {
            void refreshStories();
            void refreshQueue();
            void refreshTemplates();
            // R1 — the create form's phrase arm reads the catalog, and the desk is standing on that form for an
            // Author with no Story open; a catalog that arrives after the form paints is a selector that fills in
            // under the Author's hand.
            void refreshPhraseCatalog();
            void refreshAgents();
            void refreshAgentModels();
            void refreshLoop();
            void refreshRuns();
            // T2 / WORKSPACE (2026-11-29) — the knowledge surface is NOT read at first paint any more, because at
            // first paint there is no workspace: the desk opens on the create-a-workspace screen, and both knowledge
            // routes now answer for a workspace id. When a workspace IS already open (a re-`start()` after the shell
            // restored one), the two reads ride the first paint exactly as they did — the rail's Knowledge section is
            // on screen beside every workspace, and a rail that lit an empty Characters row while the read was still
            // out would read as "no knowledge yet" (a landed answer the pane reserves for `entries: []`).
            refreshActiveWorkspaceKnowledge();
            // The callback captures `snapshot` lazily, so a `runs` event after a story
            // switch lists the NEW active Story's runs rather than the previous one's.
            const unsubscribe = client.subscribeEvents((kind: StreamKind, storyId?: string) => {
                if (kind === 'queue') {
                    void refreshQueue();
                    return;
                }
                if (kind === 'runs') {
                    void refreshRuns();
                    void refreshAgents();
                    // T2 — the Researcher's thread CLOSING is what writes a knowledge row, so a run event is
                    // the honest moment to re-read the workspace surface — and since the workspace upgrade, the
                    // surface of the workspace the Author is in. A run belongs to a book, and its research answer
                    // lands in that book's workspace, so a thread event from another workspace re-reads THIS one's
                    // rows (cheap, coalesced) rather than the other's.
                    refreshActiveWorkspaceKnowledge();
                    if (snapshot.selectedAgent) void refreshAgentThreads(snapshot.selectedAgent);
                    return;
                }
                if (storyId) {
                    if (storyId === snapshot.activeStoryId) {
                        void refreshStory(storyId);
                        void refreshKnowledge(storyId);
                        // The group rail is the Author's Summary surface: a Writer install, a finding
                        // scope change or a dispatched group pass all land on this Story's phrase rows, so
                        // the stream re-reads them on the same event rather than on a timer.
                        void refreshPhrase(storyId);
                        // S2 (2026-11-29) — and the rail's tree rides the same event: a phrase created by the loop
                        // (or by the Author's Start) is a NEW ROW the rail has to paint without a reload.
                        void refreshPhraseInstances(storyId);
                        // T-W4 — and the same for the chapter entries, while that surface is the Story's
                        // (`phraseDetailWanted`), so an install on a chapter entry moves the pane the Author is on.
                        if (phraseDetailWanted(storyId)) void refreshPhraseDetail(storyId);
                        // T6 — the prose rows ride the same event as the contracts and the groups: a Writer filling a
                        // chapter, a Critic filing against it and a Reader scoring it are all `story` events, and the
                        // pane the Author is on is the one that has to answer.
                        if (narrativeDetailWanted(storyId)) void refreshNarrativeDetail(storyId);
                    }
                    void refreshStories();
                    void refreshQueue();
                    return;
                }
                void refreshStories();
                void refreshQueue();
                // T2 / WORKSPACE — an event with NO story id used to be "the workspace speaking", and the one
                // host-wide surface answered it. Knowledge is a WORKSPACE's surface now, so an unscoped event has no
                // scope of its own: it re-reads the workspace the Author is standing in, and does nothing on the
                // create-a-workspace screen, where no frame is on screen to go stale.
                refreshActiveWorkspaceKnowledge();
            });
            return unsubscribe;
        },

        // ---- navigation --------------------------------------------------------------
        /** Selecting a Story always re-reads it: a cached view would render a stale lock (P1). */
        openStory(storyId: string): Promise<StoryRow | null> {
            // Opening a Story is the explicit way back from an employee's thread surface.
            commit({ activeStoryId: storyId, selectedAgent: null, loading: true });
            return mutate(async () => {
                await Promise.all([
                    refreshStory(storyId),
                    refreshKnowledge(storyId),
                    // R6: the rail's group rows come from the phrase read, so the Story is not "open"
                    // until it has answered. Its failure is cached per Story (see `refreshPhrase`), which
                    // is why this stays one flight rather than a thrown error.
                    refreshPhrase(storyId),
                    // S2 (2026-11-29) — the rail's tree arrives WITH the Story: the row list is what the rail prints,
                    // and a rail that painted the kind fallback while the instance read was still on its way would
                    // show one Summary on a book that has three, then re-number it under the Author's click.
                    refreshPhraseInstances(storyId),
                    refreshRuns(),
                    // WORKSPACE (2026-11-29) — the workspace's Knowledge arrives WITH the workspace. It used to be a
                    // host-wide surface read once at first paint, and now it is this workspace's rows: read here or
                    // the Knowledge section renders another workspace's frame (an absent key) or nothing at all.
                    refreshWorkspaceKnowledge(storyId),
                    refreshKnowledgeRequests(storyId),
                    refreshStories()
                ]);
                // T-W4 — the Phrase ② rows arrive with the Story only when the dial says they are the surface
                // (`phraseDetailWanted`), so opening a classic Story stays one fewer flight and a grouped Story
                // never renders a Phrase ② pane that says "the read has not landed" when it never started.
                if (phraseDetailWanted(storyId)) {
                    await refreshPhraseDetail(storyId);
                }
                // T6 — and Phrase ③ arrives with the Story only when the PHRASE ROW says it exists
                // (`narrativeDetailWanted`). An unstarted or classic book gets no third flight, and its ③ pane is the
                // Open card rather than a prose list — which is why the pane must never read an absent slot as
                // "no chapters": the Open card is the answer that frame is for.
                if (narrativeDetailWanted(storyId)) {
                    await refreshNarrativeDetail(storyId);
                }
                return snapshot.stories.find((row) => row.id === storyId) ?? null;
            });
        },
        /** Back to the Author's queue — the home screen (U-10). */
        closeStory(): void {
            commit({ activeStoryId: null, selectedAgent: null, queueStoryFilter: null });
            void refreshRuns();
        },
        /**
         * S2 (2026-11-29) — the rail points the desk at ONE phrase INSTANCE, and the PHRASE reads re-read focused on
         * it (the Story frame comes along unfocused — `GET /stories/:id` ignores the query, see `refreshStory`).
         *
         * WHY A STORE ACTION AND NOT RAIL STATE: `?phrase=` is not a look. The Summary read answers THAT instance's
         * groups, the focused kind's detail read answers its entries, and every write body the focused pane
         * sends addresses that id. Held in a component, three surfaces would each need their own idea of which row is
         * live, and a refetch would silently drop the focus (P1 — the store is the desk's memory).
         *
         * `null` clears it, which is the server's DEFAULT instance — i.e. the frame every book had before instances
         * existed, with no query segment at all. A focus naming a row the read does not carry is cleared the same way
         * rather than sent: `?phrase=` for a deleted instance is a 404 on every phrase read of the book
         * (`projections.ts:2616`), which is worse than reading the default.
         */
        setActivePhrase(storyId: string, phraseId: string | null): Promise<void> {
            const trimmed = (phraseId ?? '').trim();
            const rows = snapshot.phraseInstances[storyId] ?? [];
            // An id the rail's own read never answered is not a focus. This is also the case where an instance was
            // deleted under the Author: the next refetch drops the row, and the focus goes with it.
            const valid = trimmed.length > 0 && rows.some((row) => row.id === trimmed);

            commit((current) => ({
                activePhraseIds: valid
                    ? { ...current.activePhraseIds, [storyId]: trimmed }
                    : withoutKey(current.activePhraseIds, storyId)
            }));

            const focused = valid ? rows.find((row) => row.id === trimmed) : undefined;
            const flight: Array<Promise<void>> = [refreshStory(storyId), refreshPhrase(storyId)];

            // The focused instance's OWN surface comes along too: selecting a Plotlines row that is not the default
            // one has to move the entries the Plotlines pane lists, or the rail and the pane name different rows.
            if (focused?.key === PHRASE_PLOTLINES_KEY) flight.push(refreshPhraseDetail(storyId, PHRASE_PLOTLINES_KEY));
            if (focused?.key === PHRASE_NARRATIVE_KEY) flight.push(refreshNarrativeDetail(storyId));

            return Promise.all(flight).then(() => undefined);
        },
        /**
         * U-8 — the tile's one verb: the content area becomes that employee's thread surface. A
         * null closes the surface and returns the centre to whatever was underneath it.
         */
        selectAgent(kind: string | null): Promise<void> {
            commit({ selectedAgent: kind });

            return kind === null ? Promise.resolve() : refreshAgentThreads(kind);
        },
        setQueueFilter(storyId: string | null): void {
            commit({ queueStoryFilter: storyId });
        },

        /** U-1 — fetch the next Stories chunk and append it. */
        async loadMoreStories(): Promise<void> {
            if (!snapshot.storiesHasMore) return;

            try {
                const items = await client.listStories({ limit: PAGE_SIZE, offset: snapshot.stories.length });

                commit({
                    stories: [...snapshot.stories, ...items],
                    storiesHasMore: items.length === PAGE_SIZE
                });
            } catch (error) {
                commit({ error: failureText(error) });
            }
        },
        /** U-10 — fetch the next queue chunk and append it. */
        async loadMoreQueue(): Promise<void> {
            if (!snapshot.queueHasMore) return;

            try {
                const items = await client.getQueue({ limit: PAGE_SIZE, offset: snapshot.queue.length });

                commit({ queue: [...snapshot.queue, ...items], queueHasMore: items.length === PAGE_SIZE });
            } catch (error) {
                commit({ error: failureText(error) });
            }
        },
        /** U-7 — fetch the next crew chunk for the current Story scope. */
        async loadMoreRuns(): Promise<void> {
            if (!snapshot.runsHasMore) return;

            try {
                const items = await client.listRuns(snapshot.activeStoryId ?? undefined, {
                    limit: PAGE_SIZE,
                    offset: snapshot.runs.length
                });

                commit({ runs: [...snapshot.runs, ...items], runsHasMore: items.length === PAGE_SIZE });
            } catch (error) {
                commit({ error: failureText(error) });
            }
        },
        /** U-8 — fetch the next thread chunk for one employee and append it. */
        async loadMoreAgentThreads(kind: string): Promise<void> {
            if (!(snapshot.agentThreadsHasMore[kind] ?? false)) return;

            try {
                const loaded = snapshot.agentThreads[kind] ?? [];
                const list = await client.listAgentThreads(kind, { limit: PAGE_SIZE, offset: loaded.length });

                commit({
                    agentThreads: { ...snapshot.agentThreads, [kind]: [...loaded, ...list.threads] },
                    agentThreadsHasMore: {
                        ...snapshot.agentThreadsHasMore,
                        [kind]: list.threads.length === PAGE_SIZE
                    }
                });
            } catch (error) {
                commit({ error: failureText(error) });
            }
        },

        // ---- reads -------------------------------------------------------------------
        reload(): Promise<void> {
            return Promise.all([
                refreshStories(),
                refreshQueue(),
                refreshTemplates(),
                refreshAgents(),
                refreshAgentModels(),
                refreshLoop(),
                refreshRuns(),
                // R1 — "reload the desk" re-reads the catalog too: a phrase kind the server turned on mid-session
                // should reach the create form on the same press that reloads everything else.
                refreshPhraseCatalog(),
                // T2 (2026-11-28) / WORKSPACE (2026-11-29) — and it re-reads the workspace's Knowledge for the same
                // reason: the Entries and the requests are data an Author believes research just answered, and a
                // manual "reload the desk" that left them stale would be the one refresh they have. They are scoped to
                // the workspace now, so they re-read only when one is open — with no workspace on screen there is no
                // scope to name, and the create form has no Knowledge section beside it.
                ...(snapshot.activeStoryId
                    ? [refreshWorkspaceKnowledge(snapshot.activeStoryId), refreshKnowledgeRequests(snapshot.activeStoryId)]
                    : []),
                // R6: the group rail reloads with everything else, so "reload the desk" is one verb
                // rather than a rail that quietly keeps last poll's group rows.
                ...(snapshot.activeStoryId ? [refreshPhrase(snapshot.activeStoryId)] : []),
                ...(snapshot.selectedAgent ? [refreshAgentThreads(snapshot.selectedAgent)] : [])
            ]).then(() => undefined);
        },

        // ---- story control (U-3 / P8) ------------------------------------------------
        /**
         * R1 / R2 / R4 (W2) — the create, with the three things the Author just decided: the Seed, WHICH PHRASE the
         * book opens on (`start_phrase`, a catalog key), and the chapter count they declared or left to the Editor
         * (`chapter_count`).
         *
         * THE PHRASE START IS NOT A SECOND PRESS, AND THE DESK MUST NOT WAIT FOR ONE. The engine starts that
         * phrase's controller in the SAME commit as the Story rows and moves the pointer to the phase its catalog
         * row names (`routes.ts`), so `GET /stories/:id` already answers `phrase_started[key] === true` when this
         * verb's re-read lands. Two consequences, both handled here:
         *
         *   1. the phrase's OWN read is fetched (`refreshPhraseDetail`) even though `phraseDetailWanted` is still
         *      false — the cache is empty on a book that is one frame old, and the Plotlines pane would otherwise
         *      print "no entries" at a phrase the create just started (and `PhraseSeedPane` would have no Seed to
         *      show, which is R3's whole point); and
         *   2. the shell is handed the landing hint (`phraseLanding`), because the rail's default is the Summary and
         *      a book created onto Phrase ② is open ON its work. The hint is consumed by the frame that PROVES the
         *      start (`story-nav.phraseLandingSelection`), so a create whose read has not landed still opens on the
         *      Summary rather than on a guess.
         *
         * A create with NO `start_phrase` changes none of that: no hint, and the Phrase ② read stays unrequested for
         * a book that has not started the phrase (the store fetches no surface a Story does not have).
         */
        createStory(input: CreateStoryInput): Promise<StoryRow | null> {
            return mutate(async () => {
                const row = await client.createStory(input);
                // The new Story is immediately THE STORY: the Author just wrote a Seed and the
                // next thing they do is work phase ① (U-12: usable with zero harnesses).
                commit({ activeStoryId: row.id, selectedAgent: null });
                await Promise.all([
                    refreshStory(row.id),
                    refreshKnowledge(row.id),
                    // R6: a new Story is group-managed from its first commit, so the rail has five groups
                    // to show the moment the Author lands on the Summary.
                    refreshPhrase(row.id),
                    refreshStories(),
                    // C2 / WORKSPACE (2026-11-29) — the new workspace's KNOWLEDGE arrives with the workspace, exactly
                    // as `openStory` reads it. It used to be a host-wide surface fetched once at first paint, so the
                    // frame a create installs had `workspaceKnowledge[row.id] === undefined`, and the Knowledge
                    // section rendered its unread state (Characters / Locations / Items all "not loaded") until the
                    // Author reloaded or clicked away and back. Scoped to the id the create just made active — a
                    // fresh key, so no other workspace's rows can flash through it on the way in.
                    refreshWorkspaceKnowledge(row.id),
                    refreshKnowledgeRequests(row.id),
                    // R1 — the phrase the create itself started. Addressed by the key the Author picked, never by a
                    // default, and only when they picked one. T6 — `refreshDetailForKey` is what files that read in
                    // the cache the picked KIND owns, so a create that started Narrative lands its prose rows in the
                    // prose cache rather than in Phrase ②'s slot.
                    ...(input.start_phrase === undefined
                        ? []
                        : [refreshDetailForKey(row.id, input.start_phrase), refreshPhrase(row.id)])
                ]);
                // R1 — the landing hint rides the SUCCESS, after the re-reads, so the shell's next frame can check
                // it against a payload that has had its chance to answer.
                if (input.start_phrase !== undefined) {
                    commit({ phraseLanding: { story_id: row.id, phrase_key: input.start_phrase } });
                }
                return row;
            });
        },
        /**
         * R1 — the shell consumes the pending create landing. One read, and it CLEARS: a hint that outlived the
         * frame it was written for would move the rail on a later, unrelated open of the same Story.
         */
        takePhraseLanding(): { story_id: string; phrase_key: string } | null {
            const pending = snapshot.phraseLanding;

            if (pending === null) return null;

            commit({ phraseLanding: null });

            return pending;
        },
        /** §10 / P1 — the hard delete: close the Story's view and drop its cached projections. */
        deleteStory(storyId: string): Promise<{ deleted: string } | null> {
            return mutate(async () => {
                const result = await client.deleteStory(storyId);
                const storyViews = { ...snapshot.storyViews };
                const knowledge = { ...snapshot.knowledge };

                delete storyViews[storyId];
                delete knowledge[storyId];

                commit({
                    ...(snapshot.activeStoryId === storyId ? { activeStoryId: null } : {}),
                    storyViews,
                    knowledge,
                    // R6: the deleted book's group rows are gone with it, including a cached refusal —
                    // a Story id can be re-opened, and a stale error would outlive the delete.
                    phrases: withoutKey(snapshot.phrases, storyId),
                    phraseErrors: withoutKey(snapshot.phraseErrors, storyId),
                    // T-W4 — the Phrase ② read and its failure go with the Story: a deleted Story has no phrase to
                    // read, and a cached refusal would outlive the thing it refused.
                    phraseDetails: withoutKey(snapshot.phraseDetails, storyId),
                    phraseDetailErrors: withoutKey(snapshot.phraseDetailErrors, storyId),
                    // T6 — the Phrase ③ read and its failure leave with the Story on the same rule: a deleted book has
                    // no prose rows to read, and a cached refusal that outlives the thing it refused would greet the
                    // next book that takes the id.
                    narrativeDetails: withoutKey(snapshot.narrativeDetails, storyId),
                    narrativeErrors: withoutKey(snapshot.narrativeErrors, storyId),
                    // S2 (2026-11-29) — the instance tree, its failure and the rail's focus all go with the book: a
                    // re-used Story id must not open on a focus the deleted book owned, and a rail that listed rows
                    // from a deleted Story would send `?phrase=` for an id the server no longer has.
                    phraseInstances: withoutKey(snapshot.phraseInstances, storyId),
                    phraseInstanceErrors: withoutKey(snapshot.phraseInstanceErrors, storyId),
                    activePhraseIds: withoutKey(snapshot.activePhraseIds, storyId),
                    // D-68: a Story id can be re-opened, and a choose refusal from the deleted book would
                    // otherwise sit on the Summary tab of whatever took its id.
                    reviewedErrors: withoutKey(snapshot.reviewedErrors, storyId),
                    // R1: the same rule per GROUP — the keys are `<storyId>:<groupId>`, so every entry the
                    // deleted book owned goes with it rather than greeting the next Story that takes the id.
                    groupLockErrors: Object.fromEntries(
                        Object.entries(snapshot.groupLockErrors).filter(([key]) => !key.startsWith(`${storyId}:`))
                    ),
                    // T4: and per RECEIPT — an accept's account of a Story that no longer exists has nothing left
                    // to account for, and a re-created book that takes the same id must not inherit the old one.
                    phaseLockReceipts: withoutKey(snapshot.phaseLockReceipts, storyId),
                    // T2 (2026-11-28) / WORKSPACE (2026-11-29) — and the WORKSPACE's knowledge goes with it. The
                    // rule inverted when Knowledge became workspace-scoped: it used to be shared by every Story and
                    // outlive this one by design, and now it IS this workspace's — its Characters/Locations/Items rows
                    // and its research requests are deleted with the workspace (D3). Dropping the cache key is the
                    // desk's half of that promise: the rows are gone on the server, and a frame that kept painting
                    // them beside the create form would be the desk claiming knowledge that no longer exists — and
                    // would re-send `?story_id=` for a workspace the route has already forgotten.
                    workspaceKnowledge: withoutKey(snapshot.workspaceKnowledge, storyId)
                });

                return result;
            });
        },
        stop: stopStory,
        // T4 (2026-11-30) — THE PER-PIECE LIFECYCLE VERBS. Each posts to the one row/category it names and runs the
        // same `mutate` choreography as the workspace Stop: the store does not patch the hold by hand, it re-reads the
        // Story row (which carries `stopped_knowledge`), the phrase instances and the Story's knowledge read, so the
        // rail's Stop/Resume control flips in the frame the Author pressed it in. Scoped Resume leaves every other
        // hold exactly where it was.
        stopPhrase: (storyId: string, phraseId: string) =>
            mutate(() => client.stopPhrase(storyId, phraseId), storyId),
        resumePhrase: (storyId: string, phraseId: string) =>
            mutate(() => client.resumePhrase(storyId, phraseId), storyId),
        /**
         * B4 (2026-12-02) — SIGN ONE PHRASE INSTANCE OFF (`POST …/phrases/:phraseId/signoff`).
         *
         * THE ROW IS THE WHOLE ADDRESS. Two Summary instances are two sign-offs, and signing one moves no pointer,
         * locks no sibling and writes no `Story.phase` (the route says so; the store must not invent a phase change
         * here). The refreshed row is committed straight away — the rail's badge reads it in the frame the Author
         * pressed Sign off in — and `mutate`'s fan-out re-reads the Story and the instance list so every other
         * surface agrees. `null` is the refusal, on the standing `mutate` contract.
         */
        signOffPhrase: (storyId: string, phraseId: string) =>
            mutate(async () => {
                const row = await client.signOffPhrase(storyId, phraseId);

                commit((current) => {
                    const rows = current.phraseInstances[storyId];

                    // No cache row means no rail to update; `mutate`'s re-read is what files the answer. Inventing a
                    // one-row list here would claim a rail the read never answered (the rename verb's same rule).
                    if (rows === undefined || !rows.some((existing) => existing.id === row.id)) return {};

                    return {
                        phraseInstances: {
                            ...current.phraseInstances,
                            [storyId]: rows.map((existing) => (existing.id === row.id ? row : existing))
                        }
                    };
                });

                return row;
            }, storyId),
        /**
         * B4 (2026-12-02) — HARD-DELETE ONE PHRASE INSTANCE (`DELETE …/phrases/:phraseId`).
         *
         * NOT `deletePhrase(key)`: that is the workspace CATALOG's remove of a phrase KIND (`DELETE /phrases/:key`).
         * This deletes one row of this Story and nothing else — no sibling, no kind, no workspace. The store drops
         * the row and the focus that named it from the cache BEFORE `mutate`'s re-read, so a deleted focus can never
         * be sent as `?phrase=` for a row the server no longer has (a 404 on every phrase read); the re-read then
         * confirms the list the server now holds.
         */
        deletePhraseInstance: (storyId: string, phraseId: string) =>
            mutate(async () => {
                const result = await client.deletePhraseInstance(storyId, phraseId);

                commit((current) => {
                    const rows = current.phraseInstances[storyId];
                    const focused = (current.activePhraseIds[storyId] ?? '').trim();

                    return {
                        ...(rows === undefined
                            ? {}
                            : {
                                  phraseInstances: {
                                      ...current.phraseInstances,
                                      [storyId]: rows.filter((existing) => existing.id !== phraseId)
                                  }
                              }),
                        ...(focused === phraseId ? { activePhraseIds: withoutKey(current.activePhraseIds, storyId) } : {})
                    };
                });

                return result;
            }, storyId),
        /**
         * B4 (2026-12-02) — THE CLEAN COMPILED VERSIONS a source phrase hands on (`GET …/phrases/:phraseId/versions`).
         *
         * A READ, NOT A WRITE, and it commits NOTHING — the same division `loadPhraseSeedText` follows: the pane
         * holds its own loading/error state for the list beside its select, and filing another instance's versions
         * into a Story cache would move a surface the Author is not standing on (the D-71 mis-slot class). The
         * promise's value IS the answer; a rejection is the quiet line the pane prints.
         */
        loadPhraseVersions: (storyId: string, phraseId: string) => client.getPhraseVersions(storyId, phraseId),
        stopKnowledge: (storyId: string, kind: WorkspaceKnowledgeCategory) =>
            mutate(() => client.stopKnowledge(storyId, kind), storyId),
        // AUTO-RESUME (2026-12-02) — the rail's Resume press routes through the SAME helper `requestKnowledge`
        // uses to hand a held shelf back after filing a request, so the two paths cannot drift apart.
        resumeKnowledge: (storyId: string, kind: WorkspaceKnowledgeCategory) => resumeKnowledgeOf(storyId, kind),
        clearPending: (storyId: string) => mutate(() => client.clearPending(storyId), storyId),
        // Phase ①'s "not final yet": queue another three-draft round without touching history. This is
        // the WHOLE-Summary verb, so it belongs to a `summary_mode:'sampling'` book only — the route 409s
        // it on a grouped Story, naming the group revise below (R5).
        requestSummaryRevision: (storyId: string, note?: string) =>
            mutate(() => client.requestSummaryRevision(storyId, note), storyId),
        /**
         * R2 — the Author rewrites ONE GROUP by hand (`POST /stories/:id/phrases/groups/:groupId/revise`).
         * The group is addressed by the UUID the rail carries, so a catalog reorder cannot move the write
         * onto a sibling, and a `writer_busy` group 409s — the control that would click it is disabled off
         * the same projected flag, so the refusal is the guard rather than the routine path.
         *
         * The route answers the whole refreshed phrase view, and it is committed straight away: the pane
         * shows the group's new number and its archived count from the server's own install report, and
         * `mutate`'s choreography then re-reads the Story, the rail and the desk (P1: the durable store is
         * the only memory, so nothing here is patched by hand beyond what the response carried).
         */
        revisePhraseGroup: (storyId: string, groupId: string, input: PhraseGroupReviseInput) =>
            mutate(async () => {
                const result = await client.revisePhraseGroup(storyId, groupId, input);

                // T6 (2026-11-28) — THE SLOT IS THE ANSWER'S OWN KEY, not the verb's name. This route is the group
                // revise, and since T6 the Author's chapter-prose edit goes through it as much as a Summary group's
                // does: `routes.ts:phraseVerbView` picks the refreshed read from the ROW's phrase, so a prose entry
                // answers with the Narrative read and a Summary section answers with the keyless `PhraseView`. The
                // Summary path is byte-identical — a keyless answer is the Summary's signature and still lands in
                // `phrases` — and filing the Narrative rows there instead would put a chapter inside the Summary's
                // five sections, which is R5's defect one phrase later.
                commit(phraseViewPatch(storyId, result.view, surfaceOfLockView(result.view)));

                return result;
            }, storyId),
        /**
         * R1 — the Author locks one group in, and opens it again (`POST …/groups/:id/lock` and `…/unlock`).
         *
         * SAME CHOREOGRAPHY AS THE REVISE AND THE CHOOSE, for the same reasons: the route answers the refreshed
         * phrase read (R2/D-68's convention), the store commits it straight away so the badge and the rail move
         * in the frame the Author clicked in, and `mutate` then re-reads the Story, the rail and the desk
         * (P1 — nothing is patched by hand beyond what the response carried).
         *
         * THE REFUSAL IS CACHED PER GROUP, not only in the shell-wide `error`: the two refusals this route can
         * raise are row-shaped sentences ("the Writer is replacing this text", "there is nothing written to lock
         * in yet"), and the Author needs them beside the button that raised them, through the refresh the refusal
         * triggers. It is rethrown so `mutate` still commits its own `error` and answers `null`, like every other
         * verb — and because the answer is `null`, the pane never reads a refused lock as success: the badge it
         * prints comes from the phrase read the server sent, which still says the group is unlocked.
         */
        lockPhraseGroup: (storyId: string, groupId: string) =>
            groupLockWrite('lock', storyId, groupId, () => client.lockPhraseGroup(storyId, groupId)),
        unlockPhraseGroup: (storyId: string, groupId: string) =>
            groupLockWrite('unlock', storyId, groupId, () => client.unlockPhraseGroup(storyId, groupId)),
        /**
         * R2 — the Story's Editor-locking Setting, one `PATCH /stories/:id` key (the `setAutoApprove` shape).
         *
         * It is written as an explicit boolean rather than by omitting the key, so turning the Setting OFF is a
         * body the server can tell apart from a body that never mentioned it (absent means off, and every other
         * dial on this pane is written the same additive way).
         */
        setEditorGroupLocking: (storyId: string, enabled: boolean) =>
            mutate(() => client.patchStory(storyId, { editor_group_locking: enabled }), storyId),
        /**
         * T-W4 — the Story's Phrase ② dial, one `PATCH /stories/:id` key (`setEditorGroupLocking`'s shape, and the
         * reason for the explicit value is the same: absent means the default, so turning a dial OFF has to be a body
         * the server can tell apart from a body that never mentioned it).
         *
         * THE READ FOLLOWS THE DIAL, not the other way round. Turning the dial ON is the moment the chapter entries
         * become this Story's surface, and `mutate`'s refetch ran against the payload BEFORE the write — so this verb
         * loads the Phrase ② rows itself afterwards. Without that line the Author turns the dial on and the Plotlines
         * pane says the read never started.
         */
        setPlotlinesMode: async (storyId: string, mode: 'groups' | 'classic') => {
            const result = await mutate(() => client.patchStory(storyId, { plotlines_mode: mode }), storyId);

            if (mode === 'groups') {
                await refreshPhraseDetail(storyId);
            }

            return result;
        },
        /**
         * T-W4 — the Author STARTS an on-demand phrase (`POST /stories/:id/phrases/:key/start`, R5 / D-76). The verb is
         * `startPhraseRow` above, unchanged in shape, semantics and refusal channel; the extraction exists so
         * `submitPhraseSeed` below can await it without referencing `store` from inside its own initializer.
         */
        startPhrase: startPhraseRow,
        /**
         * SEED PICKER (2026-12-01) — THE TEXT ONE PHRASE HANDS ON, read for the Seed field to review.
         *
         * WHY IT IS NOT `refreshPhraseDetail`. That read WRITES `phraseDetails[storyId]`, the one cache slot the
         * Plotlines/Narrative surface is rendered from: it is keyed by the FOCUSED row (`?phrase=`, D-4) and a
         * failure in it blanks the pane. The picker addresses rows the Author is NOT standing on, so a read that
         * filed itself into that slot would move the pane under the cursor — the D-71 mis-slot class. This method
         * therefore commits NOTHING: it answers the string and lets the pane keep its own loading/error state.
         *
         * `compiled_text` is the server's authoritative copy text (`projections.ts:compiledPhraseOf` — the SAME
         * bytes `source:'phrase'` copies), so the field the Author reviews and the text the Start would write are
         * one string. The `seed` fallback covers a build that predates the field, and `''` is the honest answer
         * for a row with nothing to hand on — the pane refuses that as "no text" rather than starting on nothing.
         *
         * The phrase is addressed by its ROW (`phraseId`) as well as its kind: two Plotlines instances answer two
         * different texts, and the route's `?phrase=` is what chooses between them.
         */
        async loadPhraseSeedText(storyId: string, phraseKey: string, phraseId: string): Promise<string> {
            const phrase = await client.getPhraseDetail(storyId, phraseKey, { phraseId });

            return phrase.compiled_text ?? phrase.seed ?? '';
        },
        /**
         * SEED-ONE-PRESS (2026-11-30) — the Seed pane's one submit, for EVERY phrase kind: "this is the Seed, begin
         * the phrase". One name, one press, one awaited sequence, so the Author never has to know that two routes are
         * behind it.
         *
         * TWO CASES, decided by `story-contract.isFirstSummarySeedPress` against ONE snapshot read at press time:
         *
         *   1. the FIRST Summary Seed of a name-only workspace — `PATCH /stories/:id {idea}` with the pressed text,
         *      AWAITED, and only then `POST …/phrases/summary/start {source:'custom',text}`. Summary Phase 1 reads
         *      `story.idea`, so the Start alone on a blank premise mints a Summary over nothing and leaves the Editor
         *      idle: the defect the request named. A failed PATCH answers `null` and sends NO Start (`mutate`'s
         *      contract), so the Author's text is still in the box and nothing half-happened;
         *   2. every other press — a Plotlines or Narrative custom Seed, a Seed taken from another phrase, a second
         *      Summary instance, a book whose premise is already written — delegates to `startPhrase` untouched, which
         *      is what keeps the rail's additional-instance semantics and every existing refusal byte-for-byte (R3).
         *
         * WHY THE START FAILURE IS SAFE TO RETRY. If the PATCH landed and the Start refused, the premise is no
         * longer blank, so the guard below is false on the next press and the retry is Start-only: no double PATCH,
         * no reset of text the desk just wrote. The guard's own `!summaryStarted` clause is what stops an extra press
         * after a SUCCESS from minting a second Summary behind the Author's back.
         *
         * NO `mutate` HERE, AND THAT IS DELIBERATE. Each leg is already wrapped, and each one commits its own rows
         * and clears its own error line; wrapping the pair would run the whole refetch fan-out a third time and put a
         * second `error` commit over the sentence the refused leg just raised (L-13 — the server's line, once).
         */
        submitPhraseSeed: async (storyId: string, phraseKey: string, input?: PhraseStartInput) => {
            // The frame as the store holds it NOW (`snapshot` is reassigned by every commit), which is the only
            // snapshot the press can be judged against: a prop captured at render time predates the click. The rail's
            // instance rows live in their own slot, so they travel as the predicate's second argument.
            const frame = snapshot.storyViews[storyId];
            const rows = snapshot.phraseInstances[storyId];

            if (frame === undefined || !isFirstSummarySeedPress(frame, rows, phraseKey, input)) {
                return startPhraseRow(storyId, phraseKey, input);
            }

            // THE PREMISE FIRST, and the await is the requirement: the Start copies whatever the phrase sees when it
            // runs, so a PATCH fired in parallel would race the copy the engine keys everything against.
            const written = await patchStoryRow(storyId, { idea: (input?.text ?? '').trim() });

            if (written === null) return null;

            return startPhraseRow(storyId, phraseKey, input);
        },
        /**
         * WORKSPACE LABEL (2026-11-30) — THE AUTHOR NAMES ONE PHRASE INSTANCE (`PATCH
         * /stories/:id/phrases/:phraseId/label`, body `{ label }`).
         *
         * THE ROW ID IS THE ADDRESS. A label belongs to one row, not to a kind: two `summary` rows in one workspace
         * carry two names, so a verb that took the key would label whichever row the server resolved the kind to —
         * the D-71 class of bug (the rail lit on one row while the write landed on another).
         *
         * BLANK CLEARS. `''` is the Author removing a name, and the row falls back to displaying its phrase `key`.
         * The trim is done here as well as server-side so the frame the rail renders and the row the route stored are
         * the same string, and the rail's own `label` is never a padded one.
         *
         * THE UPDATED ROW IS COMMITTED BEFORE THE RE-READ. `mutate` re-reads the instance list (it is in the
         * touched-Story fan-out, `state.ts:mutate`), but the route answers the row it just wrote, so filing THAT row
         * into `snapshot.phraseInstances` is what makes the rail read the new name in the frame the Author pressed
         * Save in. The re-read then agrees with it. A row the cache never carried (an instance deleted under the
         * press) is left alone rather than inserted out of order — the rail lists rows the read answered.
         */
        renamePhrase: (storyId: string, phraseId: string, label: string) =>
            mutate(async () => {
                const trimmed = label.trim();
                const row = await client.patchPhraseLabel(storyId, phraseId, { label: trimmed });

                commit((current) => {
                    const rows = current.phraseInstances[storyId];

                    // No cache key means no rail to update (the Story's instance read has not landed, or the workspace
                    // was closed) — `mutate`'s re-read files the list, and inventing a one-row cache here would claim a
                    // rail the read never answered.
                    if (rows === undefined) return {};
                    if (!rows.some((existing) => existing.id === row.id)) return {};

                    return {
                        phraseInstances: {
                            ...current.phraseInstances,
                            [storyId]: rows.map((existing) => (existing.id === row.id ? row : existing))
                        }
                    };
                });

                return row;
            }, storyId),
        /**
         * R7 / R6 (W2) — the Author asks for a PROOFREAD of the Seed they are about to start on
         * (`POST /stories/:id/phrases/:key/seed/cleanup`, body `{ seed }`), and the PROPOSAL goes back to the card that asked.
         *
         * NO `mutate`, AND THAT IS THE POINT (P10). Every other verb here is wrapped because it WRITES a row, and
         * the row is what the shell re-reads (P1: the durable store is the only memory). This one writes nothing —
         * no Seed (the Start copies it, D-72), no revision, no journal line — so there is no row to re-read, and a
         * refetch would re-render the handoff card out from under a draft the Author is still typing and a proposal
         * the card is still holding. The proposal is not a record either: it lives in component state and is thrown
         * away the moment the box changes. So the verb commits nothing to the snapshot except, at most, the shell's
         * error line.
         *
         * THE TWO ARMS OF A 200 BOTH COME BACK AS VALUES (AC3). `{ok: false, refusal}` is an ANSWER — the model
         * replied and a guard threw its rewrite away — so it is returned untouched and the card prints
         * `story-contract.seedCleanupRefusalNotice` inline; turning it into the shell's error strip would render a
         * failure over a request that succeeded, and would read like "your brief was rejected".
         *
         * `null` IS THE FAILURE, and only the failure: the route's 400 (no draft named), 404 (no such Story or
         * phrase), and the three 409s (a phrase the Author does not seed, a phrase already started, a server with
         * no transport). Those sentences are the server's and go up verbatim through the shell's `error` (L-13) —
         * the same channel `startPhrase`'s refusals use, because both are about the same control.
         */
        requestSeedCleanup: async (
            storyId: string,
            phraseKey: string,
            seed: string
        ): Promise<SeedCleanupProposal | null> => {
            try {
                const proposal = await client.requestPhraseSeedCleanup(storyId, phraseKey, seed);

                // A SUCCESS CLEARS THE LINE, as `mutate` does: the previous sentence may have been this very
                // control's 409, and an error that outlives the request which raised it is the desk describing a
                // moment that has passed.
                commit({ error: null });

                return proposal;
            } catch (cause) {
                commit({ error: failureText(cause) });

                return null;
            }
        },
        /**
         * R2 (W2) — the SAME proofread on a brief with NO Story yet, addressed by the catalog key the create will
         * send as `start_phrase` (`POST /phrases/:key/seed/cleanup`, body `{ seed }`).
         *
         * WHY THE CREATE FORM NEEDS ITS OWN VERB: the Seed the Author is typing has no row anywhere — the create
         * copies it into the Story and the Start copies it into the phrase (D-72) — so the pre-create arm is the
         * only proofread available before the first press. The story-scoped verb cannot stand in for it: its route
         * addresses a Story that does not exist yet, and 404s before it ever reaches the model.
         *
         * IDENTICAL HONESTY RULES to the verb above, because it is the same pass: NO `mutate` (nothing is written,
         * P10), the two 200 arms both come back as VALUES, and `null` is only the transport/route failure, whose
         * server sentence goes up through the shell's `error` (L-13). THE SWITCH DECIDES WHETHER THIS IS DIALED AT
         * ALL — with the Editor-cleanup switch off, the form never calls it and no model turn is spent.
         */
        requestSeedCleanupDraft: async (phraseKey: string, seed: string): Promise<SeedCleanupProposal | null> => {
            try {
                const proposal = await client.requestSeedCleanupDraft(phraseKey, seed);

                commit({ error: null });

                return proposal;
            } catch (cause) {
                commit({ error: failureText(cause) });

                return null;
            }
        },
        /**
         * T-W4 — the Author rewrites ONE CHAPTER ENTRY (`POST …/phrases/groups/:id/revise`, the entry leg).
         *
         * Same route as the Summary group's revise, and the same choreography, but the response's `view` is the
         * PHRASE ② read (`routes.ts:phraseVerbView` picks it from the group row's phrase), so it is committed into
         * `phraseDetails` rather than the Summary's slot — the one place a wrong cache would put chapter rows under
         * the Summary's five groups.
         */
        revisePhraseEntry: (storyId: string, entryId: string, input: PhraseEntryReviseInput) =>
            mutate(async () => {
                const result = await client.revisePhraseEntry(storyId, entryId, input);

                // T6 — same rule, same reason. The plotpoints verb stays Phrase ②'s (a chapter's PROSE is written
                // through `revisePhraseGroup`), but the SLOT still comes from the answer's key rather than from a
                // hardcoded cache: the route picks the read from the row it wrote, and a store that assumes which
                // one it was is a store that mis-files the moment the route is right and the assumption is not.
                commit(phraseViewPatch(storyId, result.view, surfaceOfLockView(result.view)));

                return result;
            }, storyId),
        /**
         * D-68 — the Author takes the Reviewed Summary (`POST /stories/:id/phrases/reviewed/choose`).
         *
         * It is the whole-Summary sibling of `revisePhraseGroup` and follows the same choreography: the
         * route answers the refreshed phrase view, which is committed straight away, and `mutate` then
         * re-reads the Story, the rail and the desk (P1 — the durable store is the only memory, so a choose
         * that installs five rows is not patched into the cache by hand).
         *
         * THE REFUSAL IS ALSO CACHED PER STORY. `mutate` raises every refusal into the shell-wide `error`,
         * which is right for the top bar and useless beside the control that raised it: the choose's three
         * 409s are group-shaped sentences, and the refresh `mutate` runs afterwards re-renders the pane
         * that has to print one. So the refusal goes into `reviewedErrors[storyId]` — and is rethrown, so
         * `mutate` still commits its own `error` and returns `null` like every other verb (the pane reads
         * the cache, the top bar reads the shell line, and neither has to know the other exists).
         */
        chooseReviewedSummary: (storyId: string, input?: string | PhraseReviewedChooseInput) =>
            mutate(async () => {
                // D-76 (2026-11-29) — the second argument is either the NOTE (the pre-D-76 press every existing pin
                // asserts) or the whole body, so the combination pick can travel without a second verb. The shell's
                // host binding still passes a note string and needs no change.
                const body: PhraseReviewedChooseInput =
                    typeof input === 'string' ? { note: input } : { ...(input ?? {}) };

                // THE ROW THE PRESS INSTALLS ONTO. `phrase.phrase_id` is the instance the READ on the frame was
                // scoped to — the same row the pane is showing — and it is the only row whose combination list this
                // is. Naming no row is the route's pre-instance press, and on a book with two Summaries that installs
                // the combination the Author read off "Summary 2" onto "Summary 1". An explicit `phrase_id` in the
                // body always wins, so a caller that knows better is not overwritten.
                if (body.phrase_id === undefined) {
                    const focused = (snapshot.phrases[storyId]?.phrase_id ?? '').trim();

                    if (focused !== '') body.phrase_id = focused;
                }

                try {
                    const result = await client.choosePhraseReviewed(storyId, body);

                    commit({
                        phrases: { ...snapshot.phrases, [storyId]: result.view },
                        reviewedErrors: withoutKey(snapshot.reviewedErrors, storyId)
                    });

                    return result;
                } catch (cause) {
                    commit({ reviewedErrors: { ...snapshot.reviewedErrors, [storyId]: failureText(cause) } });
                    throw cause;
                }
            }, storyId),
        /**
         * U-3's biggest button. The pinned route table has no global endpoint, so a global
         * Stop is the client issuing P8's cord for every Story that could still be working:
         * `ready` stories and any Story with a live run. `completed` is skipped (nothing is
         * in flight) and an already-`stopped` Story is skipped rather than re-stopped.
         */
        stopAll(): Promise<Array<StoryRow | null>> {
            const targets = snapshot.stories.filter((row) => row.status === 'ready' || row.active_runs > 0);
            return Promise.all(targets.map((row) => stopStory(row.id)));
        },

        // ---- gates (U-16 / §6.3a) ----------------------------------------------------
        /**
         * U-3's biggest button, and since T4 the verb that also FILES its own receipt.
         *
         * THE ROUTE ANSWERS TWO THINGS IN ONE BODY: the Story row the desk has always read, and the additive
         * `lock_receipt` (D-78) that says what the accept actually swept and whether it opened the next phrase.
         * `mutate` commits the rows and re-reads the Story, so the STATE lands on the frame on its own; the ACT
         * exists only in that one response, and a surface that wants to tell the Author what their click did has
         * to be handed it. Hence the commit below, keyed per Story beside the other per-Story caches
         * (`reviewedErrors`, `groupLockErrors`) for the same reason: the sentence belongs under the control that
         * raised it, and it has to outlive the refresh that control causes.
         *
         * THE CLEAR IS AS DELIBERATE AS THE WRITE. A body with no receipt — a server from before the field, or a
         * leg that writes none — replaces the entry with NOTHING rather than keeping the previous one, because a
         * receipt left on the frame after a later lock would account for an accept the Author has already moved
         * past. `null` and an absent key land in the same branch (`lockReceiptOf`'s tolerant read), so the desk
         * never invents a `phrase_started: false` the route never stated.
         *
         * `mutate`'s own contract is unchanged: `null` is a refusal, and a refusal files nothing — the pane keeps
         * the server's sentence in the shell's error line (L-13) and the previous receipt stays where it was,
         * because the accept that produced it is still the last one this Story had.
         */
        lockPhase: async (storyId: string) => {
            // D-5 (2026-11-29) — THE BODY NAMES THE INSTANCE THE RAIL IS STANDING ON. `POST /stories/:id/lock`
            // reads `body.phrase_id` (`routes.ts:4212`, `PhraseLockBody`) and signs THAT row — `acceptPhase(story.id,
            // phase, instance?.id)` — and with several instances of one kind on a book the row the accept signs IS
            // the decision the Author made. A body-less press is still the pre-S2 press and still the right answer
            // when the rail has no focus, so the focus rides only when it resolves.
            //
            // WHY THE FOCUS HAS TO BE FILTERED BY PHASE, NOT JUST READ. The route takes the instance's OWN kind as
            // its claim on a phase (`phraseEntersPhase(instance.key)`), so sending a Plotlines row's id while the
            // book's work is the Summary would sign phase ② and leave phase ① open — the accept would move to a
            // different artifact than the one under the Author's cursor. The pair the desk may send is therefore
            // `(focused row, that row's catalog `enters_phase` === the phase this accept signs)`, both halves read
            // off wire data: the row from the rail's own list, `enters_phase` from the catalog read, and the phase
            // from `lockCheck` — which is the desk's one reading of "which phase is the book's work", the same
            // reading the confirm line under the button already prints.
            const target = lockPhaseTarget(storyId);
            // Two explicit calls, not a spread of an optional tuple: `lockPhase`'s second parameter is optional,
            // and an absent focus must send NO body at all (a `{ phraseId: undefined }` body is what tells the
            // route "no instance" — the same answer, but the client's own body builder is what decides it, and
            // the branch keeps that visible at the call site).
            const result = await mutate(
                () =>
                    target === undefined ? client.lockPhase(storyId) : client.lockPhase(storyId, { phraseId: target }),
                storyId
            );

            if (result === null) return result;

            const receipt = lockReceiptOf(result);

            commit({
                phaseLockReceipts:
                    receipt === undefined
                        ? withoutKey(snapshot.phaseLockReceipts, storyId)
                        : { ...snapshot.phaseLockReceipts, [storyId]: receipt }
            });

            return result;
        },
        backtrack: (storyId: string, phase: BacktrackPhase) => mutate(() => client.backtrack(storyId, phase), storyId),

        // ---- the Author's queue (U-10a/b, D-34, D-35) --------------------------------
        approveFinding: (storyId: string, findingId: string, why: string) =>
            mutate(() => client.approveFinding(storyId, findingId, why), storyId),
        // U-10b — the chapter-scale approval. Same `mutate` shape, because the response is a StoryRow
        // and the panes re-read from it (L-1c: the Author's action never patches local state by hand).
        approveChapterFindings: (storyId: string, chapterId: string, why: string) =>
            mutate(() => client.approveChapterFindings(storyId, chapterId, why), storyId),
        discardFinding: (storyId: string, findingId: string, why: string) =>
            mutate(() => client.discardFinding(storyId, findingId, why), storyId),
        // T12 — the structured question's answer. It runs through `mutate` like every other Author write, so a
        // success re-reads the queue (the settled question leaves it), the Story view and the runs; a refusal or
        // exception files the server's sentence in `error` and returns `null`, which is exactly what the form
        // keeps the Author's choice and prose for. The receipt is returned so the form can clear ONLY on success.
        answerQuestion: (
            storyId: string,
            questionId: string,
            input: AnswerQuestionInput
        ): Promise<AnswerQuestionReceipt | null> =>
            mutate(() => client.answerQuestion(storyId, questionId, input), storyId),
        selectIdea: (storyId: string, ideaId: string, note: string) =>
            mutate(() => client.selectIdea(storyId, ideaId, note), storyId),
        discardIdea: (storyId: string, ideaId: string) => mutate(() => client.discardIdea(storyId, ideaId), storyId),
        deferIdea: (storyId: string, ideaId: string) => mutate(() => client.deferIdea(storyId, ideaId), storyId),

        // ---- prose (U-5 / U-17 / P9a) -------------------------------------------------
        editSection: (storyId: string, chapterId: string, sectionId: string, content: string) =>
            mutate(() => client.editSection(storyId, chapterId, sectionId, content), storyId),
        unapproveChapter: (storyId: string, chapterId: string) =>
            mutate(() => client.unapproveChapter(storyId, chapterId), storyId),
        acceptProposal: (storyId: string, proposalId: string) =>
            mutate(() => client.acceptProposal(storyId, proposalId), storyId),
        rejectProposal: (storyId: string, proposalId: string) =>
            mutate(() => client.rejectProposal(storyId, proposalId), storyId),
        undo: (storyId: string, target: UndoTarget) => mutate(() => client.undo(storyId, target), storyId),
        // U-13 / D-24 — the Author's pick from the comparison pane. Named `...Author` so it cannot be
        // confused with the crew's `selectRevision` tool, which goes through §7 and the Editor's rules;
        // this one is a direct Author write (D-20a), so there is no permission row to fail.
        selectRevisionAuthor: (storyId: string, revisionId: string, note?: string) =>
            mutate(() => client.selectRevisionAuthor(storyId, revisionId, note), storyId),
        // U-13a / D-23 — the Author's merge request. It queues a task; it does not choose a draft.
        mergeRevisions: (storyId: string, request: RevisionMergeRequest) =>
            mutate(() => client.mergeRevisions(storyId, request), storyId),

        // ---- direction, completion, dial (U-9 / U-14 / U-10a / U-6) -------------------
        sendDirective: (storyId: string, text: string, refs: string[] = []) =>
            mutate(() => client.sendDirective(storyId, text, refs), storyId),
        acceptCompletion: (storyId: string) => mutate(() => client.acceptCompletion(storyId), storyId),
        patchStory: patchStoryRow,
        /** D-35 / D-35b — one dial write: the gate AND the drain threshold move together. */
        setAutoApprove: (storyId: string, costs: Cost[]) =>
            mutate(() => client.patchStory(storyId, { auto_approve: costs }), storyId),
        assignTemplates: (storyId: string, templateIds: string[]) =>
            mutate(() => client.assignTemplates(storyId, templateIds), storyId),
        /** The Goal surface is re-read whole: W3 re-derives levels from the new criteria (W3). */
        patchGoal: async (storyId: string, body: GoalPatch): Promise<GoalSurface | null> => {
            const result = await mutate(() => client.patchGoal(storyId, body), storyId);
            return result;
        },
        setChapterBar: (storyId: string, chapterId: string, barOverride: string) =>
            mutate(() => client.setChapterBar(storyId, chapterId, barOverride), storyId),

        // ---- crew + templates (U-7 / U-8) ---------------------------------------------
        /**
         * U-8 — one employee's model on the global roster. `mutate` already refreshes `agents`, so a
         * tile can never keep showing the model it had before the Author's click.
         */
        setAgentModel: (kind: string, model: string | null) => mutate(() => client.setAgentModel(kind, model)),
        /**
         * S-5 — the ceiling the employee rail edits. `mutate`'s choreography re-reads stories, queue
         * and runs, none of which owns this number, so the action re-reads `loop` itself: the value the
         * control shows afterwards is the one the engine is running, never the one that was typed.
         */
        setLoopLimit: (limit: number) =>
            mutate(async () => {
                const settings = await client.setGlobalMaxConcurrent(limit);
                await refreshLoop();
                return settings;
            }),
        /**
         * U-7's cord. S-RUNTIME: a run id is LOCAL to one Story's book, so the click has to name the Story the
         * run belongs to — the row's own `story_id` when the panel has the row (the cross-Story crew lists
         * every book, and two of them can hold `run_0`), and otherwise the Story the Author is looking at.
         * An unscoped kill is a 409 the moment more than one Story holds the id, so the server never has to
         * guess which thread to abort and the panel never kills a sibling Story's run.
         */
        killRun: (runId: string) =>
            mutate(async () => {
                const storyId =
                    snapshot.runs.find((row) => row.id === runId)?.story_id ?? snapshot.activeStoryId ?? undefined;
                const run = await client.killRun(runId, storyId);
                await Promise.all([refreshRuns(), refreshStories(), refreshAgents()]);
                return run;
            }, snapshot.activeStoryId ?? undefined),
        listTemplates: async (): Promise<Template[]> => {
            await refreshTemplates();
            return snapshot.templates;
        },
        createTemplate: async (input: CreateTemplateInput): Promise<Template | null> => {
            const created = await mutate(() => client.createTemplate(input));
            if (created) {
                await refreshTemplates();
            }
            return created;
        },
        patchTemplate: async (templateId: string, body: Partial<Template>): Promise<Template | null> => {
            const patched = await mutate(() => client.patchTemplate(templateId, body));
            if (patched) {
                await refreshTemplates();
            }
            return patched;
        },
        // ---- custom phrases (T4, 2026-11-29) ------------------------------------------
        /**
         * T4 (AC2) — the Author ADDS a phrase: `POST /phrases` with `{key, title, description?}`.
         *
         * WORKSPACE-SCOPED, LIKE A KNOWLEDGE REQUEST. The row belongs to the workspace, not to the open book —
         * every book's rail shows it — so the verb goes through `mutate` WITHOUT a touched Story id (the
         * `requestKnowledge` precedent) and re-runs the ONE read its write moves: `refreshPhraseCatalog`.
         * The rail derives its rows from that slot, so a successful add repaints the rail with no hand-patch.
         *
         * THE REFUSAL STAYS HONEST. A preset key or a blank title is refused before the press reaches the
         * wire (the add form owns that check), and a server-side collision arrives through `mutate`'s error
         * line like every other write — `null` here means nothing was created and the catalog was not moved.
         */
        createPhrase: async (input: PhraseCreateInput): Promise<PhraseCatalogEntry | null> => {
            const created = await mutate(() => client.createPhrase(input));

            if (created) {
                await refreshPhraseCatalog();
            }

            return created;
        },
        /**
         * T4 (AC2c) — the Author REMOVES a custom phrase: `DELETE /phrases/:key`, customs only. Same
         * workspace shape as the add: no Story is touched, and the catalog refresh is the whole repaint.
         */
        removePhrase: async (key: string): Promise<{ deleted: string } | null> => {
            const removed = await mutate(() => client.deletePhrase(key));

            if (removed) {
                await refreshPhraseCatalog();
            }

            return removed;
        },
        // ---- workspace knowledge (T2, 2026-11-28 / WORKSPACE, 2026-11-29) -------------
        /**
         * The Author asks for knowledge: `POST /knowledge/requests` with `{story_id, kind, subject, brief?}`.
         *
         * THE WORKSPACE IS IN THE BODY, and this store is the one place that puts it there: the entry this request
         * eventually lands is THAT workspace's knowledge and is deleted with it, so a request answered into a scope
         * nobody named is research nobody asked for. A press may name a workspace — the row under the cursor, a
         * restored frame — and then it wins; otherwise the scope is the workspace on screen, read from the store
         * rather than guessed a second time (`activeStoryId`). The shell binds this verb to the workspace its rail
         * is standing in (`shell-binding.ts:requestKnowledge`), so in the desk the two answers are the same one.
         *
         * C7 (2026-11-29) — AND WITH NO WORKSPACE IT FILES NOTHING. The version here used to POST the press as it
         * came and let the route decide, on the strength of the server's old fallback ("no id means the lowest OPEN
         * Story takes it"). S4 deleted that fallback: the body's `story_id` is required, and a request that names no
         * workspace is a 400 that writes no row
         * (`packages/underload/storyline/src/server/api/contract.ts:402`). A round trip the desk can see failing
         * before it leaves is not the server's decision, it is the desk's bug, so the press stops here — no flight,
         * no row, and no frame re-read. The Knowledge panes are unreachable with no workspace open (the Workspace
         * upgrade's own gate), so this is the defensive arm for a host that wires the verb anyway.
         *
         * THE RE-READS ARE SCOPED TO THE WORKSPACE THE WRITE MOVED, not to whatever is active at the tick the answer
         * lands — and they are re-run by hand because this is not a per-Story mutation (`setLoopLimit` is the
         * precedent for a verb that refreshes the slot its own write moves). The entries are re-read too, because a
         * Researcher that already holds the answer commits the row inside the same request.
         *
         * THE ANSWER IS THE REQUEST, NOT AN ENTRY. It comes back with a status, and the pane shows that
         * status in the requests list until a research pass lands a row — the desk never invents the entry.
         *
         * R3 (2026-12-01) — A MISSING KIND IS RESOLVED HERE, ONCE. The cross-kind Research Requests destination
         * asks a general question with no shelf open, and the wire still needs a kind. This verb is the single
         * place that resolves one: an explicit `input.kind` is forwarded VERBATIM (the Author's shelf always
         * wins), while an omitted kind is inferred by `knowledgeKindFromQuestion` from the question the press
         * actually carries — subject plus the optional brief, because the brief is part of the ask. The inference
         * is deliberately not a fallback: when the question names no shelf, or names two, the store commits a
         * clear error asking the Author to choose one, files nothing, re-reads nothing, and returns `null` so the
         * composer restores its text. Such a press must never reach the Editor either; the generic focus routes
         * through this same verb.
         */
        requestKnowledge: async (input: KnowledgeRequestPress): Promise<WorkspaceKnowledgeRequest | null> => {
            const scope = (input.story_id ?? snapshot.activeStoryId ?? '').trim();

            if (scope === '') return null;

            // EXPLICIT WINS. No classification, no re-spelling: the shelf the caller chose is the shelf the route
            // receives. Inference reads the whole question, not just the subject, so a brief's context counts.
            const question = `${input.subject ?? ''} ${input.brief ?? ''}`.trim();
            const kind = input.kind ?? knowledgeKindFromQuestion(question);

            if (kind === undefined) {
                const error =
                    'a knowledge request has to name a shelf — choose Characters, Locations, Items, or Skills';

                commit({ error });

                return null;
            }

            const created = await mutate(() =>
                client.createKnowledgeRequest({ ...input, story_id: scope, kind })
            );

            if (created) {
                // AUTO-RESUME (R1, 2026-12-02) — A REQUEST IS THE AUTHOR ASKING FOR THAT SHELF, so filing one
                // against a HELD shelf hands the shelf back in the same press instead of making the Author find
                // the rail's Resume. The hold is read from the ROW's EFFECTIVE list (`StoryRow.stopped_knowledge`,
                // the server projection's read — `server/api/projections.ts` via `holds.ts`), never derived here:
                // while the Story is globally stopped/author_stop every kind is in that list, so this one check
                // also covers the D-37 whole-Story pause (all four shelves) without the desk re-reading
                // `status`/`author_stop` itself. R2 — nothing resumes unless the route ANSWERED (`created`) and the
                // row still says THIS canonical kind is held.
                //
                // THE REQUEST IS FILED BEFORE THE RESUME RUNS, and the resume runs BEFORE the two knowledge
                // re-reads below: the request row exists either way, and the re-reads see the released shelf the
                // server just wrote. R3 — `resumeKnowledgeOf` is the server's SCOPED verb (the rail's Resume); it
                // is not an aggregate resume and the engine's "a stopped Story never auto-resumes" rule is
                // untouched, because nothing but this Author press reaches it.
                //
                // R4 — a resume refusal is swallowed by `mutate` into the shell's `error` line and answers `null`.
                // `created` is already the route's answer, so the request is still returned below and is NEVER
                // re-sent: a failed resume costs the Author the shelf release, not the request they typed.
                const held = (snapshot.stories.find((row) => row.id === scope)?.stopped_knowledge ?? []).includes(
                    created.kind
                );

                if (held) {
                    await resumeKnowledgeOf(scope, created.kind);
                }

                await Promise.all([refreshKnowledgeRequests(scope), refreshWorkspaceKnowledge(scope)]);
            }

            return created;
        },
        /**
         * One WORKSPACE's surface on demand — the rail's re-read for a pane that opens after first paint (and the
         * desk's only way to answer "did research land since I last looked"). Coalesced by `refresh`, so a pane that
         * mounts twice costs one request.
         *
         * WORKSPACE (2026-11-29) — it takes the workspace, and defaults to the one on screen. Both routes ask for a
         * `story_id` now, so a call with no workspace open resolves without a request rather than sending a scope-less
         * read: the desk has no honest answer for "what does this workspace know" when no workspace is open.
         */
        readWorkspaceKnowledge(storyId?: string): Promise<void> {
            const scope = storyId ?? snapshot.activeStoryId ?? '';

            if (scope === '') return Promise.resolve();

            return Promise.all([refreshWorkspaceKnowledge(scope), refreshKnowledgeRequests(scope)]).then(
                () => undefined
            );
        },
        /**
         * T11 — DELETE ONE KNOWLEDGE ENTRY, never more and never optimistically.
         *
         * The address is the exact `(kind, id)` pair the pane holds; the optional `rev` is the row the
         * Author was looking at. On success the store re-reads BOTH workspace reads — the entries
         * because one row left the shelf, the requests because a fulfilled request's `entry_id` can
         * now point at nothing — and commits no hand-made removal: the server's refreshed frame is the
         * only authority. A refusal returns its SERVER SENTENCE to the caller AND rides the shell's
         * error line, so the pane can print it beside the button without losing the selection.
         *
         * WHY NOT `mutate`: that helper answers `null` on refusal and keeps the sentence only in the
         * shell line. The pane needs the sentence as data to render it in place, so this verb's
         * outcome is a small discriminated result. It deliberately does NOT refresh the Story: no
         * Story field, phrase row or other entity is touched by an entry delete.
         */
        deleteKnowledge: async (
            storyId: string,
            kind: WorkspaceKnowledgeCategory,
            entryId: string,
            rev?: number
        ): Promise<{ ok: true; deleted: string } | { ok: false; error: string }> => {
            const scope = storyId.trim();
            const entry = entryId.trim();

            if (scope === '' || entry === '') {
                const error = 'a knowledge delete needs a workspace and an entry id';

                commit({ error });

                return { ok: false, error };
            }

            try {
                const answer = await client.deleteKnowledge(scope, kind, entry, rev);

                // T15 — THE STALE-READ BARRIER. A coalesced read that began before this response would be handed
                // back by the calls below and its pre-delete patch could re-add the deleted row after the delete
                // succeeded. Settle the flights that are already running (their commits land first), THEN issue
                // genuinely new reads, whose requests start after the server's delete and whose patches therefore
                // commit last. No force/parallel read: only this serialized replacement can win the frame.
                await settleKnowledgeReads(scope);
                await Promise.all([refreshWorkspaceKnowledge(scope), refreshKnowledgeRequests(scope)]);
                commit({ error: null });

                return { ok: true, deleted: answer.deleted };
            } catch (error) {
                const sentence = failureText(error);

                commit({ error: sentence });

                return { ok: false, error: sentence };
            }
        },
        dismissError(): void {
            commit({ error: null });
        },
        requestAssistant: (storyId: string, body: AssistantRequest) =>
            mutate(async () => {
                const run = await client.requestAssistant(storyId, body);
                await Promise.all([refreshRuns(), refreshStory(storyId), refreshAgents()]);
                return run;
            }, storyId)
    };

    return store;
}

export type DashboardStore = ReturnType<typeof createDashboardStore>;

// ---------------------------------------------------------------------------
// React binding
// ---------------------------------------------------------------------------

/** The provider is exported (rather than a `<Provider>` wrapper component) to keep this `.ts`. */
export const DashboardContext = createContext<DashboardStore | null>(null);

/**
 * Thin wrapper so a test can mount the shell over a fake client:
 * `<DashboardProvider store={createDashboardStore(fake)}>…</DashboardProvider>`.
 * Written with `createElement` because a `.ts` file cannot hold JSX.
 */
export function DashboardProvider(props: {
    store: DashboardStore;
    children?: ReactNode;
}): ReturnType<typeof createElement> {
    return createElement(DashboardContext.Provider, { value: props.store }, props.children);
}

let defaultStore: DashboardStore | null = null;

/** The app-wide store (real `api`), created on first use so importing this module is side-effect free. */
export function defaultDashboardStore(): DashboardStore {
    if (!defaultStore) {
        defaultStore = createDashboardStore(api);
    }
    return defaultStore;
}

/** The store from context, falling back to the app-wide one when rendered bare. */
export function useDashboardStore(): DashboardStore {
    return useContext(DashboardContext) ?? defaultDashboardStore();
}

/** The reactive read model — re-renders the subscriber on every committed change. */
export function useDashboard(): DashboardSnapshot {
    const store = useDashboardStore();
    return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
