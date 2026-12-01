// The Story's navigation model: four PHRASES plus the folders that support them.
//
// WHY THIS IS A SEPARATE PURE MODULE: the rail, the pane header and the Summary's review badge all
// read the same handful of rules ("is the Summary ready for review", "which overview did the
// Editor's verdict recommend"), and a rule that lives in a component would be a second copy the
// moment another surface needs it. The server still owns every record; this file only names the
// sections and derives the two UI-facing readouts (a tick and a recommendation) from them.
//
// THE PHRASES AND THE LOOP'S PHASES ARE NOT THE SAME NUMBERING ANY MORE. The Author's pipeline is
// four reading phrases — Summary, Characters, Plotlines, Chapters. The loop's `story.phase` still
// moves through its three locked artifacts; Characters is a supporting sheet the crew builds from
// the Summary, so it has no `StoryPhase` of its own yet (the "Phrase 2 can be started" step).
import type {
    Chapter,
    Finding,
    Plotline,
    Revision,
    Run,
    Verdict,
    // T2 (2026-11-28) — the workspace knowledge vocabulary, imported rather than re-typed: the rail's
    // four subdirectories are the WIRE's four kinds (`WORKSPACE_KNOWLEDGE_CATEGORIES` is the mirror of
    // the server's canonical list), so a kind the server adds shows up in the rail instead of being
    // hand-added here, and a rail row can never claim a kind the desk cannot read.
    WorkspaceKnowledgeCategory,
    WorkspaceKnowledgeEntry
} from '../../types';
// T2 — the category list is a VALUE (a frozen array), so it cannot ride the `import type` block above:
// `STORY_KNOWLEDGE` maps over it at module scope, and an erased type import would leave that call undefined.
import { WORKSPACE_KNOWLEDGE_CATEGORIES } from '../../types';
// R11 (2026-11-29) — the PHRASE CATALOG ROW. Custom phrases are workspace data (`GET /phrases` answers
// `custom: true` for the ones an Author added), and the rail, the pane titles and the crew's attribution
// all read the desk's own spec list off those rows, so the row shape is imported rather than re-typed.
import type { PhraseCatalogEntry, PhraseInstanceRow, WorkspaceKnowledgeFrame } from '../api';
import type { PhraseGroupRow, PhraseLockActor } from './story-contract';
import {
    buildRevisionUnits,
    findingAppliesToRevision,
    findingGroups,
    findingRevisionScope,
    // U4 (2026-11-29) — the rail's per-phrase "N findings to approve" count is cut to the focused instance by the
    // SAME filter the panes use, so a mark on `Summary 2` counts Summary 2's rows (see `StoryOutline.tsx:1102`:
    // attention rides the focused row only). One rule, cited at its definition in `story-contract.ts`.
    findingsForPhraseInstance,
    focusedPhraseInstanceId,
    groupBlockingFindings,
    // R1 — the lock selectors, shared with the group pane's badge (`SummaryGroupPane`) so the rail's mark and
    // the pane's badge are two readings of one rule rather than two rules.
    groupLockActor,
    groupLockRevision,
    groupOpenFindings,
    groupPreviousScorePercent,
    groupScorePercent,
    isGroupLocked,
    isGroupSummary,
    isGroupWriterBusy,
    isGroupWritten,
    // R10 — the crew marks read the LIVE run states, and the predicate is the contract's, not a copy.
    isLiveRun,
    isPendingRevision,
    isReviewableRevision,
    isSupersededSummaryDraft,
    // T-W4 — Phrase ②'s reads. The rail's chapter-entry rows are built from these, not from a second copy of the
    // group rules: `plotlinesEntries` is the same composition-order sort the phrase's own panes use, and
    // `plotlinesSurfaceView` is what lets the shared finding/lock selectors answer about Phrase ②'s rows.
    isPlotlinesGroups,
    // R2 — the rail's ready tick for a grouped Summary is the phase gate itself, so the tick and the Accept
    // button cannot drift again the way two hand-written clause lists did.
    lockCheck,
    plotlinesEntries,
    plotlinesEntryById,
    plotlinesStarted,
    // T4 — the two-proof rule (`phrase_started`, or the accept's own receipt) that decides where the desk lands.
    phraseTwoIsOpen,
    plotlinesSurfaceView,
    // T6 (2026-11-28) — PHRASE ③'s reads, the same trio Phrase ② has: the entry rows and their lookup (identity is
    // the UUID), the surface question the rail and the pane both ask, and the swapped view that lets the SHARED
    // finding/lock/score selectors answer about prose rows. `narrativeOpenState` is the one gate behind the rail's
    // "open" mark and the pane's control, so a tick and a shut button cannot disagree, and `phraseThreeIsOpen` is the
    // landing proof for ③ — the same two witnesses (the projected row, or the plotlines-leg receipt) one phase over.
    isNarrativeGroups,
    narrativeEntries,
    narrativeEntryById,
    narrativeOpenState,
    narrativeStarted,
    narrativeSurfaceView,
    phraseThreeIsOpen,
    summaryIsCompiled,
    phraseGroupById,
    phraseGroups,
    // D-76 — the ONE instance-row sort (see `railPhraseTree`); the rail must order instances exactly as the
    // panes list them, including a payload with no catalog `order`.
    phraseInstancesInOrder,
    // C3 (2026-11-29) — the three kinds the desk exposes, imported rather than re-listed here so the rail's tree,
    // the Seed picker and the start form cannot drift into three different answers.
    isPresetPhraseKind,
    PRESET_PHRASE_KEYS,
    phraseReadLanded,
    selectedSummaryRevision,
    summaryBlockingFindings,
    summaryScopeContext
} from './story-contract';
// U2 - `phraseInstanceLabel` is the ONE place an instance row becomes a word, so a pane heading spells the
// instance exactly as the rail row does. story-contract imports nothing from here, so this is a one-way edge.
import { phraseInstanceLabel, phraseInstanceStarted } from './story-contract';
import type { FindingRevisionScope, PhaseLockReceipt, RevisionUnit, StoryViewData } from './story-contract';
// R10 — the CREW's phrase vocabulary. The projection ships a phrase KEY (`api.ts:RunPhraseKey`) and the row shape
// that carries it (`api.ts:ProjectedRun`); the WORDS stay here, in the rail's own list, so a rail that renumbers
// cannot leave the crew line printing an old number (`CrewPanel.tsx`'s own rule, line 28-31).
import type { ProjectedRun, RunPhraseKey } from '../api';

/**
 * The reading phrases, in the Author's order — and since R11 (2026-11-29) it is NOT a closed list.
 *
 * R11 WIDENS IT, AND THE WIDENING IS THE FEATURE. An Author adds a phrase through `POST /phrases` and the
 * catalog (`GET /phrases`) answers it as data (`PhraseCatalogEntry.custom`), so a closed literal union
 * would make a custom phrase an unrepresentable rail row — the desk would have no key to put in a
 * selection, and the author's new loop would be invisible until the desk was recompiled. `| (string & {})`
 * is the idiom that keeps the preset words as literals (autocomplete, and every preset branch below still
 * narrows) while accepting any key the workspace invents at runtime. The cost is real and is paid on
 * purpose: an unknown key no longer fails to COMPILE, so every lookup site has to handle one at RUNTIME —
 * which is what {@link phraseSpecFor} and {@link phraseTitleFor} are for, and why nothing below does an
 * exhaustive `switch`.
 *
 * T4 (2026-11-29) DROPS THE STALE `'characters'` MEMBER. It survived the supplement demotion (T2 moved the
 * Characters SURFACE to the rail's Knowledge section, and `STORY_KNOWLEDGE`/`StoryKnowledgeKey` took over
 * the panel) but the key was still in the phrase union, so `selectionTitle` had to answer a phrase named
 * `characters` that the rail no longer lists. `StoryKnowledgeKey` covers `'characters'` now, so
 * `{panel:'characters'}` is still a legal selection, still titles itself "Characters", and is no longer
 * claiming to be a phrase the pipeline signs off.
 *
 * `'chapters'` stays: it is the CLASSIC lane's phase-③ panel (the §4.6 records), not a catalog phrase, and
 * a book that never opened the Narrative phrase still has those records to open.
 */
export type StoryPhraseKey = 'summary' | 'plotlines' | 'narrative' | 'chapters' | (string & {});

/**
 * THE WORKSPACE'S OWN DESTINATIONS (the word "folder" survives in the type name and in `STORY_FOLDERS` because it is
 * the plumbing every selection helper already speaks).
 *
 * WORKSPACE (2026-11-29) — SETTINGS IS THE ONLY ONE, and the four that went are the upgrade, not a cleanup:
 *   - `continuity` — the desk's own cross-chapter consistency board; the crew's findings and the phrase panes
 *     already carry every one of its rows, and the Author never opened it;
 *   - `goal` — the Goal is per-phrase now, so it is a Requirements panel INSIDE each phrase, not a story-level
 *     folder beside them (see `GoalPanel`, mounted from the phrase overviews);
 *   - `ideas` — Ideas are gone as a surface, as a rail mark (C6), and as a queue row: the panel, the mark and the
 *     Select/Discard/Defer buttons all pointed at the same decision, and the loop stopped asking the Author for it
 *     (`server/loop/status.ts`'s C4 note). A mark that opened a phrase pane with nothing to press was a dead end
 *     dressed up as a to-do;
 *   - `digest` — the rolling recap was a second telling of what the phrase panes already print.
 *
 * `settings` stays because the workspace needs a place to be configured. WORKSPACE SETTINGS (2026-11-30) moved its
 * PRESS off the rail: the row's worded entry became the gear on the workspace list's own row (`StoriesPanel`), which
 * is where the workspace is named. `STORY_FOLDERS` survives as the key→title table the selection helpers read, so the
 * Settings pane still titles itself "Settings" and the directive bar still names its destination.
 */
export type StoryFolderKey = 'settings';

/**
 * T2 (2026-11-28) — THE KNOWLEDGE SUBDIRECTORIES: the four canonical kinds of the WORKSPACE knowledge
 * surface the rail opens as panes.
 *
 * `characters` is ALSO a {@link StoryPhraseKey}, and that overlap is not a mistake: the key is the same
 * panel it always was (the pane, its selection and its tests survive), only the heading above it and the
 * rows under it changed — the per-Story cast sheet became the workspace's Characters knowledge.
 * `locations` and `items` are new panels with no phrase history at all.
 *
 * They are deliberately NOT `StoryFolderKey`s. A folder is a supporting view of THIS Story (Continuity,
 * Goal, Ideas); a knowledge pane is a workspace surface every Story shares and no Story owns, and the two
 * lists sit under different headings in the rail for that reason.
 */
export type StoryKnowledgeKey = 'characters' | 'locations' | 'items' | 'skills';

/**
 * T6 (2026-12-01) — THE CROSS-KIND RESEARCH DESTINATION under the rail's Knowledge heading.
 *
 * WHY IT IS NOT A `StoryKnowledgeKey`. That union is the WIRE's four kinds (`WORKSPACE_KNOWLEDGE_CATEGORIES`), and
 * every consumer of it — the shelf panes, `knowledgeRequestCopy`, the directive bar's `knowledge` routing, the
 * `POST /knowledge/requests` body — expects a value the server accepts. A request list is not a shelf: it spans all
 * four kinds, it is answered by reading `knowledge.requests`, and no server route takes a `research-requests` kind.
 * Keeping it OFF `StoryKnowledgeKey` is what stops the view from ever filing a request with an invalid kind or
 * defaulting to a shelf it does not own.
 */
export type StoryResearchKey = 'research-requests';

/** One cross-kind destination under the rail's Knowledge heading: the panel key, and the title it shows. */
export interface StoryResearchSpec {
    key: StoryResearchKey;
    title: string;
}

/**
 * The rail's Knowledge section, beyond the four wire kinds: ONE row for every research request the workspace has
 * filed, in every shelf and every state.
 *
 * WHY IT LIVES IN `story-nav.ts` AND NOT IN THE COMPONENT. The rail's row, `selectionTitle` and the directive bar's
 * sentence all need the same words, and the rail's own rule (see `CrewPanel`'s note at `story-nav.ts:72-75`) is that
 * a renamed section must not leave another surface printing the old name.
 */
export const STORY_RESEARCH: readonly StoryResearchSpec[] = [
    { key: 'research-requests', title: 'Research Requests' }
];

/**
 * U-25 — every panel the content area can open: the phrases, the folders that support them, and the
 * workspace knowledge subdirectories.
 *
 * THE SEED IS NO LONGER A PANEL OF ITS OWN. It used to be a legacy leaf (`'seed'`) pinned above the phrases, which
 * was the rail claiming one Seed for the whole Story. Each Phrase has its own Seed — Phrase ①'s is `story.idea`,
 * Phrase ②'s is the text it was started from — so the Seed is a CHILD of a phrase, addressed by the synthetic ref
 * in {@link phraseSeedRef} on the phrase's own panel. A panel is therefore a phrase, a folder, a knowledge pane or
 * the cross-kind research list (T6, 2026-12-01 — see {@link StoryResearchKey} for why that last one is a panel but
 * not a knowledge KIND).
 */
export type StoryPanelKey = StoryPhraseKey | StoryFolderKey | StoryKnowledgeKey | StoryResearchKey;

/**
 * What the content area is showing. `ref` names one entry inside a phrase (the phrase's Seed, a cast member, a
 * plotline, a chapter); absent means the phrase's own overview. A folder never carries a ref.
 *
 * S2 (2026-11-29) — `phrase` is the instance this selection ADDRESSES: the rail's row id, which is what the frame's
 * `?phrase=` carries and what every write body the pane sends addresses. It is not folded into `ref` because `ref`
 * already means "a row INSIDE the phrase" (a group, a chapter entry), and one token carrying two addresses is how a
 * selection resolves to the wrong record. Absent means the server's default instance — the frame every book had
 * before instances existed.
 */
export interface StorySelection {
    panel: StoryPanelKey;
    ref?: string;
    phrase?: string;
}

export const DEFAULT_STORY_SELECTION: StorySelection = { panel: 'summary' };

// ---------------------------------------------------------------------------
// R4 (symptom 3) — WHERE THE DESK LANDS when the Author opens a phrase
//
// THE RAIL WAS STATIC ABOUT THIS. It lists Summary ① and Plotlines ② and always opened on Phrase ①, so the
// moment the Author accepted the final Summary or pressed "Start Phrase 2", the desk went on showing the phrase
// they had just LEFT — while the crew kept working on the one they had just entered. The frame looked as though
// the book had gone back to Phrase ①, which is symptom 3 as the Author sees it.
//
// WHY A SELECTION AND NOT A FLAG: the rail's selection is the shell's one piece of UI state
// (`StorylineApp.tsx`), and the panes, the pane title and the directive bar all resolve from it. Moving one
// value moves every surface at once, and it stays the Author's own navigation rather than a second opinion
// about what is on screen.
//
// WHY THE ANSWER MAY BE `undefined`: `undefined` means "stay where the Author is", and that is the
// NON-DESTRUCTIVE half. A start that the route refused, a lock that did not open Phrase ②, and a frame whose
// reads have not landed all answer `undefined` — the desk keeps the pane it had rather than jumping to a
// surface the server has not confirmed. The confirmation is `story.phrase_started.plotlines`, the projection's
// read of the phrase ROW (`projections.ts:phrase_started`), never a row count (L-14).
// ---------------------------------------------------------------------------

/**
 * The selection the desk should move to after a verb that can OPEN a phrase has succeeded.
 *
 * TODAY ONLY PHRASE ② CAN BE OPENED BY A VERB: Phrase ①'s row set comes from the catalog and the loop writes
 * it, so an Accept on the Summary is the Author staying with Phrase ①, and the rail must not yank them out of
 * a group pane they are standing in. Phrase ②'s Start (`POST …/phrases/plotlines/start`) and the Accept that
 * hands the compiled Summary over are the two acts that put a chapter pipeline on screen, and both land on the
 * phrase's own overview (`{panel:'plotlines'}`, no ref) so the Author sees the brief and the entry rows, not
 * one stale entry.
 *
 * `undefined` is the honest answer whenever the frame cannot prove the phrase is open — including a frame that
 * is `undefined` because the Story read has not landed. Absent is not "started": it is unknown.
 *
 * R1 (W2) — THE PARAMETER IS A PLAIN STRING, not `StoryPhraseKey`. The create form's phrase selector is driven by
 * the server's catalog (`GET /phrases`), so a key the desk has never seen can arrive here (`state.ts:createStory`
 * hands the key it just sent). A key with no rail surface takes the `undefined` branch, exactly like a phrase the
 * frame cannot prove: the desk keeps the Summary rather than inventing a pane for a phrase it cannot render.
 *
 * T4 — THE RECEIPT IS THE SECOND PROOF, and it is the half that fixes the reported defect. The Accept's verb
 * answers a `lock_receipt` saying whether it opened the phrase, and the projection is re-read on `mutate`'s
 * fan-out; when the two disagree about WHICH FRAME they hold — an edge or legacy book whose projection has not
 * flipped, or a refetch that answers the pre-commit rows — a landing gated on the projection alone kept the desk
 * on Phrase ① after a successful accept, which is "the accept seems to do nothing". So the receipt joins the
 * `or`, through `story-contract.phraseTwoIsOpen`, which is the same two-proof rule the receipt line reads. It is
 * an ADDITION and never a replacement: a frame that proves the phrase started lands without any receipt, which is
 * what every Start press has always done, and a receipt whose phase is not the Summary leg (the `or` lives inside
 * `phraseTwoIsOpen`) proves nothing about Phrase ②.
 *
 * T6 (2026-11-28) — PHRASE ③ HAS A LANDING RULE TOO, by the same route and with the same two proofs. Pressing the
 * Plotlines accept lands the desk on the NARRATIVE phrase — since S2/R1 (2026-11-29) the accept signs the phase off
 * without starting anything, so that pane, with its `Open Narrative` card, is where the Author goes to hand over the
 * Seed; the pane also carries the older frames, a book whose plotlines were
 * locked before the feature, or an accept whose start leg refused — and both verbs arrive HERE with
 * `phrase:'narrative'`. The proof rule is the identical shape one phase over: the
 * projection (`phrase_started.narrative`, or a landed Narrative read whose `mode` says entries) OR the plotlines-leg
 * receipt (`story-contract.phraseThreeIsOpen`), and the receipt's OWN `phase` is what makes it evidence about
 * Narrative rather than about Phrase ②. A classic-lane book proves neither, so its accept leaves the desk exactly
 * where the Author pressed it — the pane under their eyes is the one that phase owns.
 */
export function phraseLandingSelection(
    view: (Pick<StoryViewData, 'phrase_started'> & Partial<Pick<StoryViewData, 'narrativeDetail'>>) | undefined,
    phrase: string,
    receipt?: PhaseLockReceipt | null
): StorySelection | undefined {
    if (view === undefined) return undefined;

    if (phrase === 'plotlines') return phraseTwoIsOpen(view, receipt) ? { panel: 'plotlines' } : undefined;
    if (phrase === 'narrative') return phraseThreeIsOpen(view, receipt) ? { panel: 'narrative' } : undefined;

    return undefined;
}

/**
 * One phrase as the rail and the panes name it.
 *
 * `number` is the rail's circle — ①②③ — and `0` is NOT "the first phrase": it is the word the desk shows
 * when a phrase has no place in the preset pipeline, which is every CUSTOM phrase an Author added
 * (R11). Every surface reads the number the same way (`phraseLabel`, the rail's index span, the crew
 * mark), so a custom phrase cannot accidentally borrow ① and become the preset it is not.
 */
export interface StoryPhraseSpec {
    key: StoryPhraseKey;
    number: number;
    title: string;
    /**
     * True for a phrase the workspace ADDED (`api.ts:PhraseCatalogEntry.custom`). Absent means a preset:
     * the server flags the customs rather than the presets, so the desk's own list — written before any
     * custom existed — needs no flag either.
     */
    custom?: boolean;
    /** What the phrase means, in its own words — the create form's hint and the pane's one-line blurb. */
    description?: string;
    // -------------------------------------------------------------------------
    // S2 (2026-11-29) — THE SPEC MAY NOW BE AN INSTANCE. The rail used to list KINDS (one row per key, `number`
    // being its rung in the preset pipeline). It lists ROWS now, and a row carries an id, an ordinal, a projected
    // name and the lineage edge that says where in the tree it hangs. All five are OPTIONAL, and that is the
    // compatibility seam: a spec built off the catalog (`railPhraseSpecs`, the pre-instance list the rail still
    // shows while the instance read is out) simply has none of them, and every surface that renders one of these
    // fields renders nothing when it is absent.
    // -------------------------------------------------------------------------
    /** THE row id — the address every read's `?phrase=` and every start body's `phrase_id` carries. */
    id?: string;
    /** THE name the rail prints: the projection's `label`, verbatim. Never rebuilt here. */
    label?: string;
    /** The per-Story, per-kind ordinal ("Summary 2"). Display only — `(key, instance)` is not an address. */
    instance?: number;
    /**
     * WORKSPACE LABEL (2026-11-30) — whether this ROW is a started instance, carried onto the spec so the rail can
     * tell a row it can name from a placeholder it cannot. Only a started row exists on the server as a writable
     * `PhraseInstanceRow`, so only one has a label to PATCH: an unstarted kind row answering `false` (or absent)
     * grows no rename affordance, which is the rail refusing to promise a write that has no row behind it
     * (`story-contract.phraseInstanceStarted` is the one predicate that decides, same as the Seed panes').
     */
    started?: boolean;
    /** The instance this one was seeded FROM; absent means top-level (seeded from outside the tree). */
    parentId?: string;
    /** This instance's own sign-off — the per-instance half of what the Accept writes. */
    signedOff?: boolean;
    /**
     * T4 (2026-11-30) — whether THIS instance's crew hold is stopped (`PhraseInstanceRow.stopped`).
     *
     * The rail's per-row Stop/Resume control reads it, so the spec carries the wire's boolean unchanged. Absent is
     * "no hold recorded" (a row from an older payload) and the rail draws Stop, never Resume.
     */
    stopped?: boolean;
    /** This instance's Seed provenance, when the row records one. */
    seedSource?: 'custom' | 'compiled';
    /** Which compiled combination of the parent this Seed was composed from. */
    seedFromVectorHash?: string;
}

/**
 * The rail's PHRASES — the numbered pipeline the Author navigates (T-W4: Summary ① and Plotlines ②; T6 adds ③).
 *
 * WHY THESE THREE CARRY A NUMBER. The rail is the content area's table of contents, so a row exists only when the
 * desk has a surface to open AND a loop behind it that WRITES the surface's rows. Phrase ① has its five groups,
 * Phrase ② its chapter entries, and PHRASE ③ its chapter PROSE entries (`GET /stories/:id/phrases/narrative`, one
 * entry per chapter the Plotlines seed declares — `PhraseGroupRow` again, so the rail's row folds exactly like the
 * other two).
 *
 * THE JUSTIFICATION THAT RETIRED THE OLD ③ ROW IS NOW VOID, and this list is where that lands. Through T-W4 this
 * file excluded `chapters` from the numbering because "Chapters has no group loop yet — a numbered row for it would
 * promise a phrase pipeline that is not built" (U1). T3 builds the loop: phase ③'s work is now the NARRATIVE
 * phrase's group pipeline, projected as a phrase row (`phrase_started.narrative`), with per-entry revisions,
 * findings, locks and Reader marks like every other phrase. So the numbered ③ row binds to the NARRATIVE phrase —
 * NOT to the classic chapter records, which are a different object that the loop did not write. The classic pane is
 * not deleted and not orphaned: it stays reachable, and the ③ row routes to it whenever the book is on the classic
 * lane (`StoryView`'s `narrative` branch, which is the same two-surface routing Phrase ② has always used —
 * entries when the group loop owns the phrase, records when the classic tools do).
 *
 * This is the ACTIVE list. `ALL_STORY_PHRASES` below keeps the full vocabulary for the panes that still address a
 * phrase directly (`StoryView` routes a `panel` prop, and a later phase hands the same selection object in), so
 * narrowing the rail never means a pane's title reads "The story".
 */
export const STORY_PHRASES: readonly StoryPhraseSpec[] = [
    { key: 'summary', number: 1, title: 'Summary' },
    { key: 'plotlines', number: 2, title: 'Plotlines' },
    { key: 'narrative', number: 3, title: 'Narrative' }
];

/**
 * The full phrase vocabulary, in reading order: the rail shows {@link STORY_PHRASES}, the panes route on all of these.
 *
 * T-W4 REMOVES CHARACTERS FROM THE NUMBERED RAIL, AND THE NUMBERING MOVES WITH IT. The Author's pipeline is now
 * Summary ① → Plotlines ② → the chapter prose: Phrase ② is the first step AFTER the Summary (the handoff copies the
 * compiled Overview into the phrase's Seed), so Plotlines takes the number the rail prints and the prose follows it.
 * Characters keeps its key and — since T2 (2026-11-28) — its pane, but the RECORDS it renders are the
 * workspace's Characters knowledge now, not a per-Story cast sheet (see {@link STORY_KNOWLEDGE}); the loop
 * has no Characters phase to sign off and `story.phase` has no Characters value either. A pane that is
 * handed `panel:'characters'` still gets "Characters" as its title from this list.
 *
 * T6 — WHY `narrative` AND `chapters` BOTH CARRY THE NUMBER 3, and why that is not the double-numbering the rail
 * already rejected. This list feeds PANE TITLES (`selectionTitle`, `StoryView`'s panel heading) and the crew's
 * attribution line (`crewPhraseMarks`), never the rail's row list — so it names what a SURFACE is, in the phase the
 * loop says it belongs to. Both surfaces ARE phase ③'s work: the Narrative phrase's prose entries on the group lane,
 * the classic chapter records on the classic lane. One phase, two surfaces, one number — and the rail prints exactly
 * ONE ③ row (`STORY_PHRASES` above), so no frame shows the same number twice.
 */
export const ALL_STORY_PHRASES: readonly StoryPhraseSpec[] = [
    { key: 'summary', number: 1, title: 'Summary' },
    { key: 'plotlines', number: 2, title: 'Plotlines' },
    { key: 'narrative', number: 3, title: 'Narrative' },
    { key: 'chapters', number: 3, title: 'Chapters' }
];

/**
 * One subdirectory of the rail's KNOWLEDGE section: the panel key, and the title it shows.
 *
 * It is not a `StoryPhraseSpec` on purpose — there is no `number` to print, and a rail row that printed
 * "Phrase 2" beside Characters is the claim T-W4 retired. The `key` is still a `StoryPanelKey`, so the
 * selection model, `selectionTitle` and the pane routing are untouched.
 */
export interface StoryKnowledgeSpec {
    key: StoryKnowledgeKey;
    title: string;
}

/**
 * The words the desk shows for each wire kind. The KINDS come from the mirror
 * (`WORKSPACE_KNOWLEDGE_CATEGORIES`); these are the product's labels, and they live in the rail's own list
 * for the reason `CrewPanel` states about the phrase words (`story-nav.ts:72-75`): a rail that renames a
 * section must not leave another surface printing the old words.
 */
const KNOWLEDGE_TITLES: Record<WorkspaceKnowledgeCategory, string> = {
    characters: 'Characters',
    locations: 'Locations',
    items: 'Items',
    skills: 'Skills'
};

/**
 * The rail's label for one knowledge kind, used by the panes, the requests list and the titles
 * below.
 *
 * T11 — FAIL SAFE ON AN UNKNOWN KIND. The four-kind contract is what fresh runs speak, but a mixed
 * server can answer a kind this build does not know (a future shelf). A `Record` lookup would return
 * `undefined` and the pane would print "undefined" as its heading; humanizing the wire key says what
 * the shelf is without claiming it is one of the four the rail lists.
 */
export function knowledgeCategoryTitle(kind: WorkspaceKnowledgeCategory): string {
    const title = KNOWLEDGE_TITLES[kind];

    if (title !== undefined) return title;

    return String(kind)
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/**
 * The shell bar's words for a knowledge pane's one input (WORKSPACE REQUEST, 2026-11-30).
 *
 * The Author used to fill an "Ask the Researcher" form inside the pane. The bar at the foot of the content
 * column is the one input now: its label names the request for the subdirectory the Author is standing in,
 * and its placeholder says that a bare name or description is enough — the Researcher resolves the proper
 * name and the notes. The label is SINGULAR ("Character Request") because a request is about one subject,
 * while the pane's title stays the plural subdirectory ("Characters").
 */
const KNOWLEDGE_REQUEST_COPY: Record<WorkspaceKnowledgeCategory, { label: string; placeholder: string }> = {
    characters: {
        label: 'Character Request',
        placeholder: 'Name or describe a character…'
    },
    locations: {
        label: 'Location Request',
        placeholder: 'Name or describe a location…'
    },
    items: {
        label: 'Item Request',
        placeholder: 'Name or describe a physical object…'
    },
    skills: {
        label: 'Skill Request',
        placeholder: 'Name or describe an ability…'
    }
};

/**
 * The label and placeholder the directive bar prints while a knowledge pane is open.
 *
 * Fail-safe like {@link knowledgeCategoryTitle}: an unknown kind still gets a readable singular
 * label ("Artifact Request") rather than `undefined`.
 */
export function knowledgeRequestCopy(kind: WorkspaceKnowledgeCategory): { label: string; placeholder: string } {
    const copy = KNOWLEDGE_REQUEST_COPY[kind];

    if (copy !== undefined) return copy;

    const singular = knowledgeCategoryTitle(kind).replace(/s$/, '');

    return { label: `${singular} Request`, placeholder: `Name or describe a ${singular.toLowerCase()}…` };
}

/**
 * The rail's KNOWLEDGE section (T2, 2026-11-28): Characters, Locations, Items — the workspace's three
 * knowledge subdirectories, reachable from any Story and owned by none of them.
 *
 * WHAT REPLACED WHAT. Through T-W4 this list was `STORY_SUPPLEMENTS`, holding one sheet — the per-Story
 * cast — that the crew built from the Summary. The product word for that whole class of surface is now
 * KNOWLEDGE: the cast unifies into the workspace's Characters category (so the key, the pane and the
 * selection `{panel:'characters'}` all stay), and Locations and Items join it. The entries come from
 * `GET /knowledge` (workspace-scoped, shared across Stories, surviving a Story deletion) instead of the
 * Story payload's retired `cast` slice.
 *
 * WHY THESE THREE ARE NOT PHRASES AND NOT FOLDERS. A phrase is a step the loop signs off; a folder is a
 * supporting view of THIS Story. A knowledge pane is neither: it is the workspace's own memory, one row
 * per subject, that any phrase may read. The `key` is still a `StoryPanelKey`, so the selection model and
 * the pane routing are the plumbing they always were.
 */
export const STORY_KNOWLEDGE: readonly StoryKnowledgeSpec[] = WORKSPACE_KNOWLEDGE_CATEGORIES.map((key) => ({
    key,
    title: KNOWLEDGE_TITLES[key]
}));

export interface StoryFolderSpec {
    key: StoryFolderKey;
    title: string;
}

/**
 * THE WORKSPACE'S DESTINATION TABLE (the exported name stays `STORY_FOLDERS`, because every selection helper, the
 * panes and a dozen tests already speak that word; the PRODUCT word is "the workspace's own destinations" — see the
 * note on {@link StoryFolderKey} for the four that were removed and why).
 *
 * WORKSPACE SETTINGS (2026-11-30) — THE RAIL NO LONGER DRAWS THIS LIST. Settings is the gear on the workspace list's
 * row (`StoriesPanel`), so the table has no row to render; it stays because `selectionTitle` and the directive
 * placeholders resolve their words through it, and a destination with no title here would title itself "The story".
 */
export const STORY_FOLDERS: readonly StoryFolderSpec[] = [{ key: 'settings', title: 'Settings' }];

/**
 * The rail's label for a phrase: its OWN name — the row's `label` (an instance's Author-given name, or the phrase key
 * when nobody named it), and the phrase KEY for a spec that carries no name at all. The old `Phrase N — Title`
 * spelling is gone (S2), and so is the kind's title as the fallback (WORKSPACE LABEL, 2026-11-30); see the body.
 */
export function phraseLabel(spec: StoryPhraseSpec): string {
    // S2 (2026-11-29) RETIRES THE `Phrase N — Title` FORM. The number was a rung in a three-step pipeline, and the
    // pipeline is a family tree now: "Phrase 1, Phrase 2, Phrase 3 labelling here is not quite right. There could be
    // Summary 1, Summary 2, and then from Summary 1, Summary 2, users can sample out Plotline 1, Plotline 2." The
    // server projects the name (`api.ts:PhraseInstanceRow.label`) and the desk prints it VERBATIM, so this function
    // is still the ONE place that turns a spec into words — the rail's row, a pane's heading, the Seed child's title
    // and the crew's attribution line all call it — and it never invents a number the wire did not send.
    //
    // WORKSPACE LABEL (2026-11-30) — THE FALLBACK IS THE PHRASE ID, NOT A TITLE. An Author labels a phrase INSTANCE,
    // and a row they never named is asked to answer for itself: the projection names it by its `key` (`summary`), and
    // a kind-level rail row — a kind this book has not started, or the whole rail before the instance read lands —
    // prints the same word. Printing the preset's `title` ("Summary") instead was the desk disagreeing with its own
    // unlabeled instance ("summary") two rows away, and an Author cannot tell which of the two they are clicking. One
    // authority, one string: the key, and never a `Phrase N` or `Summary 1` synthesis (S2 / AC4). `number` survives as
    // sort data for the fallback list, never as a printed label; `title` survives for the sentences that talk about
    // the KIND (`StoryOutline`'s started marks, the panes' prose).
    const label = (spec.label ?? '').trim();

    return label.length > 0 ? label : String(spec.key);
}

/**
 * THE PHRASE'S WORD, on the surfaces that TALK ABOUT a phrase instead of being the row itself: the selection title,
 * the Seed pane's heading and sentences, the crew chip (`crewPhraseMarks`, `CrewPanel`).
 *
 * T5 / T7 C2 — ONE AUTHORITY, NO PRETTY-TITLE EXCEPTION. The naming rule the desk was asked for is one sentence:
 * the trimmed per-instance `label` when the row carries one, otherwise the PHRASE ID. {@link phraseLabel} was already
 * that rule; this helper used to keep a second one — when no label was set it fell back to the kind's `title`
 * ("Summary"), so a rail row correctly printing `Summary 1` sat under a Seed pane printing `Summary · Seed`, and the
 * Author had two words for one thing and no way to tell which they had named. A fallback is not a name, and a title
 * is not an id: the pretty word is gone, and this function is now `phraseLabel` under the name the prose surfaces
 * already call. Two callers, one string — which is what makes "the label is on the rail AND in the pane" testable.
 *
 * WHY THE WIRE'S OWN UNLABELED STATE STILL COUNTS AS NO NAME. An instance nobody named answers `label = key`
 * (`api.ts:PhraseInstanceRow.label`), and a kind-level placeholder — a phrase this book has not started, or the rail
 * before the instance read lands — carries no `label` at all. Both print the id (`summary`, `plotlines`, `narrative`,
 * or a custom key), never `Summary` and never an ordinal (S2 / AC4).
 *
 * NOTE ON THE CALLERS THAT HAVE NO INSTANCE IN HAND (C2's other half): a surface whose frame carries only a
 * `phrase_key` — the crew chips, the directive bar's wire view — cannot resolve a per-instance label, and inventing
 * an association would be a guess about which row the Author means. Those surfaces take the id fallback above rather
 * than a synthesized per-kind label map, and the row-id wiring that DOES exist lives in {@link phraseSurfaceSpec}.
 */
export function phraseTitle(spec: StoryPhraseSpec): string {
    return phraseLabel(spec);
}

/**
 * A PHRASE CUSTOM ROW, spelled from the catalog: no number, and a title that cannot come out empty.
 *
 * The fallback order is the desk's, and the reason is the rail. A row with no name is a row the Author
 * cannot tell from the next one, so an empty `title` falls back to the KEY the server assigned (the key is
 * also what `POST /phrases/:key` addresses, so the word on the row is the word in the route), and the
 * catalog's `description` rides along for the pane's blurb.
 */
export function customPhraseSpec(row: PhraseCatalogEntry): StoryPhraseSpec {
    return {
        key: row.key,
        number: 0,
        title: row.title.trim().length > 0 ? row.title : row.key,
        custom: true,
        ...(typeof row.description === 'string' && row.description.trim().length > 0
            ? { description: row.description }
            : {})
    };
}

/**
 * THE RAIL'S PHRASE LIST while the instance read is out — the three kinds the platform ships, in pipeline order.
 *
 * WORKSPACE (2026-11-29) — THE CATALOG'S CUSTOMS ARE NO LONGER RAIL ROWS. The desk used to append every
 * `custom:true` catalog row here, because an Author could add a phrase KIND and the rail had to show the loop they
 * just created. The upgrade fixes the kinds at three — Summary, Plotlines, Narrative — so the rail lists the presets
 * and nothing else, and the catalog still feeds everything that reads a KIND by key (`phraseSpecFor` for pane
 * titles, the start form's kind list, the crew line's attribution). The `catalog` argument stays for those callers
 * and for the shape the rail already passes; ignoring it is the change, not an oversight.
 */
export function railPhraseSpecs(_catalog?: PhraseCatalogEntry[] | null): StoryPhraseSpec[] {
    // A catalog row that repeats a preset key (an Author naming a phrase `summary`) cannot put the same panel in the
    // rail twice, and with the customs gone there is nothing left to de-duplicate: the list IS `STORY_PHRASES`.
    return [...STORY_PHRASES];
}

// ---------------------------------------------------------------------------
// S2 (2026-11-29) — THE RAIL IS A TREE OF INSTANCES
//
// WHAT CHANGED, IN THE Author's words: "Phrase 2 is displaying under Phrase 1. This is incorrect. In term of
// logic, There is no linkage … It is like a family tree, where any version of compiled summary 1 can be used to
// generate out plotline 1, plotline 2, plotline 3." So the rail no longer lists KINDS with a fixed rung (①②③,
// Plotlines always under Summary); it lists ROWS, names each by the server's `label`, and nests a row under the
// instance ITS SEED CAME FROM (`parent_phrase_id`) — or leaves it at the top level when its Seed came from
// somewhere outside the tree, which is exactly the case the fixed nesting used to get wrong.
//
// WHY THE TREE BUILDS HERE AND NOT IN THE COMPONENT: the ordering rules are data, not layout — roots in catalog
// `order` then creation order, children under their parent in the same order, and a parent the read does not carry
// treated as no parent at all. Pinning that as a pure function means the rail cannot silently renumber the tree on
// a refetch, and a test can assert the shape without a DOM.
//
// WHY `number` SURVIVES ON THE SPEC: the fallback list (`railPhraseSpecs`) is what the rail shows while the
// instance read is out, and the preset pipeline's numbers still ORDER that list. They are sort data now. Nothing
// prints them — `phraseLabel` stopped, and the rail's index chip is gone.
// ---------------------------------------------------------------------------

/**
 * THE RAIL ROW FOR ONE INSTANCE ROW. `title` is the kind's word (a pane that talks about the PHRASE says
 * "Plotlines"); `label` is the row's name (a rail that points at ONE row says "Plotlines 2"), and both come off
 * the wire — this function derives nothing the server did not send.
 */
export function phraseInstanceSpec(row: PhraseInstanceRow): StoryPhraseSpec {
    // The KIND's word comes from the desk's own vocabulary (`phraseTitleFor`), which for a custom key answers the
    // key itself — and a row carries the title the catalog had AT CREATION, which is the better word for a lane the
    // desk has no list entry for. So: preset → the preset's title, custom → the row's own title, or the key.
    const kindTitle = phraseTitleFor(row.key);
    const rowTitle = (row.title ?? '').trim();

    return {
        key: row.key,
        // The preset's rung, kept as sort data for the fallback list; a custom kind has none, and 0 says so.
        number: STORY_PHRASES.find((preset) => preset.key === row.key)?.number ?? 0,
        title: kindTitle === row.key && rowTitle.length > 0 ? rowTitle : kindTitle,
        label: row.label,
        instance: row.instance,
        id: row.id,
        // WORKSPACE LABEL (2026-11-30) — the rail's rename affordance reads THIS flag: a row the server holds as a
        // started instance has a label to PATCH, and a kind-level placeholder does not. One predicate
        // (`story-contract.phraseInstanceStarted`) decides it for the rail, the Seed pane and the picker.
        started: phraseInstanceStarted(row),
        parentId: row.parent_phrase_id ?? undefined,
        signedOff: row.signed_off === true,
        // T4 (2026-11-30) — the per-instance hold rides the spec unchanged. The conditional spread keeps an unheld
        // row's spec byte-identical to the pre-lifecycle shape; only a stopped row grows the key the rail reads.
        ...(row.stopped === true ? { stopped: true } : {}),
        ...(row.seed_source === 'custom' || row.seed_source === 'compiled' ? { seedSource: row.seed_source } : {}),
        ...(row.seed_from_vector_hash ? { seedFromVectorHash: row.seed_from_vector_hash } : {}),
        // A row whose kind is not one of the desk's presets is a phrase the Author added — the same flag the
        // catalog carries, read off the row rather than guessed from its key.
        ...(phraseSpecFor(row.key) === undefined ? { custom: true } : {})
    };
}

/** One rail row plus the instances seeded FROM it — the fold the rail renders. */
export interface StoryPhraseNode {
    spec: StoryPhraseSpec;
    children: StoryPhraseNode[];
}

/**
 * THE RAIL'S TREE: instances nested by `parent_phrase_id`, roots in catalog order then creation order.
 *
 * THE THREE RULES THAT MATTER, and each is a defect the fixed rail had:
 *   - A CHILD ROW IS UNDER ITS OWN PARENT, not under its kind's ancestor. `parent_phrase_id` is the Seed's origin
 *     ("Summary 1 → Plotlines 1, Plotlines 2" and "Summary 2 → Plotlines 3"), and an instance with NO parent sits
 *     at the top level even when its kind is Plotlines — the old "Plotlines always under Summary" nesting is the
 *     claim the Author called incorrect.
 *   - A PARENT THE READ DOES NOT CARRY IS NO PARENT. A row whose `parent_phrase_id` names a deleted or unfetched
 *     instance would otherwise vanish from the rail (no parent to hang on, and a child list nobody can reach), so
 *     it is filed as a root. Losing a row is worse than a flat list.
 *   - THE ORDER IS THE SERVER'S, not the tree's. Catalog `order`, then the per-kind ordinal, then the row id —
 *     the same order `story-contract.phraseInstancesInOrder` gives the picker, so the rail and the picker cannot
 *     number the same book two ways. Children keep that order inside their parent.
 *
 * `instances === null`/absent means the read has not landed, and the answer is the KIND list (`railPhraseSpecs`)
 * as unchilded roots — the rail the desk showed before instances existed, never an empty rail. Customs with no
 * instance row keep their top-level position off the catalog for the same reason.
 */
export function railPhraseTree(
    catalog: PhraseCatalogEntry[] | null | undefined,
    instances: PhraseInstanceRow[] | null | undefined
): StoryPhraseNode[] {
    const rows = instances ?? null;

    if (rows === null) {
        return railPhraseSpecs(catalog).map((spec) => ({ spec, children: [] }));
    }

    // D-76 — the sort is the CONTRACT's, not a second copy: `phraseInstancesInOrder` is total even when the
    // instance read carries no catalog `order` (it falls back to first-appearance rank), and the rail's rows are
    // the same rows the panes list. Two sorts that disagree on an order-less payload put the rail's lit row and
    // the pane's body on different instances, which is exactly the D-71 bug this feature is fixing.
    //
    // C3 (2026-11-29) — AND ONLY THE THREE KINDS THE DESK SHIPS. A pre-upgrade workspace still answers instance rows
    // for the custom lane it once added, and each such row used to become a rail row whose panel resolved to nothing
    // (`StoryView` lists the presets, so a custom key has no pane) — the blank selection the review names. The row
    // stays in the payload, where a reader and a future export can still see it; it paints no row, and a child of a
    // filtered row files itself as a root by the rule below, so no row is ever lost to a parent the rail does not show.
    const ordered = phraseInstancesInOrder(rows).filter((row) => isPresetPhraseKind(row.key));
    const nodes = new Map<string, StoryPhraseNode>(
        ordered.map((row) => [row.id, { spec: phraseInstanceSpec(row), children: [] }])
    );
    const roots: StoryPhraseNode[] = [];

    for (const row of ordered) {
        const node = nodes.get(row.id) as StoryPhraseNode;
        const parentId = row.parent_phrase_id ?? undefined;
        const parent = parentId === undefined ? undefined : nodes.get(parentId);

        // A row that is its own parent (a write the server would not make, but the rail must not loop) is a root.
        if (parent === undefined || parentId === row.id) roots.push(node);
        else parent.children.push(node);
    }

    // A KIND with no instance row is still a rail row (U2). Started kinds render as their instances above, so a
    // kind nobody started yet — an unstarted Narrative, or a phrase the Author added through `POST /phrases` and
    // never opened — keeps its kind-level row below them, in the rail's own order. Dropping it would make the add
    // look like it had not taken, and would leave the Author no row to press "+ phrase" from.
    const listedKeys = new Set<string>(ordered.map((row) => row.key));

    for (const spec of railPhraseSpecs(catalog)) {
        if (!listedKeys.has(spec.key)) roots.push({ spec, children: [] });
    }

    return roots;
}

/**
 * THE FLAT WALK of {@link railPhraseTree}: every row, parent first, at the depth it renders.
 *
 * The rail's `<ol>` is recursive markup, and a flattened list is what the keyboard, the fold state and a test all
 * want: one array in visual order, so "Plotlines 2 sits under Summary 1 at depth 1" is an assertion about an index
 * and a number rather than about nested DOM.
 */
export interface StoryPhraseFlatRow {
    node: StoryPhraseNode;
    /** 0 for a top-level row; 1 for a row nested under one parent, and so on. */
    depth: number;
}

export function flattenPhraseTree(tree: StoryPhraseNode[]): StoryPhraseFlatRow[] {
    const rows: StoryPhraseFlatRow[] = [];

    const walk = (nodes: StoryPhraseNode[], depth: number): void => {
        for (const node of nodes) {
            rows.push({ node, depth });
            walk(node.children, depth + 1);
        }
    };

    walk(tree, 0);

    return rows;
}

/**
 * The spec a PANEL addresses — preset, custom, or nothing the desk has words for.
 *
 * R11 WIDENED {@link StoryPhraseKey} to carry arbitrary custom keys, and this is what every surface calls
 * so a widened union cannot crash a lookup. The order is deliberate:
 *   1. `ALL_STORY_PHRASES` — the preset vocabulary, numbers and all, so nothing a preset pane printed
 *      before customs exists changes;
 *   2. the catalog, when the caller has it, for a custom the workspace added;
 *   3. `undefined` for a key the desk has no words for at all — and a caller that gets `undefined` renders
 *      the fallback it already owns ({@link phraseTitleFor} gives the bare key; the pane says the phrase is
 *      unread), never a blank heading and never a throw.
 */
export function phraseSpecFor(
    panel: StoryPanelKey,
    catalog?: PhraseCatalogEntry[] | null | undefined
): StoryPhraseSpec | undefined {
    const preset = ALL_STORY_PHRASES.find((candidate) => candidate.key === panel);

    if (preset !== undefined) return preset;

    const row = (catalog ?? []).find((candidate) => candidate.key === panel);

    return row === undefined ? undefined : customPhraseSpec(row);
}

/**
 * The one phrase NAME a surface prints when it has a key and may not have a spec.
 *
 * The rule is uniform across the rail row, the pane heading, the crew's attribution line and the content
 * title: preset → the rail's titled word; custom → its catalog title (or its key); a key with nothing
 * behind it → the key itself. A key is always better than a blank, and always better than guessing "the
 * Summary" — guessing is the default R4 retired.
 */
export function phraseTitleFor(key: string, catalog?: PhraseCatalogEntry[] | null | undefined): string {
    const spec = phraseSpecFor(key, catalog);

    if (spec !== undefined) return spec.title;

    return key.trim().length > 0 ? key : 'phrase not named';
}

/**
 * THE SPEC A PHRASE-FACING SURFACE PRINTS: the INSTANCE the Author is standing on when the frame has one, the KIND
 * when it does not (T5 / T7 C2).
 *
 * WHY THIS EXISTS AT ALL. The rail is built from instance rows (`phraseInstanceSpec`, and every row's `label` comes
 * off the wire), but the content-area surfaces were handed a kind-level spec — `phraseSpecFor(panel)` or an
 * `ALL_STORY_PHRASES` entry — which has no `label` on it at all. So a book with `Summary 1` selected could light the
 * rail row `Summary 1` while the Seed pane under it opened with `Summary · Seed`: the label never reached the pane,
 * and no amount of label-awareness in `phraseTitle`/`phraseLabel` fixes a spec that never carried one. This is the
 * one lookup that threads the row through, and it is the shape `phrasePaneTitle` already used (find the focused row,
 * else fall back), widened to the specs the panes take.
 *
 * THE LOOKUP IS BY ROW ID, NEVER BY LABEL OR KEY (C2). `rowId` is `StorySelection.phrase` — the instance the rail's
 * press addressed (`StoryOutline.tsx:1232`) — falling back to `view.activePhraseId`, the last instance the desk
 * focused (`state.ts:setActivePhrase`). Two rows of one kind carry the same `key` and different labels, so anything
 * resolved by key would name whichever row the kind happened to resolve to — the D-71 mis-slot class the rename
 * control already refuses (`api.ts:patchPhraseLabel` takes `phraseId`).
 *
 * THE GUARD ON THE MATCH. `row.key === key` is not redundant: `activePhraseId` is ONE row per Story across all kinds
 * (`story-contract.ts:1810-1820` says so), so a Selection on the Plotlines pane while the prose row is focused must
 * not borrow the Narrative instance's label. No match, no instance word — the kind spec is what the pane prints.
 */
export function phraseSurfaceSpec(
    view: Pick<StoryViewData, 'phraseInstances' | 'activePhraseId'>,
    panel: StoryPanelKey,
    options?: { rowId?: string | null | undefined; catalog?: PhraseCatalogEntry[] | null | undefined }
): StoryPhraseSpec | undefined {
    // `StorySelection.phrase` wins over the frame's focus: the press that produced this selection knows which row it
    // addressed, and a persisted focus from another pane does not.
    const rowId = (options?.rowId ?? view.activePhraseId ?? '').trim();
    const row =
        rowId.length === 0
            ? undefined
            : (view.phraseInstances ?? []).find((candidate) => candidate.id === rowId && candidate.key === panel);

    if (row !== undefined) return phraseInstanceSpec(row);

    return phraseSpecFor(panel, options?.catalog);
}

// ---------------------------------------------------------------------------
// THE SEED — a phrase's first child, addressed by a SYNTHETIC ref (U-25)
//
// WHY A REF RATHER THAN A PANEL. Every Phrase has its own Seed: Phrase ①'s is the Author's idea (`story.idea`,
// `server/phrase/catalog.ts:phraseSeedOf`), Phrase ②'s is the text its Start copied — the compiled Overview, or the
// Author's own words. The desk has no third, story-level Seed surface, so the Seed is a leaf UNDER a phrase and the
// selection is `{panel:<phrase>, ref: phraseSeedRef()}` — the same shape the Summary group and the Phrase ② chapter
// entry already use (`summary-group:<uuid>`, `plotlines-group:<uuid>`), which is what lets one rail row, one title
// and one directive focus resolve it through the existing selection plumbing rather than beside it.
//
// WHY ONE FIXED TOKEN WITH NO ID BEHIND IT. A group ref carries a uuid because a group is a deletable record. A
// Seed is not: it is either the Story's own `idea` or the phrase row's copied text, and neither can be deleted while
// the phrase exists — so the row always exists and `selectionExists` accepts the token for any phrase (an unstarted
// Phrase ② is a real state its pane explains, not a missing record). The token also cannot collide: every other ref
// on these panels is a prefixed phrase (`summary-group:`/`revision:`/`plotlines-group:`) or a bare uuid, and the
// guard below is an exact match.
// ---------------------------------------------------------------------------

/** The one synthetic ref every phrase's Seed row navigates by. */
export const PHRASE_SEED_REF = 'phrase-seed';

/** The rail ref for a phrase's Seed child. */
export const phraseSeedRef = (): string => PHRASE_SEED_REF;

/** True when a rail ref is the phrase Seed row's (and not a group, an entry, or a record id). */
export const isPhraseSeedRef = (ref: string | undefined): boolean => ref === PHRASE_SEED_REF;

/**
 * THE ONE TITLE A PHRASE'S SEED CARRIES: `Summary 1 · Seed`, the instance label and the row's own name.
 *
 * U-25 — WHY IT IS EXPORTED. Three surfaces used to compose this string by hand: `selectionTitle` below (the content
 * area's title), `story-folders.tsx`'s Phrase ① Seed pane, and `PhraseSeedPane.tsx`'s heading for every other
 * phrase. Three constructions of one name is how a rail row, a pane heading and a title bar start saying three
 * different things about the same click, so the composition lives here and the panes call it — with the literal
 * pinned in `story-nav.seed.test.ts`. `SeedPane` still adds its own `— the Author's idea` suffix, which is Phrase ①'s
 * copy and not part of the shared title.
 */
export function phraseSeedTitle(phrase: StoryPhraseSpec): string {
    // WORKSPACE LABEL (2026-11-30) / T5-C2 — the Seed leaf titles through the ONE naming rule: the instance's label
    // when the caller handed over an instance row, and the PHRASE ID (`summary · Seed`) when it handed over the kind.
    // The rail's PHRASE row prints the same string's first half, because both now read the same authority — which is
    // exactly the consistency the review asked for. Keeping the three Seed titles (rail row, pane heading, title
    // bar) on this ONE call is the U-25 rule; what moved is the spec handed in (see {@link phraseSurfaceSpec}).
    return `${phraseTitle(phrase)} · Seed`;
}

/**
 * THE heading a phrase pane prints: the INSTANCE the rail focused, otherwise the PHRASE KEY.
 *
 * WHY NOT A NUMBER. U2 turned each kind into a family of instances ("Summary 1, Summary 2, and from Summary 1 a
 * Plotlines"), so `Phrase 3 — Narrative` is wrong twice over: it numbers a rung of a pipeline that is a tree, and it
 * names one instance while the frame may be showing another. The word is the PROJECTION's
 * (`api.ts:PhraseInstanceRow.label`), printed verbatim through the same rule the rail row uses, so a pane heading
 * and the rail row above it cannot say two things about one click.
 *
 * WHY THE FOCUSED ROW AND NOTHING ELSE. `view.activePhraseId` is the instance the Author's last rail press addressed
 * (`state.ts:setActivePhrase`), and the lookup is by ROW ID with the kind as a guard — the same predicate
 * {@link phraseSurfaceSpec} uses, for the same reason: `activePhraseId` names ONE row per Story while a frame carries
 * every kind's rows, so a Plotlines focus must not relabel the Summary pane.
 *
 * WHY THE KEY WHEN NO ROW IS FOCUSED (T10 / R3). This used to answer the KIND's title (`Summary`, `Narrative`) — and
 * a caller could pass its own word as `fallback`, which is how the classic-lane pane came to print `Chapters` under a
 * rail row that says `narrative`. Both were a SECOND authority over the one name the Author reads: with no focused row
 * the rail prints the KEY (`phraseLabel`), so a heading that printed a pretty catalog title disagreed with the row
 * above it, and a legacy surface with no instance read in the frame said `Summary` while rail, Seed and selection all
 * said `summary`. The parameter is therefore GONE rather than defaulted: a caller that still hands one in fails to
 * compile, which is the audit T10 asked for. A custom definition keeps its own key by the same route, and the only
 * word left that is not the wire's is the empty-key guard the whole package shares ('phrase not named', R4).
 */
export function phrasePaneTitle(
    view: Pick<StoryViewData, 'phraseInstances' | 'activePhraseId'>,
    key: StoryPhraseKey
): string {
    // THE ROW, by id and guarded by kind — identical to `phraseSurfaceSpec`'s predicate, so the pane heading and the
    // spec the pane body reads can never name two different instances of one kind.
    const rowId = (view.activePhraseId ?? '').trim();
    const row =
        rowId.length === 0
            ? undefined
            : (view.phraseInstances ?? []).find((candidate) => candidate.id === rowId && candidate.key === key);

    // A focused row answers ITS label (trimmed), which is the first half of the one naming rule.
    if (row !== undefined) return phraseInstanceLabel(row);

    // No focused row, or a row of another kind: the PHRASE ID, verbatim. `key` is what the routes address, so a
    // custom lane names itself here too, and nothing is prettified or numbered on the way.
    const trimmed = key.trim();

    return trimmed.length > 0 ? trimmed : 'phrase not named';
}

// ---------------------------------------------------------------------------
// R10 — WHICH PHRASE the crew is working on, spelled from the rows that say so
//
// THE GAP THIS CLOSES. C2a put the attribution on the wire (`projections.ts:projectRunRow`, and from C7 on the
// `GET /stories/:id` runs slice carries it too) and on a crew panel that nothing mounts — so the Author still
// watched a Phrase-② thread under a rail lit on Phrase ① and had no words on the desk to contradict it. This
// function is the ONE read the mounted surfaces use: the Story's status line (`StoryView.tsx`) prints its answer
// for the runs that are alive right now, which is the only place above the fold on every pane.
//
// WHY THE GROUPING IS PER PHRASE AND NOT PER RUN. The loop fans out (`GET /loop`'s ceiling, S-5), so twelve live
// threads would be twelve chips on a line the panes already share with the status badge; a phrase is what the
// Author is actually asking about, and one chip per named phrase — plus one for the unnamed ones — keeps the
// sentence bounded and true. The claim keys ride in the chip's tooltip instead, so the evidence is one hover
// away without becoming the sentence.
//
// WHY 'unknown' IS ITS OWN MARK. `projections.ts:runPhraseKeyOf` answers `'unknown'` for the vector-hash families
// all THREE phrases mint (T13/F8 — Phrase ①'s deep review, Phrase ②'s review seats and Phrase ③'s prose review
// seats share the family), and an ABSENT key means the route attributed nothing at all. Both print "phrase not
// named"; neither is filed under Phrase ①, which is the default R4 retired and the lie this chain exists to stop.
// ---------------------------------------------------------------------------

/** One mark of {@link crewPhraseMarks}: what the desk may say about a set of live threads. */
export interface CrewPhraseMark {
    /** The projection's key; `'unknown'` also covers a row that carries no key at all. */
    key: RunPhraseKey;
    /** The words: the rail's own `Phrase N — Title`, or "phrase not named". */
    text: string;
    /** How many live threads carry this key. */
    count: number;
    /** The live rows' claim keys, oldest thread first — the evidence behind the words, empty when none is claimed. */
    claimKeys: string[];
}

/**
 * The marks the desk prints for the runs that are ALIVE in this frame.
 *
 * `runs` is typed as the projected row, whose `phrase_key` is optional: `GET /runs` and (since C7)
 * `GET /stories/:id` both send it, while `POST /runs/:id/kill` answers the plain §4.13 record, and the desk says
 * "phrase not named" for those rather than inventing one. The order is fixed — Phrase ①, Phrase ②, Phrase ③, then
 * the unnamed set — so the line cannot reshuffle between refetches.
 *
 * T9 (2026-11-28) — `'narrative'` IS IN THE ITERATED LIST, and it has to be spelled there. The loop below walks a
 * FIXED key list rather than the Map's own keys, which is what keeps the order stable; the cost is that a key the
 * server can send and the list does not name is DROPPED SILENTLY — a live Narrative thread would be counted, grouped
 * and then never printed, which is a missing chip, not a wrong one. `api.ts:RunPhraseKey` (and the server's
 * `contract.ts:RunPhraseKey`) now carry `'narrative'`, so the list carries it too, between Phrase ② and the unnamed
 * set. Its words come from `ALL_STORY_PHRASES` like every other phrase: `Phrase 3 — Narrative`, the rail's own
 * numbering, not a copy of a server string (`projections.ts` deliberately never spells a phrase NAME — it ships the
 * key, and the desk owns the label).
 *
 * R11 (2026-11-29) — THE FIXED LIST IS NOW A PREFIX, NOT THE WHOLE WORLD, and that fixes the drop T9 named. A
 * custom phrase is workspace data, so no fixed list can name its key in advance: the loop walks the PRESET keys in
 * the rail's order first, then every custom the catalog lists (in catalog order), then any key still sitting in the
 * grouping — alphabetically, because a rail line that reshuffled between refetches would be worse than a line in
 * an arbitrary order — and `'unknown'` LAST. Nothing the server attributes is silently dropped again, and a key the
 * desk has no spec for prints its own word rather than "phrase not named": the row DID name a phrase, and the one
 * key that means "no phrase named" is `'unknown'` (and an absent key, filed with it).
 */
export function crewPhraseMarks(
    runs: ProjectedRun[] | undefined,
    /** R11 — the phrase catalog, so a custom thread is attributed by the name the Author gave it. */
    catalog?: PhraseCatalogEntry[] | null
): CrewPhraseMark[] {
    if (runs === undefined || runs === null) return [];

    const live = runs.filter((run) => isLiveRun(run));
    const grouped = new Map<RunPhraseKey, ProjectedRun[]>();

    for (const run of live) {
        // An absent key and `'unknown'` join the same bucket: both mean the rows do not name a phrase.
        const key: RunPhraseKey = run.phrase_key === undefined ? 'unknown' : run.phrase_key;
        const rows = grouped.get(key);

        if (rows === undefined) grouped.set(key, [run]);
        else rows.push(run);
    }

    // Oldest thread first inside a bucket, so the claim keys the tooltip lists are stable across refetches.
    const byAge = (left: ProjectedRun, right: ProjectedRun): number =>
        left.started_at.localeCompare(right.started_at) || left.id.localeCompare(right.id);
    const marks: CrewPhraseMark[] = [];

    // The walk order, built once: presets (the rail's own vocabulary and numbering), then the customs the
    // catalog lists, then anything left over, then the unnamed bucket.
    const presetKeys = ALL_STORY_PHRASES.map((row) => row.key as string);
    const customKeys = railPhraseSpecs(catalog)
        .filter((row) => row.custom === true)
        .map((row) => row.key as string);
    const trailing = [...grouped.keys()]
        .filter((key) => key !== 'unknown' && !presetKeys.includes(key) && !customKeys.includes(key))
        .sort((left, right) => left.localeCompare(right));
    const order = [...presetKeys, ...customKeys, ...trailing, 'unknown'];

    for (const key of order) {
        const rows = grouped.get(key);

        if (rows === undefined) continue;

        // `phraseSpecFor` is the widened union's answer to "what are the words for this key": a preset keeps
        // its numbered rail label, a custom prints its own title with no number, and a key neither knows
        // prints the key the wire sent — never the Summary's name, which is the default R4 retired.
        const spec = key === 'unknown' ? undefined : phraseSpecFor(key, catalog);

        marks.push({
            key,
            // WORKSPACE LABEL (2026-11-30) / T5-C2 — the chip names the phrase a pass belongs to, and a run row
            // carries only `phrase_key` (`projections.ts:runPhraseKeyOf`) — no instance id. So this surface CANNOT
            // resolve a per-instance label, and inventing an association (a per-kind label map, or "whichever row of
            // that kind is focused") would attribute a thread to a row the wire never named. It prints the id
            // fallback of the one naming rule (`phraseTitle`: label when the spec carries one, else the key).
            text: spec === undefined ? (key === 'unknown' ? 'phrase not named' : String(key)) : phraseTitle(spec),
            count: rows.length,
            claimKeys: rows
                .sort(byAge)
                .map((run) => run.work_item_ref ?? '')
                .filter((ref) => ref.length > 0)
        });
    }

    return marks;
}

// ---------------------------------------------------------------------------
// Summary readiness and the Editor's recommendation
// ---------------------------------------------------------------------------

/**
 * U-4's review step: the Summary is reviewable when its goal has passed (the loop has nothing
 * left to improve) or when the Author has already signed it. A locked Summary keeps its tick —
 * the rail should not make a signed artifact look unfinished.
 *
 * THE SAMPLING HALF keeps its own clause set, and its defect check goes through
 * `summaryBlockingFindings`, the SAME read `lockCheck` uses, so the tick and the Accept button can never
 * disagree about which revision a finding sits on (T5).
 *
 * R2 — THE GROUPED BRANCH NOW DELEGATES TO THE GATE ITSELF. The rail's tick and the Accept button used to be
 * two hand-written clause lists over the same rows, which is exactly how they drifted once the clause set
 * changed: findings and open tasks stopped being blockers (T13), and a hand-written copy of the rule would
 * have kept ticking (or refusing) on the strength of a wait the gate no longer has. One call to `lockCheck`
 * IS the agreement, in both directions, and only two cases are decided here rather than by the gate:
 *   - the read has not landed → no tick, whatever the gate would say about zero rows (R-T2/F1, F2), because
 *     the rail must not verdict rows it never received; and
 *   - the Summary is already signed → the tick stands (L-30). The gate's group clauses are switched off for a
 *     locked book precisely because the accept has happened, and a rail that went un-ticked at that point
 *     would tell the Author the signed artifact came apart.
 */
export function summaryReadyForReview(view: StoryViewData): boolean {
    if (storyInSummaryPhase(view) && isGroupSummary(view)) {
        // None of this reads `sampling.active_round`, which is a sampler-pipeline number a grouped Story never
        // runs (U3), and none of it counts findings or queue tasks any more — the accept voids and closes
        // those, so they are neither a wait here nor one in the gate.
        if (!phraseReadLanded(view)) return false;
        if (view.story.summary_locked) return true;

        return lockCheck(view).canLock;
    }

    if (view.story.summary_locked) {
        return true;
    }

    const summary = view.summary;
    const prose =
        summary !== null &&
        summary !== undefined &&
        [summary.premise, summary.promise, summary.theme, summary.tone, summary.ending, summary.world_rules].some(
            (field) => typeof field === 'string' && field.trim().length > 0
        );

    if (!storyInSummaryPhase(view) || !prose || view.goal.failing.length > 0) return false;
    if (summaryHasCompetingRevisions(view)) return false;

    // No selected draft means the round has not settled yet, and there is no winner to hold a defect
    // against; `summaryBlockingFindings` answers the empty case with an empty list.
    return summaryBlockingFindings(view, selectedSummaryRevision(view)).length === 0;
}

function storyInSummaryPhase(view: StoryViewData): boolean {
    return view.story.phase === 'summary';
}

/**
 * The standalone Summary review unit U-13 renders. Only COMPETING drafts are offered: a revision
 * that is already `selected` is the Summary on record, and re-presenting it as a choice would
 * ask the Author to decide something twice. `undefined` when no draft is waiting.
 *
 * T11/F2: a `drafted`/`competing` row from an OLDER round is not an offer either. The loop set it
 * aside when it chose this round's winner, so `POST /revisions/:id/select` is the one thing the Author
 * cannot meaningfully do with it — the same exclusion `work.ts`'s candidates and
 * `records.ts:isSupersededSummaryDraft` apply.
 */
export function summaryRevisionUnit(view: StoryViewData): RevisionUnit | undefined {
    const unit = buildRevisionUnits(view).find((candidate) => candidate.unitKind === 'summary');

    if (!unit) {
        return undefined;
    }

    const context = summaryScopeContext(view);
    const competing = unit.revisions.filter(
        (revision) => isReviewableRevision(revision) && !isSupersededSummaryDraft(view, revision, context)
    );

    return competing.length === 0 ? undefined : { ...unit, revisions: competing };
}

/**
 * The draft the last verdict on THAT DRAFT advanced. The book records a recommendation, not an
 * author, on §4.9; `advance` on a hard pass is the only combination that reads as "take this one".
 * A verdict filed against the unit is deliberately NOT used here: it judges the set, not one
 * overview, and picking a column from it would invent a preference nobody stated.
 */
export function recommendedRevisionId(unit: RevisionUnit | undefined): string | undefined {
    if (!unit) {
        return undefined;
    }

    let best: { id: string; at: string } | undefined;

    for (const revision of unit.revisions) {
        const own = unit.verdictsByRevision[revision.id] ?? [];
        const latest = newestAdvancingVerdict(own);

        if (latest === undefined) {
            continue;
        }

        if (best === undefined || latest.updated_at > best.at) {
            best = { id: revision.id, at: latest.updated_at };
        }
    }

    return best?.id;
}

function newestAdvancingVerdict(verdicts: Verdict[]): Verdict | undefined {
    const advancing = verdicts
        .filter((verdict) => verdict.hard_pass && verdict.recommendation === 'advance')
        .sort((left, right) => left.updated_at.localeCompare(right.updated_at) || left.id.localeCompare(right.id));

    return advancing[advancing.length - 1];
}

// ---------------------------------------------------------------------------
// Phase ①'s flat revision history — Revision 1…N and the findings filed against each
// ---------------------------------------------------------------------------

/**
 * Phase ①'s Summary history is a FLAT list, not a sampling tree:
 *
 *     Summary
 *     - Revision 1
 *     - Revision 2
 *     …
 *     - Revision 6
 *
 * Every round writes three complete drafts (Revision 1, 2, 3), the engine's deterministic selection
 * keeps one (§16.6, D-47 — no Editor picks a column in phase ①), and the drafts it did not keep read as
 * `discarded` history. The rows are never deleted by the rail; the rail is the Author's record of every
 * version tried.
 */
export interface SummaryRevisionEntry {
    revision: Revision;
    /** The rail's 1-based label, in creation order. */
    index: number;
    /** Findings the Critics filed against THIS revision. */
    findings: Finding[];
    /**
     * How each listed finding is scoped, keyed by finding id (T11/F6). The pane needs it because the
     * finding's own refs do not read as prose: a whole-artifact row (`records.ts:findingRevisionScope`
     * answers `artifact`) is a statement about the Summary, and labelling it "on this revision" on every
     * card would put the same sentence under six different drafts. `selected`/`superseded` rows name the
     * draft they are about, and only that card may claim them.
     */
    findingScopes: Record<string, FindingRevisionScope>;
    /** The Editor's verdicts that judged this revision or one of its findings. */
    editorVerdicts: Verdict[];
    /** The Editor's note if this revision won a selection. */
    editorNote?: { note: string; at: string };
    /**
     * Why a `discarded` draft was parked, for the rail's marker and the opened revision (T4/R1).
     *
     * Derived from `Revision.discard_reason` — the explanation the selection commit writes alongside the
     * state. It is TRIMMED, it is read only while the row's state really is `discarded` (a draft a backtrack
     * re-selects keeps its old reason on the record, and this is not a statement about a draft on record),
     * and it is ABSENT when the row carries none, because legacy rows (and blank writes) predate the field:
     * the dashboard may mark a draft as discarded without a reason, but it may never invent one. It is NOT
     * `selection_note` — that one belongs to the draft that WON, and putting it on a loser would present the
     * winner's praise as the loser's fault. The wording stays NEUTRAL ("Discard reason", never "Editor's"):
     * phase ① settles a round by the deterministic selector (§16.6, D-47), so nothing in a phase-① discard
     * is an Editor's sentence.
     */
    discardReason?: string;
}

const SUMMARY_REVISION_PREFIX = 'revision:';

/** The rail ref for one Summary revision. */
export const summaryRevisionRef = (revisionId: string): string => `${SUMMARY_REVISION_PREFIX}${revisionId}`;

/** Reads a rail ref back into the revision id. */
export function parseSummaryRevisionRef(ref: string | undefined): string | undefined {
    if (ref === undefined || !ref.startsWith(SUMMARY_REVISION_PREFIX)) return undefined;

    const id = ref.slice(SUMMARY_REVISION_PREFIX.length);

    return id.length > 0 ? id : undefined;
}

/** The rail's revision selection, resolved against the live rows. */
export function summaryRevisionFocus(view: StoryViewData, selection: StorySelection): SummaryRevisionEntry | undefined {
    if (selection.panel !== 'summary') return undefined;

    const id = parseSummaryRevisionRef(selection.ref);

    return id === undefined ? undefined : summaryRevisions(view).find((entry) => entry.revision.id === id);
}

/** Oldest first, with a stable id tie-break so a refetch never reshuffles the rail. */
function byDraftAge(left: Revision, right: Revision): number {
    return left.created_at.localeCompare(right.created_at) || left.id.localeCompare(right.id);
}

/** Every Summary revision in creation order, with the findings filed against it. */
export function summaryRevisions(view: StoryViewData): SummaryRevisionEntry[] {
    const summary = view.summary;

    if (summary === null || summary === undefined) return [];

    const verdicts = view.verdicts ?? [];
    const runById = new Map<string, Run>(view.runs.map((run) => [run.id, run]));
    // ONE scope read for the whole list (T11/F4): the rail's badges, the pane's rows and their copy, the
    // review tick and `lockCheck`'s blocker count all answer from the same round/draft map, so a finding
    // cannot be a blocker on one surface and invisible on another.
    const context = summaryScopeContext(view);
    const drafts = view.revisions
        .filter((revision) => revision.unit_kind === 'summary' && revision.unit_ref === summary.id)
        .sort(byDraftAge);

    return drafts.map((revision, position) => {
        const draftVerdicts = verdicts.filter((verdict) => verdict.target_ref === revision.id);
        const findingIds = new Set<string>();

        for (const verdict of draftVerdicts) {
            for (const line of verdict.criteria_passed) {
                if (line.finding_ref !== undefined) findingIds.add(line.finding_ref);
            }
        }

        const findings = view.findings
            .filter(
                (finding) =>
                    findingIds.has(finding.id) ||
                    // T5 + T11/F4: the pane's attribution rule IS `findingAppliesToRevision`, the same one
                    // the lock counts blockers with. A whole-artifact row — no refs, or refs that name the
                    // Summary row, a brief or a criterion rather than a draft — is therefore listed HERE
                    // too, on the selected revision, exactly where the Accept button says it is holding
                    // the lock; a row naming another draft is listed on THAT draft and never on the
                    // winner. Neither half may be silently dropped.
                    findingAppliesToRevision(finding, revision.id, summary.id, context)
            )
            .sort((left, right) => left.created_at.localeCompare(right.created_at) || left.id.localeCompare(right.id));

        // The scope rides with the row so the pane's copy is the SAME decision, not a second guess
        // (T11/F6). Only the listed rows are keyed; a retired draft's findings are still visible there.
        const findingScopes: Record<string, FindingRevisionScope> = {};

        for (const finding of findings) {
            findingScopes[finding.id] = findingRevisionScope(finding, context);
        }

        const editorVerdicts = verdicts.filter((verdict) => {
            const run = verdict.run_ref === undefined ? undefined : runById.get(verdict.run_ref);
            const judge = run?.role ?? '';

            if (judge !== 'editor' && !/editor/i.test(verdict.template_ref ?? '')) return false;

            if (verdict.target_ref === revision.id) return true;

            return verdict.criteria_passed.some(
                (line) => line.finding_ref !== undefined && findingIds.has(line.finding_ref)
            );
        });

        // T4/R1: the discard explanation is narrow on purpose, twice over.
        //   - it is read ONLY while the row really is `discarded`: a draft a backtrack re-selects keeps its
        //     old reason on the record, and showing it there would tell the Author this draft is parked when
        //     it is the one on record;
        //   - it is TRIMMED and OMITTED when blank, so a legacy `discarded` row (no field, or a blank write)
        //     yields `undefined` and the surfaces mark the discard without fabricating a reason (L-17).
        const discardReason = revision.state === 'discarded' ? (revision.discard_reason ?? '').trim() : '';

        return {
            revision,
            index: position + 1,
            findings,
            findingScopes,
            editorVerdicts,
            ...((revision.selection_note ?? '').trim().length > 0
                ? { editorNote: { note: (revision.selection_note ?? '').trim(), at: revision.updated_at } }
                : {}),
            ...(discardReason.length > 0 ? { discardReason } : {})
        };
    });
}

// ---------------------------------------------------------------------------
// SUMMARY PHRASE — the group rail's refs and focus (R6 / U2)
//
// A GROUP REF IS A UUID WITH A PREFIX. The rail addresses a group by `summary-group:<uuid>`, so:
//   - the selection survives a phrase refetch, a server restart, and a catalog reorder — the id is the
//     row's identity, and `order`/index is only what the rail displays in that order;
//   - a group that stops existing (a Story switched back to `sampling`, a deleted book) fails
//     `selectionExists` and falls back to the Summary overview instead of opening an empty pane;
//   - the prefix keeps a group ref distinguishable from the legacy `revision:<id>` ref the same panel
//     used before the redesign, so a payload from an older build cannot be read as a group.
// ---------------------------------------------------------------------------

const SUMMARY_GROUP_PREFIX = 'summary-group:';

/** The rail ref for one Summary group. */
export const summaryGroupRef = (groupId: string): string => `${SUMMARY_GROUP_PREFIX}${groupId}`;

/** Reads a rail ref back into the group id; `undefined` for anything that is not a group ref. */
export function parseSummaryGroupRef(ref: string | undefined): string | undefined {
    if (ref === undefined || !ref.startsWith(SUMMARY_GROUP_PREFIX)) return undefined;

    const id = ref.slice(SUMMARY_GROUP_PREFIX.length);

    return id.length > 0 ? id : undefined;
}

/**
 * True once the phrase read has landed for this Story — what separates "loading" from "stale" (U6).
 *
 * R-T2/F1 moved the ANSWER into `story-contract` (as `phraseReadLanded`): the sign-off gate needs the same
 * predicate, and a contract module may not import from the rail's navigation model. The rail keeps reading
 * it as `phraseLoaded`, which is the name its loading line is written against.
 */
export const phraseLoaded = phraseReadLanded;

/** The rail's group selection, resolved against the live rows; `undefined` names no live group. */
export function summaryGroupFocus(view: StoryViewData, selection: StorySelection): PhraseGroupRow | undefined {
    if (selection.panel !== 'summary') return undefined;

    const id = parseSummaryGroupRef(selection.ref);

    return id === undefined ? undefined : phraseGroupById(view, id);
}

/**
 * The rail's children of the Summary phrase: the server's group rows, in composition order, each with
 * the badge the rail paints and the ref it navigates by.
 *
 * NO REVISION ROWS HERE (U2). The old rail listed `Revision 1 … Revision N` because phase ① wrote whole
 * Summary drafts; the group model writes five named parts, so the rail's children are the GROUPS and the
 * revision number belongs in the group's own detail (U3). Archived history is not a rail row either: the
 * projection keeps it as metadata (R2), and a row a reader cannot open would be decoration.
 */
export interface SummaryGroupEntry {
    group: PhraseGroupRow;
    /** The selection ref — `summary-group:<uuid>`. */
    ref: string;
    /** Open findings at the Summary's blocking costs that name this group; 0 draws no badge. */
    blockingFindings: number;
    /** Every open finding that names this group, including the costs the dial tolerates. */
    openFindings: number;
    /** The Writer holds this group's text right now (F8/R4). */
    writerBusy: boolean;
    /** Written at least once: `revision > 0` is the loop's "never written" line (R1). */
    written: boolean;
    /**
     * T3 — the group's LATEST score as an integer percentage, the number the rail row prints at its right
     * end. OPTIONAL rather than `undefined`-valued so an unscored group carries no key at all (a rail row
     * renders this entry's absence as nothing, and a test can pin the shape without a phantom).
     */
    score?: number;
    /**
     * T3 — the percentage the latest score moved from, the second-newest pass. Absent on a group scored
     * once: the rail's tooltip and the pane's `(was …)` line both say nothing rather than `was 0%`, because
     * "never scored" and "scored zero" are different claims.
     */
    previousScore?: number;
    /**
     * R1 — the group's text is locked in: settled content, no revision, void findings. OPTIONAL AND PRESENT ONLY
     * WHEN TRUE, on the rail's own rule for a mark: a row that renders `entry.locked` prints nothing at all when
     * the key is absent, so a book whose payload predates the lock keeps the rail it had — no padlock, and no
     * word in the row's accessible name.
     */
    locked?: boolean;
    /** R1 — who made the lock (`'author'` | `'editor'`), absent when the row names none. Tooltip words only. */
    lockedBy?: PhraseLockActor;
    /**
     * R1 — the revision the lock stands on, the number the rail's tooltip repeats from the pane's badge. Absent
     * when the group is open, for the same reason the two keys above are.
     */
    lockedRevision?: number;
}

export function summaryGroupEntries(view: StoryViewData): SummaryGroupEntry[] {
    return phraseGroups(view).map((group) => ({
        group,
        ref: summaryGroupRef(group.id),
        blockingFindings: groupBlockingFindings(view, group.id).length,
        openFindings: groupOpenFindings(view, group.id).length,
        writerBusy: isGroupWriterBusy(group),
        written: isGroupWritten(group),
        // T3 — read through the contract's selectors, so the rail's number is the SAME read the group pane
        // prints and neither sorts `scores` or rounds it its own way.
        ...(groupScorePercent(group) === undefined ? {} : { score: groupScorePercent(group) as number }),
        ...(groupPreviousScorePercent(group) === undefined
            ? {}
            : { previousScore: groupPreviousScorePercent(group) as number }),
        // R1 — the lock, read through the same selectors the pane's badge uses (`story-contract`), so the rail
        // and the pane cannot disagree about which text is settled or who settled it. Keys are added only for a
        // locked row: the rail renders absence as no mark, exactly as it renders an unscored group as no number.
        ...(isGroupLocked(group)
            ? {
                  locked: true as const,
                  ...(groupLockActor(group) === undefined
                      ? {}
                      : { lockedBy: groupLockActor(group) as PhraseLockActor }),
                  ...(groupLockRevision(group) === undefined
                      ? {}
                      : { lockedRevision: groupLockRevision(group) as number })
              }
            : {})
    }));
}

/**
 * The revision the Summary row carries, for the "final Summary" decision (§6.6).
 *
 * The IMPLEMENTATION moved to `story-contract.ts` (T5): the lock needs the same draft and cannot import
 * this module (story-nav imports story-contract, not the reverse). The name stays re-exported here so
 * every rail/pane call site keeps reading its own module.
 */
export { selectedSummaryRevision };

// ---------------------------------------------------------------------------
// PLOTLINE PHRASE ② — the chapter-entry rail's refs, entries and focus (T-W4)
//
// THE SAME THREE RULES AS THE SUMMARY'S RAIL SECTION ABOVE, and for the same reasons:
//   - A GROUP REF IS A UUID UNDER THE PHRASE'S OWN PREFIX. `plotlines-group:<uuid>` is distinguishable from
//     `summary-group:<uuid>`, so a selection survives a refetch and a reorder, a deleted entry fails
//     `selectionExists` and falls back to the phrase's own pane, and a Summary selection can never be read as a
//     chapter entry on a Story that has both phrases running (which is every grouped book once Phrase ② starts).
//   - THE ROWS ARE THE SERVER'S ENTRY ROWS, in composition order, named by their own titles. The classic
//     `Plotline 1 — <heading>` rows are NOT re-numbered here: they come from `view.plotlines`, they address the §4.3
//     records pane, and the two surfaces are chosen by `story.plotlines_mode`, never by which list happens to be
//     non-empty (L-14: the dashboard does not re-derive a mode from the presence of rows).
//   - EVERY MARK IS A CONTRACT SELECTOR. The badge and the lock word are the same `groupBlockingFindings` /
//     `isGroupLocked` reads the entry pane uses, evaluated through `plotlinesSurfaceView` so Phrase ②'s rows are
//     the rows the selectors resolve — one rule per rule, rail and pane included.
// ---------------------------------------------------------------------------

const PLOTLINE_GROUP_PREFIX = 'plotlines-group:';

/** The rail ref for one Phrase ② chapter entry. */
export const plotlineGroupRef = (entryId: string): string => `${PLOTLINE_GROUP_PREFIX}${entryId}`;

/** Reads a rail ref back into the chapter entry's id; `undefined` for anything that is not a Phrase ② ref. */
export function parsePlotlineGroupRef(ref: string | undefined): string | undefined {
    if (ref === undefined || !ref.startsWith(PLOTLINE_GROUP_PREFIX)) return undefined;

    const id = ref.slice(PLOTLINE_GROUP_PREFIX.length);

    return id.length > 0 ? id : undefined;
}

/** The rail's chapter-entry selection, resolved against the live rows; `undefined` names no live entry. */
export function plotlineGroupFocus(view: StoryViewData, selection: StorySelection): PhraseGroupRow | undefined {
    if (selection.panel !== 'plotlines') return undefined;

    const id = parsePlotlineGroupRef(selection.ref);

    return id === undefined ? undefined : plotlinesEntryById(view, id);
}

/**
 * True when Phrase ②'s rail row has a SURFACE to open: the phrase has started, or its dial is on.
 *
 * WHY NOT `plotlines.length > 0`. The classic records are a different surface (`PlotlinesPane`'s §4.3 view), and the
 * chapter entries only exist once the phrase has started on the grouped pipeline. The rail asks the wire, in the
 * order the wire answers: `story.phrase_started.plotlines` is the projection's read of the phrase row, and
 * `story.plotlines_mode === 'groups'` is the Setting the Author just turned on (whose verb loads the entries). A
 * classic, unstarted book answers false, and the rail then offers the Plotlines row for the records pane it has
 * always offered — it just has no entry rows underneath it.
 */
export function plotlinesRailSurfaceOpen(view: StoryViewData): boolean {
    return plotlinesStarted(view) || isPlotlinesGroups(view);
}

/**
 * The Phrase ② rail's "start" prompt: the Summary is compiled and the phrase has not started, which is the one
 * moment the handoff button is live (its refusal text is the same read — `plotlinesHandoffRefusal`).
 *
 * The rail's mark is deliberately the SAME predicate the pane's control is built from, so a tick that promises a
 * start and a disabled button cannot appear on the same frame.
 */
export function plotlinesReadyToStart(view: StoryViewData): boolean {
    return !plotlinesStarted(view) && summaryIsCompiled(view);
}

/** One Phrase ② rail row: the entry, the ref that opens it, and the marks the rail paints. */
export interface PlotlineRailEntry {
    entry: PhraseGroupRow;
    /** The selection ref — `plotlines-group:<uuid>`. */
    ref: string;
    /** Open findings at the Story's blocking costs that name this entry; 0 draws no badge. */
    blockingFindings: number;
    /** Every open finding that names this entry, including the costs the dial tolerates. */
    openFindings: number;
    /** The Writer holds this entry's contract right now (R4's `writer_busy`, the same flag the route refuses with). */
    writerBusy: boolean;
    /** Written at least once: `revision > 0` is the loop's "never written" line (R1). */
    written: boolean;
    /**
     * The entry's contract is LOCKED IN — settled, not revisable, its findings void. PRESENT ONLY WHEN TRUE, on
     * the rail's own rule for a mark: a row that renders `entry.locked` prints nothing at all when the key is
     * absent, so an unlocked entry keeps the accessible name it had before locks existed on this phrase.
     */
    locked?: boolean;
    /** Who made the lock (`'author'` | `'editor'`), absent when the wire names none. Tooltip words only. */
    lockedBy?: PhraseLockActor;
    /** The revision the lock stands on, for the row's tooltip. Absent when the entry is open. */
    lockedRevision?: number;
}

/**
 * The rail's children of Phrase ② — the chapter entries, in composition order.
 *
 * `[]` for a classic book (no entries exist) and for a read that has not landed; only `phraseDetailReadLanded`
 * tells those apart, which is why the rail renders its own pending/error line rather than an empty phrase
 * (U6's rule, restated for the second phrase). The marks are read through the swapped view so the rail's badge,
 * the entry pane's chips and the phrase's own counts are three readings of one finding-scoping rule.
 */
export function plotlineRailEntries(view: StoryViewData): PlotlineRailEntry[] {
    const surface = plotlinesSurfaceView(view);

    return plotlinesEntries(view).map((entry) => ({
        entry,
        ref: plotlineGroupRef(entry.id),
        blockingFindings: groupBlockingFindings(surface, entry.id).length,
        openFindings: groupOpenFindings(surface, entry.id).length,
        writerBusy: isGroupWriterBusy(entry),
        written: isGroupWritten(entry),
        // The lock, read through the SAME selectors the entry pane's badge uses, so a rail row can never print
        // `Locked` over an entry the pane says is open. Keys are added only for a locked row.
        ...(isGroupLocked(entry)
            ? {
                  locked: true as const,
                  ...(groupLockActor(entry) === undefined
                      ? {}
                      : { lockedBy: groupLockActor(entry) as PhraseLockActor }),
                  ...(groupLockRevision(entry) === undefined
                      ? {}
                      : { lockedRevision: groupLockRevision(entry) as number })
              }
            : {})
    }));
}

/**
 * T6 (2026-11-28) — PHRASE ③'s rail children: the chapter PROSE entries, spelled exactly like Phrase ②'s above.
 *
 * WHY A THIRD REF PREFIX AND NOT A REUSE. Every rail ref is addressed INSIDE one phrase's key namespace, because
 * the rail resolves a ref against one phrase's rows and `selectionExists` has to tell a stale ref from a
 * cross-phrase one (U6). A Narrative chapter entry and the Plotlines chapter entry it was expanded from share a
 * chapter number, a title, and sometimes a `key` (`chapter_2`); only the prefix keeps a click on ③ from resolving
 * against ②'s contracts. The UUID stays the identity — the prefix is the address, never the lookup.
 */
const NARRATIVE_GROUP_PREFIX = 'narrative-group:';

/** The rail ref for one Phrase ③ chapter entry. */
export const narrativeGroupRef = (entryId: string): string => `${NARRATIVE_GROUP_PREFIX}${entryId}`;

/** Reads a rail ref back into the prose entry's id; `undefined` for anything that is not a Phrase ③ ref. */
export function parseNarrativeGroupRef(ref: string | undefined): string | undefined {
    if (ref === undefined || !ref.startsWith(NARRATIVE_GROUP_PREFIX)) return undefined;

    const id = ref.slice(NARRATIVE_GROUP_PREFIX.length);

    return id.length > 0 ? id : undefined;
}

/** The rail's Phrase ③ entry selection, resolved against the live rows; `undefined` names no live entry. */
export function narrativeGroupFocus(view: StoryViewData, selection: StorySelection): PhraseGroupRow | undefined {
    if (selection.panel !== 'narrative') return undefined;

    const id = parseNarrativeGroupRef(selection.ref);

    return id === undefined ? undefined : narrativeEntryById(view, id);
}

/**
 * True when the Narrative rail row has a SURFACE to open: the phrase has started, or its read says the entries are
 * the model. The twin of `plotlinesRailSurfaceOpen`, and it asks the wire the same way — `story.phrase_started.narrative`
 * (the projection's read of the phrase ROW) and the landed read's `mode`, never a row count.
 *
 * THE ANSWER DOES NOT DECIDE WHETHER THE ROW EXISTS — the row is the phase's surface either way — it decides whether
 * the row folds ENTRY CHILDREN. A classic-lane book has no Narrative row (T3's pin #4), so its ③ row opens the
 * classic chapters pane, which lists its own records in the content area; putting those records in the rail too would
 * be the two-lists-once mistake T-W4 already names for Phrase ②.
 */
export function narrativeRailSurfaceOpen(view: StoryViewData): boolean {
    return narrativeStarted(view) || isNarrativeGroups(view);
}

/**
 * The Phrase ③ rail's "open" prompt: the plotlines are signed off, the book is on the chapter-entry lane, and nobody
 * has opened Narrative — the one frame the pane's `Open Narrative` control is live. Same rule as
 * `plotlinesReadyToStart`: the mark and the control's refusal come from ONE predicate (`story-contract.narrativeOpenState`),
 * so a tick promising a verb and a shut button cannot appear on the same frame.
 */
export function narrativeReadyToStart(view: StoryViewData): boolean {
    return narrativeOpenState(view) === 'ready';
}

/** One Phrase ③ rail row: the prose entry, the ref that opens it, and the marks the rail paints. */
export interface NarrativeRailEntry {
    entry: PhraseGroupRow;
    /** The selection ref — `narrative-group:<uuid>`. */
    ref: string;
    /** Open findings at the Story's blocking costs that name this entry; 0 draws no badge. */
    blockingFindings: number;
    /** Every open finding that names this entry, including the costs the dial tolerates. */
    openFindings: number;
    /** The Writer holds this chapter's prose right now (the same `writer_busy` the revise route refuses with). */
    writerBusy: boolean;
    /** Written at least once: `revision > 0` is the loop's "never written" line (R1). */
    written: boolean;
    /** The chapter's prose is LOCKED IN — settled, not revisable, its findings void. Present only when true (the rail's mark rule). */
    locked?: boolean;
    /** Who made the lock (`'author'` | `'editor'`), absent when the wire names none. Tooltip words only. */
    lockedBy?: PhraseLockActor;
    /** The revision the lock stands on, for the row's tooltip. Absent when the chapter is open. */
    lockedRevision?: number;
    /**
     * T3 — the Reader's latest clean mark for this chapter, when the pass has run. `undefined` prints NO percentage,
     * because "never scored" and "scored zero" are different claims (T5's rule, restated for prose).
     */
    score?: number;
}

/**
 * The rail's children of Phrase ③ — the chapter prose entries, in composition order (the order the Plotlines seed
 * declares, which is the order the prose has to be READ in).
 *
 * The marks come from `story-contract.narrativeEntries` and the shared finding/lock/score selectors, evaluated
 * through `narrativeSurfaceView` so the rail's badge, the entry pane's chips and the phrase's own counts are three
 * readings of ONE rule (the T-W4 reason, one phrase over). `[]` for a classic-lane book and for a read that has not
 * landed, and only `narrativeDetailReadLanded` tells those apart — which is why the pane renders its own pending and
 * failed lines rather than an empty phrase (U6).
 */
export function narrativeRailEntries(view: StoryViewData): NarrativeRailEntry[] {
    const surface = narrativeSurfaceView(view);

    return narrativeEntries(view).map((entry) => ({
        entry,
        ref: narrativeGroupRef(entry.id),
        blockingFindings: groupBlockingFindings(surface, entry.id).length,
        openFindings: groupOpenFindings(surface, entry.id).length,
        writerBusy: isGroupWriterBusy(entry),
        written: isGroupWritten(entry),
        ...(isGroupLocked(entry)
            ? {
                  locked: true as const,
                  ...(groupLockActor(entry) === undefined
                      ? {}
                      : { lockedBy: groupLockActor(entry) as PhraseLockActor }),
                  ...(groupLockRevision(entry) === undefined
                      ? {}
                      : { lockedRevision: groupLockRevision(entry) as number })
              }
            : {}),
        // The score is the Reader's mark on the PROSE, which is the number T3's Critic/Reader pass exists to move;
        // the key is added only when a pass has produced one, so an unscored chapter keeps the row it had.
        ...(groupScorePercent(entry) === undefined ? {} : { score: groupScorePercent(entry) as number })
    }));
}

/**
 * True while a Summary round has not settled: drafts are still `drafted`/`competing`, or a Writer is
 * still filling a block.
 *
 * The wording matters after R3: phase ①'s round is settled by the engine's deterministic selection
 * (§16.6, D-47), not by an Editor picking a column, so nothing here waits for a choice that never
 * arrives — it waits for the round to finish.
 */
export function summaryHasCompetingRevisions(view: StoryViewData): boolean {
    const summary = view.summary;

    if (summary === null || summary === undefined) return false;

    const context = summaryScopeContext(view);

    // Pending drafts are not competition yet, but they are still open work: the Summary must not
    // look ready for review while a Writer is still filling its blocks (§4.15). A REVIEWABLE draft of an
    // older round is neither: the loop already chose past it (T11/F2), so it must not hold the tick the
    // settled round has earned (`records.ts:unitsWithCompetingRevisions` makes the same cut).
    return view.revisions.some(
        (revision) =>
            revision.unit_kind === 'summary' &&
            revision.unit_ref === summary.id &&
            (isPendingRevision(revision) ||
                (isReviewableRevision(revision) && !isSupersededSummaryDraft(view, revision, context)))
    );
}

// ---------------------------------------------------------------------------
// The phrases' entries
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// T2 (2026-11-28) — THE WORKSPACE KNOWLEDGE ROWS
//
// WHY THESE READ A FRAME AND NOT `view`. The entries used to be `view.cast`, a slice of the Story
// payload, and every helper below took the Story frame accordingly. The rows are workspace rows now
// (`GET /knowledge`): they belong to no Story, so they arrive in the store's ONE workspace slot
// (`state.ts:workspaceKnowledge`) and every surface that lists them is handed that frame. A helper that
// still took `StoryViewData` here would be the desk implying per-story ownership through the back door —
// and a pane filtering the frame by `story.id` is the exact bug this shape makes impossible.
//
// WHY `undefined` IS ACCEPTED EVERYWHERE. `undefined`/`entries: null` means the read has not landed (or
// refused). The rail then draws no child rows and the pane draws its loading line; neither may say "no
// characters yet", which is the sentence a LANDED, empty surface owns.
// ---------------------------------------------------------------------------

/**
 * One kind's entries, in the order the workspace created them.
 *
 * The order is creation order — the same reason {@link plotlinesInOrder} sorts by `order` and the cast
 * sheet sorted by `created_at`: the sheet is stable, and sorting by title would make a row jump under the
 * Author's hand as soon as someone renamed a subject.
 */
export function knowledgeEntries(
    knowledge: WorkspaceKnowledgeFrame | undefined,
    kind: WorkspaceKnowledgeCategory
): WorkspaceKnowledgeEntry[] {
    const entries = knowledge?.entries;

    if (entries === null || entries === undefined) return [];

    // T11 — FAIL SAFE ON AN UNKNOWN KIND. A server that answers a shelf this build does not know
    // must not crash the rail: `entries[kind]` can be absent at runtime even though the four-kind
    // contract makes it required by type. An absent bucket is "the desk has nothing to show", which
    // is the same shape as an empty array here — the pane still reports "unread" from `entries:null`
    // above, so this branch never claims a missing shelf is empty.
    const bucket = entries[kind];

    if (!Array.isArray(bucket)) return [];

    return [...bucket].sort(
        (left, right) => left.created_at.localeCompare(right.created_at) || left.id.localeCompare(right.id)
    );
}

/**
 * One entry by id, resolved against the frame, or `undefined` when the frame cannot name it.
 *
 * An UNREAD frame answers `undefined` like an absent row, which is why `selectionExists` below asks the
 * read's own landedness first — a ref that names a row the desk has not fetched is not a deleted row.
 */
export function knowledgeEntryById(
    knowledge: WorkspaceKnowledgeFrame | undefined,
    kind: WorkspaceKnowledgeCategory,
    id: string | undefined
): WorkspaceKnowledgeEntry | undefined {
    if (id === undefined) return undefined;

    return knowledgeEntries(knowledge, kind).find((entry) => entry.id === id);
}

/** True when the workspace knowledge read has LANDED (as opposed to being in flight or refused). */
export function knowledgeReadLanded(knowledge: WorkspaceKnowledgeFrame | undefined): boolean {
    return knowledge !== undefined && knowledge.entries !== null && knowledge.entries !== undefined;
}

/** The rail's subdirectory a panel key addresses, or `undefined` for a phrase or a folder. */
export function knowledgeSpecFor(panel: StoryPanelKey): StoryKnowledgeSpec | undefined {
    return STORY_KNOWLEDGE.find((candidate) => candidate.key === panel);
}

/**
 * T6 (2026-12-01) — the cross-kind Research destination a panel key addresses, or `undefined`.
 *
 * The twin of {@link knowledgeSpecFor}: the rail draws its rows from {@link STORY_RESEARCH}, while `selectionTitle`
 * and the directive bar resolve a panel key through this lookup, so the row's words and the title above the pane it
 * opens are one string.
 */
export function researchSpecFor(panel: StoryPanelKey): StoryResearchSpec | undefined {
    return STORY_RESEARCH.find((candidate) => candidate.key === panel);
}

export function plotlinesInOrder(view: StoryViewData): Plotline[] {
    return [...view.plotlines].sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
}

export function chaptersInOrder(view: StoryViewData): Chapter[] {
    return [...view.chapters].sort((left, right) => left.order - right.order || left.id.localeCompare(right.id));
}

/** A phrase has been started when the artifact behind it exists. */
export function phraseStarted(
    view: StoryViewData,
    phrase: StoryPhraseKey,
    knowledge?: WorkspaceKnowledgeFrame
): boolean {
    if (phrase === 'summary') {
        return view.summary !== null;
    }
    if (phrase === 'characters') {
        // T2 (2026-11-28) — the sheet's rows are WORKSPACE entries now, so the answer comes from the
        // knowledge frame, never from the Story payload: the `cast` slice this line used to read is gone
        // with the collection it came from. A frame the desk has not read yet answers `false`, which is the
        // honest half — the desk cannot claim a sheet it has not seen — and the pane's own loading line is
        // what the Author reads in that state, not this predicate.
        return knowledgeEntries(knowledge, 'characters').length > 0;
    }
    if (phrase === 'plotlines') {
        return view.plotlines.length > 0;
    }
    // T6 — PHRASE ③ answers from the PHRASE ROW, not from a row count, and it is deliberately NOT the `chapters`
    // fallthrough below. `view.chapters` are the classic §4.6 records, which the NARRATIVE loop does not write: its
    // chapters are the phrase's own entry rows (`phraseDetail`-shaped prose), so a book whose prose exists as phrase
    // rows and whose classic records were never written would read as "not started" through the fallthrough — and
    // the other way round, a legacy book with old records would claim a phrase the catalog never minted. The
    // projection's row flag is the answer for this phrase, exactly as it is for the rail's ③ row.
    if (phrase === 'narrative') {
        return narrativeStarted(view) || isNarrativeGroups(view);
    }

    return view.chapters.length > 0;
}

/** U-4's title for the content area, resolved from the selection and the records. */
export function selectionTitle(
    view: StoryViewData,
    selection: StorySelection,
    /** T2 — the workspace knowledge frame, the only place a Characters/Locations/Items ref can be named. */
    knowledge?: WorkspaceKnowledgeFrame,
    /**
     * R11 (2026-11-29) — the phrase catalog, the only place a CUSTOM phrase's key can be named. Absent means
     * the read has not landed, and the title still has to say something: an Author who clicked a rail row
     * whose catalog row is unread gets the key they can read in the route, never "The story" (which is the
     * folder fallback and would be a title about a panel they are not on).
     */
    catalog?: PhraseCatalogEntry[] | null
): string {
    // T6 (2026-12-01) — THE CROSS-KIND RESEARCH DESTINATION TITLES ITSELF FIRST. It is checked before the phrase
    // lookup because `StoryPhraseKey` carries arbitrary custom keys (`| (string & {})`) and a catalog row keyed
    // `research-requests` would otherwise let `phraseSurfaceSpec` claim a panel that is not a phrase — the desk would
    // print a phrase title over a requests list. One row, one title, and no request kind is ever implied.
    const researchSpec = researchSpecFor(selection.panel);

    if (researchSpec !== undefined) return researchSpec.title;

    // `ALL_STORY_PHRASES` first — via `phraseSpecFor`, so a key the preset list has no row for resolves
    // against the catalog and a key NEITHER knows still titles itself by its key. A later phase can hand
    // this selection in directly, and a title that fell through to "The story" would be a lie about what is
    // on screen.
    // T5 / T7 C2 — THE INSTANCE THE AUTHOR IS STANDING ON, not the kind. `phraseSpecFor` alone handed every phrase pane
    // a kind-level spec with no `label` on it, so the content area's title could never say what the rail row beside it
    // says. `phraseSurfaceSpec` resolves the row this selection addresses (`StorySelection.phrase`, then the frame's
    // focused row) and falls back to the same kind spec this call used to build — presets, customs and the catalog
    // unread all resolve exactly as before when no instance is in hand.
    const phrase = phraseSurfaceSpec(view, selection.panel, { rowId: selection.phrase, catalog });

    if (phrase !== undefined) {
        // U-25 — the Seed leaf titles through the one helper every surface uses for it, so the rail's row, the pane's
        // heading and this title are literally one call. Byte-identical to the composition below (`entry` was `Seed`),
        // and pinned as such in `story-nav.seed.test.ts`.
        if (isPhraseSeedRef(selection.ref)) return phraseSeedTitle(phrase);

        const entry = selection.ref ? phraseEntryTitle(view, phrase.key, selection.ref, knowledge) : undefined;

        // WORKSPACE LABEL (2026-11-30) / T5-C2 — the heading and the rail row are ONE string: the trimmed per-instance
        // label when the row the Author pressed carries one, and the phrase id (`summary`, `plotlines`, a custom key)
        // when nobody named it. There is no pretty-title fallback left to disagree with the row.
        return entry ? `${phraseTitle(phrase)} · ${entry}` : phraseTitle(phrase);
    }

    // T2 (2026-11-28) — A KNOWLEDGE SUBDIRECTORY KEEPS ITS OWN HEADING WITH NO PHRASE NUMBER. This branch was the
    // supplementary-sheet branch (Characters alone) and it kept the same shape for the same reason: the pane is
    // reachable from the rail's Knowledge section, and a title printing "Phrase 2 — Characters" would re-number a
    // surface the pipeline never signs off. What changed is WHERE THE ROWS COME FROM — the workspace frame, not
    // `view.cast` — so an entry titles itself off the same read the pane lists.
    const knowledgeSpec = knowledgeSpecFor(selection.panel);

    if (knowledgeSpec !== undefined) {
        const entry = knowledgeEntryById(knowledge, knowledgeSpec.key, selection.ref);
        return entry ? `${knowledgeSpec.title} · ${entry.name}` : knowledgeSpec.title;
    }

    const folder = STORY_FOLDERS.find((candidate) => candidate.key === selection.panel);

    if (folder !== undefined) return folder.title;

    // R11 — A PANEL THAT IS NOTHING ON THE DESK'S LISTS IS STILL A PANEL THE AUTHOR CLICKED. Since
    // `StoryPhraseKey` carries arbitrary custom keys, the catalog can be unread (or mid-write) while a custom
    // phrase's rail row exists, and "The story" would name a surface that is not on screen. The key is the
    // honest word: it is the same word the route addresses, and it never claims to be a preset.
    return phraseTitleFor(String(selection.panel));
}

function phraseEntryTitle(
    view: StoryViewData,
    phrase: StoryPhraseKey | StoryPanelKey,
    ref: string,
    /** T2 — the workspace knowledge frame, read by the knowledge branch below. */
    knowledge?: WorkspaceKnowledgeFrame
): string | undefined {
    // U-25 — a Seed ref names itself and nothing else: no phrase number, no `#`, nothing the rail invented. A PHRASE
    // panel titles through `phraseSeedTitle` BEFORE this function is consulted (see `selectionTitle` above), so the
    // caller that still reaches this line is a KNOWLEDGE SUBDIRECTORY: Characters has no Seed row on the rail, and a
    // ref handed in from elsewhere reads as the entry's own title rather than as an unresolved row.
    if (isPhraseSeedRef(ref)) return 'Seed';

    // T2 — the four knowledge panels title their entry off the workspace frame. This branch sits FIRST because the
    // panel keys are the only ones that resolve outside the Story payload, and the `characters` key still falls
    // through the phrase list above for its pane title.
    const knowledgeSpec = knowledgeSpecFor(phrase);

    if (knowledgeSpec !== undefined) {
        return knowledgeEntryById(knowledge, knowledgeSpec.key, ref)?.name;
    }

    if (phrase === 'summary') {
        // R6 — the rail's Summary children are GROUPS, so the opened entry is named by its own title
        // ("Premise"), never by a revision number and never by a label this file invented (U2/U7).
        const groupId = parseSummaryGroupRef(ref);
        const group = groupId === undefined ? undefined : phraseGroupById(view, groupId);

        if (group !== undefined) return group.title;

        // The legacy ref shape, for a selection a sampling-mode book is still holding.
        const id = parseSummaryRevisionRef(ref);
        const entry = id === undefined ? undefined : summaryRevisions(view).find((row) => row.revision.id === id);

        return entry === undefined ? undefined : `Revision ${entry.index}`;
    }
    // T2 — the `characters` branch that used to sit here looked the name up in `view.cast`, and the whole
    // reason it is gone is the reason the knowledge branch above replaced it: the sheet is workspace rows.
    if (phrase === 'plotlines') {
        // T-W4 — TWO REF SHAPES, ONE PANEL. A `plotlines-group:<uuid>` ref is a CHAPTER ENTRY on the grouped
        // pipeline (the row's own title, exactly as a Summary group names itself); a bare uuid is a §4.3 plotline
        // record on a classic book, which keeps the `Plotline N — <heading>` label this panel has always printed.
        // The prefix decides, never the question of which list happens to be non-empty: the mode is the Setting's
        // answer, and a ref invented by one surface cannot resolve against the other's rows.
        const entryId = parsePlotlineGroupRef(ref);
        const entry = entryId === undefined ? undefined : plotlinesEntryById(view, entryId);

        if (entry !== undefined) return entry.title;

        const plotline = view.plotlines.find((candidate) => candidate.id === ref);
        return plotline ? `Plotline ${plotline.order}${plotline.heading ? ` — ${plotline.heading}` : ''}` : undefined;
    }
    // T6 — Phrase ③'s child names ITSELF, the row's own title as the wire sent it ("Chapter 2 — The Salt Road"),
    // which is what keeps a rail row, an entry pane and the content title describing one chapter three ways. The
    // classic `chapters` branch below is a different list (§4.6 records addressed by bare uuid) and keeps its
    // `Chapter N — <title>` composition, so the two phase-③ surfaces still title their own rows.
    if (phrase === 'narrative') {
        const entry = narrativeEntryById(view, parseNarrativeGroupRef(ref));

        if (entry !== undefined) return entry.title;
        // THE CLASSIC LANE FALLS THROUGH. Its ③ rows are §4.6 chapters addressed by bare uuid — the same rows the
        // `chapters` panel titles — so the composition below is the honest name for them and this panel does not
        // invent a second one. A prefixed ref that names no prose row falls through too and titles nothing, which is
        // the stale-ref state the caller's own guard already routes to the overview.
    }
    const chapter = view.chapters.find((candidate) => candidate.id === ref);
    return chapter ? `Chapter ${chapter.order} — ${chapter.title}` : undefined;
}

/** Whether the small entry point named by the selection still exists (a deletion falls back). */
export function selectionExists(
    view: StoryViewData,
    selection: StorySelection,
    /**
     * T2 — the workspace knowledge frame. A knowledge ref addresses a WORKSPACE row, so it resolves
     * against the frame and never against the Story payload; without the frame the desk has not read the
     * surface it is being asked about, and the U6 rule below says what to do with that.
     */
    knowledge?: WorkspaceKnowledgeFrame
): boolean {
    if (selection.ref === undefined) {
        return true;
    }

    // U-25 — the Seed row is SYNTHETIC, and it is the one rail child that is never a deletable record: Phrase ①'s
    // Seed is the Story's `idea` field and Phrase ②'s is its phrase row, so there is no list to resolve it against
    // and no state (not yet started, read in flight, read failed) in which the row would be a lie. It has to be
    // accepted here or `StoryView.tsx`'s stale-ref guard replaces the selection and the Seed row silently opens the
    // Overview instead of its own pane.
    if (isPhraseSeedRef(selection.ref)) {
        return true;
    }

    if (selection.panel === 'summary') {
        const groupId = parseSummaryGroupRef(selection.ref);

        if (groupId !== undefined) {
            // U6's stale-ref rule, stated honestly in both directions: until the phrase read has landed the
            // dashboard cannot tell a deleted group from one it has not seen yet, so the selection is kept
            // and the pane shows its loading state. Once the read HAS landed and the UUID is not among the
            // rows, the group is gone (a Story switched back to `sampling`, a re-import) and the selection
            // falls back to the Summary overview rather than opening an empty pane.
            if (!phraseLoaded(view)) return true;

            return phraseGroupById(view, groupId) !== undefined;
        }

        const id = parseSummaryRevisionRef(selection.ref);

        return id !== undefined && summaryRevisions(view).some((entry) => entry.revision.id === id);
    }
    // T2 (2026-11-28) — THE THREE KNOWLEDGE PANELS RESOLVE AGAINST THE WORKSPACE FRAME, not against the
    // Story payload (this branch used to ask `view.cast`, and the slice is gone with the collection). The
    // U6 rule applies to them exactly as it does to a Summary group above: while `GET /knowledge` is still
    // out, the desk cannot tell a deleted entry from one it has not seen, so the selection STANDS and the
    // pane shows its loading line. Once the read HAS landed and the id is not among that kind's rows, the
    // row is gone — research retracted it, or a merge folded it into a sibling — and the pane falls back to
    // its subdirectory instead of opening an empty card.
    const knowledgeSpec = knowledgeSpecFor(selection.panel);

    if (knowledgeSpec !== undefined) {
        if (!knowledgeReadLanded(knowledge)) return true;

        return knowledgeEntryById(knowledge, knowledgeSpec.key, selection.ref) !== undefined;
    }
    if (selection.panel === 'plotlines') {
        // T-W4 — the chapter-entry ref resolves against the PHRASE's rows, and it stays alive while the read is
        // still in flight (the same U6 rule as a Summary group: an unread entry is not a deleted entry). A bare
        // uuid is a classic §4.3 record and keeps resolving against `view.plotlines`.
        const entryId = parsePlotlineGroupRef(selection.ref);

        if (entryId !== undefined) {
            if (view.phraseDetail === undefined || view.phraseDetail === null) return true;

            return plotlinesEntryById(view, entryId) !== undefined;
        }

        return view.plotlines.some((plotline) => plotline.id === selection.ref);
    }
    // T6 — Phrase ③'s entry ref, resolved against the NARRATIVE read with the same U6 rule: while that read is on
    // its way the shell cannot tell a deleted chapter from one it has not seen, so the selection stands and the pane
    // shows its loading line. A ref that lands on a row the read does not carry falls back to the phrase's own
    // overview — and it can only land on Phrase ③'s rows, because the prefix is part of the address (a Plotlines
    // chapter and its prose twin share a title and often a `key`, and the UUID tie-broken by prefix is what stops one
    // opening inside the other).
    if (selection.panel === 'narrative') {
        const entryId = parseNarrativeGroupRef(selection.ref);

        if (entryId !== undefined) {
            if (view.narrativeDetail === undefined || view.narrativeDetail === null) return true;

            return narrativeEntryById(view, entryId) !== undefined;
        }

        // A BARE REF IS A §4.6 CHAPTER, and the rail really does put those refs here: on the classic lane the ③ row's
        // children ARE the chapter records (`StoryOutline`'s narrative branch), because that book's phase 3 has no
        // prose entries to list. Refusing them would make every classic-lane ③ row fall back to the pane's own
        // overview the moment it was clicked — the same "the row I just pressed is not the pane I got" defect the
        // stale-ref guard exists to prevent, in the wrong direction. It resolves against `view.chapters`, the identical
        // rule the `chapters` panel below uses, so the two routes can never disagree about which chapter is live.
        return view.chapters.some((chapter) => chapter.id === selection.ref);
    }
    if (selection.panel === 'chapters') {
        return view.chapters.some((chapter) => chapter.id === selection.ref);
    }

    return true;
}

// ---------------------------------------------------------------------------
// Attention — what the rail highlights, and what the directive bar addresses
// ---------------------------------------------------------------------------

/** The tone a rail highlight uses: a wait is calm, a stall is urgent, leftovers are finished. */
export type StoryAttentionTone = 'awaiting' | 'stalled' | 'finished';

/** One place in the rail that needs the Author. */
export interface StoryAttention {
    panel: StoryPanelKey;
    ref?: string;
    label: string;
    tone: StoryAttentionTone;
}

/**
 * The phrase the loop is currently in, as the RAIL's own key.
 *
 * T9 (2026-11-28) — `'chapters'` maps to `'narrative'`, and that is not a rename of the phase word. The loop's
 * `story.phase` has three values (`shared/phrase.ts` / §4.4: `summary`, `plotlines`, `chapters`), and the rail has
 * three numbered rows (`summary`, `plotlines`, `narrative`). They are the same three stages named from two systems,
 * and the rail's ③ row is the NARRATIVE phrase's surface on BOTH lanes — the prose entries on the chapter-entry lane,
 * the §4.6 chapter records on the classic lane (`StoryOutline`'s ③ children branch). Before T9 a phase-③ `stalled`
 * or `phase_signoff` mark was filed under `'chapters'`, a panel the rail no longer prints a row for, so "the prose
 * needs you" lit NOTHING while Summary and Plotlines lit normally.
 */
function currentPhrase(story: StoryViewData['story']): StoryPhraseKey {
    return story.phase === 'chapters' ? 'narrative' : story.phase;
}

/**
 * ONE phase-③ attention mark, addressed to the lane that actually owns the rail's ③ rows.
 *
 * WHY A REF IS NOT ALWAYS SAFE. `attentionFor` matches on panel AND ref, and a child row is marked only by the ref
 * the rail itself prints (`StoryOutline:750`). The ③ row's children are §4.6 chapter ids ONLY on the classic lane;
 * on the chapter-entry lane they are `narrative-group:<uuid>` prose rows, and on a grouped book that has not been
 * handed over there are no record rows at all. A finding's or an Idea's `target_ref` is a CHAPTER row id in every
 * lane, so keeping it verbatim on the entry lane would strand the mark — no rail row would carry it, neither the
 * header nor a child — which is the "a mark nobody can see" failure mode. Dropping the ref there lights the ③
 * header instead, which is the honest answer: phase ③ needs you, and the pane lists the chapters itself.
 *
 * THE CONDITION IS `StoryOutline`'s OWN TERNARY, in the same order and off the same two predicates, so the rail's
 * rows and this mark can never disagree about which lane is live.
 */
function narrativeAttention(
    view: StoryViewData,
    mark: { ref?: string; label: string; tone: StoryAttentionTone }
): StoryAttention {
    // The chapter records ARE the rail's rows exactly when neither prose lane is in charge: not the Narrative
    // surface (the entries own ③), and not a grouped Plotlines book (its ③ pane is the Open card until handoff).
    const chaptersAreRailRows = !narrativeRailSurfaceOpen(view) && !isPlotlinesGroups(view);
    const ref = chaptersAreRailRows ? mark.ref : undefined;

    return {
        panel: 'narrative',
        ...(ref === undefined || ref.length === 0 ? {} : { ref }),
        label: mark.label,
        tone: mark.tone
    };
}

// ---------------------------------------------------------------------------
// R10 (2026-11-29) — WHICH PHRASE a FINDING belongs to
//
// THE SURFACE MOVED, SO THE MARK HAS TO MOVE WITH IT. A finding is a claim about one phrase's artifact, and
// the desk used to answer "where is it broken?" with a story-level Findings folder that listed every phrase's
// rows in one pile. The panes now list their own rows (`PhraseFindings`, `story-folders.tsx:329`, mounted at
// `StoryView.tsx:728` and filtered by `phrase_key`), so a rail mark pointing at a folder that no longer
// exists would be a highlight with nothing to light.
//
// WHY A ROW WITHOUT A USABLE KEY STILL GETS A PANEL. The wire carries `phrase_key` on every finding row, but
// two states survive in the desk's own frames: a row recorded before the field existed, and a row naming the
// CLASSIC phase (`chapters`), which is a panel the rail prints no row for. Both fall to the phrase the loop
// is in — `currentPhrase`, the same mapping the stalled and sign-off marks already use — because "the loop
// that is running has work waiting" is true and clickable, where "no mark at all" is invisible.
// ---------------------------------------------------------------------------

/** The rail panel a finding's `phrase_key` addresses, with the fallback above. */
function findingPanel(view: StoryViewData, finding: Finding): StoryPhraseKey {
    const key = typeof finding.phrase_key === 'string' ? finding.phrase_key.trim() : '';

    // `'chapters'` is phase ③'s CLASSIC panel; the rail's ③ row (`narrative`) is the one that reaches the
    // records too, so the mark lands where a click can go (T9's mapping, one object over).
    if (key === 'chapters') return 'narrative';
    if (key.length === 0) return currentPhrase(view.story);

    return key;
}

/**
 * The rows that need the Author, grouped by the phrase that owns them, in first-seen order.
 *
 * First-seen rather than sorted: the rail reads these marks in the order the rows arrive, and an alphabetical
 * sort would move a phrase's chip between refetches whenever a custom phrase was renamed.
 */
function findingsByPanel(view: StoryViewData, findings: Finding[]): Map<StoryPhraseKey, Finding[]> {
    const grouped = new Map<StoryPhraseKey, Finding[]>();

    for (const finding of findings) {
        const panel = findingPanel(view, finding);
        const rows = grouped.get(panel);

        if (rows === undefined) grouped.set(panel, [finding]);
        else rows.push(finding);
    }

    return grouped;
}

/**
 * The ONE panel a Story-level finding hold lights: the phrase with the most approval work, ties to the first
 * one seen. `pending_kind` is a fact about the whole book (`finding_approval`, `drained`) and the rail can only
 * light one row per mark, so the desk picks the phrase the queue is actually waiting on rather than lighting
 * every phrase in the book — and when no row is attributable, `findingPanel`'s fallback puts it on the phase
 * the loop is in, which is the phrase the Author is standing in.
 */
function findingsPanel(view: StoryViewData): StoryPhraseKey {
    const grouped = findingsByPanel(
        view,
        view.findings.filter((finding) => ['unconfirmed', 'confirmed', 'approved'].includes(finding.state))
    );

    let best: StoryPhraseKey = currentPhrase(view.story);
    let bestCount = 0;

    for (const [panel, rows] of grouped) {
        if (rows.length > bestCount) {
            best = panel;
            bestCount = rows.length;
        }
    }

    return best;
}

/**
 * EVERY FINDING OF ONE PHRASE, in the order the wire sent them — the filter the phrase panes list and the
 * rail's per-phrase counts both read, so a pane and a badge can never disagree about what is open on ②.
 *
 * WHY THE FILTER IS THE KEY AND NOT THE TARGET. A finding's `target_ref` names a chapter, a plotline or a
 * group, and resolving those back to a phrase is a second derivation the desk would have to keep in step with
 * the server's; `phrase_key` IS the server's answer, shipped on the row (`api.ts` mirrors it as
 * `types.ts:Finding.phrase_key`). An empty or absent key reads as UNSCOPED and joins every phrase's list,
 * because a claim nobody attributed is nobody's and hiding it would make it unanswerable.
 */
export function phraseFindings(view: StoryViewData, phraseKey: StoryPhraseKey): Finding[] {
    return view.findings.filter((finding) => {
        const key = typeof finding.phrase_key === 'string' ? finding.phrase_key.trim() : '';

        if (key.length === 0) return true;

        return key === phraseKey || findingPanel(view, finding) === phraseKey;
    });
}

/**
 * Everything the rail should highlight. This is the inverse of the old Stories-panel row: the row says only THAT
 * something waits, and the detail of *where* lives on the rail the Author is about to use. A record can add
 * attention even when `pending_kind` names a different hold — an open finding is still open while the Story waits
 * on a sign-off. C6 (2026-11-29) adds the negative half of that rule: a hold the Author owes NOTHING for
 * (`idea_selection`) earns no rail mark, because a mark is an invitation to press something.
 */
export function storyAttention(view: StoryViewData): StoryAttention[] {
    const { story } = view;
    const items: StoryAttention[] = [];
    const add = (item: StoryAttention): void => {
        if (!items.some((existing) => existing.panel === item.panel && (existing.ref ?? '') === (item.ref ?? ''))) {
            items.push(item);
        }
    };
    // C6 (2026-11-29) — THE IDEA MARK IS GONE, and with it the ordering trick it needed. `pending_kind:
    // 'idea_selection'` used to light the current phrase's rail row with "pick an Idea", and the Ideas FOLDER that
    // press used to lead to is gone from the desk: the row opened a phrase pane that lists no Ideas, so the Author
    // arrived at a screen with nothing to pick — a dead end dressed up as a to-do. The loop makes this selection by
    // itself now: `server/loop/status.ts` no longer produces the value at all (C4 — "the tray no longer holds the
    // OFFER"), `shared/types.ts:66-71` keeps it only so a stored row still parses, and there is no Idea screen on
    // the desk to reach — not the folder, not a mark, and not the queue, which stopped publishing idea rows in the
    // same change (`server/api/projections.ts:queueItems`). A mark that points at a screen with nothing to press is
    // the defect class R10 removed for Findings, so this hold answers with no mark at all.
    // The mark used to be DEFERRED — appended after every other mark, because it would otherwise win its phrase's
    // row against a mark the Author can act on ("2 findings to approve" losing to "pick an Idea"). With the mark
    // gone the deferral has nothing to defer, and the chain below is the whole rule: a stall outranks a sign-off,
    // and a sign-off outranks an approval.
    if (story.pending_kind === 'stalled') {
        add({ panel: currentPhrase(story), label: 'stuck', tone: 'stalled' });
    } else if (story.pending_kind === 'phase_signoff') {
        add({ panel: currentPhrase(story), label: 'sign off', tone: 'awaiting' });
    } else if (story.pending_kind === 'finding_approval') {
        // R10 — the hold lights the PHRASE whose findings are waiting, not a story-level folder. The rail
        // has no Findings row any more, and a mark on a panel that draws no row is an invisible mark.
        add({ panel: findingsPanel(view), label: 'approve findings', tone: 'awaiting' });
    } else if (story.pending_kind === 'drained') {
        add({ panel: findingsPanel(view), label: 'leftovers', tone: 'finished' });
    }

    const findings = view.findings.filter(
        (finding) =>
            finding.state === 'confirmed' &&
            !(story.auto_approve ?? []).includes(finding.cost) &&
            // Phase ①'s minor/taste notes are recorded, not approval work (the Summary bar is
            // critical/major). Later phases keep the full dial.
            !(story.phase === 'summary' && (finding.cost === 'minor' || finding.cost === 'taste'))
    );
    if (findings.length > 0) {
        // R10 — ONE MARK PER PHRASE THAT HAS APPROVAL WORK, and the count says so about THAT phrase. The
        // story-level Findings folder used to hold the whole queue in one line; with the rows living inside
        // their phrase panes, an Author scanning the rail needs to know WHICH loop is waiting, and a
        // finding that names no phrase lands on the phase the loop is in (`findingsPanel`) rather than on a
        // panel nobody can click.
        // U4 — and THAT PHRASE means the ROW the mark is drawn on, not the kind: the count below is cut to the
        // focused instance by `story-contract.findingsForPhraseInstance`, the one filter every findings surface
        // reads. The per-CHAPTER marks under it stay chapter-addressed on purpose: a chapter row is a record of
        // this Story, not of one instance, and the pane it opens does the instance cut itself.
        for (const [panel, rows] of findingsByPanel(view, findings)) {
            // U4 (2026-11-29) — THE COUNT IS THE FOCUSED INSTANCE'S, not the kind's. `StoryOutline.tsx:1102` paints
            // this mark on the FOCUSED row only ("attention is a read of THIS frame's rows"), and since U2 a kind
            // has several live rows — so a mark reading "3 findings to approve" on `Summary 2` while two of them
            // are Summary 1's is a number over a list the Author cannot open. `focusedPhraseInstanceId` answers the
            // row this very mark is drawn on, and `findingsForPhraseInstance` keeps every row that names no
            // instance, which is the whole pre-instance list on a book that has never had a second Summary.
            const scoped = findingsForPhraseInstance(rows, focusedPhraseInstanceId(view, panel));

            if (scoped.length === 0) continue;

            add({
                panel,
                label: `${scoped.length} finding${scoped.length === 1 ? '' : 's'} to approve`,
                tone: 'awaiting'
            });
        }

        // The chapters the findings point at are the ones the Author will have to reopen; mark
        // them in the rail too, so "where" is visible without opening the Findings folder. T9 — the
        // panel is phase ③'s RAIL row (`narrative`), not `'chapters'`: the chapter a finding names is
        // reachable from the ③ row on both lanes, and `'chapters'` is a panel the rail prints no row for.
        for (const finding of findings) {
            for (const ref of [finding.target_ref, ...(finding.related_refs ?? [])]) {
                if (view.chapters.some((chapter) => chapter.id === ref)) {
                    add(narrativeAttention(view, { ref, label: 'open finding', tone: 'awaiting' }));
                }
            }
        }
    }

    // WORKSPACE (2026-11-29) — THE IDEA BACKLOG NO LONGER LIGHTS THE RAIL. The `ideas` folder was where an
    // undecided Idea sat, and `IdeasTray` was the screen that listed them; both are gone from the product, and so is
    // the last surface that claimed to answer one — the queue's idea row, deleted with the server's C4 change
    // (`server/api/projections.ts:queueItems` publishes no idea items). A count mark on a phrase row promised a list
    // the pane under it does not print. C6 (2026-11-29)
    // finished the rule at the other end of the same reasoning: the `pending_kind:'idea_selection'` hold above no
    // longer draws a mark either, so NO Ideas state lights the rail any more — every mark that stays names work the
    // Author can actually do on the pane under it.
    const context = summaryScopeContext(view);
    // R6 — in the GROUP model a Summary draft row is a legacy artifact, not a round in flight: the loop
    // writes group revisions, and no engine selection is pending on a whole-Summary draft. So the chip that
    // told the Author to wait for the winner is turned off for a grouped book, and the group rows below
    // carry the real work instead. (A `sampling`-mode Story keeps the chip exactly as it was.)
    const summaryDrafts = isGroupSummary(view)
        ? []
        : view.revisions.filter(
              (revision) =>
                  revision.unit_kind === 'summary' &&
                  isReviewableRevision(revision) &&
                  // T11/F2: a draft from a round the loop has already settled is not a round in flight, so
                  // it earns no chip — the rail would point at a selection that has already happened.
                  !isSupersededSummaryDraft(view, revision, context)
          );
    if (summaryDrafts.length > 0) {
        // PHASE ① COPY ONLY (T5 / R3, §16.6 + D-47). An open Summary draft is a round that has not
        // settled, and in phase ① NOTHING asks the Author or an Editor to settle it: the engine picks the
        // winner deterministically (fewest critical → fewest high → fewest total → earliest, §6.5) once
        // every draft has its screening set (§16.1 job 4). "choose a draft" pointed at a decision that
        // never arrives, which is the half of the reported contradiction the rail still carried.
        // A `competing`/`drafted` Summary row in a LATER phase is a pre-§16.6 legacy row whose Editor
        // really does apply `selection_rules` (§16.8 supersedes them for phase ① only), so its wording
        // is untouched.
        add({
            panel: 'summary',
            label: story.phase === 'summary' ? 'engine selects a draft' : 'choose a draft',
            tone: 'awaiting'
        });
    }

    // R6 / U5 — WORK MARKS ON THE GROUP ROWS. A finding that names a group is that group's business, and the
    // rail says which group without the Author opening the Findings folder: the badge is the count, this mark
    // is the "come here". A live Writer is NOT attention — it is the crew working, and the row shows it in its
    // own words — and a `fixed` finding never reaches here, because the phrase rows it returns are scoped and
    // resolved, and R3 closes the row once every targeted group has answered it.
    //
    // WHY THE LABEL CARRIES NO NUMBER: a group row is the first rail row that can carry BOTH a findings badge
    // and an attention mark, and an accessible name is built by concatenating them. "1 open Critical or Major
    // finding" plus "1 open finding on Premise" makes a reader hear the same count twice, and the group title
    // again, on a row whose visible label already says which group it is. The count is the badge's job — it
    // carries the number AND what the number means — so this mark says only the direction the count is pointing
    // at, which is the part the badge cannot spell.
    if (isGroupSummary(view)) {
        for (const group of phraseGroups(view)) {
            const blocking = groupBlockingFindings(view, group.id);

            if (blocking.length === 0) continue;

            add({
                panel: 'summary',
                ref: summaryGroupRef(group.id),
                label: 'open findings to answer',
                tone: 'awaiting'
            });
        }
    }

    if (view.completion_preview && story.status !== 'completed') {
        // T9 — the completion proposal is phase ③'s sign-off, so it belongs on the rail row that OWNS phase ③.
        // No ref: the proposal is the book, not one chapter, and the pane prints it above its own list.
        add(narrativeAttention(view, { label: 'completion proposed', tone: 'finished' }));
    }

    return items;
}

/**
 * The attention item, if any, that belongs to one rail entry.
 *
 * U-25 — A SEED ROW IS NEVER MARKED. `storyAttention` only ever names records a person owes work on (a group with
 * open findings, a chapter a finding points at), and a Seed is pinned truth nobody can answer, so no item carries
 * `phraseSeedRef()` and this lookup answers `undefined` for it — the rail renders the row with no dot and no
 * tooltip rather than falling through to the phrase's own mark.
 */
export function attentionFor(
    view: StoryViewData,
    panel: StorySelection['panel'],
    ref?: string
): StoryAttention | undefined {
    return storyAttention(view).find((item) => item.panel === panel && (item.ref ?? undefined) === ref);
}

// ---------------------------------------------------------------------------
// The directive bar's focus
// ---------------------------------------------------------------------------

/**
 * What the Author is looking at, in the terms the Editor's brief needs. `refs` are the artifact
 * rows the direction is about; the server resolves them one hop wider (dependents), so the Editor
 * receives the focused Summary/chapter/plotline even when the sentence itself never names it.
 */
export interface DirectiveFocus {
    /** The bar's label, e.g. "Summary → Editor" or "Chapter 3 — The Water Line → Editor". */
    label: string;
    /** The sentence it is talking about, e.g. "the Summary" or "this chapter". */
    target: string;
    placeholder: string;
    refs: string[];
    /**
     * WORKSPACE REQUEST (2026-11-30) — when this is set, the bar's one input is NOT a directive to the
     * Editor: it is a request for this knowledge kind, and the press files it with the Researcher
     * (`POST /knowledge/requests`). The pane used to carry its own "Ask the Researcher" form; the bar is
     * that form now, and this field is how the bar knows to route the line there rather than to the Editor.
     */
    knowledge?: WorkspaceKnowledgeCategory;
    /**
     * R3 (2026-12-01) — THE CROSS-KIND RESEARCH REQUESTS COMPOSER. When true, the bar's input is a general
     * knowledge request: it calls `store.requestKnowledge` without a shelf, the store infers the shelf from the
     * question, and the bar offers an "Auto — infer from the question" selector for an explicit override.
     *
     * WHY A SEPARATE FLAG AND NOT `knowledge`. `knowledge` is the WIRE kind of one shelf, and every consumer of
     * it — the shelf press, `target_id` routing, the `POST /knowledge/requests` body — expects exactly one of the
     * four categories. This view spans all four, so putting a category here would either invent a shelf the
     * Author did not choose or leave the field `undefined` and be mistaken for "not a knowledge focus". A boolean
     * says what the view is without pretending to know which shelf the question belongs to.
     */
    genericKnowledgeRequest?: boolean;
    /**
     * T11 — THE ENTRY THE REQUEST IS ABOUT, when the rail has one open.
     *
     * It is the `target_id` half of the exact `(kind, target_id)` address, and it is set ONLY when the
     * selected ref resolves to a row in the loaded frame. A shelf-level request (no ref, a stale ref,
     * or an unread frame) has no target, and the press omits the key entirely rather than sending the
     * selected string as an id the frame never proved.
     */
    target_id?: string;
    /**
     * SEED-ONE-PRESS (2026-11-30) — THE SEED THIS BAR IS STANDING ON HAS NOT BEEN WRITTEN YET. R4's defect was an
     * affordance problem, not a wording one: with a phrase's Seed leaf open and no Seed in it, the bottom composer
     * looked like the input for that Seed (a textarea, labelled "... → Seed → Editor") while the press that actually
     * starts the phrase sat above it. So the focus object says which frame this is, and the bar stands down.
     *
     * IT IS SET ONLY ON A WITNESSED `false`. `api.ts:phrase_started` is optional by the additive-field convention,
     * and an absent flag is an OLDER PAYLOAD rather than an unstarted phrase — inventing `false` there would disable
     * a composer on a book the desk cannot read, which is the same class of defect as a control that lies (U-16).
     */
    seedPending?: boolean;
}

/** The slices the directive bar reads; the raw `getStory` payload satisfies it too (plus the phrase read, R6).
 * T-W4 adds `phraseDetail` as an OPTIONAL slice: a Phrase ② chapter entry is addressed by its uuid, which only the
 * Phrase ② read carries, and a bar that has not fetched that read simply keeps addressing the plotline set.
 * T6 adds `narrativeDetail` for the same reason one phrase later: a Narrative chapter entry is addressed by the
 * prose row's uuid, and a bar on a book whose Phrase ③ read has not landed keeps addressing the chapter set it can
 * see rather than inventing a row. Both stay OPTIONAL — the shell hands this bar the raw Story payload plus whatever
 * phrase reads have arrived, and an unfetched read is a frame state, not a defect.
 *
 * T2 (2026-11-28) SWAPS `cast` FOR THE WORKSPACE KNOWLEDGE FRAME, and the swap is the whole change: the three
 * knowledge panels address a WORKSPACE row, so a bar that wants to name the Characters entry the rail has open reads
 * it off the same frame the pane lists — it does not get a per-Story cast list back. The frame stays OPTIONAL: an
 * unfetched read costs the bar one name in the label, exactly as an unfetched phrase read costs one entry ref.
 *
 * T4 (2026-11-29) ADDS `phrases` FOR THE SAME REASON T-W4 ADDED A PHRASE READ: a custom phrase's panel key is a
 * string only `GET /phrases` knows, so a bar that has to title a custom row reads it off the same catalog the rail
 * lists. It stays OPTIONAL — with the read not landed the bar prints the key (`phraseTitleFor`), which is the word
 * the route addresses anyway, rather than inventing a title. */
export type DirectiveFocusView = Pick<StoryViewData, 'story' | 'summary' | 'plotlines' | 'chapters' | 'phrase'> &
    // SEED-ONE-PRESS (2026-11-30) — `phrase_started` is the third OPTIONAL slice, and for the same reason as the two
    // reads above it: the question "has this phrase been started?" is answered by the projection, and a bar built
    // from a payload without the field keeps the behaviour it always had rather than guessing.
    Partial<Pick<StoryViewData, 'phraseDetail' | 'narrativeDetail' | 'phrase_started'>> & {
        knowledge?: WorkspaceKnowledgeFrame;
        phrases?: PhraseCatalogEntry[] | null;
    };

/** The focus the directive bar should show for the rail's current selection. */
export function directiveFocus(view: DirectiveFocusView, selection: StorySelection): DirectiveFocus {
    // T6 (2026-12-01) / R3 (2026-12-01) — THE RESEARCH REQUESTS VIEW HAS NO SINGLE KNOWLEDGE KIND, so its bar is a
    // GENERIC KNOWLEDGE REQUEST COMPOSER, not a request for one shelf and not a directive to the Editor. The rules
    // that make this the honest answer, and not a placeholder:
    //   - NO `knowledge` FIELD. That field names one wire kind (`characters`/`locations`/`items`/`skills`), and this
    //     view spans all four. The `genericKnowledgeRequest` flag tells the bar to call `store.requestKnowledge`
    //     without a shelf; the store infers the shelf from the question or refuses and asks the Author to choose.
    //     It also must NOT fall through to the shelf branches below, which would silently default the view to
    //     whichever kind the branch order reached first — the "Location Request" lie this branch exists to prevent.
    //   - NO REFS. The list is not one artifact row, and a request that named every request id would be addressed to
    //     rows the Researcher does not research. The question the Author types is about the workspace's knowledge
    //     generally; the shelf selector in the bar is the explicit override when inference would be a guess.
    // Checked FIRST: `StoryPhraseKey` accepts arbitrary keys, so a catalog row keyed `research-requests` would
    // otherwise let the custom-phrase branch near the foot of this function claim the view.
    const researchSpec = researchSpecFor(selection.panel);

    if (researchSpec !== undefined) {
        return {
            label: 'Knowledge Request',
            target: 'the workspace’s knowledge, any shelf',
            placeholder: 'Ask about a character, location, item, or skill…',
            refs: [],
            genericKnowledgeRequest: true
        };
    }

    // U-25 — THE SEED IS A PHRASE CHILD, AND THE SENTENCE DEPENDS ON WHICH PHRASE. Checked BEFORE the phrase
    // branches below, because a Seed ref rides a phrase panel: left to them, a Phrase ① Seed would read as "the
    // Summary" (the group-fallback clause at the end of that branch) and a Phrase ② Seed as "the plotline set".
    if (isPhraseSeedRef(selection.ref)) {
        // SEED-ONE-PRESS (2026-11-30) — ONE QUESTION FOR EVERY SEED LEAF: is there still a Seed to write? It is the
        // projection's own field, read for the phrase this leaf belongs to (a Summary leaf asks `summary`, a Plotlines
        // leaf asks `plotlines`, a phrase the Author added asks its own key), and an absent entry — including the
        // whole absent field — is NOT an answer (see `DirectiveFocus.seedPending`).
        const seedPending = view.phrase_started?.[selection.panel] === false;
        const seedHold = seedPending ? { seedPending: true } : {};

        // Phrase ①'s Seed IS `story.idea`, the text the desk has always called the Seed, so its focus object is
        // byte-for-byte the one this function printed while the Seed was still its own panel — same label, same
        // sentence, same placeholder, no refs (no artifact row is being addressed; the loop reads the Seed as input).
        if (selection.panel === 'summary') {
            return {
                label: 'Seed → Editor',
                target: 'the Seed (read-only for every agent — P5)',
                placeholder: 'what should the Editor do with this Seed?',
                refs: [],
                ...seedHold
            };
        }

        // Any other phrase's Seed is the text THAT phrase was started from — the compiled Phrase ① Overview, the
        // Author's own words, or the chapter contracts Phase ② wrote — and never `story.idea`. The address is the
        // phrase row itself (`phraseDetail.phrase_id`, and since T6 the Narrative read's own `phrase_id`), the same id
        // the Summary branch hands when no group is open; with no read in the frame the bar addresses the sentence and
        // no rows.
        // T4 — the title comes from `phraseTitleFor`, so a CUSTOM phrase's Seed names the phrase the Author added
        // (its catalog title, or its key with the catalog unread) instead of the generic word 'phrase' a widened
        // union used to collapse to. Presets resolve through the same call to their exact previous word.
        const title = phraseTitleFor(selection.panel, view.phrases);
        // `phrase_id` is nullable on the wire (a phrase row that has not been written yet), and the bar's refs are
        // strings, so the check is a typeof rather than a truthiness guess. The two phrase reads are two routes, so
        // the panel picks its OWN read — a Phrase ③ Seed that quoted Phrase ②'s row id would be a directive aimed at
        // the wrong contract (the same mis-slot class R5 removed in the store).
        const phraseId =
            selection.panel === 'plotlines'
                ? view.phraseDetail?.phrase_id
                : selection.panel === 'narrative'
                  ? view.narrativeDetail?.phrase_id
                  : undefined;

        return {
            label: `${title} → Seed → Editor`,
            target: `the ${title} phrase’s own Seed (read-only for every agent — P5)`,
            placeholder: 'what should the Editor do with this phrase’s Seed?',
            refs: typeof phraseId === 'string' ? [phraseId] : [],
            ...seedHold
        };
    }

    if (selection.panel === 'summary') {
        // R6 / U5 — A GROUP DIRECTIVE ADDRESSES THE GROUP. With a Summary group open, the sentence is about
        // that part of the Overview and the ref is the group's UUID, which is the address the loop's group
        // work and the revise route both take. The label names the path the Author is standing on
        // (`Summary → Premise`) rather than collapsing five different panes into one "the Summary".
        const groupId = parseSummaryGroupRef(selection.ref);
        const group = groupId === undefined ? undefined : phraseGroupById(view, groupId);

        if (group !== undefined) {
            return {
                label: `Summary → ${group.title} → Editor`,
                target: `the ${group.title} group of the Summary`,
                placeholder: `e.g. rewrite the ${group.title.toLowerCase()} · keep the rest of the Overview`,
                refs: [group.id]
            };
        }

        return {
            label: 'Summary → Editor',
            target: 'the Summary',
            placeholder: 'e.g. tighten the premise · keep the ending',
            refs: view.summary ? [view.summary.id] : view.phrase?.phrase_id ? [view.phrase.phrase_id] : []
        };
    }

    // WORKSPACE REQUEST (2026-11-30) — A KNOWLEDGE SUBDIRECTORY'S BAR ASKS THE RESEARCHER, NOT THE EDITOR.
    // The pane used to carry an "Ask the Researcher" form with a kind selector, a subject and a brief; that
    // form is gone, and this branch is why. The bar's label is the REQUEST for the kind the Author is
    // standing in ("Character Request"), the line they type is its subject (a name or description — the
    // Researcher resolves the proper name and the notes), and `knowledge` tells the bar's press to file it
    // through `POST /knowledge/requests` instead of `POST /stories/:id/directives`. No refs: a request names
    // a subject to research, not an artifact row to rewrite.
    const knowledgeSpec = knowledgeSpecFor(selection.panel);

    if (knowledgeSpec !== undefined) {
        const request = knowledgeRequestCopy(knowledgeSpec.key);
        // T11 — THE OPEN ENTITY IS THE TARGET. The subject the Author types stays the authored text;
        // the id is SEPARATE, and only a row the loaded frame can name is sent. An unread frame
        // (`entries:null`) answers `undefined` from `knowledgeEntryById`, which is the honest "the
        // desk has not fetched the row it was asked about" — not an invitation to send the ref anyway.
        const entry = knowledgeEntryById(view.knowledge, knowledgeSpec.key, selection.ref);

        return {
            label: request.label,
            target: `the workspace’s ${knowledgeSpec.title.toLowerCase()} knowledge`,
            placeholder: request.placeholder,
            refs: [],
            knowledge: knowledgeSpec.key,
            ...(entry === undefined ? {} : { target_id: entry.id })
        };
    }

    if (selection.panel === 'plotlines') {
        // T-W4 — A CHAPTER ENTRY ADDRESSES ITSELF. With a Phrase ② entry open, the sentence is about that
        // chapter's contract and the ref is the entry's UUID, which is the address `POST …/phrases/plotpoints`
        // takes (the same shape the Summary group directive uses, R6/U5). The classic records keep the label,
        // the sentence and the refs they had, because a `sampling`-mode book hands a bare plotline uuid in.
        const entryId = parsePlotlineGroupRef(selection.ref);
        const entry = entryId === undefined ? undefined : plotlinesEntryById(view, entryId);

        if (entry !== undefined) {
            return {
                label: `Plotlines → ${entry.title} → Editor`,
                target: `the ${entry.title} chapter entry of the Plotlines phrase`,
                placeholder: `e.g. rewrite ${entry.title.toLowerCase()} so it pays off the set-up · keep the chapter order`,
                refs: [entry.id]
            };
        }

        const plotline = selection.ref ? view.plotlines.find((candidate) => candidate.id === selection.ref) : undefined;
        return {
            label: plotline
                ? `Plotline ${plotline.order}${plotline.heading ? ` — ${plotline.heading}` : ''} → Editor`
                : 'Plotlines → Editor',
            target: plotline ? 'this plotline' : 'the plotline set',
            placeholder: 'e.g. make this plotline pay off the set-up · keep the order',
            refs: plotline
                ? [plotline.id]
                : [...view.plotlines].sort((left, right) => left.order - right.order).map((row) => row.id)
        };
    }

    // T6 (2026-11-28) — A NARRATIVE CHAPTER ADDRESSES ITSELF, the Phrase ③ twin of the entry branch above: the
    // ref is the prose entry's UUID (the address the group revise route takes), and the overview addresses the
    // WHOLE prose set in the order the Plotlines seed declares it. It sits BEFORE the classic `chapters` branch
    // because the two are different lists with different ids — a narrative row's uuid is not a §4.6 chapter id,
    // and a directive aimed at the wrong one is the loop rewriting the wrong artifact. The lookups take this bar's
    // own pick (both helpers ask only for `narrativeDetail`), so no cast is needed to read a row.
    if (selection.panel === 'narrative') {
        const entryId = parseNarrativeGroupRef(selection.ref);
        const entry = entryId === undefined ? undefined : narrativeEntryById(view, entryId);

        if (entry !== undefined) {
            return {
                label: `Narrative → ${entry.title} → Editor`,
                target: `the ${entry.title} chapter of the Narrative phrase`,
                placeholder: `e.g. rewrite ${entry.title.toLowerCase()} to land its beats in order · keep the chapters around it`,
                refs: [entry.id]
            };
        }

        const entries = narrativeEntries(view);

        // A BARE REF IS A §4.6 CHAPTER — the classic lane's ③ rows (`StoryOutline`), which `selectionExists` above
        // resolves the same way. A directive aimed at "the chapter prose" with `refs: []` would hand the loop the
        // whole (empty) prose set for a book whose chapters live in `view.chapters`, so the sentence and the refs come
        // from the chapter row, exactly as the `chapters` panel's own branch words them.
        const chapter = selection.ref ? view.chapters.find((candidate) => candidate.id === selection.ref) : undefined;

        if (chapter !== undefined) {
            return {
                label: `Narrative → Chapter ${chapter.order} — ${chapter.title} → Editor`,
                target: 'this chapter',
                placeholder: 'e.g. kill the mentor here · make it colder',
                refs: [chapter.id]
            };
        }

        return {
            label: 'Narrative → Editor',
            target: entries.length > 0 ? 'the chapter prose' : 'the Narrative phrase',
            placeholder: 'e.g. put this chapter back in active voice · keep the beat order',
            refs: entries.map((row) => row.id)
        };
    }

    if (selection.panel === 'chapters') {
        const chapter = selection.ref ? view.chapters.find((candidate) => candidate.id === selection.ref) : undefined;
        return {
            label: chapter ? `Chapter ${chapter.order} — ${chapter.title} → Editor` : 'Chapters → Editor',
            target: chapter ? 'this chapter' : 'the chapter set',
            placeholder: 'e.g. kill the mentor here · make it colder',
            refs: chapter
                ? [chapter.id]
                : [...view.chapters].sort((left, right) => left.order - right.order).map((row) => row.id)
        };
    }

    // T4 (AC2b) — A CUSTOM PHRASE ADDRESSES ITSELF. The Author's own phrase has no group rows, no entry rows and
    // no §4.6 records behind it, so its directive is the phrase-level sentence: the label is the rail's word for
    // the row (its catalog title, or the key when the catalog has not landed — `phraseTitleFor`'s one rule), and
    // the refs are empty because the only artifact the loop can act on is the phrase row itself, which the Start/
    // revise routes address by KEY, not by uuid. Checked after every preset branch so a preset's sentence is
    // byte-for-byte what it was before customs existed.
    const customSpec = phraseSpecFor(selection.panel, view.phrases);

    if (customSpec?.custom === true) {
        // T5 / T7 C2 — the word is the ONE naming rule, and this bar is a WIRE view: `DirectiveFocusView` carries a
        // panel key and no instance row, so it cannot resolve a per-instance label and must not invent an association
        // to one. It prints the id (the custom key — the string the route addresses anyway), and all three fields
        // beside it say the same string, because a bar that names the phrase one way in its label and another way in
        // its target is the desk disagreeing with itself.
        const customWord = phraseTitle(customSpec);

        return {
            label: `${customWord} → Editor`,
            target: `the ${customWord} phrase`,
            placeholder: `what should change in the ${customWord.toLowerCase()} phrase?`,
            refs: []
        };
    }

    const folder = STORY_FOLDERS.find((candidate) => candidate.key === selection.panel);
    // WORKSPACE (2026-11-29), CLEARED OUT (IDEAS ROUND, SAME DAY) — Settings is the ONLY entry this table carries,
    // so it is the only one this branch can reach. The four retired destinations (Continuity, Goal, Ideas, Digest)
    // used to keep example sentences here: the panel keys left `StoryPanelKey` with the folders, but
    // `StoryPhraseKey`'s `(string & {})` arm meant those dead keys still typechecked, so the table outlived the
    // panels and kept promising a screen the desk no longer has. Any phrase or knowledge pane that falls through
    // to this branch gets the generic sentence below.
    const placeholders: Partial<Record<StoryPanelKey, string>> = {
        settings: 'e.g. auto-approve minor findings for this Story'
    };

    if (folder !== undefined) {
        return {
            label: `${folder.title} → Editor`,
            target: `the ${folder.title} folder`,
            placeholder: placeholders[selection.panel] ?? 'what should change here?',
            refs: []
        };
    }

    // R11 (AC2b) — A PANEL THAT IS NOT A FOLDER IS A PHRASE, AND THE BAR SAYS SO. This is the frame the custom
    // branch above cannot see: `GET /phrases` has not landed (or refused), so the desk knows a key and has no row
    // for it. `phraseTitleFor` answers the key, which is the word the pane heading over this same editor prints
    // and the word `POST /phrases/:key` addresses — so the bar and the pane say one word. The one sentence that
    // stays is the empty-key case: a selection with no panel at all is the desk's own fallback, and "the  phrase"
    // would be a sentence about nothing.
    const title = phraseTitleFor(String(selection.panel), view.phrases).trim();

    if (title.length === 0) {
        return {
            label: 'Story → Editor',
            target: 'the Story folder',
            placeholder: 'what should change here?',
            refs: []
        };
    }

    return {
        label: `${title} → Editor`,
        target: `the ${title} phrase`,
        placeholder: `what should change in the ${title.toLowerCase()} phrase?`,
        refs: []
    };
}
