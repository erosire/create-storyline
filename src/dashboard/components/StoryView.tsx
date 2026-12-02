// U-4 … U-17 — the Story view: the centre region for the selected Story.
//
// THE CONTENT AREA SHOWS ONE THING. The rail's selection names a phrase (Summary, Plotlines, Narrative,
// Chapters), a folder (Continuity, Goal, Ideas, Findings, Digest, Settings), or — since T2 (2026-11-28) —
// one subdirectory of the WORKSPACE knowledge surface (Characters, Locations, Items), and this component
// renders exactly that pane. The old stacked view — Seed + strip + status +
// dial + controls + Summary + tray + contracts + Goal + costs + Digest all at once — is gone on
// purpose: the Author is reading one artifact, not scrolling a dashboard.
//
// U-25 — AND A PHRASE'S SEED IS ONE OF ITS ENTRIES. The Seed is no longer a panel key: `{panel:<phrase>,
// ref: phraseSeedRef()}` opens that phrase's Seed pane, Phrase ① showing the Author's idea and Phrase ② showing the
// text its own Start copied. The two are different artifacts and neither one borrows the other's words.
//
// THE RAIL IS THE SHELL'S. `StorylineApp` owns the selection (it renders the rail and this view
// from one state) and passes it down. A view whose selected entry disappeared — a knowledge entry
// research retracted, a selected draft whose sibling was deleted — falls back to the phrase's own pane,
// so a stale click can never blank the screen.
//
// WHAT REMAINS OUTSIDE THE PANES: the story's status line (U-1c) is one line of chrome above the
// artifact. The employee rail is the shell's third column, not part of this content region.
import '../styles/story.css';
import { CharactersPane } from './CharactersPane';
// T2 (2026-11-28) — the KNOWLEDGE section's other two subdirectories. They are separate files by the same
// rule that keeps Characters its own: one pane per rail subdirectory the Author clicks. What they share is
// the renderer (`knowledge-pane.tsx`), so the four cannot grow different affordances.
import { ItemsPane } from './ItemsPane';
import { LocationsPane } from './LocationsPane';
// T11 — the fourth shelf, on the same shared renderer as its three siblings.
import { SkillsPane } from './SkillsPane';
// T6 (2026-12-01) — the cross-kind request list's own destination under Knowledge. It is the same `knowledge` frame
// the shelves read, and the same `KnowledgeRequestList` renderer that used to be mounted inside every shelf.
import { ResearchRequestsPane } from './knowledge-pane';
import { CompletionPrompt } from './CompletionPrompt';
import { GoalPanel } from './GoalPanel';
import { PlotlineChapters } from './PlotlineChapters';
import { PlotlinesPane } from './PlotlinesPane';
// B4 — the Summary's DOOR to a new Plotlines instance: it navigates to the Seed pane's source/version start surface
// instead of firing the retired hardcoded `{source:'compiled'}` press.
import { PlotlinesHandoff } from './PlotlinesHandoff';
// T-W4 — Phrase ②'s surface (the brief, the chapter entries and the entry pane) and the Summary column's handoff card.
import { PlotlinesEntryPane, PlotlinesOverviewPane } from './PlotlinesPhrasePane';
// U-25 — a phrase's OWN Seed pane (the text it was copied from), for the rail's Seed child.
import { PhraseSeedPane } from './PhraseSeedPane';
// T6 (2026-11-28) — PHRASE ③'s surface: the chapter PROSE entries, and the card that opens the phrase.
import { NarrativeEntryPane, NarrativeOverviewPane } from './NarrativePhrasePane';
import { StalledReview } from './story-stalled-review';
import { SummaryGroupPane } from './SummaryGroupPane';
import { SummaryOverviewPane } from './SummaryOverviewPane';
import { SummaryPane } from './SummaryPane';
import { PhraseInstanceBar } from './PhraseInstanceBar';
import { PhraseFindings, SettingsPane } from './story-folders';
import {
    ALL_STORY_PHRASES,
    // R10 — the crew line's words come from the rail's vocabulary, exactly as `CrewPanel`'s mark does.
    crewPhraseMarks,
    DEFAULT_STORY_SELECTION,
    isPhraseSeedRef,
    phraseSeedRef,
    // T6 — Phrase ③'s ref resolution, the twin of `plotlineGroupFocus` below: the rail's `narrative-group:<uuid>`
    // addresses one prose entry, and a ref that names no live row falls back to the phrase's overview.
    narrativeGroupFocus,
    plotlineGroupFocus,
    // T4 (AC1c/AC2) — the phrase pane's own findings filter, and the pair that titles a CUSTOM phrase's pane.
    phrasePaneTitle,
    // T5 / T7 C2 — the Seed panes' spec comes off the ROW the selection addresses, so an instance the Author named
    // prints its label in the heading and prose exactly as the rail row does.
    phraseSurfaceSpec,
    phraseSpecFor,
    recommendedRevisionId,
    // T6 (2026-12-01) — the cross-kind Research destination, so a catalog row keyed `research-requests` cannot make
    // this view grow a phrase's findings/requirements panels under a requests list.
    researchSpecFor,
    selectionExists,
    summaryGroupFocus,
    summaryReadyForReview,
    summaryRevisionFocus,
    summaryRevisions,
    summaryRevisionUnit
} from './story-nav';
import type { StorySelection } from './story-nav';
import {
    isGroupSummary,
    // U4 (2026-11-29) — the instance a pane's rows belong to: the rail's focus for that kind, or the kind's default
    // row, or `undefined` when the desk has no instance read. The chapter panes take it as a prop so their findings
    // rows follow the rail row the Author clicked (`story-contract.findingsForPhraseInstance`).
    focusedPhraseInstanceId,
    // B4 (2026-12-02) — the row the per-instance action bar addresses. The selection's `phrase` wins; a kind-level
    // selection falls back to the frame's focused row, so the bar never invents a row the frame does not carry.
    phraseInstanceById,
    // T-W4 — the phrase question and the phrase-swap view: the route picks the surface from the Setting, and the
    // shared entry components read the phrase slot, so Phrase ② renders through the swapped view.
    isPlotlinesGroups,
    plotlinesSurfaceView,
    // T6 (2026-11-28) — the same three for PHRASE ③. `narrativeOpenState` is the ROUTING question (is this book on
    // the chapter-prose pipeline at all, or is its phase 3 the classic records?), and `narrativeSurfaceView` is the
    // frame the shared entry components read. The ENTRY-vs-overview half needs no dial question of its own:
    // `story-nav.narrativeGroupFocus` resolves the ref against the phrase's live rows, so a frame without prose
    // rows (not started, unread, or a classic lane) answers `undefined` and the overview's own line is what the
    // Author reads — the same U6 ladder Phrase ② uses.
    narrativeOpenState,
    narrativeSurfaceView,
    isLiveRun,
    backtrackStatement,
    runsStoppedByPause,
    selectedSummaryRevision,
    storyStatusLabel
} from './story-contract';
import type { StoryActions, StorySeedActions, StoryViewData } from './story-contract';
// T2 (2026-11-28) — the workspace knowledge frame: the shape the shell assembles from the store's workspace
// slots (`state.ts:workspaceKnowledge`) and threads to the rail, these panes, and the title helper.
import type { WorkspaceKnowledgeFrame } from '../api';
// T4 (AC2) — the WORKSPACE phrase catalog rows (`GET /phrases`, `state.ts:phraseCatalog`), threaded beside the
// knowledge frame for the same reason: custom phrases belong to the workspace, not to this Story, and a pane
// that titles a custom row reads the same catalog the rail listed it from.
import type { PhraseCatalogEntry } from '../api';

/**
 * D-2a/L-34/L-37a: awaiting the Author is calm, stalled is urgent — and neither is an error.
 *
 * IDEAS (2026-11-29) — A LEGACY `idea_selection` HOLD IS NOT AN AUTHOR WAIT, so it does not take the calm
 * "awaiting the Author" colour. The badge's own words are `crew working` (`story-contract.storyStatusLabel`), the
 * header files the book under Working (`TopBar.tsx:countWaits`) and its row paints `running`
 * (`StoriesPanel.pendingTone`); the neutral activity colour is the same call, and it is the one this rule already
 * answers for a book the loop is simply running. Real waits — a sign-off, an approval, drained leftovers — keep
 * the calm colour, because those really are the Author's.
 */
function statusClass(status: string, pendingKind: string): string {
    if (status === 'pending' && pendingKind === 'stalled') {
        return 'sv-status-stalled';
    }
    if (status === 'pending' && pendingKind === 'idea_selection') {
        return 'sv-status-ready';
    }
    if (status === 'pending') {
        return 'sv-status-awaiting';
    }
    if (status === 'stopped') {
        return 'sv-status-paused';
    }
    if (status === 'completed') {
        return 'sv-status-done';
    }
    return 'sv-status-ready';
}

/**
 * T6 (2026-11-28) — THE PHASE-③ CLOSE-OUT CONTROLS, in ONE place, because phase 3 now has TWO surfaces.
 *
 * WHY EXTRACTED RATHER THAN COPIED INTO THE `narrative` ROUTE. The conditions below are facts about the PHASE
 * (`story.phase === 'chapters'`, `view.completion_preview`, `story.status === 'completed'`), not about which lane
 * wrote the chapters, and the pins say the same thing twice: the classic lane's completion prompt is what it always
 * was, AND phase ③'s sign-off IS `status:'completed'` on the narrative lane (L-25a — there is no fourth phase and no
 * fourth lock). Two copies of three conditionals is where one lane gets the completion prompt and the other forgets
 * it, which is the same "the desk moved on without saying so" defect T4 killed one phase earlier.
 *
 * THE OUTPUT IS UNCHANGED for the classic Chapters pane: this returns a fragment, so the DOM the pane's pinned
 * tests address is byte-for-byte the tree that used to be written inline.
 */
function CompletionControl({
    view,
    actions,
    ledgerState
}: {
    view: StoryViewData;
    actions: StoryActions;
    ledgerState?: string;
}) {
    const { story } = view;

    // B4 (2026-12-02) — COMPLETION IS THE WHOLE WORKSPACE'S, and it is the ONLY thing this fragment still holds.
    // The phase-gated `PhaseControls` block that used to share it is gone: a phrase is signed off per instance, and
    // `story.phase` may not decide whether a sign-off control is visible. The prompt itself stays gated on the
    // server's PROPOSAL (`completion_preview`) and on the book not being completed already — neither is a phase gate.
    return view.completion_preview !== null && story.status !== 'completed' ? (
        <CompletionPrompt
            preview={view.completion_preview}
            story={story}
            ledgerState={ledgerState}
            onAccept={actions.acceptCompletion ? (storyId) => void actions.acceptCompletion?.(storyId) : undefined}
        />
    ) : null;
}

export interface StoryViewProps {
    view: StoryViewData;
    /**
     * The pinned client surface. Every method is optional; absent means the control says so (see `StoryActions`).
     * SEED PICKER (2026-12-01) — the type is `StoryActions` plus the Seed pane's read verb
     * (`StorySeedTextActions`): the shell binds it (`shell-binding.ts:loadPhraseSeedText`) and this view forwards the
     * SAME object to `PhraseSeedPane`, so the select renders wherever the desk is wired rather than only in a test
     * that remembered to pass the read itself.
     */
    actions?: StorySeedActions;
    /** Injected so run elapsed time is deterministic in tests (S-6 shows it, E-0 says it is never a limit). */
    now?: string;
    /** L-25's clean-ledger line, when the caller has it (the pinned view carries no `ledger` state string). */
    ledgerState?: string;
    /** The rail's selection; absent means the Summary, which is the phrase a Story opens on. */
    selection?: StorySelection;
    /**
     * R6 — the group rows in the Summary panes navigate, so the content column needs the rail's verb. Absent
     * (a pane rendered without a shell) leaves the rows as text: the panes still read, they just cannot move.
     */
    onSelect?: (selection: StorySelection) => void;
    /**
     * T2 (2026-11-28) — the WORKSPACE knowledge frame, which the Characters/Locations/Items panes list and
     * the rail's entry refs resolve against.
     *
     * IT IS A SEPARATE PROP FROM `view`, and that separation is the requirement. `view` is ONE Story's
     * projection; the knowledge rows are the workspace's — shared by every Story, kept when one is deleted.
     * Folding them into the story frame would make them look story-owned and invite a filter by
     * `view.story.id`, which is the one thing the panes must never do. Absent means the store's read has not
     * landed, and the panes say "reading the knowledge…" rather than "no characters yet".
     */
    knowledge?: WorkspaceKnowledgeFrame;
    /**
     * T4 (AC2) — the WORKSPACE phrase catalog. `knowledge`'s twin one axis over: custom phrases are workspace
     * rows, and the pane titles a custom phrase (and proves a panel key IS one) off the same `GET /phrases`
     * rows the rail listed. Absent means the read has not landed — presets still render, customs are simply
     * not in the rail yet, and no pane guesses a custom's title.
     */
    phrases?: PhraseCatalogEntry[] | null;
}

export function StoryView({
    view,
    actions = {},
    ledgerState,
    selection = DEFAULT_STORY_SELECTION,
    onSelect,
    knowledge,
    phrases
}: StoryViewProps) {
    const { story } = view;
    // T2 — the knowledge frame rides the stale-ref check because a knowledge ref addresses a WORKSPACE row:
    // with the read still out the desk cannot tell a deleted entry from an unseen one, and
    // `story-nav.selectionExists` keeps the selection in that case (the U6 rule) instead of falling back.
    const active: StorySelection = selectionExists(view, selection, knowledge) ? selection : { panel: selection.panel };

    // D-37: the prose editor is live only while the server's Author-edit pause is in force (P8). F2 (2026-11-30) —
    // the server accepts Author edits when `status === 'stopped' || author_stop`, and starting a phrase can set
    // `status` back to `ready` while the Author's stop remains. Reading only `status` made this pane say "running"
    // and lock the textarea under a server that still accepts the write, so the effective predicate is repeated here.
    const paused = story.status === 'stopped' || story.author_stop === true;
    const liveRuns = view.runs.filter(isLiveRun).length;
    const killedRuns = runsStoppedByPause(view.runs);
    // R10 — WHICH PHRASE the crew is on, from the same rows the count above reads. The wire sends the label
    // (`projections.ts:projectRunRow` on both `GET /runs` and this payload's runs slice), so the desk prints an
    // answer rather than a guess; rows the server could not attribute come back as their own mark.
    // T4 — the catalog rides the call so a run dispatched on a CUSTOM phrase prints that row's title; without
    // the read `crewPhraseMarks` prints the key, never a guess at one of the preset words.
    const crewMarks = crewPhraseMarks(view.runs, phrases);

    const summaryUnit = summaryRevisionUnit(view);
    const recommended = recommendedRevisionId(summaryUnit);
    // Phase ①'s rail opens one flat Revision; the pane renders that version and its findings.
    const revisionFocus = summaryRevisionFocus(view, active);
    const revisions = summaryRevisions(view);
    // R1: the ordinary Summary pane prints the ONE revision the record names, so the id comes from the
    // contract's own authority — `selectedSummaryRevision` is the newest `state: 'selected'` row for this
    // Summary (story-contract.ts:531-545), the same draft `summaryBlockingFindings` and the Accept gate
    // read. Several rounds leave several `selected` rows, which is why an id is passed rather than the
    // pane guessing at a state. It is NOT `view.sampling.selected.revision_id`: the Author's override
    // (§6.6) changes the row's state without appending sampling history, so that field can lag the record.
    const onRecordRevision = selectedSummaryRevision(view);
    // T4: the Author's override (U-13, D-24) and the review's recommendation of a candidate now live on the
    // revision the rail OPENS, because R1 keeps candidates out of the overview. The authority is the
    // contract's own candidate list — `summaryUnit` above is `story-nav.summaryRevisionUnit`, i.e.
    // `isReviewableRevision` minus `isSupersededSummaryDraft` (story-nav.ts:128-141, the same list
    // `server/loop/phase1-round-parity.test.ts` pins as the Author's override). So a `drafted` row an older
    // round already lost keeps its disabled button, and no row gains an action the API would refuse.
    const focusSelectable =
        revisionFocus !== undefined &&
        (summaryUnit?.revisions ?? []).some((revision) => revision.id === revisionFocus.revision.id);
    // U-13 / D-24 — the Author's pick among the Summary's competing revisions.
    const onSelectRevision = actions.selectRevision
        ? (unitRef: string, revisionId: string) => void actions.selectRevision?.(unitRef, revisionId)
        : undefined;
    // R6 — the one question that decides which Summary SURFACE the column holds: a group-managed book opens the
    // compiled Overview and its five group panes, a sampling book keeps the round. `isGroupSummary` answers from
    // `story.summary_mode` (the Setting the server echoes), so the surface cannot drift from the wire, and a
    // legacy book with no `summary_mode` on its row is never made to look grouped.
    const grouped = isGroupSummary(view);
    // The group the rail's ref addresses, resolved against the live rows; `undefined` means the Overview. A stale
    // ref is already gone by here — `active` applied `selectionExists`, which drops a ref that names no live
    // group once the phrase read has landed — and a ref whose read has NOT landed resolves to `undefined` too, so
    // the Overview's own pending line is what the Author reads while the rows are on their way (U6).
    const groupFocus = grouped ? summaryGroupFocus(view, active) : undefined;
    // T-W4 — the same pair of questions for Phrase ②: WHICH surface (the chapter entries, or the §4.3 records) and
    // WHICH entry the rail's ref addresses. `plotlineGroupFocus` resolves `plotlines-group:<uuid>` against the
    // phrase's live rows, so a stale or cross-phrase ref lands on the overview rather than an empty pane, and the
    // pane itself keeps looking rows up by id (U2).
    const groupedPlotlines = isPlotlinesGroups(view);
    const plotlinesFocus = groupedPlotlines ? plotlineGroupFocus(view, active) : undefined;
    // T6 (2026-11-28) — the same two questions for PHRASE ③, and the answers are one phase over for the same reasons.
    //
    // `narrativeClassicLane` asks the LANE question (`isPlotlinesGroups`: the phrase read's `mode`, else
    // `story.plotlines_mode`), not the started question — see the `narrative` route below for why the lane, and not
    // `phrase_started.narrative`, is what decides which surface phase 3 is.
    // `narrativeFocus` resolves `narrative-group:<uuid>` against the prose entries the read carries, so a stale or
    // cross-phrase ref lands on the phrase's overview instead of an empty pane (U2/U6).
    const narrativeClassicLane = !isPlotlinesGroups(view);
    const narrativeFocus = narrativeGroupFocus(view, active);
    // U-25 — THE SEED IS A PHRASE CHILD: `{panel:<phrase>, ref: phraseSeedRef()}`. `story-nav.selectionExists`
    // accepts that ref for every phrase, so it survives the stale-ref guard above (which would otherwise replace the
    // selection and silently land the Author on the Overview), and while it is open the Seed's own pane is the WHOLE
    // content area: a phrase's overview, its entry rows and the phase-level controls all describe the phrase's
    // OUTPUT, and the Author is reading its input.
    const seedOpen = isPhraseSeedRef(active.ref);
    // WHICH phrase's Seed is open. Phrase ①'s Seed IS `story.idea` (`server/phrase/catalog.ts:phraseSeedOf`), so its
    // row opens the existing read-only Seed pane; every other phrase's Seed is the text its Start copied, which is
    // what `PhraseSeedPane` prints from that phrase's own read. A KNOWLEDGE panel is not a phrase, so the rail never
    // offers it a Seed row, and `KnowledgePane` already falls back to the whole subdirectory for a ref it cannot
    // resolve, so leaving it ungated is the honest fallback rather than a blank content area.
    //
    // T5 / T7 C2 — THE SEED PANES SEE THE INSTANCE, NOT JUST THE KIND. `seedKind` is the preset gate it always was
    // (the desk ships three phrase kinds, so a Seed row exists only under one); `seedPhrase` is the SPEC the two
    // panes print, and it resolves through `phraseSurfaceSpec` — the row this selection addresses (`StorySelection
    // .phrase`, the id the rail's press carries) or the frame's focused row, falling back to the kind spec. That is
    // what lets a labeled instance read its OWN label in the rail row, the Seed heading, the title bar and the
    // pane's sentences, and an unnamed one read `summary · Seed` in all four.
    const seedKind = seedOpen ? ALL_STORY_PHRASES.find((candidate) => candidate.key === active.panel) : undefined;
    const seedPhrase = seedKind === undefined ? undefined : phraseSurfaceSpec(view, seedKind.key, { rowId: active.phrase });
    // WORKSPACE (2026-11-29) — THE PHRASE SPECS ARE THE THREE KINDS THE DESK SHIPS. `phraseSpecFor` will answer a spec
    // for a catalog row too, and this call deliberately does NOT pass the catalog: the rail lists the presets
    // (`story-nav.railPhraseSpecs`), so a workspace that still carries a fourth kind — a book made before the upgrade
    // — has no row to stand on, and a pane for a key nothing can navigate to is dead surface: a Requirements list and
    // a findings section addressed to a lane the loop never signs off. A stale `?panel=world-bible` therefore resolves
    // to no phrase pane at all, exactly as a retired folder key does. Declared AFTER `seedOpen` on purpose: the Seed
    // leaf owns the content area whatever the panel, and both route flags defer to it.
    // T6 (2026-12-01) — AND THE RESEARCH REQUESTS PANEL IS NOT A PHRASE, even if a catalog row happens to spell its key.
    // The lookup is gated first so a requests list can never grow a phrase's findings and Requirements blocks; the
    // panel key is a destination, and `StoryPhraseKey`'s open `(string & {})` arm means only this guard can say so.
    const activePhraseSpec = researchSpecFor(active.panel) === undefined ? phraseSpecFor(active.panel) : undefined;
    // T4 (AC1c) — every PHRASE pane lists its own findings, and only its own: presets and customs alike,
    // overview and addressed child alike (a group row is still Summary-phrase business). The Seed leaf and
    // the knowledge panes are not phrase work surfaces, so they get no list.
    //
    // WORKSPACE (2026-11-29) — the same gate feeds the phrase's FINDINGS list: the claims answer "what does this
    // phrase still owe?", so they appear at the foot of every phrase pane and nowhere else. The CUSTOM pane this
    // gate used to feed is gone with the custom kinds, so the `customPhraseFlag` it computed has no surface left to
    // choose and is gone with it.
    const phraseFindingsPane = activePhraseSpec !== undefined && !seedOpen;
    // WORKSPACE (2026-11-30) — THE REQUIREMENTS BELONG TO THE PHRASE'S OVERVIEW, NOT TO ONE OF ITS ENTRIES. A rail
    // selection with no `ref` is the phrase's own landing (`{panel:<phrase>}`); a `ref` names a row INSIDE it — a
    // Summary group (Premise, Promise, Theme, …), a revision, a chapter entry, or the Seed. The bar answers "what
    // has to be true before this PHRASE is final", so it prints under the overview and nowhere inside: a group pane
    // already carries that group's own text, locks and findings, and repeating the phrase's whole criteria list
    // under every Premise/Promise/Theme turns a section the Author opened into a second copy of the phrase page.
    const phraseRequirementsPane = activePhraseSpec !== undefined && !seedOpen && active.ref === undefined;
    // B4 — THE INSTANCE THE PANE'S ACTION BAR ADDRESSES. `selection.phrase` is the row the rail press named; with
    // no row addressed (a kind-level landing) the frame's focused row of that kind is the one on screen. Absent means
    // no `PhraseInstanceRow` — a kind placeholder, a read still out, or a knowledge panel — and the bar renders
    // nothing rather than offering a sign-off for a row that does not exist.
    const selectedPhraseRowId = (active.phrase ?? '').trim();
    const instanceBarRow =
        activePhraseSpec === undefined || seedOpen
            ? undefined
            : phraseInstanceById(
                  view.phraseInstances,
                  selectedPhraseRowId.length > 0
                      ? selectedPhraseRowId
                      : focusedPhraseInstanceId(view, active.panel)
              );

    return (
        <div className="sv-story">
            <div className="sv-story-main">
                <p className={`sv-story-status ${statusClass(story.status, story.pending_kind)}`}>
                    <span className="sv-story-status-badge">{storyStatusLabel(story.status, story.pending_kind)}</span>
                    {story.status_reason ? <span className="sv-story-reason">{story.status_reason}</span> : null}
                    {/* §10 / §6.6 — phase ①'s sampling round, the one number that tells the Author
                        which round the Summary panes are showing. Only phase ① samples, so the line
                        stays off later phases (and off a payload that predates the projection).
                        R6: and off a GROUP-managed book, which runs no sampler at all — the loop writes
                        five groups, so a round number over its Overview would be a number the engine
                        never produced (U3). */}
                    {story.phase === 'summary' && view.sampling !== undefined && !grouped ? (
                        <span className="sv-story-sampling">Sampling round {view.sampling.round}</span>
                    ) : null}

                    {/* R10 (symptom 3, the half the Author actually sees) — WHICH PHRASE the crew is working on,
                        on the one line that is above the fold on EVERY pane. The rail's lit row is the only other
                        phrase word on screen, and it names what the Author is READING, not what the staff is
                        doing; a Phrase-② Writer therefore used to sit under a rail lit on Phrase ① with nothing on
                        the desk to say otherwise. The words are the rail's own vocabulary (`story-nav.crewPhraseMarks`
                        → `phraseLabel`), and the key behind them is derived server-side
                        (`server/api/projections.ts:runPhraseKeyOf`) — never guessed here. An unattributable thread
                        gets its own honest chip rather than Phrase ①, which is the default this requirement removes.
                        It renders for live threads only: closed rows are history, and the line above the pane is
                        the Author's answer to "what are they doing right now". */}
                    {crewMarks.map((mark) => (
                        <span
                            className={`sv-story-crew sv-story-crew-${mark.key}`}
                            data-testid={`crew-phrase-${mark.key}`}
                            key={mark.key}
                            title={[
                                `which phrase the crew's live threads belong to — read off the group rows each thread holds or the phrase its claim key is keyed on (R4, V-3, R10)`,
                                mark.count > 1 ? `${mark.count} threads on it` : '1 thread on it',
                                mark.claimKeys.length > 0
                                    ? `claims: ${mark.claimKeys.join(', ')}`
                                    : 'no work item claimed yet'
                            ].join(' · ')}
                        >
                            crew: {mark.text}
                            {mark.count > 1 ? ` ×${mark.count}` : ''}
                        </span>
                    ))}
                </p>

                {/* U-25 — THE SEED PANES, ONE PER PHRASE. `panel:'seed'` is gone from the nav model, so the Seed opens
                    through its phrase: Phrase ①'s row shows the Author's idea (the P5 badge, the Editor's accepted
                    brief, the D-3b measure), Phrase ②'s row shows the text THAT phrase was started from — never the
                    Author's idea, which is the defect the request named.

                    SEED-ONE-PRESS (2026-11-30) — ONE CARD, and the premise sheet lives INSIDE it now. The two panes used
                    to be stacked: `SeedPane` printed the workspace premise above `PhraseSeedPane`, so the Summary's Seed row
                    showed two cards about one Seed — one of them titled “Seed”, neither of them the field the Author
                    came to type in. The leaf owns the row now, and `PhraseSeedPane` renders the same sheet (the same
                    component, the same D-67/D-76 selectors) under its own collapsed “where this Seed came from” line.
                    Nothing was dropped; the duplicate heading is. */}
                {seedPhrase === undefined ? null : (
                    <>
                        <PhraseSeedPane
                            view={view}
                            actions={actions}
                            phrase={seedPhrase}
                        />
                    </>
                )}

                {/* B4 — THE PANE'S OWN SIGN-OFF / DELETE. The phrase detail pane is where both decisions live now:
                    this is the surface the Author is reading, and signing or discarding the phrase under the cursor
                    never requires finding its rail row again (the rail renders neither verb). It is per INSTANCE
                    (`instanceBarRow`), not per phase. */}
                {instanceBarRow === undefined ? null : (
                    <PhraseInstanceBar storyId={story.id} row={instanceBarRow} actions={actions} />
                )}

                {active.panel === 'summary' && !seedOpen ? (
                    // U1 — the MAIN Summary item's own column: the stalled screen, the Summary surface, and the
                    // phase-level controls that belong to that surface. The wrapper is what makes "on the
                    // main Summary item" a DOM fact rather than a reading: `.sv-summary-column` is the scope
                    // the acceptance tests count the phase controls inside. It is a flex column with the same
                    // gap as `.sv-story-main` (styles/story.css), so nesting the pair changes the spacing not
                    // at all — the reported defect is about WHICH surface renders the block, not where it sits.
                    //
                    // R6 — THE COLUMN HOLDS ONE OF TWO SUMMARY SURFACES. A group-managed book shows the compiled
                    // Overview and its five group rows, or the ONE group the rail's ref addresses; a sampling book
                    // keeps the round (`SummaryPane`) exactly as it was. The group panes and the round are not
                    // merged: the round's dials, candidate cards and selection verbs describe a pipeline a grouped
                    // Story never runs (U3), and printing them over a five-group Overview would put numbers on
                    // screen that the engine never produced.
                    <div className="sv-summary-column">
                        {story.status === 'pending' && story.pending_kind === 'stalled' ? (
                            <StalledReview view={view} actions={actions} />
                        ) : null}

                        {grouped ? (
                            groupFocus === undefined ? (
                                // The Overview: the REVIEWED Summary (D-67), the Author's Choose (D-68), and one
                                // honest row per group. `active` carries the selection so the lit row is the one
                                // the rail is on; `actions` carries the choose verb, which is the pane's only write.
                                <SummaryOverviewPane
                                    view={view}
                                    actions={actions}
                                    selection={active}
                                    onSelect={onSelect}
                                />
                            ) : (
                                // One group: its purpose, its current text, its revision number, its open findings
                                // with the other groups they span. The revise verb is here, not on the Overview.
                                <SummaryGroupPane
                                    view={view}
                                    actions={actions}
                                    groupId={groupFocus.id}
                                    onSelect={onSelect}
                                />
                            )
                        ) : (
                            <SummaryPane
                                // U2 / T10 — the heading is the one naming rule: the focused instance's projected label
                                // ("Summary 2"), else the PHRASE ID (`summary`). The pane takes no frame, so the word is
                                // passed in — and it is passed in as NOTHING, because a caller-supplied word was the
                                // second authority over the name the rail above already prints.
                                paneTitle={phrasePaneTitle(view, 'summary')}
                                story={story}
                                summary={view.summary}
                                revisions={revisions}
                                onRecordRevisionId={onRecordRevision?.id}
                                recommendedRevisionId={recommended}
                                onSelectRevision={onSelectRevision}
                                focus={revisionFocus}
                                focusSelectable={focusSelectable}
                                readyForReview={summaryReadyForReview(view)}
                                sampling={story.summary_sampling ?? view.vocabulary.summary_sampling_default}
                                critics={story.summary_critics ?? view.vocabulary.summary_critics_default}
                                reviewLimit={view.vocabulary.summary_review_limit}
                                onSetSummaryReview={
                                    actions.setSummaryReview
                                        ? (sampling, critics) =>
                                              void actions.setSummaryReview?.(story.id, sampling, critics)
                                        : undefined
                                }
                                // U-4: the pane's own Backtrack, naming the deletions (L-32).
                                backtrackNote={
                                    story.summary_locked ? backtrackStatement(story, 'summary', view) : undefined
                                }
                                onBacktrack={
                                    actions.backtrack ? (phase) => void actions.backtrack?.(story.id, phase) : undefined
                                }
                            />
                        )}

                        {/* U1 (the reported defect) — these controls are PHASE-① SUMMARY-level: accepting the
                            final Summary, the lock gate and its failing Goal/revision/finding reasons, "Request
                            another revision round", and the backtrack/lock information. They describe the whole
                            phase, so they render on the main Summary item and on NO Revision. The gate is the
                            selection, not a new flag: `revisionFocus === undefined` IS "this is the main Summary
                            item", because `story-nav.summaryRevisionFocus` returns an entry exactly when the rail
                            carries a `revision:<id>` ref (and a stale ref already falls back to the overview via
                            `selectionExists` above, so a deleted draft can never hide the Author's controls).
                            `SummaryPane`'s focus branch (`SummaryRevisionPane`) is therefore the Revision surface
                            the report describes: the draft's fields, its Findings, its verdict rows, and its own
                            override — nothing else. `story.phase === 'summary'` and the wiring (`lock`, `actions`)
                            are untouched, so the main item keeps the same commands, disabled reasons and pending
                            states, and later phases' `PhaseControls` (Plotlines/Chapters) are unaffected.

                            R6: the same rule reads `groupFocus === undefined` for a grouped book — the gate signs
                            off the WHOLE Summary, so it belongs under the Overview and not under one group. Its
                            blockers come from `lockCheck`'s group branch (`groupSignOffBlockers`: unwritten groups,
                            open findings at the Summary's blocking costs, open group tasks, a Writer holding a
                            group), which is what keeps the button from claiming a five-group Overview is ready when
                            two groups are empty (U5). The round verb inside the block is dropped for grouped books
                            in `story-phase-controls`. */}
                        {/* B4 (2026-12-02) — THE SUMMARY'S HANDOFF IS A DOOR, NOT A START. The old card fired the
                            hardcoded `{source:'compiled'}` press, bypassing any source/version choice. `PlotlinesHandoff`
                            now navigates to the Plotlines Seed pane, whose primary path is exactly that choice; the rail's
                            `+` beside Plotlines opens the same choice as a new-instance form. */}
                        {revisionFocus === undefined &&
                        groupFocus === undefined &&
                        // Only the FRESH frame has a Seed pane for a not-yet-started Plotlines. Once any Plotlines
                        // instance exists the rail's + beside the Plotlines heading is the start surface for another
                        // one, and sending the Author to an existing instance's receipt would be the wrong promise.
                        !(view.phraseInstances ?? []).some((row) => row.key === 'plotlines') ? (
                            <PlotlinesHandoff
                                view={view}
                                onOpenSeed={onSelect === undefined ? undefined : () => onSelect({ panel: 'plotlines', ref: phraseSeedRef() })}
                            />
                        ) : null}
                    </div>
                ) : null}

                {/* T2 (2026-11-28) / T11 — THE FOUR KNOWLEDGE SUBDIRECTORIES, one route each, all reading the same
                    workspace frame. They sit beside the phrase panes because the rail's Knowledge section lives
                    beside the Phrases section; they do NOT sit under a story-shaped guard, because nothing here
                    belongs to the Story — the entries are the workspace's, and the only story-scoped thing in the
                    four panes is the directive footer, which gets `story.id` as an argument. A ref the frame
                    cannot name is filtered out INSIDE the pane (and `selectionExists` has already fallen the
                    selection back once the read has landed), so a stale click shows the subdirectory rather than
                    an empty column. */}
                {active.panel === 'characters' ? (
                    <CharactersPane
                        knowledge={knowledge}
                        actions={actions}
                        storyId={story.id}
                        workspaceId={story.id}
                        selectedRef={active.ref}
                        onSelect={onSelect}
                    />
                ) : null}
                {active.panel === 'locations' ? (
                    <LocationsPane
                        knowledge={knowledge}
                        actions={actions}
                        storyId={story.id}
                        workspaceId={story.id}
                        selectedRef={active.ref}
                        onSelect={onSelect}
                    />
                ) : null}
                {active.panel === 'items' ? (
                    <ItemsPane
                        knowledge={knowledge}
                        actions={actions}
                        storyId={story.id}
                        workspaceId={story.id}
                        selectedRef={active.ref}
                        onSelect={onSelect}
                    />
                ) : null}
                {active.panel === 'skills' ? (
                    <SkillsPane
                        knowledge={knowledge}
                        actions={actions}
                        storyId={story.id}
                        workspaceId={story.id}
                        selectedRef={active.ref}
                        onSelect={onSelect}
                    />
                ) : null}
                {/* T6 (2026-12-01) — THE CROSS-KIND RESEARCH REQUESTS DESTINATION. It reads the same workspace frame the
                    shelves read, but from the REQUESTS route's own slice: `requests` arrives from
                    `GET /knowledge/requests`, which `state.ts:refreshKnowledgeRequests` lands (or refuses) independently
                    of the entries read. It is NOT a fifth shelf: no `actions`, no directive footer, no kind — the list is
                    the whole surface, and its rows navigate by exact `(kind, id)` through the same `onSelect`. A
                    selection with no ref is the whole list; a ref would fall back to the same selection because
                    `selectionExists` accepts a ref-less panel, and this pane never filters by one. */}
                {active.panel === 'research-requests' ? (
                    <ResearchRequestsPane knowledge={knowledge} onSelect={onSelect} />
                ) : null}

                {active.panel === 'plotlines' && !seedOpen ? (
                    // T-W4 — TWO PLOTLINES SURFACES, ONE ROUTE. A book on the grouped pipeline gets the phrase's
                    // own surface: the brief, the chapter entries, and the ONE entry the rail's ref addresses
                    // (rendered through `plotlinesSurfaceView`, which puts Phrase ②'s read in the slot the shared
                    // entry components read). A classic book keeps `PlotlinesPane`'s §4.3 records exactly as they
                    // were, because nothing about Phrase ② changes what those rows say. The question is the
                    // Setting's (`isPlotlinesGroups`: the phrase read's `mode`, else `story.plotlines_mode`), never
                    // a count of rows, so a slow read cannot flip a book's surface mid-frame.
                    <>
                        {isPlotlinesGroups(view) ? (
                            plotlinesFocus === undefined ? (
                                <PlotlinesOverviewPane
                                    view={plotlinesSurfaceView(view)}
                                    actions={actions}
                                    selection={active}
                                    onSelect={onSelect}
                                    // D-76 / S3 — the family tree's edge resolves against the PARENT's combination
                                    // list, and the parent on this frame is the Summary read: a Plotlines instance's
                                    // Seed is `(parent_phrase_id, seed_from_vector_hash)`, the hash of one of the
                                    // Summary's certified Overviews (`routes.ts`'s lineage write). The swapped view
                                    // puts Phrase ②'s own read in `view.phrase`, so the Summary's `vectors` are read
                                    // off the UNSWAPPED frame here — the only place in this file that still has it.
                                    seedVectors={view.phrase?.vectors}
                                />
                            ) : (
                                <PlotlinesEntryPane
                                    view={plotlinesSurfaceView(view)}
                                    actions={actions}
                                    selection={active}
                                    onSelect={onSelect}
                                />
                            )
                        ) : (
                            <PlotlinesPane view={view} selectedRef={active.ref} />
                        )}
                    </>
                ) : null}

                {active.panel === 'chapters' && !seedOpen ? (
                    <>
                        <PlotlineChapters
                            view={view}
                            actions={actions}
                            paused={paused}
                            liveRuns={liveRuns}
                            killedRuns={killedRuns}
                            // T-W4 — the numbering moved with the rail: Phrase ② is Plotlines, so Chapters is ③.
                            // The pane's heading and the rail's vocabulary are one fact (`story-nav.ALL_STORY_PHRASES`).
                            // U4 (2026-11-29) — the findings rows under each chapter are cut to the Phrase-③ instance
                            // the rail is standing on — the same kind the heading above is titled from. With no
                            // instance read in the frame the helper answers `undefined` and the pane lists everything
                            // it always listed (`story-contract.findingsForPhraseInstance`'s fallback).
                            phraseId={focusedPhraseInstanceId(view, 'narrative')}
                            // T10 / R3 — and the heading is the ONE naming rule, with no caller-supplied word: the
                            // focused Narrative instance's label when the frame has one, otherwise the PHRASE ID
                            // (`narrative`). This used to pass `'Chapters'` as the fallback, which named the artifact
                            // class while the rail row above it named the phrase — the two-names-for-one-thing defect
                            // the same helper was written to stop, and the reason the parameter no longer exists.
                            title={phrasePaneTitle(view, 'narrative')}
                            onlyChapterRef={active.ref}
                        />
                        {/* B4 — the close-out is the WHOLE-WORKSPACE completion prompt, shared by both phase-③
                            surfaces. It is not a phrase sign-off: the phrase's own Sign off lives in the instance
                            bar above (the rail renders no sign-off control). */}
                        <CompletionControl view={view} actions={actions} ledgerState={ledgerState} />
                    </>
                ) : null}

                {active.panel === 'narrative' && !seedOpen ? (
                    // T6 (2026-11-28) — PHRASE ③, TWO SURFACES, ONE ROUTE — the Phrase-② shape one phase over.
                    //
                    // WHY `isPlotlinesGroups` DECIDES THE LANE HERE, RATHER THAN THE PHRASE'S OWN FLAG. Phrase ③ has no
                    // dial of its own: the prose loop is the only writer of the kind, and the lane that HAS one is the
                    // chapter-contract lane — the Seed this phrase composes carries Phase ②'s chapter contracts (next to
                    // the frozen Summary, T10), and only that lane's books have contract text to compose from, so a book
                    // whose Plotlines are the §4.3 records is given no Narrative phrase at all (T3's pin #4). Asking
                    // `story.phrase_started.narrative` instead would send a book that has not been handed over yet to
                    // a prose pane with no rows, and the rail lists that book's classic chapters under the ③ row —
                    // pane and rail would then disagree about which surface the Author is on. `narrativeOpenState`
                    // (which the Open card, the rail mark and the accept statements all switch on) is the SAME lane
                    // question plus the lock, so the two answers can never come apart.
                    narrativeClassicLane ? (
                        <>
                            <PlotlineChapters
                                view={view}
                                actions={actions}
                                paused={paused}
                                liveRuns={liveRuns}
                                killedRuns={killedRuns}
                                // The heading names the rail row the Author clicked, not the artifact class: the ③ row
                                // says `Narrative` for every book, and a pane heading that said `Chapters` under a rail
                                // lit on `Narrative` is the two-name-for-one-thing defect the rail vocabulary exists to
                                // stop. The records underneath are the §4.6 chapters either way.
                                // U4 (2026-11-29) — and the findings under those records follow the SAME row: the
                                // classic-lane mount is still the Narrative pane, so it scopes to the Narrative
                                // instance the rail focused, exactly as the prose lane's entry panes do.
                                phraseId={focusedPhraseInstanceId(view, 'narrative')}
                                title={phrasePaneTitle(view, 'narrative')}
                                onlyChapterRef={active.ref}
                            />
                            <CompletionControl view={view} actions={actions} ledgerState={ledgerState} />
                        </>
                    ) : (
                        <>
                            {narrativeFocus === undefined ? (
                                // THE OVERVIEW — and the Open card inside it for the frames the plotlines accept has
                                // not covered. `narrativeSurfaceView` puts the phrase-③ read in the slot the shared
                                // entry components read, so the rows, their findings, their locks and their marks answer
                                // from the Summary's selectors rather than a third copy of each rule.
                                <NarrativeOverviewPane
                                    view={narrativeSurfaceView(view)}
                                    actions={actions}
                                    selection={active}
                                    onSelect={onSelect}
                                />
                            ) : (
                                <NarrativeEntryPane
                                    view={narrativeSurfaceView(view)}
                                    actions={actions}
                                    selection={active}
                                    onSelect={onSelect}
                                />
                            )}
                            {/* Phase ③'s close-out, on the prose lane exactly as on the classic one: the narrative
                                phrase ENTERS phase 3 and phase 3's lock is `status:'completed'` (L-25a), so the
                                completion prompt and the accept belong here — an Author standing on the chapter prose
                                is standing on the last phase of the loop, and a desk that hid the control until they
                                found the classic pane would read as a book that never finishes. */}
                            <CompletionControl view={view} actions={actions} ledgerState={ledgerState} />
                        </>
                    )
                ) : null}

                {/* WORKSPACE (2026-11-29) — THE FOLDERS ARE GONE, and each removal is a rule, not a deletion:
                      CONTINUITY — its rows were the crew's findings and the phrase panes' own marks, restated in a
                        second place the Author never opened;
                      IDEAS — the whole surface: the folder, the tray, the rail mark
                        (`story-nav.storyAttention`) and the queue's idea row are all gone, so nothing on the desk
                        offers an Idea to decide and there is no tray to keep open;
                      DIGEST — a second telling of what the phrase panes already print;
                      GOAL — not deleted but MOVED: the Goal is the phrase's Requirements now, and it rides under the
                        phrase's own overview (see the `GoalPanel` mount), because "what has to be true before this
                        phrase is final" is a question about the phrase under the cursor, not about the book.
                    A selection that still names a removed panel resolves through `STORY_FOLDERS`/`selectionTitle`
                    to nothing and renders no pane — which is the honest outcome for a deep link to a surface the
                    desk no longer has. */}

                {/* WORKSPACE (2026-11-29) — THE PHRASE'S REQUIREMENTS, mounted where the phrase's work is.
                    WORKSPACE (2026-11-30) — and mounted on the phrase's own LANDING only: the findings list keeps its
                    every-phrase-pane gate, but the bar is the phrase's, so a group entry (Premise, Promise, Theme, …),
                    a revision, a chapter entry or the Seed opens without it (`phraseRequirementsPane`). `phraseKey`
                    is what picks the LEVEL — the Summary's C-14/C-15, the Plotlines' own set, phase ③'s chapter levels
                    plus the whole-Story bar (`GoalPanel.phraseRequirementLevels`) — so the panel never prints another
                    phrase's criteria beside these rows. */}
                {phraseRequirementsPane ? (
                    <GoalPanel
                        goal={view.goal.goal}
                        phase={story.phase}
                        phraseKey={active.panel}
                        progress={view.goal.phase_progress}
                        failing={view.goal.failing}
                        chapterProgress={view.goal.chapter_progress}
                        chapters={view.chapters}
                        levels={view.vocabulary.goal_levels}
                        perChapter={view.vocabulary.per_chapter_criteria}
                        criterionCheckers={view.vocabulary.criterion_checkers}
                        onPatchGoal={
                            actions.patchGoal ? (patch) => void actions.patchGoal?.(story.id, patch) : undefined
                        }
                        onSetChapterBar={
                            actions.setChapterBar
                                ? (chapterId, override) => void actions.setChapterBar?.(story.id, chapterId, override)
                                : undefined
                        }
                    />
                ) : null}
                {/* T4 (AC1b/AC1c) — THE FINDINGS FOLDER IS GONE, and the list it held lives inside every
                    phrase pane, filtered by the finding's own `phrase_key` (`story-nav.phraseFindings` — one
                    filter with the rail badge, so pane and rail cannot disagree about what ② still owes).
                    This single route serves every phrase; the Seed leaf and the knowledge panes are excluded by
                    `phraseFindingsPane`, not by a panel list that would drift behind the rail. */}
                {phraseFindingsPane ? (
                    <PhraseFindings view={view} phraseKey={active.panel} phrases={phrases} actions={actions} />
                ) : null}
                {/* WORKSPACE (2026-11-29) — Settings is a DESTINATION OF THE WORKSPACE, not a folder under the
                    phrases: it is the one panel that configures the thing the rail is standing in. WORKSPACE SETTINGS
                    (2026-11-30) moved its press to the workspace row's gear, so it renders from the shell's selection
                    and beside nothing else. */}
                {active.panel === 'settings' ? <SettingsPane view={view} actions={actions} /> : null}
            </div>
        </div>
    );
}
