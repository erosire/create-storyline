// T6 (2026-11-28) — PHRASE ③'s surface: the chapter PROSE, its entries, and the one verb that opens the phrase.
//
// WHY A PANE RATHER THAN THE CLASSIC `PlotlineChapters`. `PlotlineChapters` renders the §4.6 chapter RECORDS — the
// rows the classic phase-③ writer makes, with their sections and their ledger state. A book whose Plotlines are the
// chapter-contract lane has a different object: one ENTRY PER CHAPTER, each a page of PROSE expanded from that
// chapter's contract beat for beat, each with its own revisions, its Critic findings, its Reader marks and its lock,
// all projected by `GET /stories/:id/phrases/narrative`. Which of the two the desk shows is a wire answer
// (`story.phrase_started.narrative`, echoed by the read's own `mode` — `story-contract.isNarrativeGroups`), never a
// count of rows, and `StoryView` does the routing. The classic pane is not deleted: a classic-lane book and a
// completed book still open it, through the `panel:'chapters'` route AND through the ③ row when the book is on that
// lane (T3's pins #4 and #7).
//
// WHY THE RENDER IS THE SHARED PAIR. A prose entry is a `PhraseGroupRow` on the wire — the Summary group's shape —
// so this pane calls the same `PhraseEntryRows`/`PhraseEntryDetail` components with `NARRATIVE_SURFACE` and
// `editor:'content'`: one rule per rule, from the lock badge to the `writer_busy` refusal to the finding scope.
// THE ONE THING THIS PHRASE DOES NOT HAVE is Phrase ②'s CONTRACT EDITOR. The beats are the contract Phase ② wrote,
// and the prose is what expands them; there is no second contract to edit here, so the Author's hand write is the
// chapter's TEXT through the generic group verb (`POST …/phrases/groups/:id/revise`), exactly as on a Summary group.
//
// WHY THE VIEW IS THE SWAPPED ONE (`story-contract.narrativeSurfaceView`, applied by `StoryView`). Every shared
// selector — `phraseGroups`, `groupOpenFindings`, `groupLockError`, the Reader score marks — resolves through
// `view.phrase`, so the swap lets the Summary's, Phrase ②'s and Phrase ③'s rows answer from ONE set of rules.
import { PHRASE_NARRATIVE_KEY } from '../api';
import {
    isNarrativeGroups,
    narrativeDetailReadError,
    narrativeEntries,
    narrativeOpenState,
    narrativeOpenStatement,
    unwrittenNarrativeEntries,
    type StoryActions,
    type StoryViewData
} from './story-contract';
import { NARRATIVE_SURFACE, PhraseEntryDetail, PhraseEntryRows, PhraseReadState } from './PhraseEntries';
import { parseNarrativeGroupRef, phrasePaneTitle, phraseSeedRef } from './story-nav';
import type { StorySelection } from './story-nav';

export interface NarrativePhrasePaneProps {
    /** The PHRASE-SWAPPED view: `phrase`/`phraseError` hold Phrase ③'s read, not the Summary's. */
    view: StoryViewData;
    /** The pinned action surface; every method is optional, and an absent one says so on the control (U-16). */
    actions?: StoryActions;
    /** The rail's selection, so the chapter row the Author is standing on is the lit one. */
    selection?: StorySelection;
    onSelect?: (selection: StorySelection) => void;
}

/**
 * The one verb this phrase does not have by default: OPENING it.
 *
 * WHY THIS CARD EXISTS, and why it is smaller than Phrase ②'s handoff. A Narrative phrase is not a pane you can
 * simply open — its chapter entries are WRITTEN from a Seed, and that Seed is the package its Plotlines sign-off
 * composes: the accepted Summary the lock froze, then every chapter's heading, beats and guardrails, in chapter
 * order (`server/phrase/narrative.ts:narrativeSeedOf`, fed the frozen Summary by `routes.ts:568`). T10 (2026-11-28)
 * — this card's copy used to name only the contracts, which is the half that hid the Overview the Critic verifies
 * each chapter against as well; the label and the statement name both halves now.
 * Accepting the final Plotlines signs the phase off but starts NO phrase (S2/R1, 2026-11-29: the accept and the
 * start are two presses, because a phrase may not begin without the Seed this card hands over), so the Author who
 * accepts the contracts comes here next and presses this control. It also covers the frames that predates the
 * change: a book whose Plotlines were signed off BEFORE the phrase existed, and any accept whose receipt said the
 * same thing in the route's own words (the receipt line under the Accept names this card as the verb that finishes
 * the handoff).
 *
 * THIS CARD OFFERS THE COMPOSED ARM, and that is a design fact rather than a route limit. `POST
 * …/phrases/narrative/start` answers `{source:'compiled'}` with no text (the default): the prose loop expands each
 * chapter's PLOTPOINTS beat for beat, so the Seed the prose needs is the composed Summary-plus-contracts package, and
 * this card is the verb that hands that package over — one press, nothing to type. It used to claim the route refused
 * anything else (T3's pin #5) and to conclude that a paste box here would promise a start the server turns down. C5
 * (2026-11-29) retired that reading: `routes.ts` (S3) takes `source:'custom'` and `source:'phrase'` on this
 * `seed_source:'derived'` kind exactly as it takes them on Phrase ②, so the other two arms are real — they live on
 * the phrase's Seed row, which is where the Author reads the Seed itself. What this card keeps is the one press its
 * own sentence describes, and the statement under it says where the other arms are.
 *
 * THE THREE STATES ARE THE CONTRACT'S (`story-contract.narrativeOpenState`), and the rail's ③ mark reads the same
 * one — a tick promising a verb and a shut button cannot appear on different frames. The refusal sentences are the
 * contract's too (L-13/U-16: a shut control names the blocker, in the module that owns the rule).
 */
export function NarrativeOpenCard({
    view,
    onOpenSeed
}: {
    view: StoryViewData;
    actions?: StoryActions;
    /** B4 — navigate to this phrase's Seed pane, the start surface with the source/clean-version picker. */
    onOpenSeed?: () => void;
}) {
    const state = narrativeOpenState(view);
    // B4 (2026-12-02) — THE CARD NO LONGER STARTS ANYTHING. It used to fire `{source:'compiled'}` on its own, which
    // is now a second start surface bypassing the source+clean-version picker. The one start surface is the rail's
    // per-kind `+` (and the global `+`), whose form chooses a source instance and a specific clean version. This card
    // says where that is, and the statement keeps the phrase's own account of what a Narrative Seed is.
    const statement = state === 'classic' ? '' : narrativeOpenStatement(view);

    return (
        <div className="sv-pane sv-narrative-open" data-testid="narrative-open-card" data-state={state}>
            <div className="sv-pane-head">
                {/* U2 / T10 — the heading is the ONE naming rule: the instance the rail focused ("Narrative 2"),
                    and the PHRASE ID (`narrative`) when the frame has no focused row — the same word the rail row
                    above prints. `view` here is the phrase-SWAPPED frame, and the instance slots ride the swap
                    untouched, so this heading and the rail row agree by construction. */}
                <h3 className="sv-pane-title">{phrasePaneTitle(view, 'narrative')}</h3>
                <span
                    className="sv-pane-badge"
                    data-tone="ready"
                    data-testid="narrative-open-state"
                >
                    {state === 'started' ? 'open — start another' : 'not started yet'}
                </span>
            </div>
            <p className="sv-pane-subtitle" data-testid="narrative-open-statement">
                {statement}
            </p>
            {/* B4 — THE DOOR, NOT A START. The card used to fire `{source:'compiled'}` itself, which bypasses the
                source/clean-version choice. This press opens the Narrative Seed pane, whose primary path is that
                choice; the rail's + beside Narrative opens the same choice as the new-instance form. */}
            <div className="sv-reviewed-actions">
                <button
                    type="button"
                    className="sv-narrative-open-button"
                    data-testid="narrative-open-seed"
                    disabled={onOpenSeed === undefined}
                    title={
                        onOpenSeed === undefined
                            ? 'This pane was rendered without the rail’s navigation, so there is no Seed pane to open.'
                            : 'Open Narrative’s Seed pane: choose any started phrase and one of its clean compiled versions, or write a Seed of your own.'
                    }
                    onClick={() => onOpenSeed?.()}
                >
                    Choose a Seed and a clean version
                </button>
            </div>
            <p className="sv-group-notice" data-testid="narrative-open-rail">
                Start a Narrative instance with the + beside Narrative in the Phrases rail: choose any started phrase
                and one of its clean compiled versions, or write a Seed of your own. Every start is independent — it
                stops and signs off nothing else.
            </p>
            {state === 'started' ? (
                <p className="sv-group-notice" data-testid="narrative-open-another">
                    {
                        'Narrative is open on this Story already. The rail’s + starts a SECOND Narrative instance beside it; the one that is open keeps its own Seed and its chapter entries (D-72).'
                    }
                </p>
            ) : null}
        </div>
    );
}

/**
 * The phrase's own overview: the heading, the prose entries, and the Open card while the phrase is not started.
 *
 * THE THREE READ STATES COME FIRST for the started phrase, and they are the same three the Summary and Phrase ②
 * panes answer with (in flight, failed, or not this model at all) — `PhraseReadState` with THIS pane's ids and
 * sentences, because "the read failed" and "there are no chapters" are different claims and only the landed read
 * tells them apart (U6).
 *
 * WHY THE CARD COMES BEFORE THE ROWS, and why the rows are absent when the phrase has not started: the entries do
 * not exist yet — they are materialized one per chapter when the Seed is copied — so a row list would be rows of
 * "nothing written" describing chapters the book does not have on this surface. The card is the honest frame.
 */
export function NarrativeOverviewPane({ view, actions, selection, onSelect }: NarrativePhrasePaneProps) {
    const state = narrativeOpenState(view);

    // THE LOOP OWNS THIS SURFACE ONLY ON THE CHAPTER-ENTRY LANE. A classic-lane book has no Narrative phrase at all
    // (T3's pin #4): its phase 3 is the §4.6 records, and `StoryView` sends it there. This is the defensive answer
    // for a frame that reaches the pane anyway — the line names the lane and the surface that owns it, rather than
    // listing zero chapters as if the book had none.
    if (state === 'classic') {
        return (
            <PhraseReadState
                state="legacy"
                surface={NARRATIVE_SURFACE}
                testId="narrative-overview-legacy"
                overrideLine={NARRATIVE_SURFACE.legacyLine}
            />
        );
    }

    // NOT STARTED YET — the accept is owed, or it landed and its start leg did not. One card, no rows.
    if (state !== 'started') {
        return (
            <NarrativeOpenCard
                view={view}
                onOpenSeed={onSelect === undefined ? undefined : () => onSelect({ panel: 'narrative', ref: phraseSeedRef() })}
            />
        );
    }

    const phrase = view.phrase;

    if (phrase === undefined || phrase === null) {
        const failure = narrativeDetailReadError(view);

        if (failure !== undefined) {
            return (
                <PhraseReadState
                    state="failed"
                    surface={NARRATIVE_SURFACE}
                    testId="narrative-overview-error"
                    readErrorId="narrative-read-error"
                    failure={failure}
                    overrideNotice={
                        'This Story started its Narrative phrase on the chapter-prose pipeline, so its chapters exist — the read that lists their state failed. Nothing here is a verdict about the prose; reload the Story to read the chapters again.'
                    }
                />
            );
        }

        return (
            <PhraseReadState
                state="pending"
                surface={NARRATIVE_SURFACE}
                testId="narrative-overview-pending"
                overrideLine={
                    'This Narrative phrase is written as one chapter entry per chapter the Seed this Narrative copied declares. The prose arrives with the phrase read.'
                }
            />
        );
    }

    const entries = narrativeEntries(view);
    const unwritten = unwrittenNarrativeEntries(view);
    const review = phrase.review;

    return (
        <div className="sv-pane sv-summary sv-group-overview sv-narrative-overview" data-testid="narrative-overview">
            <div className="sv-pane-head">
                {/* T10 / R3 — this heading used to hardcode the catalog's word, which is the same defect as the
                    fallback that just went: under a rail row that says `narrative` (or an instance the Author named),
                    a pane heading that says `Narrative` is a second name for the phrase. One call, one rule. */}
                <h3 className="sv-pane-title">{phrasePaneTitle(view, 'narrative')}</h3>
                {/* The server's own count, not a verdict this pane invented — the same read as the rows, and the same
                    shape the Summary and Phrase ② overviews use (`review.written_groups`). */}
                <span className="sv-pane-badge" data-testid="narrative-written">
                    {`${review.written_groups} of ${entries.length} chapters written`}
                </span>
            </div>

            <p className="sv-pane-subtitle">
                The chapters below are the Narrative surface: one entry per chapter the Seed this Narrative copied
                declares, each one a chapter contract from that Seed expanded BEAT FOR BEAT in active voice and story
                format, verified by the Critic against that whole Seed for consistency and contradiction, and scored
                by the Reader like every phrase before it. Each chapter is its own pane in the rail: its revisions, its
                findings, its marks and its lock live there.
            </p>

            {entries.length === 0 ? (
                /* Started with NO entries: the Seed copied, but the contracts declared no chapters — a real state,
                   said plainly. It is not a loading line and not the legacy line (the book IS on the entry model). */
                <p className="sv-summary-flag" data-testid="narrative-empty">
                    No chapter entries yet — the Narrative phrase copied its Seed, and that Seed declared no chapters to
                    expand.
                </p>
            ) : (
                <PhraseEntryRows
                    view={view}
                    entries={entries}
                    surface={NARRATIVE_SURFACE}
                    selection={selection}
                    onSelect={onSelect}
                    label="Narrative chapters"
                />
            )}

            {/* R1's queue sentence, the same shape Phrase ②'s carries: `revision: 0` is the loop's own "never
                written" line, and naming the rows is what separates a queue from an empty book. */}
            {unwritten.length > 0 ? (
                <p className="sv-summary-flag" data-testid="narrative-unwritten">
                    {`${unwritten.length} of ${entries.length} chapters have no prose yet: ${unwritten
                        .map((entry) => entry.title)
                        .join(', ')}.`}
                </p>
            ) : null}
        </div>
    );
}

/**
 * ONE chapter: its prose, its revisions, its Critic findings, its Reader marks, its lock, and the Author's edit.
 *
 * The prose is the RECORD — the text the Writer installed, rendered as Markdown like every other prose region (T2) —
 * and the textarea below is an EDIT that starts EMPTY (R-T2/F6: pre-filling it reads the same chapter twice to a
 * screen reader). The write is the generic group verb with a `{content}` body, which is the shape the route takes;
 * there is no contract editor here, because the beats are Phrase ②'s artifact and this phrase's job is to expand
 * them, not to renegotiate them.
 */
export function NarrativeEntryPane({ view, actions, selection, onSelect }: NarrativePhrasePaneProps) {
    // The chapter the rail's ref addresses, parsed out of `narrative-group:<uuid>` (`StoryView` resolves the
    // selection before routing, and a stale ref has already fallen back to the overview). The shared pane looks the
    // row up BY UUID anyway, so a refetch that reorders the chapters cannot move the pane (U2).
    const entryId = parseNarrativeGroupRef(selection?.ref);

    return (
        <PhraseEntryDetail
            view={view}
            surface={NARRATIVE_SURFACE}
            actions={actions ?? {}}
            entryId={entryId}
            // PHRASE ③'S WRITE IS PROSE. `'plotpoints'` is Phrase ②'s contract editor, and a prose entry has no
            // contract fields to edit (the pane would decode the chapter's text into beats it did not author).
            editor="content"
            onSelect={onSelect}
        />
    );
}

export default NarrativeOverviewPane;
