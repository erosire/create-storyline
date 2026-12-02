// The shell's binding layer: the store → the props the W10/W11 panels declare.
//
// WHY THIS FILE EXISTS. The wave boundary is the component file: `components/story-contract.ts`
// pins the props the story panels render, `api.ts`/`state.ts` pin the wire. T9's `StoryActions`
// already carries the pinned route signatures (it imports `StoryView`, `BacktrackPhase`,
// `GoalPatch`… from `./api`), so most of this is a pass-through — except for three real seams,
// each of which is why this is a module rather than one line:
//
//  1. TEMPLATES — the pinned `getStory` payload carries the assigned template IDS (D-17b: an
//     assignment list, because the count is the Author's call), while the CREW rail draws
//     template RECORDS (U-8d needs each role's `agents`/`aggregate`; U-8b needs
//     `selection_rules`). The shell resolves the ids against `GET /templates`, so the rail draws
//     crews rather than keys. An id with no card is dropped: a dangling assignment is a
//     server-side inconsistency, not something to draw.
//
//  2. ARGUMENT SHAPES — T9's interface speaks the route shapes, while several of its panels call
//     their own older local shapes. Both are real and both arrive at the same handler:
//       ProseEditor      → editSection({ storyId, chapterId, sectionId, text })   [object]
//       ProposalRow      → undo({ targetRef }) · accept() · reject()              [object / none]
//       IdeasTray        → selectIdea(ideaId) · discardIdea(ideaId) · deferIdea  [one id]
//       GoalPanel        → patchGoal(goalId, { criteria }) · setChapterBar(chapterId, override)
//       PlotlineChapters → unapproveChapter(chapterId)                            [one id]
//       StoryView rail   → createTemplate(body)
//     Every binding below accepts either form and fills the missing scope from the Story the
//     shell is showing — the shell is the only thing that knows it. Where an id is genuinely
//     unrecoverable the call rejects with a NAMED message (the top bar shows it, L-13) instead of
//     dialling `/proposals/undefined/accept` and blaming the server for a client bug.
//
//  3. WHY A SEPARATE `ShellActions` TYPE. T9's action names are still moving (`askAssistant` vs
//     the pinned `requestAssistant`). `ShellActions` declares the tolerant signatures as METHODS —
//     method parameters are bivariant, so one tolerant handler satisfies whichever precise signature
//     the interface lands on — and the object is returned as a variable, so a key their interface has
//     not adopted yet is simply ignored rather than a compile error in the shell. `selectRevision`
//     used to be left OUT of the returned object because no pinned route named it (D-24); U-13 landed
//     that route (`POST /stories/:id/revisions/:revisionId/select`), so the binding exists now and the
//     comparison pane's Select is no longer a tooltip.

import type { Chapter, Cost, Criterion, StoryPhase, Template, WorkspaceKnowledgeCategory } from '../types';
// T11 — the known shelf list, a VALUE import because the delete binding must tell the local `(kind, id)`
// shape from a pinned call whose id is genuinely missing. Guessing would dial `/knowledge/items/items`.
import { WORKSPACE_KNOWLEDGE_CATEGORIES } from '../types';
import type {
    AssistantRequest,
    BacktrackPhase,
    CreateTemplateInput,
    GoalCriterionOp,
    GoalPatch,
    // S2 (2026-11-29) - the rail's instance rows: the frame that carries the tree is typed off the WIRE row, not off
    // a second shape invented beside it.
    PhraseInstanceRow,
    // T2 (2026-11-28) — the knowledge request body, so the tolerant binding below forwards the WIRE body
    // rather than a shape this file invents for it.
    KnowledgeRequestPress,
    PhraseDetailView,
    PhraseEntryReviseInput,
    PhraseGroupReviseInput,
    // D-76 — the whole-Summary choose body, so the shell forwards the COMBINATION PICK (`vector_hash` +
    // `phrase_id`) instead of only the note string it used to accept.
    PhraseReviewedChooseInput,
    PhraseStartInput,
    PhraseVersionsResult,
    PhraseView,
    // T4 — the accept's receipt. The lock verb's RESULT is a `PhaseLockResult` (the Story row the desk already
    // reads, plus `lock_receipt` beside it), and two places in this file read that key: the landing hook, which
    // takes the receipt as the second proof Phrase ② opened, and the frame, which carries it to the pane that
    // prints it. Naming the type here is what keeps both readings from inventing their own body shape.
    PhaseLockReceipt,
    // R7 — the cleanup binding is the one verb in this table that hands a VALUE to the caller (the proposal),
    // so the proposal type is named here rather than erased into `unknown`.
    SeedCleanupProposal,
    StoryView as ApiStoryView,
    UndoTarget
} from './api';
// T-W4 — the Phrase ② catalog key, imported as a VALUE so the shell's tolerant `startPhrase` binding and
// `state.ts:refreshPhraseDetail` address the same phrase without either spelling the word twice.
// T4 — `lockReceiptOf` rides the same value import for the same reason: it is the ONE tolerant read of the lock
// body, and the landing binding and `state.ts:lockPhase` may not hold two different ideas of what "no receipt" is.
import { PHRASE_PLOTLINES_KEY, lockReceiptOf } from './api';
import type { DashboardStore } from './state';
import type { KnowledgeDeleteOutcome, StoryViewData } from './components/story-contract';
// T6 (2026-11-28) — WHICH PHRASE a phase lock opens. The mapping lives in the contract module because the pane's
// label, the accept's statement and the receipt line all describe the same act, and a binding that kept its own copy
// is how a correct button ended up landing the desk on the wrong phrase.
import { lockOpensPhrase } from './components/story-contract';
// R4 — the landing hook speaks the rail's phrase vocabulary, so it borrows the rail's own key type rather than
// inventing a parallel word for "the phrase the Author just opened".
import type { StoryPhraseKey } from './components/story-nav';

/** The view the panels render: the pinned payload with its assignment ids resolved (seam 1). */
export type ShellStoryView = Omit<StoryViewData, 'templates'> & { templates: Template[] };

/**
 * R4 — the one verb-completion hook the shell needs, and why it is a hook rather than a store field.
 *
 * The shell owns the rail's selection (`StorylineApp.tsx`): a panel's pane, its title and the directive bar all
 * resolve from that one value. A store cannot move it (the store has no notion of navigation), and a pane cannot
 * either — the pane does not know what else is on screen. So the action bindings, which are the only place that
 * knows a phrase verb just SUCCEEDED, hand the event up to the shell that owns the selection.
 *
 * IT FIRES ON SUCCESS ONLY. Every store verb answers `null` when the server refused (`mutate`'s contract), so a
 * 409 saying "there is no compiled Summary to start Phrase 2 from" moves nothing; the Author stays on the pane
 * that raised the sentence.
 */
export interface ShellVerbHooks {
    /**
     * A verb that can OPEN `phrase` has succeeded; the shell decides where the rail lands.
     *
     * T4 — THE OPTIONAL SECOND ARGUMENT is the verb's own evidence that the phrase opened: for the Accept it is
     * the `lock_receipt` the route answers with, and it is what lets the desk follow the book into Phrase ② on a
     * frame whose projection re-read has not caught up with the commit. It is OPTIONAL because it is only ever a
     * SECOND PROOF — `story-nav.phraseLandingSelection` still lands on the projection alone when the projection
     * proves the start (every Start press), and it still refuses to move when neither proof is there. A verb
     * that has no such receipt (`startPhrase`) passes nothing, which is the same call shape as before this hook
     * grew the argument.
     */
    onPhraseOpened?(phrase: StoryPhraseKey, receipt?: PhaseLockReceipt): void;
}

/**
 * The desk's frame as the STORE holds it right now, in the same shape `storyViewData` gives the panes.
 *
 * WHY THIS IS NOT THE RENDER'S `storyData`: a verb's continuation runs after `mutate`'s refetch chain, and the
 * frame the closure captured is the one from before the click. Reading `store.getSnapshot()` here is what lets a
 * post-write decision — "did the phrase actually start?" — come from the rows the server just answered rather
 * than from a stale prop (P1: the store is the memory, and the render is a copy of it).
 *
 * `undefined` means the Story's read has not landed, which every caller treats as "I cannot say".
 */
export function storyFrame(store: DashboardStore, storyId: string): ShellStoryView | undefined {
    const snapshot = store.getSnapshot();
    const view = snapshot.storyViews[storyId];

    if (view === undefined) return undefined;

    return storyViewData(
        view,
        snapshot.templates,
        snapshot.phrases[storyId],
        snapshot.phraseErrors[storyId],
        snapshot.reviewedErrors[storyId],
        snapshot.groupLockErrors,
        // Phrase ②'s read and its failure ride the post-verb frame for the same reason they ride the render: a
        // start commits its own read, and a decision about the started phrase has to see it.
        snapshot.phraseDetails[storyId],
        snapshot.phraseDetailErrors[storyId],
        // T6 (2026-11-28) — and Phrase ③'s with them, for the identical reason. The verb this matters most for is the
        // PLOTLINES ACCEPT: it starts the Narrative phrase in its own commit, and the landing decision below reads
        // the frame right after `mutate`'s refetch. Without the prose rows on the frame, a book whose projection
        // re-read answered late would keep the desk on Phrase ② while the phase had moved to ③ — the symptom T4
        // killed one phase earlier, and the reason the proof has two witnesses rather than one.
        snapshot.narrativeDetails[storyId],
        snapshot.narrativeErrors[storyId],
        // T4 — and so does the last accept's receipt, for the same reason again: the landing decision runs after
        // `mutate`'s refetch, and the frame it reads has to carry the act the verb answered with.
        snapshot.phaseLockReceipts[storyId],
        // S2 (2026-11-29) - the rail's TREE rides the post-verb frame for the same reason the reads do: a Start adds a
        // row, and the verb's continuation (which phrase to land on, which row to light) has to read the rows the
        // server just answered, not the ones from before the click. The focus rides with them, because a landing that
        // names an instance has to name the SAME one the frame is showing. They append after the receipt so every
        // positional caller that stops at ten arguments keeps meaning what it always meant.
        snapshot.phraseInstances[storyId],
        snapshot.phraseInstanceErrors[storyId],
        snapshot.activePhraseIds[storyId]
    );
}

/** A write a panel could not address — named so the top bar can say it (L-13). */
function unaddressed(verb: string): Promise<null> {
    return Promise.reject(new Error(`${verb} was called without the id the route needs`));
}

/** §6.3a / L-31 — ③ is the current phase, so only ① and ② can be backed into. */
const BACKTRACK_PHASES: StoryPhase[] = ['summary', 'plotlines'];

/** D-29: a selection is a recorded decision, so it carries a `why` (T-5). */
const SELECT_NOTE = 'selected by the Author';

/** The template records behind a Story's assignment ids, in assignment order. */
export function assignedTemplates(view: ApiStoryView, catalogue: Template[]): Template[] {
    const byId = new Map(catalogue.map((template) => [template.id, template]));
    return view.templates.map((id) => byId.get(id)).filter((template): template is Template => template !== undefined);
}

/**
 * The pinned payload, shaped for the panels that render it.
 *
 * R6's third argument is the SUMMARY PHRASE read the store keeps beside the Story payload: the group rail
 * and the Summary panes render group rows, and the wire sends them on their own route
 * (`GET /stories/:id/phrases`), so the shell merges the two reads into the one object the panes take.
 * `undefined` means that read has not landed (or failed) — the panes render their loading/unavailable
 * state from it rather than treating a group-managed Story as an unwritten Summary. Absent means the
 * caller has no phrase read at all, which is what keeps every existing `StoryViewData` fixture compiling.
 *
 * R-T2/F2's fourth argument is the CACHED FAILURE of that read (`state.ts:phraseErrors[storyId]`, the
 * server's own sentence). Absent `phrase` on its own cannot say whether the route is still in flight or has
 * already answered 503, and a pane that cannot tell draws a loading line over a failure forever; with the
 * sentence threaded through, the Summary area states what failed while the Story payload stays on screen.
 *
 * D-68's fifth argument is the CACHED REFUSAL of the Reviewed-Summary choose (`state.ts:reviewedErrors[storyId]`),
 * threaded the same way for the same reason: the Summary tab is where the Author clicked Choose, so the 409's
 * own sentence belongs there rather than only in the shell-wide line — and it survives the refresh the refusal
 * triggers, because the store cached it. Absent means no refusal, which is not the same claim as success: the
 * pane prints the sentence only when one is on the frame.
 *
 * R1's sixth argument is the CACHED REFUSAL SET of the group lock and unlock routes
 * (`state.ts:groupLockErrors`, keyed `<storyId>:<groupId>`). It rides the frame for the same reason the two above
 * do — the Author locked THAT GROUP from THIS pane, and a refusal that only reaches the top bar leaves an
 * unlocked group looking like a click that did nothing — and it is the whole record rather than one Story's
 * entry because the key carries the Story id, so a refusal from another book can never be looked up here.
 */
export function storyViewData(
    view: ApiStoryView,
    catalogue: Template[],
    phrase?: PhraseView | null,
    phraseError?: string | null,
    reviewedError?: string | null,
    groupLockErrors?: Record<string, string>,
    phraseDetail?: PhraseDetailView | null,
    phraseDetailError?: string | null,
    // T6 (2026-11-28) — Phrase ③'s read and its failure, threaded exactly as Phrase ②'s are: a third route with its
    // own in-flight state, its own failure sentence, and prose rows the pane may not invent. They sit BEFORE the
    // receipt so the reads stay in phrase order; every existing caller passes fewer than nine arguments, so adding
    // them here changes no positional call. Absent means the caller has no Narrative surface on this frame, which is
    // what keeps every existing `StoryViewData` fixture compiling unchanged.
    narrativeDetail?: PhraseDetailView | null,
    narrativeDetailError?: string | null,
    // T4 — the last phase lock's receipt, per Story (`state.ts:phaseLockReceipts`). Absent means no accept has
    // been answered with a receipt on this frame, which the Accept control reads as "nothing to report" rather
    // than as a failed accept — the same absent-is-not-a-verdict rule `reviewedError` carries.
    phaseLockReceipt?: PhaseLockReceipt | null,
    // S2 (2026-11-29) - THE RAIL'S TREE, its failure and the rail's FOCUS, appended for the same reason the three
    // reads before them were: the rail lists ROWS, and a Story holds several instances of one kind, so the pane, the
    // seed-source picker and every write body have to read ONE projection rather than three. They sit after the
    // receipt so every existing positional caller keeps meaning what it always meant, and `absent is not empty` holds
    // for all three: an absent list is the read not having landed (the rail keeps its kind rows), an absent focus is
    // the server's default instance, and neither may be rendered as "this book has nothing".
    phraseInstances?: PhraseInstanceRow[] | null,
    phraseInstancesError?: string | null,
    activePhraseId?: string | null
): ShellStoryView {
    return {
        ...view,
        ...(phrase ? { phrase } : {}),
        ...(phraseError === undefined ? {} : { phraseError }),
        ...(reviewedError === undefined ? {} : { reviewedError }),
        ...(groupLockErrors === undefined ? {} : { groupLockErrors }),
        // T-W4 — Phrase ② rides the frame exactly as the Summary read does, for the same three reasons: it is a
        // second route with its own in-flight state, its own failure sentence, and rows the pane may not invent.
        // Absent on the frame means the caller never asked for that surface, which is what keeps every existing
        // `StoryViewData` fixture compiling unchanged.
        ...(phraseDetail ? { phraseDetail } : {}),
        ...(phraseDetailError === undefined ? {} : { phraseDetailError }),
        // T6 — the prose rows ride the frame the same tolerant way, and for the same reason: an absent key is "this
        // frame has no Narrative surface", not "this Story has no chapters", and only the pane's own ladder says
        // which of the three (pending / failed / never requested) it is standing in.
        ...(narrativeDetail ? { narrativeDetail } : {}),
        ...(narrativeDetailError === undefined ? {} : { narrativeDetailError }),
        // T4 — the receipt rides the frame the same tolerant way: absent is "no receipt", `null` is what the
        // store wrote when a lock answered WITHOUT one, and both render nothing.
        ...(phaseLockReceipt === undefined ? {} : { phaseLockReceipt }),
        // S2 - the tree rides the frame the same tolerant way: `[]` is a landed answer that says the book holds no
        // instances, `null`/absent is the read not landing, and the rail renders a different line for each.
        ...(phraseInstances === undefined ? {} : { phraseInstances }),
        ...(phraseInstancesError === undefined ? {} : { phraseInstancesError }),
        ...(activePhraseId === undefined ? {} : { activePhraseId }),
        templates: assignedTemplates(view, catalogue)
    };
}

/**
 * G-1's list edits → the route's ops. Removals first (they only apply while the criterion is
 * still there), then the surviving list in the Author's own order: a new criterion is an `add`, a
 * changed one is a `setHard`, an unchanged one says NOTHING — so a threshold-only edit never
 * rewrites the Goal.
 */
export function criteriaOps(current: Criterion[], next?: Criterion[]): GoalCriterionOp[] {
    if (!next) {
        return [];
    }
    const ops: GoalCriterionOp[] = [];
    const nextIds = new Set(next.map((criterion) => criterion.id));
    const currentById = new Map(current.map((criterion) => [criterion.id, criterion]));

    for (const criterion of current) {
        if (!nextIds.has(criterion.id)) {
            ops.push({ op: 'remove', id: criterion.id });
        }
    }
    for (const criterion of next) {
        const before = currentById.get(criterion.id);
        if (!before) {
            ops.push({ op: 'add', criterion });
        } else if (before.hard !== criterion.hard) {
            ops.push({ op: 'setHard', id: criterion.id, hard: criterion.hard });
        }
    }
    return ops;
}

/** The tolerant verb set the story panels receive (seam 2). Method syntax on purpose. */
export interface ShellActions {
    stop(storyId?: string): Promise<unknown>;
    /**
     * R1 (2026-12-02) — DELETE THE WHOLE WORKSPACE (`DELETE /stories/:id`), now reached from the Settings pane.
     *
     * The pane gates the press on the workspace being completely stopped; this binding only resolves the scope
     * (the Settings pane always knows its own Story) and returns the store's answer, the same `{deleted}` /
     * `null` shape as `state.ts:deleteStory`. It adds no guard of its own, on the server or here.
     */
    deleteStory?(storyId?: string): Promise<{ deleted: string } | null>;
    /**
     * T4 (2026-11-30) — the per-piece lifecycle verbs, tolerant in the table's two shapes: pinned `(storyId, id)`
     * and the local `(id)` with the Story being the shell's scope. The id is the phrase instance's row id or the
     * knowledge category — never a kind shared by two phrase rows, and never an individual knowledge entry.
     */
    stopPhrase?(storyIdOrPhraseId?: string, phraseId?: string): Promise<unknown>;
    resumePhrase?(storyIdOrPhraseId?: string, phraseId?: string): Promise<unknown>;
    /**
     * B4 (2026-12-02) — the per-instance SIGN-OFF and HARD DELETE, tolerant in the table's two shapes (pinned
     * `(storyId, phraseId)` and the local `(phraseId)` with the Story being the shell's scope). Both address ONE row
     * (`PhraseInstanceRow.id`); neither is the catalog's key-addressed `deletePhrase`.
     */
    signOffPhrase?(storyIdOrPhraseId?: string, phraseId?: string): Promise<PhraseInstanceRow | null>;
    deletePhraseInstance?(storyIdOrPhraseId?: string, phraseId?: string): Promise<{ deleted: string } | null>;
    /**
     * B4 — THE SEED PICKER'S VERSION READ. Pinned `(storyId, phraseId)`; the one-argument call is the local shape
     * (the phrase row), with the Story being the shell's scope. The promise's value is the answer — this read commits
     * nothing, so a caller that guesses a scope would fill the field with a sibling's versions under the wrong row.
     */
    loadPhraseVersions?(storyIdOrPhraseId?: string, phraseId?: string): Promise<PhraseVersionsResult>;
    stopKnowledge?(storyIdOrKind?: string, kind?: WorkspaceKnowledgeCategory): Promise<unknown>;
    resumeKnowledge?(storyIdOrKind?: string, kind?: WorkspaceKnowledgeCategory): Promise<unknown>;
    /**
     * T11 — DELETE ONE KNOWLEDGE ENTRY, pinned `(storyId, kind, entryId, rev?)`.
     *
     * The shell has no local two-argument shape for this verb: a pane inside a workspace always knows
     * the workspace it is listing, and the kind + id pair is the address. The outcome is returned
     * (not erased to `unknown`) because the pane prints a refusal beside the control that raised it.
     */
    deleteKnowledge?(
        storyId?: string,
        kind?: WorkspaceKnowledgeCategory,
        entryId?: string,
        rev?: number
    ): Promise<KnowledgeDeleteOutcome>;
    lockPhase(storyId?: string): Promise<unknown>;
    backtrack(storyId?: string, phase?: StoryPhase): Promise<unknown>;
    editSection(input: unknown, chapterId?: unknown, sectionId?: unknown, content?: unknown): Promise<unknown>;
    acceptProposal(storyIdOrProposalId?: string, proposalId?: string): Promise<unknown>;
    rejectProposal(storyIdOrProposalId?: string, proposalId?: string): Promise<unknown>;
    undo(input: unknown, target?: unknown): Promise<unknown>;
    selectIdea(storyIdOrIdeaId?: string, ideaIdOrNote?: string, note?: string): Promise<unknown>;
    discardIdea(storyIdOrIdeaId?: string, ideaId?: string): Promise<unknown>;
    deferIdea(storyIdOrIdeaId?: string, ideaId?: string): Promise<unknown>;
    acceptCompletion(storyId?: string): Promise<unknown>;
    patchGoal(
        storyIdOrGoalId?: string,
        patch?: GoalPatch | { criteria?: Criterion[]; threshold_soft?: number }
    ): Promise<unknown>;
    setChapterBar(storyIdOrChapterId?: string, chapterIdOrOverride?: string, barOverride?: string): Promise<unknown>;
    unapproveChapter(storyIdOrChapterId?: string, chapterId?: string): Promise<unknown>;
    /**
     * U-10b — "approve a whole chapter's worth". The pane calls it with the chapter id it already
     * knows; the Story is the shell's scope, and `why` is the audit line the server insists on (D-8).
     */
    approveChapterFindings(storyIdOrChapterId?: string, chapterIdOrWhy?: string, why?: string): Promise<unknown>;
    /**
     * T4 (AC1) — "approve/discard THIS finding", from the phrase pane that now owns the row. The tolerant
     * shape is `approveChapterFindings`' exactly: the pinned `(storyId, findingId, why)` call, and the pane's
     * local `(findingId, why)` call with the Story being the shell's scope. `why` is the audit line the
     * server insists on (D-8).
     */
    approveFinding(storyIdOrFindingId?: string, findingIdOrWhy?: string, why?: string): Promise<unknown>;
    discardFinding(storyIdOrFindingId?: string, findingIdOrWhy?: string, why?: string): Promise<unknown>;
    setAutoApprove(storyId?: string, costs?: Cost[]): Promise<unknown>;
    setSummaryReview(storyId: string, sampling: number, critics: number): Promise<unknown>;
    assignTemplates(storyId?: string, templateIds?: string[]): Promise<unknown>;
    createTemplate(input: CreateTemplateInput | Partial<Template>): Promise<unknown>;
    patchTemplate(templateId: string, patch: Partial<Template>): Promise<unknown>;
    killRun(runId: string): Promise<unknown>;
    requestAssistant(storyId?: string, request?: AssistantRequest): Promise<unknown>;
    /** The locked pane's affordance (U-4) — the same route, called with the pane's own argument. */
    askAssistant(input: {
        storyId?: string;
        field?: string;
        note?: string;
        target?: AssistantRequest['target'];
        text?: string;
    }): Promise<unknown>;
    /**
     * U-13 / D-24 — the Author takes one of a unit's competing drafts. Bound now that the route exists
     * (`POST /stories/:id/revisions/:revisionId/select`); the unit ref the panel passes is not needed
     * by the server, because the draft row carries its own `unit_ref` and D-22's sibling delete is
     * derived from it. A one-argument call reads as the draft id.
     */
    selectRevision?(unitRef?: string, revisionId?: string): Promise<unknown>;
    /**
     * U-13a / D-23 — the Author asks for named drafts to be merged instead of picking one. The drafts
     * stay competing; what lands is a `merge` task a Writer picks up.
     */
    mergeRevisions?(unitRef?: string, revisionIds?: string[], parts?: string): Promise<unknown>;
    /**
     * L-23 / U-1a — the stalled screen's "issue a directive" exit. The pane supplies only the text;
     * the Story is the shell's scope (D-29's rule, same as every other local call).
     */
    sendDirective?(storyIdOrText?: string, text?: string, refs?: string[]): Promise<unknown>;
    /**
     * T2 (2026-11-28) / WORKSPACE (2026-11-29) — the Author asks for KNOWLEDGE. This used to be the ONE verb in
     * this table with no scope at all: `POST /knowledge/requests` has no Story in its path, and the desk treated the
     * surface as host-wide. Knowledge is the WORKSPACE's now — the entry lands in the workspace the Author opened and
     * is deleted with it — so the scope travels in the BODY (`api.ts:KnowledgeRequestInput.story_id`), which the
     * binding fills in from the workspace its rail is standing in. The path stays scope-less; only the body carries
     * it, which is why this still must not reach for a per-Story route helper.
     *
     * C7 (2026-11-29) — THE PARAMETER IS THE PRESS, NOT THE BODY. `api.ts:KnowledgeRequestPress` is the question
     * without its scope: what a pane can honestly send, since it does not know the workspace id. The wire shape
     * requires the scope (S4 made it a 400 without one), so the binding's `scopeOf()` is not a preference here — it
     * is the field's only source, and it overwrites any id a stale selection brings along.
     */
    requestKnowledge?(input?: KnowledgeRequestPress): Promise<unknown>;
    /** Phase ① — "not final yet": the Story is the shell's scope, the note optional. */
    requestSummaryRevision?(storyId?: string, note?: string): Promise<unknown>;
    /**
     * R2 — the Author's hand edit of ONE GROUP. The pane calls it with the group UUID the rail carries;
     * the Story is the shell's scope, exactly as with every other local call, and the tolerant shape means
     * a `(groupId, content)` call and the pinned `(storyId, groupId, input)` call both land.
     */
    revisePhraseGroup?(
        storyIdOrGroupId?: string,
        groupIdOrInput?: string,
        input?: PhraseGroupReviseInput
    ): Promise<unknown>;
    /**
     * D-68 — the Author takes the Reviewed Summary. One verb, no group: the choice is the whole Overview,
     * so the only argument the route needs is the Story. The pane calls it pinned `(storyId, note?)`; a
     * bare `(note)` call is the local shape every other verb here accepts, and the Story stays the shell's
     * scope (D-29's rule). The three 409s travel back as the store's cached refusal (`state.ts:reviewedErrors`).
     *
     * D-76 (2026-11-29) — the second argument is the note OR the whole choose body. A string is today's press;
     * a `PhraseReviewedChooseInput` is the clean-combination pick, where `vector_hash` names WHICH certified
     * Overview to install and `phrase_id` names the instance it installs onto (`routes.ts:3669` reads both). The
     * widening lives here because the pane passes the body and the store's own verb already takes it: a shell that
     * typed the note as the only shape would type-check the binding and silently drop the hash at this line.
     */
    chooseReviewedSummary?(storyIdOrNote?: string, note?: string | PhraseReviewedChooseInput): Promise<unknown>;
    /**
     * R1 — the Author locks ONE GROUP in (`POST …/phrases/groups/:groupId/lock`). Like every other verb here,
     * two call shapes arrive: the pinned `(storyId, groupId)` the group pane uses, and the local `(groupId)` with
     * the Story being the shell's scope. The group is the addressed thing in both, and a call that names none is
     * a named refusal rather than a POST to `/phrases/groups/undefined/lock` (L-13).
     */
    lockPhraseGroup?(storyIdOrGroupId?: string, groupId?: string): Promise<unknown>;
    /** R1 — the Author opens a locked group again (`POST …/phrases/groups/:groupId/unlock`). Same two shapes. */
    unlockPhraseGroup?(storyIdOrGroupId?: string, groupId?: string): Promise<unknown>;
    /**
     * R2 — the Story's Editor-locking Setting. Pinned `(storyId, enabled)`; a bare `(enabled)` call is the local
     * shape every other dial here accepts (D-29's rule — the Story is the shell's scope).
     */
    setEditorGroupLocking?(storyIdOrEnabled?: string | boolean, enabled?: boolean): Promise<unknown>;
    /**
     * T-W4 — the Story's Phrase ② dial (`PATCH /stories/:id` with `plotlines_mode`). Pinned `(storyId, mode)`; the
     * local `(mode)` is the shape every dial on the Settings pane calls with (D-29's rule — the Story is the shell's
     * scope). Unlike the boolean dials, an unaddressed mode is a NAMED REFUSAL rather than a default: guessing
     * `'groups'` would hand a classic Story's Plotlines pane an entry list it never had.
     */
    setPlotlinesMode?(storyIdOrMode?: string, mode?: 'groups' | 'classic'): Promise<unknown>;
    /**
     * T-W4 — the Author STARTS an on-demand phrase (`POST …/phrases/:key/start`), the Summary→Plotlines handoff.
     * Pinned `(storyId, key, {source, text})`; the local shape drops the Story, and a call naming no phrase means
     * Phrase ② — the only on-demand phrase this desk can start, since Phrase ①'s entry set comes from the catalog
     * and the loop writes it (R1: `starts_on_demand` is catalog data).
     */
    startPhrase?(
        storyIdOrKey?: string,
        keyOrInput?: string | PhraseStartInput,
        input?: PhraseStartInput
    ): Promise<unknown>;
    /**
     * SEED-ONE-PRESS (2026-11-30) — the Seed pane's ONE submit, tolerant in exactly `startPhrase`'s two shapes:
     * pinned `(storyId, key, {source:'custom', text})` and local `(key, {source…})` / `({source…})` with the Story and
     * (when omitted) Phrase ② implied by the shell. It is a SEPARATE name from `startPhrase` on purpose: this is the
     * press that may write the workspace's premise before it starts the phrase
     * (`state.ts:submitPhraseSeed`), and the rail's additional-instance press must never pick it up by accident.
     */
    submitPhraseSeed?(
        storyIdOrKey?: string,
        keyOrInput?: string | PhraseStartInput,
        input?: PhraseStartInput
    ): Promise<unknown>;
    /**
     * SEED PICKER (2026-12-01) — THE SEED PANE'S READ-BEFORE-PRESS verb: the authoritative text ONE phrase hands on
     * (`GET /stories/:id/phrases/:key?phrase=`, field `compiled_text`).
     *
     * THE THREE STRINGS ARE THE PINNED CALL — story, kind, row — and there is no local shape: a read that guessed
     * the Story or the row would fill the Author's field with a sibling phrase's text, which is the mis-slot class
     * this desk keeps being told about. `state.ts:loadPhraseSeedText` reads and commits nothing (it must not move
     * `phraseDetails[storyId]` from under the rail), so the promise's value IS the answer and a rejection is the
     * failure the pane prints quietly beside its select.
     */
    loadPhraseSeedText?(storyId: string, phraseKey: string, phraseId: string): Promise<string>;
    /**
     * R7 / R6 (W2) — the Author asks the Editor to PROOFREAD the pending Seed
     * (`POST /stories/:id/phrases/:key/seed/cleanup`, body `{ seed }`).
     * Pinned `(storyId, key, seed)`; the local shape is the draft ALONE, because the Story is the shell's scope and
     * the phrase is Phrase ② — the only one whose Seed an Author hands over (a phrase the loop writes has no brief
     * of theirs to proofread, and the route 409s saying so, R1: `starts_on_demand` is catalog data).
     *
     * THE ONE VERB HERE THAT MUST NOT SWALLOW ITS RESULT. Every write binding above returns `Promise<unknown>`
     * because the caller's next frame comes from the store's refetch. This one writes nothing (P10): the
     * card is waiting for the proposal itself — `ok`, `text`/`refusal` — and erasing it into `unknown` would leave
     * the desk with a button that asked and an answer it cannot show.
     */
    requestSeedCleanup?(storyIdOrSeed?: string, keyOrSeed?: string, seed?: string): Promise<SeedCleanupProposal | null>;
    /**
     * T-W4 — the Author's hand edit of ONE CHAPTER ENTRY. Two call shapes like `revisePhraseGroup` above: the pinned
     * `(storyId, entryId, {plotpoints, note})` and the local `(entryId, {plotpoints, note})`. The ENTRY is the
     * addressed thing in both — its UUID comes from the rail's selection ref — and a call that names none is a named
     * refusal, not a POST to `/phrases/groups/undefined/revise`.
     */
    revisePhraseEntry?(
        storyIdOrEntryId?: string,
        entryIdOrInput?: string | PhraseEntryReviseInput,
        input?: PhraseEntryReviseInput
    ): Promise<unknown>;
}

/**
 * The bindings. `storyId` is the Story the shell is showing — the scope every local-shape call
 * leaves out, and the reason the shell rather than a panel has to own this mapping.
 */
export function shellActions(store: DashboardStore, storyId: string, hooks: ShellVerbHooks = {}): ShellActions {
    /** The Story a call belongs to: its own id in the pinned shape, the shell's otherwise. */
    const scopeOf = (first?: string): string => {
        const view = store.selectedStory();
        if (!first) {
            return storyId;
        }
        if (first === storyId || first === store.getSnapshot().activeStoryId) {
            return first;
        }
        // The Goal panel passes the GOAL id (G-1 edits a Goal, not a Story); the route wants the Story.
        if (view && first === view.goal.goal.id) {
            return view.story.id;
        }
        return storyId;
    };

    /**
     * R4 — the landing signal, and the one rule that decides whether it fires.
     *
     * Every store verb answers `null` when the route refused (`state.ts:mutate`), so this is the single place
     * that knows the difference between "the Author pressed Start" and "the phrase opened". A refusal returns
     * the `null` untouched and the rail does not move; the pane that raised the refusal keeps the sentence.
     *
     * WHICH PHRASE IS PASSED is only ever a CANDIDATE: the shell decides where to land, and
     * `story-nav.phraseLandingSelection` refuses to move the desk unless the phrase is PROVEN open. T4 widened
     * that proof from one source to two — the projection (`phrase_started.plotlines`) OR the verb's own receipt —
     * because the projection is re-read AFTER the commit and an edge book's re-read can still be the old rows a
     * frame later, which is exactly the frame that produced "the accept seems to do nothing". A receipt is a
     * fact about the act; a projection is a fact about the frame. Either proves the phrase; neither alone may
     * be assumed to be the other.
     *
     * So a Summary lock on a book whose Plotlines nobody started and whose receipt says so still leaves the
     * Author on Phrase ① — and the receipt on the frame carries WHY, rather than the desk appearing not to have
     * answered.
     */
    const phraseOpened = <T>(result: T | null, phrase: StoryPhraseKey, receipt?: PhaseLockReceipt): T | null => {
        if (result !== null) hooks.onPhraseOpened?.(phrase, receipt);

        return result;
    };

    /** A bare artifact id that came where a Story id was expected (the one-arg local shapes). */
    const idOr = (first?: string, second?: string): string | undefined => second ?? first;

    /** `undo` rewinds a §4.4 SPAN (D-7): a written pair, or a bare section id resolved below. */
    const undoTarget = (ref: string): UndoTarget => {
        const parts = ref.split(/[:/#]/).filter((part) => part.length > 0);
        if (parts.length >= 2) {
            return { chapter_id: parts[0] as string, section_id: parts[parts.length - 1] as string };
        }
        const sectionId = parts[0] ?? ref;
        const chapter: Chapter | undefined = store
            .selectedStory()
            ?.chapters.find((candidate) => candidate.sections.some((section) => section.id === sectionId));
        return { chapter_id: chapter?.id ?? '', section_id: sectionId };
    };

    /** GoalPanel's criterion LIST → the route's OPS; an op list passes through untouched. */
    const goalPatch = (
        patch: GoalPatch | { criteria?: Criterion[]; threshold_soft?: number } | undefined
    ): GoalPatch => {
        const criteria = patch?.criteria as GoalCriterionOp[] | Criterion[] | undefined;
        const thresholdSoft = patch?.threshold_soft;
        if (!criteria || criteria.length === 0) {
            return { threshold_soft: thresholdSoft, criteria: [] };
        }
        if (typeof (criteria[0] as GoalCriterionOp).op === 'string') {
            return { threshold_soft: thresholdSoft, criteria: criteria as GoalCriterionOp[] };
        }
        return {
            threshold_soft: thresholdSoft,
            criteria: criteriaOps(store.selectedStory()?.goal.goal.criteria ?? [], criteria as Criterion[])
        };
    };

    /** One finding/idea/proposal/chapter verb, called either pinned (storyId, id) or locally (id). */
    const scoped = (
        verb: string,
        first: string | undefined,
        second: string | undefined,
        run: (storyId: string, id: string) => Promise<unknown>
    ): Promise<unknown> => {
        const id = idOr(first, second);
        if (!id) {
            return unaddressed(verb);
        }
        return run(scopeOf(first), id);
    };

    /**
     * T-W4 / SEED-ONE-PRESS — the ONE tolerant read of a phrase-start call, shared by the two bindings that take it.
     *
     * Both verbs address `(storyId, key, body)` and both arrive in either shape: the pinned
     * `(storyId, key, {source, text})` the Seed pane sends, and the local `(key, {source…})` / `({source…})` the rest
     * of this table accepts, with the Story being the shell's scope (D-29's rule). The body is whatever argument
     * actually carries an object, so `{source:'custom', text}` survives both shapes and a bare call means the route's
     * own default. A call naming no phrase is Phrase ② — the phrase this desk's start route has always answered.
     *
     * It is a helper rather than two copies because the two bindings MUST resolve one press to one key: a Seed pane
     * whose submit resolved `summary` while the start form's press resolved `plotlines` from the same arguments is the
     * mis-slot class R5 removed, and the day a fourth phrase lands is the day two copies disagree.
     */
    const phraseStartCall = (
        first: string | undefined,
        second: string | PhraseStartInput | undefined,
        input: PhraseStartInput | undefined
    ): { storyId: string; key: string; body: PhraseStartInput | undefined } => {
        /** The start body is the one argument that is an OBJECT; a string argument is the Story or the key. */
        const bodyOf = (value: unknown): PhraseStartInput | undefined =>
            value !== undefined && value !== null && typeof value === 'object' && !Array.isArray(value)
                ? (value as PhraseStartInput)
                : undefined;

        const key =
            typeof second === 'string'
                ? second
                : typeof first === 'string' && first !== storyId && first !== store.getSnapshot().activeStoryId
                  ? first
                  : PHRASE_PLOTLINES_KEY;

        return { storyId: scopeOf(first), key, body: bodyOf(input) ?? bodyOf(second) };
    };

    return {
        stop: (id) => store.stop(scopeOf(id)),
        // R1 (2026-12-02) — the workspace hard delete, bound for the Settings pane. The row no longer renders the
        // verb; the pane refuses the press until the workspace is completely stopped, and the store clears
        // `activeStoryId` on success, which is what returns the desk to the home surface.
        deleteStory: (id) => store.deleteStory(scopeOf(id)),
        // T4 (2026-11-30) — ONE PIECE AT A TIME. `scoped` reads the pinned `(storyId, id)` and local `(id)` shapes
        // exactly like the finding verbs; the id travels verbatim, so a Stop on Summary 2 cannot land on Summary 1
        // and a Resume on Locations cannot touch Characters.
        stopPhrase: (first, second) =>
            scoped('stopPhrase', first, second, (id, phraseId) => store.stopPhrase(id, phraseId)),
        resumePhrase: (first, second) =>
            scoped('resumePhrase', first, second, (id, phraseId) => store.resumePhrase(id, phraseId)),
        // B4 — ONE INSTANCE'S SIGN-OFF. `idOr` gives the pinned `(storyId, phraseId)` and the local `(phraseId)`
        // shape one answer; a call naming no row is a NAMED refusal, never `POST …/phrases/undefined/signoff`.
        signOffPhrase: (first, second) => {
            const phraseId = idOr(first, second);

            if (phraseId === undefined) {
                return Promise.reject(new Error('signOffPhrase was called without the phrase row the route needs'));
            }

            return store.signOffPhrase(scopeOf(first), phraseId);
        },
        // B4 — ONE INSTANCE'S HARD DELETE. Same two shapes and the same named refusal; NOT the catalog's
        // `deletePhrase(key)` (that one removes a phrase KIND and lives on the workspace's own verb).
        deletePhraseInstance: (first, second) => {
            const phraseId = idOr(first, second);

            if (phraseId === undefined) {
                return Promise.reject(
                    new Error('deletePhraseInstance was called without the phrase row the route needs')
                );
            }

            return store.deletePhraseInstance(scopeOf(first), phraseId);
        },
        // B4 — THE VERSION READ. Pinned `(storyId, phraseId)` when both are named; a one-argument call is the local
        // shape and the shell's Story is the scope. Empty is the read's own rejection channel (the pane prints it
        // beside the select), never a request to `/phrases//versions`.
        loadPhraseVersions: (first, second) => {
            const phraseId = (second ?? first ?? '').trim();

            if (phraseId.length === 0) {
                return Promise.reject(new Error('loadPhraseVersions was called without the phrase row the route needs'));
            }

            return store.loadPhraseVersions(second === undefined ? storyId : scopeOf(first), phraseId);
        },
        stopKnowledge: (first, second) =>
            scoped('stopKnowledge', first, second, (id, kind) =>
                store.stopKnowledge(id, kind as WorkspaceKnowledgeCategory)
            ),
        resumeKnowledge: (first, second) =>
            scoped('resumeKnowledge', first, second, (id, kind) =>
                store.resumeKnowledge(id, kind as WorkspaceKnowledgeCategory)
            ),
        // T11 — THE ENTRY DELETE. Unlike the shelf holds above, this verb is addressed by `(kind, id)`
        // plus the workspace, so it cannot use `scoped`'s one-id shape. A call missing either half is
        // refused BY THE SHELL with the same result shape the store answers, never dialled as
        // `/knowledge/undefined/undefined`; a missing id is the caller's bug, not the server's sentence.
        deleteKnowledge: (first, second, third, fourth) => {
            // TOLERANT IN THE TABLE'S TWO SHAPES, like the shelf holds above: the pinned
            // `(storyId, kind, entryId, rev?)` is what the pane sends, and a local `(kind, entryId)`
            // call leaves the workspace to the shell. A call naming neither is a named refusal, not a
            // request to `/knowledge/undefined/undefined`.
            const local =
                third === undefined &&
                first !== undefined &&
                (WORKSPACE_KNOWLEDGE_CATEGORIES as readonly string[]).includes(first);
            const kind = local ? (first as WorkspaceKnowledgeCategory) : second;
            const entryId = (local ? (second ?? '') : (third ?? '')).trim();

            if (kind === undefined || entryId === '') {
                const error = 'a knowledge delete needs a shelf and an entry id';

                return Promise.resolve({ ok: false, error });
            }

            return store.deleteKnowledge(local ? storyId : scopeOf(first), kind, entryId, fourth);
        },
        // §6.3a / L-31 — ③ is the current phase, so only ① and ② can be backed into.
        // R4 — in the Summary phase this control is labelled "Accept final Summary"
        // (`story-phase-controls.tsx:lockLabel`). Since S2/R1 (2026-11-29) it is a SIGN-OFF and nothing else: the
        // accept writes no phrase row, so it cannot open Phrase ② — the desk moves to that pane anyway because the
        // handoff card lives there, and the Author's Start press is the act that begins the phrase with the Seed
        // they choose. "The desk follows the book" still describes the landing; it no longer describes the verb.
        //
        // T6 (2026-11-28) — WHICH PHRASE this lock lands on is no longer a constant. The binding used to pass
        // `'plotlines'` for EVERY lock, which was right while the plotlines accept did not exist and became the
        // reported symptom the moment it did: an Author who pressed `Accept final Plotlines` on a book
        // that has a Narrative phrase got the lock, the phase step, and a desk that stayed on Phrase ②. The mapping
        // is `story-contract.lockOpensPhrase`, which reads the RECEIPT's `phase` first — the phase the verb locked,
        // recorded inside the commit — and falls back to the phase read off the STORE BEFORE the click. The order is
        // not a preference: after `mutate`'s refetch, `story.phase` is the phase the lock MOVED TO, so a caller that
        // read the Story row afterwards would be reading the answer after the fact and mapping every accept one
        // phrase too far.
        //
        // A `chapters` receipt maps to NOTHING, and that is the honest landing: phase ③'s lock IS
        // `status:'completed'` (L-25a), there is no fourth phrase, so the desk keeps the pane the Author pressed.
        lockPhase: (id) => {
            const target = scopeOf(id);
            // Read BEFORE the verb, from the store rather than this render's props (P1) — the frame the closure
            // captured is the one from before the click, and this is the one field of it the lock moves.
            const phaseBefore = store.getSnapshot().storyViews[target]?.story.phase;

            return store.lockPhase(target).then((result) => {
                if (result === null) return result;

                const receipt = lockReceiptOf(result) ?? undefined;
                const opens = lockOpensPhrase(receipt, phaseBefore);

                // The candidate travels with the receipt so `phraseLandingSelection` has both proofs for whichever
                // phrase this verb opened; `undefined` means the desk cannot tell, and it moves nothing.
                return opens === undefined ? result : phraseOpened(result, opens, receipt);
            });
        },
        backtrack: (id, phase) => {
            const target = phase as BacktrackPhase;
            if (!BACKTRACK_PHASES.includes(target)) {
                return Promise.resolve(null);
            }
            return store.backtrack(scopeOf(id), target);
        },
        editSection: (input, chapterId, sectionId, content) => {
            if (typeof input === 'object' && input !== null) {
                const body = input as {
                    storyId?: string;
                    chapterId?: string;
                    sectionId?: string;
                    text?: string;
                    content?: string;
                };
                if (!body.chapterId || !body.sectionId) {
                    return unaddressed('editSection');
                }
                return store.editSection(
                    scopeOf(body.storyId),
                    body.chapterId,
                    body.sectionId,
                    body.text ?? body.content ?? ''
                );
            }
            if (typeof input !== 'string' || typeof chapterId !== 'string' || typeof sectionId !== 'string') {
                return unaddressed('editSection');
            }
            return store.editSection(input, chapterId, sectionId, typeof content === 'string' ? content : '');
        },
        acceptProposal: (first, second) =>
            scoped('acceptProposal', first, second, (id, proposalId) => store.acceptProposal(id, proposalId)),
        rejectProposal: (first, second) =>
            scoped('rejectProposal', first, second, (id, proposalId) => store.rejectProposal(id, proposalId)),
        undo: (input, target) => {
            if (typeof input === 'object' && input !== null && !Array.isArray(input)) {
                const body = input as { targetRef?: string };
                if (!body.targetRef) {
                    return unaddressed('undo');
                }
                // A proposal's `target_ref` names the span; the Story is the one on screen.
                return store.undo(storyId, undoTarget(body.targetRef));
            }
            if (typeof input === 'string' && typeof target === 'object' && target !== null) {
                return store.undo(scopeOf(input), target as UndoTarget);
            }
            if (typeof input === 'string') {
                return store.undo(storyId, undoTarget(input));
            }
            return unaddressed('undo');
        },
        // D-29 — IdeasTray hands over only the Idea id; the note is the shell's, because the
        // route requires one and a selection is a recorded decision (T-5).
        selectIdea: (first, second, note) => {
            const ideaId = idOr(first, second);
            if (!ideaId) {
                return unaddressed('selectIdea');
            }
            return store.selectIdea(scopeOf(first), ideaId, note ?? SELECT_NOTE);
        },
        discardIdea: (first, second) =>
            scoped('discardIdea', first, second, (id, ideaId) => store.discardIdea(id, ideaId)),
        deferIdea: (first, second) => scoped('deferIdea', first, second, (id, ideaId) => store.deferIdea(id, ideaId)),
        acceptCompletion: (id) => store.acceptCompletion(scopeOf(id)),
        patchGoal: (id, patch) => store.patchGoal(scopeOf(id), goalPatch(patch)),
        setChapterBar: (first, second, third) => {
            if (!second) {
                return unaddressed('setChapterBar');
            }
            // Pinned: (storyId, chapterId, override). Local (GoalPanel): (chapterId, override).
            return third !== undefined
                ? store.setChapterBar(first as string, second, third)
                : store.setChapterBar(storyId, first as string, second);
        },
        unapproveChapter: (first, second) =>
            scoped('unapproveChapter', first, second, (id, chapterId) => store.unapproveChapter(id, chapterId)),
        // U-10b. Pinned: (storyId, chapterId, why). Local to the chapter row: (chapterId, why) — the
        // Story is the shell's scope, exactly as with `setChapterBar` above.
        approveChapterFindings: (first, second, third) => {
            if (!second) {
                return unaddressed('approveChapterFindings');
            }

            return third !== undefined
                ? store.approveChapterFindings(first as string, second, third)
                : store.approveChapterFindings(storyId, first as string, second);
        },
        // T4 (AC1) — the finding verdict, from the phrase pane that carries the row. Same two call shapes as
        // the chapter-scale approval above: the pinned 3-arg call, and the pane's local 2-arg call with the
        // shell's open Story as scope. A one-argument press names no finding, and guessing is a silent
        // approval of the wrong row — so it is a named refusal, exactly as `unaddressed` says elsewhere.
        approveFinding: (first, second, third) => {
            if (!second) {
                return unaddressed('approveFinding');
            }

            return third !== undefined
                ? store.approveFinding(first as string, second, third)
                : store.approveFinding(storyId, first as string, second);
        },
        discardFinding: (first, second, third) => {
            if (!second) {
                return unaddressed('discardFinding');
            }

            return third !== undefined
                ? store.discardFinding(first as string, second, third)
                : store.discardFinding(storyId, first as string, second);
        },
        setAutoApprove: (id, costs) => store.setAutoApprove(scopeOf(id), costs ?? []),
        // Phase ①'s two dials: the sample count and the Critic passes per sample. One write so the
        // pane can never save a sampling value against a stale critic count.
        setSummaryReview: (id, sampling, critics) =>
            store.patchStory(scopeOf(id), { summary_sampling: sampling, summary_critics: critics }),
        assignTemplates: (id, templateIds) => store.assignTemplates(scopeOf(id), templateIds ?? []),
        createTemplate: (input) =>
            store.createTemplate(
                'template' in input || 'duplicate_of' in input
                    ? (input as CreateTemplateInput)
                    : { template: input as CreateTemplateInput['template'] }
            ),
        patchTemplate: (templateId, patch) => store.patchTemplate(templateId, patch),
        killRun: (runId) => store.killRun(runId),
        requestAssistant: (id, request) => {
            if (!request) {
                return unaddressed('requestAssistant');
            }
            return store.requestAssistant(scopeOf(id), request);
        },
        askAssistant: (input) =>
            store.requestAssistant(scopeOf(input.storyId), {
                // A note on the Summary is a `summary` request; anything else is written as a directive.
                target: input.target ?? (input.field === 'directive' ? 'directive' : 'summary'),
                text: input.text ?? input.note ?? ''
            }),
        // U-13 / D-24 — the comparison pane's "Select this draft". The pane calls it with
        // (unitRef, revisionId); a one-argument call names the draft alone, which is enough: the row
        // carries its own `unit_ref` and the server derives D-22's sibling delete from it. The Story
        // scope is the shell's (`scopeOf` would read the UNIT ref as a Story id, so it is not used).
        selectRevision: (unitRef, revisionId) => {
            const draftId = revisionId ?? unitRef;

            if (!draftId) {
                return unaddressed('selectRevision');
            }

            return store.selectRevisionAuthor(storyId, draftId);
        },
        // U-13a / D-23 — the same pane's merge request. It queues work; it never picks a winner.
        mergeRevisions: (unitRef, revisionIds, parts) => {
            if (!unitRef) {
                return unaddressed('mergeRevisions');
            }

            return store.mergeRevisions(storyId, {
                unit_ref: unitRef,
                revision_ids: revisionIds ?? [],
                parts: parts ?? ''
            });
        },
        // L-23 / U-1a — the stalled screen's directive exit. The pane hands over only the sentence, so
        // a one-argument call reads as the TEXT and the shell supplies the Story; the pinned
        // (storyId, text) shape passes straight through (D-29's rule, as for the Idea tray).
        sendDirective: (first, second, refs) =>
            second === undefined
                ? store.sendDirective(storyId, first ?? '', refs)
                : store.sendDirective(first ?? storyId, second, refs),
        // T2 / WORKSPACE (2026-11-29) — the knowledge request, and it DOES carry a scope now: the workspace the
        // Author's rail is standing in. The route has no Story in its PATH, so the scope rides in the BODY as
        // `story_id` (the wire shape), and the workspace is the one thing the server must not guess — since S4
        // (2026-11-29) it does not: the field is required, and a request naming no workspace is a 400 that writes no
        // row (`server/api/contract.ts:KnowledgeRequestBody`). An empty subject is a client-side dead press rather
        // than a server refusal, so it is named here (L-13) instead of POSTing a request the Researcher cannot act
        // on.
        requestKnowledge: (input) => {
            const subject = (input?.subject ?? '').trim();

            if (subject.length === 0) {
                return Promise.reject(new Error('a knowledge request has to name a subject'));
            }

            const brief = (input?.brief ?? '').trim();
            // T11 — an ENTITY-targeted ask carries the row's id, and nothing else about the press
            // changes. The category-only press omits the key entirely (the server records no target
            // rather than a literal empty one), so a shelf-level question stays byte-identical.
            const targetId = (input?.target_id ?? '').trim();
            // R3 (2026-12-01) — NO SHELF IS INVENTED HERE. The binding used to default a missing kind to
            // `characters`, which filed a general question on the wrong shelf before anyone had a chance to
            // classify it. It now passes the kind only when the press supplies one; the store resolves a
            // missing kind from the question, and its ambiguity refusal is the same for this binding and the
            // generic composer (`state.ts:requestKnowledge`).
            const kind = input?.kind;

            return store.requestKnowledge({
                story_id: scopeOf(),
                ...(kind === undefined ? {} : { kind }),
                subject,
                ...(targetId.length > 0 ? { target_id: targetId } : {}),
                ...(brief.length > 0 ? { brief } : {})
            });
        },
        requestSummaryRevision: (id, note) => store.requestSummaryRevision(scopeOf(id), note),
        // R2 — the group pane's hand edit. Two call shapes arrive here, as everywhere in this file: the
        // pinned `(storyId, groupId, { content, note })`, and the pane's local `(groupId, content)` with
        // the Story being the shell's scope. The GROUP is the addressed thing in both, so a one-argument
        // object call still lands on the right row, and a missing group is a named refusal rather than a
        // POST to `/phrases/groups/undefined/revise` (L-13).
        revisePhraseGroup: (first, second, input) => {
            /** The last argument that carries the text: a plain string is the content, an object is the body. */
            const bodyOf = (value: unknown): PhraseGroupReviseInput | undefined => {
                if (typeof value === 'string') return { content: value };
                if (value && typeof value === 'object' && !Array.isArray(value)) {
                    const body = value as PhraseGroupReviseInput;

                    return { content: body.content ?? '', ...(body.note ? { note: body.note } : {}) };
                }
                return undefined;
            };

            const pinned = bodyOf(input);

            if (pinned !== undefined && typeof second === 'string') {
                return store.revisePhraseGroup(scopeOf(first), second, pinned);
            }

            const local = bodyOf(second);

            if (local === undefined || typeof first !== 'string') {
                return unaddressed('revisePhraseGroup');
            }

            return store.revisePhraseGroup(storyId, first, local);
        },
        // D-68 — the Author's whole-Summary choose. Two call shapes, as everywhere in this file: the pinned
        // `(storyId, note)` and the pane-local `(note)` with the Story being the shell's scope. Only an
        // argument that ACTUALLY names this book is read as the Story — `scopeOf` alone would take a
        // free-text note and hand it to the route table as an id, which is how L-13's named refusals exist.
        chooseReviewedSummary: (first, second) => {
            const view = store.selectedStory();
            const namesStory =
                first !== undefined &&
                (first === storyId || first === store.getSnapshot().activeStoryId || first === view?.goal.goal.id);

            return store.chooseReviewedSummary(scopeOf(first), second ?? (namesStory ? undefined : first));
        },
        // R1 — the lock pair. Both take the pinned `(storyId, groupId)` and the pane-local `(groupId)`, and the
        // GROUP is what they address, so `scopeOf` is only consulted when a second argument proves the first one
        // was a Story id. A call naming no group is L-13's named refusal, not a POST to `…/groups/undefined/lock`.
        lockPhraseGroup: (first, second) => {
            const groupId = second ?? (typeof first === 'string' && second === undefined ? first : undefined);

            if (!groupId) {
                return unaddressed('lockPhraseGroup');
            }

            return store.lockPhraseGroup(second === undefined ? storyId : scopeOf(first), groupId);
        },
        unlockPhraseGroup: (first, second) => {
            const groupId = second ?? (typeof first === 'string' && second === undefined ? first : undefined);

            if (!groupId) {
                return unaddressed('unlockPhraseGroup');
            }

            return store.unlockPhraseGroup(second === undefined ? storyId : scopeOf(first), groupId);
        },
        // R2 — the Editor-locking dial. `setAutoApprove` above is the sibling: one Story patch, one boolean, and
        // the Story is the shell's scope when the pane calls it locally. A bare `(storyId)` with no value reads
        // as ENABLE — the way every other dial in this file reads a call that omits its argument — so the value
        // the Setting shows afterwards is still the one the server echoed, never the one the call implied.
        setEditorGroupLocking: (first, second) =>
            typeof first === 'boolean'
                ? store.setEditorGroupLocking(storyId, first)
                : store.setEditorGroupLocking(scopeOf(first), second ?? true),
        // T-W4 — the Phrase ② dial, `setEditorGroupLocking`'s sibling with one difference that matters: the value is
        // a WORD, and there is no safe default for it. A boolean dial can read a missing argument as "on" and stay
        // honest, because the Author just clicked it; a pipeline dial that guessed `'groups'` would restyle a whole
        // Story from a call that never named a mode. So an unaddressed mode is L-13's named refusal.
        setPlotlinesMode: (first, second) => {
            const mode =
                second === 'groups' || second === 'classic'
                    ? second
                    : first === 'groups' || first === 'classic'
                      ? first
                      : undefined;

            if (mode === undefined) {
                return unaddressed('setPlotlinesMode');
            }

            return store.setPlotlinesMode(mode === first ? storyId : scopeOf(first), mode);
        },
        // T-W4 — the handoff. Pinned `(storyId, key, {source, text})`; the local shape drops the Story, and the
        // phrase is Phrase ② either way — the only on-demand phrase this desk offers, since a phrase the loop writes
        // refuses the verb outright (R1: `starts_on_demand` is catalog data). The arguments resolve through
        // `phraseStartCall`, shared with the Seed pane's submit below so one press cannot resolve two different keys.
        startPhrase: (first, second, input) => {
            const call = phraseStartCall(first, second, input);

            // R4 — a SUCCESSFUL start lands the desk on the phrase it opened. The key the binding resolved is
            // the phrase that opened, and `state.ts:startPhrase` answers `null` for each of the three refusals
            // (already started, no compiled Summary, empty custom Seed), so a refusal leaves the Author exactly
            // where they pressed the button.
            return store
                .startPhrase(call.storyId, call.key, call.body)
                .then((result) => phraseOpened(result, call.key as StoryPhraseKey));
        },
        // SEED-ONE-PRESS (2026-11-30) — the Seed pane's submit, in `startPhrase`'s two shapes and with its landing
        // hook, because a press that STARTED a phrase opened it whichever route wrote the premise on the way there.
        // The one thing this binding must not do is collapse into `startPhrase`: the composed store verb
        // (`state.ts:submitPhraseSeed`) is where the PATCH→Start ordering lives, and a binding that rewrote the press
        // would silently drop the premise write for a fresh workspace.
        submitPhraseSeed: (first, second, input) => {
            const call = phraseStartCall(first, second, input);

            return store
                .submitPhraseSeed(call.storyId, call.key, call.body)
                .then((result) => phraseOpened(result, call.key as StoryPhraseKey));
        },
        // SEED PICKER (2026-12-01) — the picker's read, passed straight through: no landing hook (nothing started),
        // no refetch (the store caches nothing for this read), and no reshaping of the answer — the pane puts the
        // string in its field and keeps its own loading/error state. The three arguments are pinned, so a call that
        // names fewer is L-13's named refusal: `?phrase=` would otherwise fall back to the kind's default row and
        // fill the field with a sibling's text instead of the row the Author picked.
        loadPhraseSeedText: (first, second, third) => {
            if (first === undefined || second === undefined || third === undefined) {
                // The read's own refusal channel is a rejection (the pane prints it beside the select), and a
                // `Promise<never>` keeps the member's `Promise<string>` promise honest.
                return Promise.reject(new Error('loadPhraseSeedText was called without the phrase row the route needs'));
            }

            return store.loadPhraseSeedText(scopeOf(first), second, third);
        },
        // R7 — the Seed proofread, passed straight through. Pinned `(storyId, key, seed)` when three strings are
        // named; the LOCAL shape is the draft alone, with the shell's Story and Phrase ② implied (the desk's card is
        // the only caller, and it is always about the phrase it is handing off). No `phraseOpened` hop and no
        // refetch: the read writes no row, and the proposal is the caller's next frame (P10). A blank draft is not
        // special-cased here — the card refuses the ask before dialing (`story-contract.seedCleanupAskRefusal`), and
        // if a caller sends one anyway, the route's own 400 sentence is what the shell prints (L-13).
        requestSeedCleanup: (first, second, third) => {
            if (typeof third === 'string') {
                return store.requestSeedCleanup(
                    scopeOf(first),
                    typeof second === 'string' ? second : PHRASE_PLOTLINES_KEY,
                    third
                );
            }

            return store.requestSeedCleanup(storyId, PHRASE_PLOTLINES_KEY, typeof first === 'string' ? first : '');
        },
        // T-W4 — ONE CHAPTER ENTRY's hand edit, in `revisePhraseGroup`'s two-shape pattern. The body must carry
        // `plotpoints`: that IS the entry's text (the route composes the prose from the contract fields and refuses
        // an entry without them, P4), so a call whose body names only `content` is unaddressed here rather than a
        // Summary revise wearing the wrong verb.
        revisePhraseEntry: (first, second, input) => {
            /** The body of a chapter-entry revise: `plotpoints` is the text, so an object without them is no body. */
            const bodyOf = (value: unknown): PhraseEntryReviseInput | undefined => {
                if (value === undefined || value === null || typeof value !== 'object' || Array.isArray(value)) {
                    return undefined;
                }

                const body = value as PhraseEntryReviseInput;

                if (body.plotpoints === undefined || typeof body.plotpoints !== 'object') return undefined;

                return { plotpoints: body.plotpoints, ...(body.note ? { note: body.note } : {}) };
            };

            const pinned = bodyOf(input);

            if (pinned !== undefined && typeof second === 'string') {
                return store.revisePhraseEntry(scopeOf(first), second, pinned);
            }

            const local = bodyOf(second);

            if (local === undefined || typeof first !== 'string') {
                return unaddressed('revisePhraseEntry');
            }

            return store.revisePhraseEntry(storyId, first, local);
        }
    };
}
