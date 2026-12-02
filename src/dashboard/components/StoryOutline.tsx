// The left rail's second half: the Story's phrases, their children, and the Story's supporting sheets and folders.
//
// R6 — WHAT THE PHRASE LIST HOLDS. T-W4 turned the second phrase on, so `STORY_PHRASES` now carries Summary ① and
// Plotlines ②: the rail is the content area's table of contents, and a grouped book's content area opens the Summary
// Overview, one of its five groups, the Plotlines phrase, one of its chapter entries, or a folder. Under each phrase
// header the rows are the server's ENTRY rows when the book is group-managed on that phrase, and the sampling round's
// `Revision 1 … N` drafts under Summary when it is not — see `groupChildren`/`summaryChildren`/`plotlineChildren`.
// Chapters still has no rail row (no group loop writes its rows), and Characters is no longer numbered: since
// T2 (2026-11-28) it is one subdirectory of the WORKSPACE KNOWLEDGE section — Characters, Locations, Items — which
// the rail lists beside the phrases because those rows belong to the workspace rather than to any one Story
// (they were `Supplements` before, and before that Phrase ②).
//
// WHY THE RAIL IS A PURE NAVIGATOR: the content area shows exactly one thing at a time, and the
// rail is the only place that decision is made. It therefore renders the phrase/folder list and
// nothing else — no article counts, no "one article per folder" sentence, no running commentary.
// Three marks are the exception, and all three are decisions rather than decoration: the Summary's
// tick ("ready for review"), one badge on a Revision that still has OPEN Critical/Major findings
// against it, and the STRIKE-THROUGH on a Revision a round parked as history (T4/R2, then R6 — the Author
// has to see WHICH revision went at a glance, so the word `DISCARDED` became a struck-out label; the word
// itself stays in the accessible name, and the reason stays in the tooltip). Minor findings never badge —
// they are filed, not raised. A child row is a leaf, so it carries no chevron: there is nothing to expand.
//
// A PHRASE HEADER IS ALSO A DISCLOSURE CONTROL (U-21): clicking `Phrase 1` folds its children away and
// clicking it again unfolds them, which is how the Author gets the rail back to four lines. It changes
// what the rail SHOWS and nothing else — the collapsed phrase's rows are unmounted, never deleted, so
// re-expanding restores every row, its strike-through, its badge and its tooltip, in the same order.
//
// U-25 — THE SEED IS A PHRASE CHILD, NOT A RAIL ROW OF ITS OWN. The rail used to pin one `Seed → "The Author's
// idea"` row above `Phrases`, which claimed one Seed for the whole Story. Each Phrase has its own: Phrase ①'s is the
// Author's idea, Phrase ②'s is the text its Start copied (the compiled Overview, or the Author's own words). So the
// row moved INSIDE every phrase's children list, first, and it folds with them — collapsed means it leaves the DOM
// like any other leaf — and it navigates as `{panel:<phrase>, ref: phraseSeedRef()}`, the same ref-on-a-panel shape
// a Summary group and a chapter entry use. Nothing in the rail offers a `panel:'seed'` selection any more.
//
// B4 (2026-12-02) — THE RAIL IS FLAT, GROUPED BY KIND, AND EVERY INSTANCE OWNS ITS LIFECYCLE.
//
// The phrase tree is gone: Summary, Plotlines and Narrative are three sections, each listing that kind's instances
// in server order (or its kind placeholder). A row's Seed lineage (`parentId`) is data, not a nesting edge. Every
// started row carries its own state badge (signed off / stopped / open) and Stop/Resume; none of those controls reads
// `story.phase`, and stopping one row moves no sibling. SIGN OFF and DELETE are NOT rail controls: they belong to the
// phrase detail pane's own action bar (`PhraseInstanceBar`, mounted by `StoryView` for the instance under the
// cursor), where the Author is already reading the text they sign or discard — the rail is a navigator and does not
// duplicate them. Each section's `+` opens the one start surface — `InstanceStartForm` — whose source select lists
// every started phrase and whose second select names a specific clean compiled version.

import { Fragment, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
    STORY_KNOWLEDGE,
    // T6 (2026-12-01) — THE CROSS-KIND RESEARCH DESTINATION under the same heading. It is a SEPARATE table from
    // `STORY_KNOWLEDGE` on purpose: the four shelf rows are the wire's kinds, this row is a list over all of them, and
    // the rail must never hand the request composer a knowledge kind it does not own (see `story-nav.StoryResearchKey`).
    STORY_RESEARCH,
    attentionFor,
    chaptersInOrder,
    phraseLoaded,
    // U-25 — the Seed row's synthetic ref: the rail builds the row from it and the pane routes on it, so neither
    // side ever writes the bare string.
    phraseSeedRef,
    // B4 (2026-12-02) — THE RAIL IS FLAT AND GROUPED BY KIND: `railPhraseGroups` answers Summary / Plotlines /
    // Narrative in `STORY_PHRASES` order, each section carrying the started instances in server order or its kind
    // placeholder. A row's `parent_phrase_id` is provenance data on the spec, never a nesting edge.
    phraseLabel,
    phraseSpecStatusWord,
    railPhraseGroups,
    // T-W4 — Phrase ②'s rail vocabulary: the chapter-entry rows, and the predicate that decides whether the
    // header offers a `start` tick.
    plotlineRailEntries,
    plotlinesInOrder,
    // T6 (2026-11-28) — PHRASE ③'s rail vocabulary, the same three helpers one phase over: the prose-entry rows,
    // the "open it" prompt, and whether the phrase's rows ARE the entry model at all.
    narrativeRailEntries,
    narrativeRailSurfaceOpen,
    // T11 — the workspace frame's own row model: creation order, exact-id lookup and the landing gate.
    // The rail lists each shelf's children only when the read has LANDED; an unread frame draws the
    // four shelf rows and nothing under them, which is the same U6 rule the panes follow.
    knowledgeEntries,
    knowledgeReadLanded,
    summaryGroupEntries,
    summaryReadyForReview,
    summaryRevisionRef,
    summaryRevisions
} from './story-nav';
import type {
    StoryAttention,
    StoryPhraseKey,
    StoryPhraseSpec,
    StorySelection,
    SummaryRevisionEntry
} from './story-nav';
// T4 (AC2) — the WORKSPACE phrase catalog travels to the rail as the wire rows themselves: the rail flags
// customs off `custom`, the add form sends `PhraseCreateInput` untouched, and nothing in between reshapes
// what the server owns.
import type {
    PhraseCatalogEntry,
    PhraseCleanVersion,
    PhraseCreateInput,
    PhraseInstanceRow,
    PhraseStartInput,
    PhraseVersionsResult,
    WorkspaceKnowledgeFrame
} from '../api';
// T4 (2026-11-30) — the knowledge shelf verbs speak the workspace's own category union, not a parallel string type.
// F1 (2026-11-30) — the constant is the same four-kind list in the wire's order, reused for the legacy global-stop
// fallback (a stopped Story with no stored holds still holds every shelf).
import { WORKSPACE_KNOWLEDGE_CATEGORIES, type WorkspaceKnowledgeCategory } from '../../types';
import {
    // S2 (2026-11-29) - which INSTANCE the frame's rows belong to: the rail lists record children only under that row,
    // and lights only that row. `phraseInstancesRead` separates "the read answered, there are no rows" from "the read
    // has not landed" (the rail's fallback line).
    allPhraseSeedCandidates,
    focusedPhraseInstanceId,
    phraseInstancesRead,
    // B4 (2026-12-02) — THE START FORM'S SOURCE LIST AND ITS OPTION WORDS. The form offers every started phrase a
    // Seed may be copied from (same kind included), Summary first and signed-off first, through the SAME helpers the
    // Seed pane uses; a private list in the rail is how two start surfaces come to offer different sources.
    phraseSeedCandidateOptionLabel,
    // C3 (2026-11-29) — the three kinds the desk ships: the "+ new phrase" form's KIND list is this trio, filtered
    // out of the catalog, so a pre-upgrade workspace's legacy custom row cannot become a fourth start option.
    isPresetPhraseKind,
    groupLockActorLabel,
    isGroupSummary,
    // T-W4 — Phrase ②'s read states. `isPlotlinesGroups` is the dial question (absent means classic) and the two
    // read predicates are what separate "the entries are on their way" from "the entries could not be read",
    // which is the U6 rule restated for the second phrase.
    isPlotlinesGroups,
    isOpenFinding,
    // T6 (2026-11-28) — PHRASE ③'s read states, the third set of the same three predicates. The two read
    // predicates separate "the chapters are on their way" from "the chapters could not be read" (U6, restated for
    // the third route); the SURFACE question itself is `story-nav.narrativeRailSurfaceOpen` below, because that is
    // the same gate `state.ts:narrativeDetailWanted` fetches behind.
    narrativeDetailReadError,
    narrativeDetailReadLanded,
    phraseDetailReadError,
    phraseDetailReadLanded,
    phraseOverallScore,
    phraseReadError,
    plotlinesStarted,
    type PhraseLockActor,
    type StoryViewData
} from './story-contract';

function CheckIcon() {
    return (
        <svg className="outline-check" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
            <path
                d="M3.2 8.4 6.4 11.6 12.8 5.2"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}

function isActive(selection: StorySelection, panel: StorySelection['panel'], ref?: string): boolean {
    return selection.panel === panel && (selection.ref ?? undefined) === ref;
}

/** One entry under a phrase. A Summary entry is one flat Revision and its findings badge. */
interface OutlineChildSpec {
    ref: string;
    title: string;
    /**
     * U-25 — this row is a phrase's OWN Seed, the synthetic child every phrase carries. It is the only child row
     * that is not a record off the wire, and the flag is what keeps it addressable: the row keeps the
     * `.outline-item--seed` class the rail has always carried (so the stylesheet's rule for a Seed row is still the
     * rule for THIS row), it carries `data-testid="outline-seed"`, and it takes none of the record marks below —
     * no findings badge, no state word, no score, no attention dot, because a Seed is pinned truth, not work.
     */
    seed?: boolean;
    /**
     * Open Critical/Major findings filed against this revision — the badge. Minor findings are
     * filed, not raised: a revision that only has those has nothing for the Author to answer, so
     * it earns no badge.
     */
    findings?: number;
    state?: string;
    /**
     * Recorded explanation for a `discarded` state (T4/R1), already trimmed and absent when the row has
     * none. It only feeds the row's TOOLTIP — the row itself says "discarded" (struck name, plus the
     * screen-reader word), so no tooltip is needed to discover the state (R2/R6).
     */
    discardReason?: string;
    /**
     * R6 — one word for a Summary GROUP's state, rendered as a pill (`outline-state`). A group row has no
     * engine `state` string of its own: what it can honestly say is whether the Writer holds its text and
     * whether anything has been written at all. Never set on a revision row, so the sampling rail's rows —
     * and every test that reads their exact accessible names — are untouched.
     */
    mark?: string;
    /** The pill's tone: the Writer holding the job reads as activity (accent), unwritten as amber. */
    markTone?: 'writer' | 'todo';
    /**
     * T3 — the group's latest Critic score, an integer percentage (`84` prints as `84%`). Set on GROUP rows
     * only, from `story-nav.summaryGroupEntries`; a sampling rail's Revision rows carry none, so their
     * accessible names are byte-for-byte what they were before percentages existed on this rail. Absent
     * means never scored, which renders NOTHING — a `0%` would claim a review that never ran.
     */
    score?: number;
    /**
     * T3 — the percentage this group's latest score moved FROM, for the row's tooltip only. The rail has
     * 320px and one number fits; the movement is the fact worth a hover, and it comes from the same
     * `scores` array the pane prints.
     */
    previousScore?: number;
    /**
     * R1 — the group's text is LOCKED IN: settled content, not revisable, its own findings void, the other
     * groups adapting to it. Set only for a locked group row, so an unlocked row (and every sampling-revision
     * row) keeps the exact accessible name it had before locks existed.
     */
    locked?: boolean;
    /**
     * R1 — WHO made the lock (`'author'` | `'editor'`), absent when the wire row names no actor. It is tooltip
     * words only: the rail's one word is `Locked`, and the pane's badge is where the actor is read (the rail is
     * 320px and the actor changes nothing about which row to click).
     */
    lockedBy?: PhraseLockActor;
    /**
     * R1 — the revision the lock stands on, for the row's tooltip. The pane's badge prints the same number from
     * the same selector (`story-nav.summaryGroupEntries`), so rail and pane cannot name two different texts.
     */
    lockedRevision?: number;
    /**
     * The revision this row's own record is up to, printed beside its name as `v<n>` (e.g. `Premise v2`).
     *
     * WHY IT IS OPTIONAL. Only rows backed by a `PhraseGroupRow` carry a revision number on the wire — the
     * Summary's five groups, Phrase ②'s chapter entries and Phrase ③'s prose entries. A Seed is pinned text
     * with no revision line, a cast member has none, and the classic chapter records carry no number either,
     * so those rows print their name alone rather than a `v0` the wire never sent. A written group at
     * `revision: 0` DOES print `v0`: R1's never-written line is the group's current revision, not an absent
     * field, and the Summary heading rule (U-24) already prints a real zero.
     */
    version?: number;
}

/** The engine's word for a draft a round parked as history (§4.17, P13/D-22). */
const DISCARDED_STATE = 'discarded';

/**
 * U-25 — the Seed child every phrase carries, and the rail's FIRST row under every phrase header.
 *
 * WHY EVERY PHRASE HAS ONE. The Author's words are the whole request: "The Seed (The Author's Idea) belongs to the
 * Phrase 1, so it should be under Phrase 1 as seed. Phrase 2 have different seed". Each phrase is a discrete
 * surface with its own Seed — Phrase ①'s is `story.idea` (`server/phrase/catalog.ts:phraseSeedOf`), Phrase ②'s is the
 * text its Start copied — and the desk has no third, story-level Seed. So the row the rail used to pin ABOVE the
 * phrases moved INSIDE each one, and the two Seeds are now two rows that open two different panes.
 *
 * WHY IT IS BUILT FROM THE PHRASE LIST, NOT HARDCODED. The row is prepended to whatever `STORY_PHRASES` renders
 * (see the map below), so Phrase ③ inherits its Seed row the day the rail gains the phrase — the rule lives once,
 * on the phrase list, rather than in a branch per phrase key.
 *
 * WHY IT IS NOT MERGED WITH THE RECORD ROWS' MARKS. A Seed cannot hold an open finding, a Writer, a score or a
 * discard: nothing answers to it, so it renders as a bare named row. Its class hook (`.outline-item--seed`) stays
 * so the stylesheet keeps one rule for "a Seed row" wherever the rail shows one.
 */
const seedChild = (): OutlineChildSpec => ({ ref: phraseSeedRef(), title: 'Seed', seed: true });

/** Phase ① is a flat Revision 1…N list — no Overview/sub-tree. */
function summaryChildren(revisions: SummaryRevisionEntry[]): OutlineChildSpec[] {
    return revisions.map((entry) => ({
        ref: summaryRevisionRef(entry.revision.id),
        title: `Revision ${entry.index}`,
        findings: entry.findings.filter(
            (finding) => isOpenFinding(finding) && (finding.cost === 'critical' || finding.cost === 'major')
        ).length,
        state: entry.revision.state,
        discardReason: entry.discardReason
    }));
}

/**
 * R6 / U2 — the rail's children of the Summary phrase when the book is GROUP-MANAGED: the server's five group
 * rows, in composition order, named by their own titles.
 *
 * WHY NOT `Revision 1 … N` here. The sampling rail listed drafts because phase ① wrote whole-Summary drafts the
 * Author could compare and pick. A grouped Story writes five NAMED parts, each with its own revision number
 * (which belongs in the group's own pane, U3), so a `Revision N` row would name a draft the Author cannot open
 * and hide the one thing that identifies the pane — which group it is. Archived history is not a row either: the
 * projection sends metadata for superseded rows and no prose, so a row a reader cannot open is decoration.
 *
 * The badge keeps the sampling rail's rule (open Critical/Major only), and the counts come from
 * `story-nav.summaryGroupEntries` — the same `groupBlockingFindings` read the Overview pane and the Accept gate
 * use, so a badge can never disagree with the pane it points at. `state` stays unset: a group is never
 * `discarded`, so it must not take the struck-out mark the stylesheet keys on.
 */
function groupChildren(view: StoryViewData): OutlineChildSpec[] {
    return summaryGroupEntries(view).map((entry) => ({
        ref: entry.ref,
        // U6: the accessible name IS the group title, with its current revision beside it (`Premise v2`) —
        // the one number the pane prints under `Revision N`, so the rail answers "which version is this?"
        // without opening the group.
        title: entry.group.title,
        version: entry.group.revision,
        findings: entry.blockingFindings,
        // T3 — the score the pass wrote for THIS group, latest first. `!== undefined` rather than truthy:
        // a scored-zero group prints `0%`, and rendering nothing there would hide the worst number on the
        // rail. `previousScore` rides along for the tooltip (the rail has no room for a second figure).
        ...(entry.score === undefined ? {} : { score: entry.score }),
        ...(entry.previousScore === undefined ? {} : { previousScore: entry.previousScore }),
        // R1 — the lock, passed through from the SAME entries the pane's badge reads
        // (`story-nav.summaryGroupEntries` → `story-contract.isGroupLocked`), so a row can never show `Locked`
        // over a group the pane says is open. Set only for a locked row: an unlocked group renders no word,
        // which keeps every pre-lock row name byte-for-byte what its tests already pin.
        ...(entry.locked === true
            ? { locked: true as const, lockedBy: entry.lockedBy, lockedRevision: entry.lockedRevision }
            : {}),
        ...(entry.writerBusy
            ? { mark: 'writer', markTone: 'writer' as const }
            : entry.written
              ? {}
              : { mark: 'to write', markTone: 'todo' as const })
    }));
}

/**
 * T-W4 — the rail's children of Phrase ②: the server's CHAPTER-ENTRY rows, in composition order, named by their
 * own titles ("Chapter 1 — The Salt Road"), each addressed by `plotlines-group:<uuid>`.
 *
 * WHY NOT `Plotline 1 … N`. Those rows belong to the other Plotlines surface: a classic book's §4.3 records pane,
 * whose list the pane itself draws from `view.plotlines`. Which of the two the rail shows is the Setting's answer
 * (`story.plotlines_mode` + the phrase's own `mode`, read by `isPlotlinesGroups`), never a count of rows — so a
 * book that has both (a classic history, a dial the Author just turned on) cannot get a mixed rail.
 *
 * The marks come from `story-nav.plotlineRailEntries`, which evaluates the SAME `groupBlockingFindings` and
 * `isGroupLocked` selectors the entry pane uses (through the phrase-swap view), so a badge can never disagree
 * with the pane it points at. No score percentages here: Phrase ②'s entries are contracts, and nothing in the wire
 * scores a contract the way a Reader pass scores a Summary section.
 */
function plotlineChildren(view: StoryViewData): OutlineChildSpec[] {
    return plotlineRailEntries(view).map((row) => ({
        ref: row.ref,
        title: row.entry.title,
        // The entry's contract is revisioned exactly as a Summary group is, so the rail says which one is
        // current instead of making the Author open the pane for the number (`Revision N` there).
        version: row.entry.revision,
        findings: row.blockingFindings,
        ...(row.locked === true
            ? { locked: true as const, lockedBy: row.lockedBy, lockedRevision: row.lockedRevision }
            : {}),
        ...(row.writerBusy
            ? { mark: 'writer', markTone: 'writer' as const }
            : row.written
              ? {}
              : { mark: 'to write', markTone: 'todo' as const })
    }));
}

/**
 * T6 (2026-11-28) — the rail's children of PHRASE ③: the chapter PROSE entries, addressed by
 * `narrative-group:<uuid>`, each opening its own pane.
 *
 * WHY THE MARKS INCLUDE A SCORE HERE AND NOT UNDER Phrase ②. A chapter entry's contract is not scored, but its
 * PROSE is: the Reader pass exists to score pages, and the percentage is the number the phrase exists to move. It
 * rides the row through the same `groupScorePercent` read the Summary's rows use (`story-nav.narrativeRailEntries`),
 * so the rail, the entry pane and the phrase's counts describe one mark rather than three.
 *
 * WHY THIS BUILDS NOTHING FOR A CLASSIC-LANE BOOK. That book has no Narrative phrase (`story-contract.narrativeOpenState`
 * → `'classic'`, T3's pin #4), so the rows below its ③ header are the §4.6 chapter records — which is what the CALLER
 * supplies instead (see the ternary in the phrase map, and `StoryView`'s matching classic branch). A rail that listed
 * prose entries the server never wrote would put rows on screen whose panes cannot answer.
 */
function narrativeChildren(view: StoryViewData): OutlineChildSpec[] {
    return narrativeRailEntries(view).map((row) => ({
        ref: row.ref,
        // U6 again: the accessible name IS the chapter's own title, as the phrase read sent it.
        title: row.entry.title,
        // The prose entry carries a revision line like every other `PhraseGroupRow`, so its current number
        // rides the row beside the name.
        version: row.entry.revision,
        findings: row.blockingFindings,
        ...(row.locked === true
            ? { locked: true as const, lockedBy: row.lockedBy, lockedRevision: row.lockedRevision }
            : {}),
        ...(row.writerBusy
            ? { mark: 'writer', markTone: 'writer' as const }
            : row.written
              ? {}
              : { mark: 'to write', markTone: 'todo' as const }),
        ...(row.score === undefined ? {} : { score: row.score })
    }));
}

/**
 * T3 — the score's tooltip: the number, and the movement behind it when there is one.
 *
 * The rail row prints `84%` and nothing else, because the column is 320px and the number is what the eye
 * compares down the list. What the row cannot fit is the direction, and that is the half the request asks
 * for ("the user sees how the phrase improves over time"), so it goes where the rail puts every other
 * un-fittable fact — the row's own `title`. A first pass says so plainly instead of implying a missing zero.
 */
function scoreTooltip(score: number, previousScore?: number): string {
    if (previousScore === undefined) return `Score ${score}% — the first pass over this group`;

    const moved = score - previousScore;

    return `Score ${score}% — ${moved === 0 ? 'unchanged' : moved > 0 ? `up ${moved}` : `down ${-moved}`} from ${previousScore}%`;
}

/**
 * R1 — the lock's tooltip words: the two facts the 320px rail cannot fit.
 *
 * The row itself prints ONE word, `Locked`, because the row's job is to say "this text is settled" and the
 * accessible name has to stay short enough to read down the list. WHICH text is settled (the revision the lock
 * stands on) and WHO settled it are the facts a hover is for, and they come from the same selectors the pane's
 * badge prints (`story-nav.summaryGroupEntries`), so rail and pane describe one lock. An actor the wire never
 * named reads as `by crew` rather than as a guessed Author — the pane's badge follows the same rule
 * (`story-contract.groupLockActorLabel`).
 */
function lockTooltip(child: OutlineChildSpec): string {
    const who = groupLockActorLabel(child.lockedBy).toLowerCase();
    const revision = child.lockedRevision === undefined ? '' : ` at Revision ${child.lockedRevision}`;

    return `Locked in${revision} by ${who}: this group's text is settled content — it cannot be revised from its pane, and the other groups adapt to it (R1).`;
}

/**
 * T3 — the phrase header's tooltip. The header prints ONE number, the average, so the tooltip carries the
 * breakdown behind it: every group's latest percentage, in server order. `not scored` can only appear on a
 * group the average already ignores, and since one pass scores all five, in practice it never shows.
 */
function overallScoreTooltip(view: StoryViewData): string {
    const parts = summaryGroupEntries(view).map(
        (entry) => `${entry.group.title} ${entry.score === undefined ? 'not scored' : `${entry.score}%`}`
    );

    return `Overall score — the average of every group: ${parts.join(', ')}`;
}

/**
 * T4/R2, then R6: a parked draft is marked in the row itself, not by hover. The visible mark used to be a
 * `DISCARDED` pill; the report is that the word is noise once the row is obviously not the live one, so the
 * visible mark is now the STRUCK-THROUGH revision name (`app.css` — `.outline-child[data-state='discarded']
 * .outline-name`). The row's own `data-state` is what the stylesheet keys on, so the marker needs no text
 * to be visible, survives greyscale (a strike is a shape, not a hue), and adds nothing to scan.
 *
 * The word still exists for a screen reader, as `.sr-only` text inside the row's button: the row stays a
 * plain selectable button, its accessible name still reads "Revision 1 Discarded", and no `aria-label` is
 * used — an `aria-label` would REPLACE that name and swallow the findings badge's and attention mark's own
 * labels. The tooltip keeps the recorded reason. No SVG: a leaf row carries no icon, and a test pins that.
 *
 * The text node before the span is the word separator, and its POSITION is load-bearing (T5 pinned the
 * failure: the tree flattened the row into "Revision 1Discarded"). Verified against `dom-accessibility-api`,
 * the implementation the suite queries through:
 *   - it sits at the ROW level, as a sibling of the two spans, not at the edge of the span's own text — each
 *     nested element's contribution is computed and then TRIMMED (`computeMiscTextAlternative` ends in
 *     `.trim()`), so a space inside or beside the span's text is dropped, while a text node between the spans
 *     is returned verbatim by the text-node branch and lands mid-string, out of reach of the final trim;
 *   - a plain space, not an NBSP: the flat string keeps a single mid-string whitespace, so the name is
 *     "Revision 1 Discarded". An NBSP would surface as U+00A0 in the name (that implementation only
 *     collapses RUNS of whitespace), which no reader promises to normalize;
 *   - the name does not depend on the stylesheet either: `.sr-only` clips the box visually but never removes
 *     the text from the accessibility tree, and the accessible name comes from the text alone.
 */
function DiscardedMark() {
    return (
        <>
            {' '}
            <span className="sr-only">Discarded</span>
        </>
    );
}

/**
 * R1 — the rail's lock mark, and it is a WORD rather than a glyph.
 *
 * Same rule the discarded row already follows: the mark has to survive greyscale and a screen reader, and the
 * accessible name is built from text. `Locked` sits in the row right after the group's title, so a reader
 * hearing the list hears "Premise Locked" before any of the counts, and the padlock colour (`app.css`) only
 * adds speed. The word is short on purpose: the rail is 320px, and the facts it cannot fit — which revision is
 * settled, and who settled it — ride the row's tooltip (`lockTooltip`).
 */
function LockMark() {
    return (
        <>
            {' '}
            <span className="outline-lock" data-testid="outline-group-lock">
                Locked
            </span>
        </>
    );
}

/**
 * The row's tooltip, COMPOSED from every reason the row has, joined in reading order.
 *
 * The old spelling was a `??` chain, so an attention label hid the state line entirely. Segments keep both:
 * attention label, then `title · state`, then `Discard reason: …` when one is recorded. A non-discarded row
 * is byte-for-byte what it was before, and a row with nothing to say still has no tooltip.
 */
function childTooltip(child: OutlineChildSpec, attention: StoryAttention | undefined): string | undefined {
    const segments: string[] = [];

    if (attention !== undefined) segments.push(attention.label);
    // R1 — the lock's two un-fittable facts, in reading order after the attention label and before the engine
    // state line (a group row has no `state`, so for a locked group this is usually the whole tooltip).
    if (child.locked === true) segments.push(lockTooltip(child));
    if (child.state !== undefined) segments.push(`${child.title} · ${child.state}`);
    if (child.state === DISCARDED_STATE && child.discardReason !== undefined) {
        segments.push(`Discard reason: ${child.discardReason}`);
    }

    return segments.length > 0 ? segments.join(' · ') : undefined;
}

/** The rail's one status mark: a dot plus the reason, never a second paragraph of detail. */
function AttentionMark({ attention }: { attention: StoryAttention }) {
    return (
        <span className="outline-attention" data-tone={attention.tone} title={attention.label}>
            <span className="outline-attention__dot" aria-hidden="true" />
            <span className="sr-only">{attention.label}</span>
        </span>
    );
}

function attentionClass(attention: StoryAttention | undefined): string {
    return attention ? ` outline-item--attention outline-item--${attention.tone}` : '';
}

/**
 * WORKSPACE LABEL (2026-11-30) — THE NAME TO PUT IN THE FIELD, or `''` for a row nobody named.
 *
 * `spec.label` is the row's EFFECTIVE display name off the wire (`api.ts:PhraseInstanceRow.label`): the Author's
 * trimmed label, or the phrase `key` when the row is unlabeled. Prefilling that fallback would turn "I never named
 * this row" into a stored name equal to the id, so a label that IS the key pre-fills blank — the rail prints the same
 * word either way, and the unlabeled state stays something the Author can still arrive at by leaving the box empty.
 */
function namedLabel(phrase: StoryPhraseSpec): string {
    const label = (phrase.label ?? '').trim();

    return label.length === 0 || label === String(phrase.key) ? '' : label;
}

export interface StoryOutlineProps {
    view?: StoryViewData | null;
    selection: StorySelection;
    onSelect: (selection: StorySelection) => void;
    /**
     * T4 (AC2a) — the WORKSPACE phrase catalog (`GET /phrases`, `state.ts:phraseCatalog`). The numbered
     * presets are the rail's own list; ONLY the custom rows come from here, which is what lets the rail
     * print a phrase the Author added without the desk ever inventing a key. `null`/absent means the read
     * has not landed, and the rail renders the presets alone — unknown is not empty.
     */
    phrases?: PhraseCatalogEntry[] | null;
    /**
     * T4 (AC2a) / WORKSPACE (2026-11-29) — the ADD verb (`state.ts:createPhrase`). The rail NO LONGER RENDERS THE
     * FORM: the phrase kinds are the three the platform ships, so nothing on the rail POSTs a new kind. The prop
     * stays because the store verb and the wire route stay, and a host that wires it costs the rail nothing.
     */
    onCreatePhrase?: (input: PhraseCreateInput) => void;
    /**
     * T4 (AC2c) / WORKSPACE (2026-11-29) — the REMOVE verb for CUSTOM rows (`state.ts:removePhrase`). Same state as
     * the add: no affordance is rendered, because a preset is not a deletable row and there are no custom rows left
     * for the rail to list.
     */
    onRemovePhrase?: (key: string) => void;
    /**
     * S2 (2026-11-29) - START AN INSTANCE, which is a different act from `onCreatePhrase` and must not be confused
     * with it. `createPhrase` adds a phrase KIND to the workspace (`POST /phrases`); this starts a row of a kind THIS
     * book already has (`POST /stories/:id/phrases/:key/start`), which is how a second Summary or a new Plotlines row
     * comes to exist. The body is the wire's own `PhraseStartInput`; this rail's ask sends a pasted brief as
     * `source:'custom'` plus its text, because the picked-parent arm belongs on an existing phrase's Seed pane.
     *
     * Absent means the host wires no start, and the rail renders no instance form - the standing rule that the rail
     * only ever offers a press a real verb stands behind.
     */
    onStartPhrase?: (key: string, input: PhraseStartInput) => void;
    /**
     * WORKSPACE LABEL (2026-11-30) — NAME ONE INSTANCE (`state.ts:renamePhrase`, `PATCH
     * /stories/:id/phrases/:phraseId/label`). The rail's row is where the Author is standing when they decide a row
     * deserves a better name, so the affordance hangs off the row itself — and it hangs off a STARTED row only,
     * because only a started row exists on the server as a row with a label field to write. An unstarted kind
     * placeholder shows no control rather than a control that would write nothing.
     *
     * `label` is what to store, already trimmed by the caller, and `''` is the Author CLEARING the name (the row
     * falls back to its phrase id). Absent means the host wires no rename, and the rail renders no affordance —
     * the standing rule that the rail only ever offers a press a real verb stands behind.
     */
    onRenamePhrase?: (phraseId: string, label: string) => void;
    /**
     * T4 (2026-11-30) — PER-PIECE LIFECYCLE.
     *
     * Each STARTED phrase instance owns an independent on/off hold (`PhraseInstanceRow.stopped`), and the rail draws
     * STOP or RESUME on that row's own id. The workspace Stop stays the whole-book cord; these verbs are the scoped
     * half, so a press on Summary 2 can never halt Summary 1, and the control is a SIBLING of the header button (a
     * nested button is invalid markup and the header's click is fold-plus-navigate, which a lifecycle press must not
     * steal). Absent means the host wires no verb, and the rail renders no press it cannot fulfil.
     */
    onStopPhrase?: (phraseId: string) => void;
    /** T4 — re-arm ONE phrase instance (`PhraseInstanceRow.id`); the other holds stay stopped. */
    onResumePhrase?: (phraseId: string) => void;
    /**
     * B4 — READ ONE SOURCE PHRASE'S CLEAN VERSIONS for the new-instance form's second select.
     *
     * The form fetches versions when a source is picked and sends `{source:'phrase', from_phrase_id,
     * from_vector_hash}`. Absent means this host binds no version read: the form then offers the paste/compiled arms
     * alone, because a select whose answer nobody can fetch is a control that lies (U-16).
     */
    onLoadPhraseVersions?: (phraseId: string) => Promise<PhraseVersionsResult> | PhraseVersionsResult;
    /**
     * T11 — the OPEN workspace's Knowledge frame, passed beside the Story view.
     *
     * The rail navigates the shelves' ENTITY rows as well as the shelves themselves. It lists a shelf's
     * children only when the read has landed (`knowledgeReadLanded`), and each child is addressed by
     * `{panel:<shelf>, ref:<entry id>}` — never by name, because names are not unique across a shelf.
     * Absent/unread is not empty: the four shelf rows stay, and no children are drawn, so the rail never
     * claims the workspace has none.
     */
    knowledge?: WorkspaceKnowledgeFrame;
    /**
     * T4 — the KNOWLEDGE SHELVES' holds, read off `StoryRow.stopped_knowledge` and passed beside the view; the Story
     * frame's optional copy (`Story.stopped_knowledge`) is the fallback when a host has only `view`. `undefined`/
     * absent is the pre-lifecycle payload: no shelf is held, so every wired row draws Stop.
     */
    stoppedKnowledge?: WorkspaceKnowledgeCategory[];
    /** T4 — stop ONE shelf (`characters` | `locations` | `items`); the other two shelves keep their own holds. */
    onStopKnowledge?: (kind: WorkspaceKnowledgeCategory) => void;
    /** T4 — resume ONE shelf; the other two shelves keep their own holds. */
    onResumeKnowledge?: (kind: WorkspaceKnowledgeCategory) => void;
}

/**
 * S2 (2026-11-29) — "+ new phrase": START AN INSTANCE OF A KIND THIS BOOK ALREADY HAS.
 *
 * WHY IT IS THE ONLY PHRASE FORM LEFT ON THE RAIL. `+ phrase` (`AddPhraseForm`) used to sit above it and added a
 * phrase KIND to the WORKSPACE (`POST /phrases`), whose rows were catalog data every book shares. The Workspace
 * upgrade fixed the kinds at three, so that form is gone and this one is the phrase act the rail offers: it starts
 * a ROW of a kind this workspace already has (`POST /stories/:id/phrases/:key/start`), which is the act the Author
 * asked for: "There could be dozens of summary going", and "from Summary 1, Summary 2, users can sample out
 * Plotline 1, Plotline 2".
 *
 * WHY IT ASKS FOR A PASTED SEED, AND NO PARENT. This is a BRAND-NEW phrase: there is no earlier row of this Story to
 * hand its text down here, so the create ask offers the Seed the Author writes (`source:'custom'`) and nothing else.
 * Picking an existing phrase as a Seed belongs on that phrase's own Seed pane, where the other rows are on screen and
 * the choice is about that phrase — not on a dialog that is making a new row.
 *
 * THE ONE EXCEPTION IS THE DERIVED KIND. `PhraseCatalogEntry.seed_source` says how a kind's Seed arrives by DEFAULT:
 * `'supplied'` means the Start body carries it, and `'derived'` means the SERVER composes it at the Start — Phrase ③'s
 * Seed is the compiled Summary plus every chapter's headings, beats and guardrails
 * (`server/phrase/narrative.ts:narrativeSeedOf`). An empty box on a derived kind therefore sends the empty body,
 * which the route reads as `source:'compiled'`, and the crew writes the Seed. Pasting text overrides that with the
 * Author's own words; a supplied kind still refuses the press until there is text to send.
 *
 * THE NAME, AND WHY IT IS ASKED HERE (WORKSPACE LABEL, 2026-11-30). The label is an OPTIONAL field, and it is the
 * row's own name: "users can label each phrase instance, and unlabeled instances display phrase ID". Asking at the
 * Start is the cheap moment — the row is being made, and an Author naming a row while they make it never has to find a
 * rename control afterwards. It is OPTIONAL IN BOTH DIRECTIONS: a blank box sends NO `label` key (the route's unlabeled
 * state is an omitted field, not `''`), and a row started without a name displays its phrase key until the Author names
 * it later from the row itself (`InstanceLabelEditor`, same route). Two rows of one kind can carry two names; the name
 * is per instance and never per kind.
 *
 * The client-side guard mirrors the route rather than replacing it: an empty pasted Seed is a 409 the Author can see
 * coming, and the desk says so before the round-trip (the `AddPhraseForm` discipline).
 *
 * THE OPEN STATE IS NOT HERE. WORKSPACE LABEL (2026-11-30) moved the `+` trigger next to the `Phrases` heading, which
 * is the row-list's own header (`StoryOutline`), so this component is the OPENED form and nothing else: the rail owns
 * whether it is on screen (`startOpen`) and hands `onClose` for Escape, the backdrop, and a start that landed. The form
 * is a MODAL over the desk (`styles/app.css` `.outline-start-backdrop`), the same shape `NewWorkspaceDialog` and the
 * row's label popup use: a press in the rail's heading should not reflow the tree it grows while the Author is choosing
 * a kind and a Seed.
 */
function InstanceStartForm({
    catalog,
    instances,
    initialKind,
    onClose,
    onStart,
    onLoadVersions
}: {
    /** The workspace's phrase kinds (`GET /phrases`), in catalog order. */
    catalog?: PhraseCatalogEntry[] | null;
    /** The rail's instance rows — the start form's Seed sources. `null` is a read still in flight. */
    instances?: PhraseInstanceRow[] | null;
    /** The kind whose group `+` opened the form; absent opens on the catalog's first kind. */
    initialKind?: string;
    /** Closes the form: Escape, the backdrop, and a Start whose body left for the server. */
    onClose: () => void;
    onStart: (key: string, input: PhraseStartInput) => void;
    /**
     * B4 — READ THE CLEAN VERSIONS one source instance hands on. Absent means this host binds no version read, and
     * the form offers the text/compiled arms alone — it never renders a source picker it cannot fulfil (U-16).
     */
    onLoadVersions?: (phraseId: string) => Promise<PhraseVersionsResult> | PhraseVersionsResult;
}) {
    // The kind being started, and the Seed the Author pastes for it. `initialKind` is the section `+` that opened
    // the form, so "New Plotlines instance" starts on Plotlines rather than on the catalog's first row.
    const [kind, setKind] = useState(initialKind ?? '');
    const [seed, setSeed] = useState('');
    // WORKSPACE LABEL (2026-11-30) — the row's name, as typed. Blank is "no name yet", not a name of `''`.
    const [label, setLabel] = useState('');
    // B4 — THE VERSION PICKER'S STATE: which source row the Author chose, its clean versions, which version they
    // chose, and the read's own in-flight/failure pair. The TEXT comes from the chosen version, so the Start can
    // name `from_vector_hash` only while the field still holds that version's bytes.
    const [sourcePick, setSourcePick] = useState('');
    const [versions, setVersions] = useState<PhraseCleanVersion[]>([]);
    const [versionPick, setVersionPick] = useState('');
    const [loadingVersions, setLoadingVersions] = useState(false);
    const [versionError, setVersionError] = useState<string | undefined>(undefined);
    const [error, setError] = useState<string | undefined>(undefined);
    // ONE TOKEN PER SOURCE PICK, so a slow answer for an earlier row cannot fill this form's select (the Seed pane's
    // stale-read rule, applied to the create ask: a list changed twice is two reads and only the newest may write).
    const readToken = useRef(0);
    // The dialog opens on the Author's press, so the first field takes the keyboard: choosing a kind is the first
    // decision the form asks for, and a field they must click into twice is a field with an extra step.
    const kindInput = useRef<HTMLSelectElement>(null);

    useEffect(() => {
        kindInput.current?.focus();
    }, []);

    // C3 / W-DESK (2026-11-29) — THE KINDS ON OFFER ARE THE THREE PRESETS, not the catalog. This used to be "every
    // enabled catalog row in catalog order", which is the rule that let a workspace's legacy custom lane reach an
    // Author as a fourth option: pressing Start on it made another row of a kind the desk no longer lists, pans, or
    // judges, so the create produced exactly the blank surface C3 is about. The catalog still decides WHICH of the
    // three this build has (P15 — a server without a kind offers no option for it) and still supplies the row's own
    // `title` and `seed_source`; the filter only removes the kinds that are not presets. `PHRASE` order stays the
    // catalog's, so a server that re-orders its rows re-orders the select.
    const kinds = (catalog ?? [])
        .filter((row) => row.enabled !== false && isPresetPhraseKind(row.key))
        .sort((left, right) => left.order - right.order);
    const pickedKind = kinds.find((row) => row.key === kind) ?? kinds[0];
    const pickedKey = pickedKind?.key ?? '';
    // D-7 / AC7 — WHAT THE CATALOG SAYS ABOUT THIS KIND'S SEED. `PhraseCatalogEntry.seed_source` says how this kind's
    // Seed arrives by DEFAULT: `'supplied'` means the Start body carries it (the Author's pasted text), and `'derived'`
    // means the SERVER COMPOSES it at the Start — Phrase ③'s Seed is the compiled Summary plus every chapter's
    // headings, beats and guardrails (`server/phrase/narrative.ts:narrativeSeedOf`).
    //
    // C5 (2026-11-29) — A DERIVED KIND STILL ACCEPTS THE AUTHOR'S TEXT. `routes.ts` lets an explicit text win on a
    // derived definition, so the paste field is on screen whatever the catalog row says, and the composed Seed stays
    // reachable as the default press (an empty box). What stays a refusal on a supplied kind is an empty Seed: a blank
    // `text` is the 400, and the form refuses the press before sending it.
    const derived = pickedKind?.seed_source === 'derived';
    // B4 — EVERY OTHER STARTED PRESET PHRASE IS A SOURCE, the kind being started included: "a Seed may be copied from
    // any other started phrase (or its own kind)". The list is the Seed pane's own (`allPhraseSeedCandidates`), so the
    // two start surfaces cannot offer different sources or order them differently; there is no row under the cursor
    // here (the row does not exist yet), so nothing is excluded.
    const candidates = allPhraseSeedCandidates(instances);
    const pickedSource = candidates.find((row) => row.id === sourcePick);
    const pickedVersion = versions.find((version) => version.vector_hash === versionPick);
    const showSource = onLoadVersions !== undefined;
    // THE THREE VERSION STATES, spelled as the select's placeholder: loading, no clean version, or choose one. A
    // source with no selectable version is a Start the route would refuse, so the form shuts the press and says so.
    const versionEmpty = pickedSource !== undefined && !loadingVersions && versions.length === 0;
    const versionMissing = pickedSource !== undefined && !loadingVersions && pickedVersion === undefined;

    const reset = (): void => {
        setKind('');
        setSeed('');
        setLabel('');
        setSourcePick('');
        setVersions([]);
        setVersionPick('');
        setLoadingVersions(false);
        setVersionError(undefined);
        setError(undefined);
        readToken.current += 1;
    };

    /**
     * B4 — PICKING A SOURCE INVESTIGATES, IT DOES NOT START. The row's clean versions are read through the shell's
     * `loadPhraseVersions`; a pick with no read bound simply leaves the textarea as the only arm. The field is
     * CLEARED on a source change because the previous source's text would otherwise sit under a new selection and a
     * Start could claim a lineage the Author did not mean.
     */
    const pickSource = (event: ChangeEvent<HTMLSelectElement>): void => {
        const id = event.target.value;

        setSourcePick(id);
        setVersions([]);
        setVersionPick('');
        setSeed('');
        setVersionError(undefined);
        setError(undefined);
        readToken.current += 1;

        const row = candidates.find((candidate) => candidate.id === id);

        if (row === undefined || onLoadVersions === undefined) {
            setLoadingVersions(false);

            return;
        }

        const token = readToken.current;

        setLoadingVersions(true);

        void Promise.resolve(onLoadVersions(row.id)).then(
            (answer) => {
                if (readToken.current !== token) return;

                setLoadingVersions(false);
                setVersions(answer.versions ?? []);
            },
            (cause: unknown) => {
                if (readToken.current !== token) return;

                setLoadingVersions(false);
                setVersions([]);
                setVersionError(
                    cause instanceof Error && cause.message.trim() !== ''
                        ? `Could not read ${phraseSeedCandidateOptionLabel(row)}: ${cause.message}`
                        : `Could not read ${phraseSeedCandidateOptionLabel(row)}.`
                );
            }
        );
    };

    /** B4 — PICKING A VERSION FILLS THE FIELD. The Author reviews the bytes, then the ONE Start sends them. */
    const pickVersion = (event: ChangeEvent<HTMLSelectElement>): void => {
        const hash = event.target.value;
        const version = versions.find((row) => row.vector_hash === hash);

        setVersionPick(hash);
        setError(undefined);

        if (version !== undefined) setSeed(version.text);
    };

    const submit = (): void => {
        if (pickedKey === '') {
            setError('this build offers no phrase to start');

            return;
        }

        // WORKSPACE LABEL (2026-11-30) — the name rides the body ONLY when the Author typed one. The route's
        // unlabeled state is an OMITTED `label`, so a blank box sends no key rather than `label: ''`.
        const named = label.trim();
        const labelBody = named.length === 0 ? {} : { label: named };
        const text = seed.trim();

        // B4 — A SOURCE WITHOUT ITS VERSION CANNOT START. The press is shut in the UI as well; this is the guard for
        // the frame where a keystroke lands between the select and the answer.
        if (pickedSource !== undefined) {
            if (loadingVersions) {
                setError('reading that phrase’s clean versions — wait for the list');

                return;
            }

            if (pickedVersion === undefined) {
                setError(versions.length === 0 ? 'No clean version yet' : 'choose a clean version from that phrase');

                return;
            }

            // THE FIELD STILL HOLDS THE CHOSEN VERSION: the Start names the row AND the clean combination, which is
            // the whole point of the version select. One edit turns the same press into the Author's own Seed.
            if (text.length > 0 && text === pickedVersion.text.trim()) {
                onStart(pickedKey, {
                    source: 'phrase',
                    from_phrase_id: pickedSource.id,
                    from_vector_hash: pickedVersion.vector_hash,
                    ...labelBody
                });
                reset();
                onClose();

                return;
            }

            if (text.length === 0) {
                setError('a new phrase needs a Seed — choose a clean version or paste the text');

                return;
            }

            onStart(pickedKey, { source: 'custom', text, ...labelBody });
            reset();
            onClose();

            return;
        }

        // D-7 / AC7 — A DERIVED KIND STILL HAS THE COMPILED ARM as its default, and it is the ONLY arm the route
        // answers with an empty body. `source:'compiled'` is the route's default (`routes.ts:PhraseStartBody` reads
        // `source`/`text`/`from_phrase_id`), so a press that pasted no text sends the empty input and the crew composes
        // the Seed. The moment the Author pastes, the press becomes the supplied arm below.
        if (derived && text.length === 0) {
            onStart(pickedKey, { ...labelBody });
            reset();
            onClose();

            return;
        }

        if (text.length === 0) {
            setError('a new phrase needs a Seed — paste the text');

            return;
        }

        onStart(pickedKey, { source: 'custom', text, ...labelBody });
        reset();
        onClose();
    };

    return (
        // The backdrop carries the dismissal (a click outside the panel is leaving the ask) and the CENTRING: the panel
        // sits in the middle of the viewport, like the desk's other dialogs (`.outline-rename-backdrop`,
        // `.workspace-dialog__backdrop`), rather than pushing the rail's rows apart.
        <div
            className="outline-start-backdrop"
            data-testid="outline-start-instance-backdrop"
            onClick={() => {
                reset();
                onClose();
            }}
        >
            <div
                className="outline-start-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="outline-start-instance-title"
                data-testid="outline-start-instance-dialog"
                // A click INSIDE the panel is not a dismissal.
                onClick={(event) => event.stopPropagation()}
                // Escape is Cancel, not Start: an abandoned ask must not send half a Seed.
                onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                        event.preventDefault();
                        reset();
                        onClose();
                    }
                }}
            >
                <header className="outline-start-head">
                    <h2 className="outline-start-title" id="outline-start-instance-title">
                        New phrase
                    </h2>
                </header>
                <form
                    className="outline-start-form"
                    // The `+` in the `Phrases` heading points here by id while this form is mounted (`aria-controls`),
                    // which is why the id and the test id name the same thing: one handle for the machine and one for
                    // the test.
                    id="outline-start-instance-form"
                    data-testid="outline-start-instance-form"
                    onSubmit={(event) => {
                        event.preventDefault();
                        submit();
                    }}
                >
                    <label className="outline-add-field">
                        <span className="outline-add-label">start</span>
                        <select
                            ref={kindInput}
                            className="outline-add-input"
                            data-testid="outline-instance-kind"
                            value={pickedKey}
                            onChange={(event) => setKind(event.target.value)}
                        >
                            {kinds.map((row) => (
                                <option key={row.key} value={row.key}>
                                    {row.title}
                                </option>
                            ))}
                        </select>
                    </label>
                    {/* B4 — THE SOURCE AND ITS CLEAN VERSION. This is the same choice the Seed pane's picker offers,
                        moved onto the create ask so a new instance can start from a specific compiled version rather
                        than only from a paste or a compiled default. It renders only when the host binds the version
                        read; a select whose answer nobody can fetch is a control that lies (U-16). */}
                    {showSource ? (
                        <label className="outline-add-field">
                            <span className="outline-add-label">Seed from</span>
                            <select
                                className="outline-add-input"
                                data-testid="outline-instance-source"
                                value={sourcePick}
                                disabled={candidates.length === 0}
                                onChange={pickSource}
                            >
                                <option value="">
                                    {candidates.length === 0
                                        ? 'No other started phrases yet'
                                        : 'Take the Seed from another phrase…'}
                                </option>
                                {candidates.map((row) => (
                                    <option key={row.id} value={row.id}>
                                        {phraseSeedCandidateOptionLabel(row)}
                                    </option>
                                ))}
                            </select>
                        </label>
                    ) : null}
                    {showSource && pickedSource !== undefined ? (
                        <>
                            <label className="outline-add-field">
                                <span className="outline-add-label">Clean version</span>
                                <select
                                    className="outline-add-input"
                                    data-testid="outline-instance-version"
                                    value={versionPick}
                                    disabled={loadingVersions || versions.length === 0}
                                    onChange={pickVersion}
                                >
                                    <option value="">
                                        {loadingVersions
                                            ? 'Reading clean versions…'
                                            : versions.length === 0
                                              ? 'No clean version yet'
                                              : 'Choose a clean version…'}
                                    </option>
                                    {versions.map((version) => (
                                        <option key={version.vector_hash} value={version.vector_hash}>
                                            {version.label}
                                        </option>
                                    ))}
                                </select>
                            </label>
                            {versionEmpty ? (
                                <p className="outline-add-note" data-testid="outline-instance-version-empty">
                                    No clean version yet — that phrase has nothing certified to hand on. Paste a Seed
                                    instead, or pick another phrase.
                                </p>
                            ) : null}
                            {versionError === undefined ? null : (
                                <p
                                    className="outline-add-error"
                                    data-testid="outline-instance-version-error"
                                    title={versionError}
                                >
                                    {versionError}
                                </p>
                            )}
                        </>
                    ) : null}
                    {/* D-7 / AC7 — A `'derived'` KIND WRITES ITS OWN SEED unless the Author pastes one. The note says
                        so in words; an empty box sends the empty body, which the route resolves to `'compiled'`. */}
                    {derived ? (
                        <p className="outline-add-note" data-testid="outline-instance-derived-note">
                            This phrase writes its own Seed from the signed-off work above it, in the order the crew
                            composes it — or paste a Seed of your own.
                        </p>
                    ) : null}
                    {/* WORKSPACE LABEL (2026-11-30) — THE NAME, ASKED ONCE AT THE START, above the Seed it belongs
                        beside. Optional in every sense: an empty box sends no `label` key and the new row displays its
                        phrase id (`summary`, `plotlines`, `narrative`) until the Author names it — from this box or
                        from the row's own rename control afterwards. The placeholder is the fallback spelled out, so
                        the Author learns what "leave it blank" does without reading a manual, and the label travels as
                        `PhraseStartInput.label` (the route trims it). */}
                    <label className="outline-add-field">
                        <span className="outline-add-label">Label (optional)</span>
                        <input
                            className="outline-add-input"
                            data-testid="outline-instance-label"
                            value={label}
                            autoComplete="off"
                            placeholder={`blank shows “${pickedKey || 'phrase'}”`}
                            title="this row’s own name. Leave it blank and the rail shows the phrase id until you name the row from its own label control."
                            onChange={(event) => setLabel(event.target.value)}
                        />
                    </label>
                    <label className="outline-add-field">
                        <span className="outline-add-label">Seed</span>
                        <textarea
                            className="outline-add-input"
                            data-testid="outline-instance-seed"
                            rows={4}
                            value={seed}
                            onChange={(event) => {
                                setSeed(event.target.value);
                                setError(undefined);
                            }}
                            placeholder="the Seed this phrase starts from"
                        />
                    </label>
                    {error ? (
                        <p className="outline-add-error" data-testid="outline-start-instance-error">
                            {error}
                        </p>
                    ) : null}
                    <div className="outline-add-actions">
                        <button
                            type="submit"
                            className="button"
                            data-testid="outline-instance-start"
                            // B4 — a picked source with no clean version is a Start the route would refuse, so the
                            // press is shut and the sentence above says which state this is.
                            disabled={versionEmpty || versionMissing}
                            title={
                                versionEmpty
                                    ? 'No clean version yet — that phrase has nothing certified to hand on.'
                                    : versionMissing && !loadingVersions
                                      ? 'Choose a clean version from that phrase first.'
                                      : undefined
                            }
                        >
                            Start
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

/**
 * WORKSPACE LABEL (2026-11-30) — THE RAIL'S RENAME POPUP, one per STARTED instance row.
 *
 * WHY A POPUP. The `label` press used to open an inline field under the row, which reflowed the rail around a
 * half-typed name and buried the ask in the tree. It is now the desk's modal pattern: a dimmed backdrop and a centred
 * panel (`styles/app.css` `.outline-rename-backdrop`), the same shape `NewWorkspaceDialog` uses, with Escape and a
 * click outside meaning Cancel and a click inside not dismissing. It is still the smallest real control: one input and
 * Save.
 *
 * THE PRE-FILL IS THE NAME, NOT THE FALLBACK. `row.label` is the effective display name the projection answers — the
 * Author's trimmed label, or the phrase `key` when nobody named the row (`api.ts:PhraseInstanceRow.label`). Prefilling
 * `summary` into a row the Author never named would mean the next Save stores the word "summary" as a NAME, and the
 * row would stop being unlabeled by an accident of focus. So a label that equals the key pre-fills blank, which reads
 * the same on the rail either way (both print the id) and keeps "unlabeled" a state the Author can still reach.
 *
 * BLANK SAVES, AND BLANK IS THE CLEAR. Unlike the Seed guard on the Start form, an empty label is a legal body here
 * (`PhraseLabelInput` — `''` removes the name and the row falls back to its id), so nothing refuses the press.
 *
 * THE WRITE CLOSES THE FIELD IMMEDIATELY. `state.ts:renamePhrase` commits the row the route answered and re-reads the
 * instance list, so the rail's row re-renders with the new name (or the id) in the same frame — leaving the field open
 * with the old text would be the rail disagreeing with a write it just made.
 */
function InstanceLabelEditor({
    rowId,
    initial,
    onRename,
    onClose
}: {
    /** THE address — the instance row's id, never its kind. */
    rowId: string;
    /** The name to edit: the stored label, or `''` for a row nobody named. */
    initial: string;
    onRename: (phraseId: string, label: string) => void;
    onClose: () => void;
}) {
    const [draft, setDraft] = useState(initial);
    // THE FIELD TAKES THE KEYBOARD when it opens: the Author pressed a control to get here, and a rename they have to
    // click twice (once to open, once into the box) is a rename with an extra step.
    const input = useRef<HTMLInputElement>(null);

    useEffect(() => {
        input.current?.focus();
    }, []);

    const save = (): void => {
        onRename(rowId, draft.trim());
        onClose();
    };

    return (
        // The backdrop carries the dismissal (a click outside the panel is Cancel) and the CENTRING: the ask sits in
        // the middle of the viewport, like the desk's other dialogs, rather than pushing the rail's rows apart.
        <div className="outline-rename-backdrop" data-testid={`outline-rename-backdrop-${rowId}`} onClick={onClose}>
            <div
                className="outline-rename-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby={`outline-rename-title-${rowId}`}
                data-testid={`outline-rename-dialog-${rowId}`}
                // A click INSIDE the panel is not a dismissal.
                onClick={(event) => event.stopPropagation()}
                // Escape is Cancel, not Save: an abandoned rename must not send half a name.
                onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                        event.preventDefault();
                        onClose();
                    }
                }}
            >
                <header className="outline-rename-head">
                    <h2 className="outline-rename-title" id={`outline-rename-title-${rowId}`}>
                        Change Label
                    </h2>
                </header>
                <form
                    className="outline-rename-form"
                    data-testid={`outline-rename-form-${rowId}`}
                    onSubmit={(event) => {
                        event.preventDefault();
                        save();
                    }}
                >
                    <label className="outline-add-field">
                        <span className="outline-add-label">Label</span>
                        <input
                            ref={input}
                            className="outline-add-input"
                            data-testid={`outline-rename-input-${rowId}`}
                            value={draft}
                            autoComplete="off"
                            onChange={(event) => setDraft(event.target.value)}
                        />
                    </label>
                    <div className="outline-rename-actions">
                        <button type="submit" className="button" data-testid={`outline-rename-save-${rowId}`}>
                            Save
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

/** The id a phrase header's `aria-controls` points at: the `<ul>` that holds that phrase's rows. */
// S2 (2026-11-29) - keyed by the ROW ADDRESS, which is the kind key for a kind-level row (the id every existing test
// and stylesheet selector already names) and the instance id for an instance row. Two Summary instances cannot share
// one `aria-controls` target, and a kind row keeps the id it has always had.
const outlineChildrenId = (rowKey: string): string => `outline-children-${rowKey}`;

export function StoryOutline({
    view,
    selection,
    onSelect,
    phrases,
    onCreatePhrase,
    onRemovePhrase,
    onStartPhrase,
    onRenamePhrase,
    onStopPhrase,
    onResumePhrase,
    onLoadPhraseVersions,
    knowledge,
    stoppedKnowledge: stoppedKnowledgeProp,
    onStopKnowledge,
    onResumeKnowledge
}: StoryOutlineProps) {
    // U-21 — the phrases the Author has folded away. A Set of KEYS (not a boolean per phrase, not indices):
    // empty means every phrase is expanded, which is the default the rail had before this existed, so no
    // existing row test changes. It is view state, not story state: it is local to this rail, never sent to
    // the server, never in the URL, and a refetch of `view` does not reset it (the fold survives a poll).
    //
    // The hook runs before the `!view` early return below: a hook after a conditional return would change
    // the hook order between the loading and loaded renders and React would drop this state.
    // S2 (2026-11-29) - keyed by the ROW ADDRESS (`instance` id, or the kind key for a kind-level row), not by the
    // kind: two Summary instances are two rows, and folding "Summary 1" must not fold "Summary 2" behind it. A
    // kind-level row (no instance read yet) still folds by its key, which is the address it always had.
    // T11 — THE FOUR KNOWLEDGE SHELVES START EXPANDED, unlike a phrase's fold state (which also starts
    // empty). The product requirement is a VISIBLE entity list beside the shelf: the Author should not
    // have to guess that a row has children. Each shelf grows its own disclosure button (a sibling of
    // the navigation row, so a press on the chevron never steals the pane's selection), and the fold
    // is keyed by the shelf's address so Skills cannot fold Items.
    const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set<string>());

    // WORKSPACE LABEL (2026-11-30) — THE START FORM'S OPEN STATE LIVES HERE NOW, because its trigger does: the `+` sits
    // in the `Phrases` heading below, in the row-list's own header, and `InstanceStartForm` is only the opened ask.
    // (It used to be state inside that component, with the `+ new phrase` toggle under the tree — the position the
    // request moves.) The form opens as a modal over the desk (`.outline-start-backdrop`), so it no longer reflows the
    // tree underneath the heading it belongs to.
    //
    // THE RENAME FIELD, same reason: ONE row is being named at a time, addressed by its ROW ID, and a refetch does not
    // reset it (a poll landing under an open rename must not eat the Author's half-typed name) — the same discipline as
    // the fold state above. Both hooks sit BEFORE the `!view` early return below, or the hook order would change
    // between the loading and loaded renders and React would drop the state.
    const [startOpen, setStartOpen] = useState(false);
    // B4 — WHICH SECTION OPENED THE ASK. `null` is the global `+` (no preselection); a section's `+` stores that
    // kind, so the form opens on the kind the Author pressed. It is view state like the fold, never sent anywhere.
    const [startKind, setStartKind] = useState<string | null>(null);
    const [renameRowId, setRenameRowId] = useState<string | null>(null);

    // Immutable toggle: a NEW Set each time, otherwise React sees the same reference and never re-renders,
    // and the fold would look broken. Unknown keys are simply absent, so a phrase is always expandable.
    const toggleCollapsed = (foldKey: string): void => {
        setCollapsed((current) => {
            const next = new Set(current);

            if (next.has(foldKey)) next.delete(foldKey);
            else next.add(foldKey);

            return next;
        });
    };

    if (!view) {
        return (
            <section className="panel panel--outline" aria-label="Story phrases" data-testid="story-outline">
                <p className="panel__empty">reading the story…</p>
            </section>
        );
    }

    const ready = summaryReadyForReview(view);
    // T2 — `const cast = castMembers(view)` is gone with the `cast` slice: the people the rail used to list
    // under Characters are workspace rows now, and they are listed by the Knowledge section's pane, not by a
    // per-Story read of the Story payload.
    const chapters = chaptersInOrder(view);
    const revisions = summaryRevisions(view);
    // R6 — the one question that decides what the Summary phrase's children ARE: the server's five group rows,
    // or the sampling round's Revision 1…N drafts. `isGroupSummary` reads `story.summary_mode` (echoed by the
    // phrase read), so the answer cannot drift from what the wire says the book is.
    const grouped = isGroupSummary(view);
    // T-W4 — the same question for Phrase ②, and it is a DIFFERENT dial: `story.plotlines_mode` (echoed by the
    // Phrase ② read). A book may be grouped on one phrase and classic on the other, and the two answers may not
    // borrow each other's value — a Summary switch does not rewrite the Plotlines surface, and vice versa.
    const groupedPlotlines = isPlotlinesGroups(view);
    // B4 — the phrase's own started flag still decides the empty-entries line below (`no chapter entries yet`),
    // which is a statement about THIS frame's rows rather than a rail mark. The kind-level start prompt that used
    // to sit beside it is gone: starting is per instance now, and the section's `+` is the one start surface.
    const plotlinesStartedNow = plotlinesStarted(view);
    // T-W4 — whether Phrase ②'s read has LANDED, which is the only thing that separates "the entries are on their
    // way" from "the entries could not be read" (the U6 rule, for the second route). It reads `view.phraseDetail`,
    // the frame's own cache slot, so the rail and the pane answer from one fact.
    const plotlinesDetailLanded = phraseDetailReadLanded(view);
    // T6 (2026-11-28) — the same four answers for PHRASE ③, one phase over and for the same reasons.
    //
    // `narrativeSurface` is the gate the rail and the store share (`narrativeRailSurfaceOpen` ⇔
    // `state.ts:narrativeDetailWanted`): the prose rows are the surface, so they exist to be listed. A book that has
    // not been handed over to the phrase gets NO entry rows and no pending line — its ③ pane is the Open card, and a
    // rail promising "reading the chapters…" over a route that was never called is the T-W4 reason restated.
    const narrativeSurface = narrativeRailSurfaceOpen(view);
    const narrativeDetailLanded = narrativeDetailReadLanded(view);
    // T3 — the phrase header's OVERALL score, the mean of every group's latest score. It is undefined unless
    // EVERY group carries one, because one scoring pass scores all five: a book with four scored rows is a
    // pass that has not reached the fifth, and an average of the rows that happened to arrive is a number
    // the server never claimed. Absent means the header renders nothing, exactly as the tick does when the
    // Summary is not ready.
    const overallScore = grouped ? phraseOverallScore(view) : undefined;
    // -------------------------------------------------------------------------
    // B4 (2026-12-02) — THE RAIL'S ROWS ARE INSTANCES, FLAT AND GROUPED BY KIND
    //
    // `railPhraseGroups` answers Summary / Plotlines / Narrative in `STORY_PHRASES` order; each section carries the
    // started instances of that kind in the contract's server order, or the kind placeholder when nobody started
    // one. A row's `parent_phrase_id` stays on its spec as provenance data, never as a nesting edge — the Author's
    // phrase instances are independent, and the rail reads as three work streams rather than one family tree.
    // -------------------------------------------------------------------------
    const railGroups = railPhraseGroups(view.phraseInstances);
    // B4 — THE START ASK IS ONE SURFACE, and a section's `+` opens it on that section's kind. `startKind === null`
    // is the global `+` (the catalog's first kind); every section's `+` names its own key so "New Plotlines
    // instance" starts on Plotlines. The form still lists all three kinds — the press preselects, it does not lock.
    const openStart = (kindKey?: string): void => {
        setStartKind(kindKey ?? null);
        setStartOpen(true);
    };
    // The instance whose ROWS this frame carries: the rail's focus when the Author picked one, else the default row of
    // the kind asked about. Record children (the five groups, the chapter entries, the chapter records) hang ONLY under
    // that row, because the frame holds ONE instance's rows — drawing them under a sibling would put the same five
    // groups under two Summaries and imply the book has ten.
    const focusedRowOf = (phraseKey: string): string | undefined => focusedPhraseInstanceId(view, phraseKey);
    // The instance read FAILED. Absent is "not landed yet" (the rail keeps its kind rows silently); a sentence is the
    // actionable fact, and the fallback rail above it is then a fallback rather than a verdict about the book.
    const instancesFailed = (view.phraseInstancesError ?? '').trim();
    // T4 (2026-11-30) — the knowledge shelves whose holds are stopped. The shell passes the LIST ROW's
    // `stopped_knowledge` explicitly; when that prop is absent this surface derives the effective state itself.
    //
    // F1 (2026-11-30) — THE LEGACY GLOBAL STOP IS A GATE OVER EVERY SHELF. `status === 'stopped' || author_stop` is the
    // server's own Author-edit pause predicate; a Story in that state holds Characters, Locations, Items and Skills even when
    // the payload predates `stopped_knowledge`. Only once that gate clears (a piece resumed and the Story is ready) do
    // the persisted/materialized holds drive the buttons individually — that is what keeps a scoped Resume from
    // resuming every shelf. An explicit prop, including `[]`, is already the effective list projection and wins.
    const globallyStopped = view.story.status === 'stopped' || view.story.author_stop === true;
    const effectiveStoppedKnowledge: readonly WorkspaceKnowledgeCategory[] =
        stoppedKnowledgeProp ??
        (globallyStopped ? WORKSPACE_KNOWLEDGE_CATEGORIES : (view.story.stopped_knowledge ?? []));
    const stoppedKnowledge = new Set<WorkspaceKnowledgeCategory>(effectiveStoppedKnowledge);

    return (
        <nav className="outline" aria-label="Story phrases" data-testid="story-outline">
            {/* U-25 — THE TOP-LEVEL SEED ROW IS GONE. It sat above `Phrases` naming one Seed for the whole Story,
                which is the claim the request retires: the Seed belongs to a phrase, and each phrase has its own.
                The row moved DOWN into every phrase's own children list (`seedChild`), where its pane can answer
                about THAT phrase's text — `story.idea` under Phrase ①, the copied Seed under Phrase ②. */}
            <div className="outline-group">
                {/* PHRASES, AND THE ONE PRESS THAT GROWS IT (2026-11-30) — the `+` sits in the heading, immediately to
                    the right of the word it acts on, and the old `+ new phrase` control at the foot of the rail is gone.
                    The request named the position: adding a phrase belongs beside the heading that names the list, not
                    three scrolls below its last row. The press is unchanged (`onStartPhrase` →
                    `POST /stories/:id/phrases/:key/start`), and the ask it opens is now a modal over the desk
                    (`InstanceStartForm`), the same shape the label popup and the workspace create use.

                    A bare `+` is the whole visual, and the accessible name carries the words: `aria-label`/`title` both
                    say "New phrase", because a plus with no name is a symbol a screen reader reads as punctuation. It
                    renders ONLY when the host wires a start verb — the rail offers no press with no route behind it
                    (`onCreatePhrase`'s standing rule), and with no verb there is nothing to add and no `+` to click. */}
                <div className="outline-heading-row">
                    <h2 className="outline-heading">Phrases</h2>
                    {onStartPhrase !== undefined ? (
                        <button
                            type="button"
                            className="outline-heading-add"
                            data-testid="outline-start-instance"
                            aria-label="New phrase"
                            aria-haspopup="dialog"
                            aria-expanded={startOpen}
                            // The IDREF rides the form (`id="outline-start-instance-form"`), and is omitted while the
                            // form is unmounted — a pointer at an id that is not in the DOM is the dangling-IDREF rule
                            // the phrase headers already follow (see `aria-controls` on a folded phrase below).
                            aria-controls={startOpen ? 'outline-start-instance-form' : undefined}
                            title="New phrase — start another instance of Summary, Plotlines or Narrative, from a chosen clean version of another started phrase or from a Seed you write"
                            onClick={() => openStart()}
                        >
                            +
                        </button>
                    ) : null}
                </div>
                <ol className="outline-phases">
                    {railGroups.map((group) => (
                        // B4 — ONE SECTION PER KIND. The heading is the KIND's word and carries the `+` that grows
                        // this section; the rows under it are that kind's started instances (or its placeholder).
                        // The heading deliberately does NOT wear `.outline-name`: that span is a ROW's label, and the
                        // rail's tests count rows by it.
                        <Fragment key={group.spec.key}>
                            <li className="outline-kind" data-testid={`outline-kind-${group.spec.key}`}>
                                <div className="outline-heading-row">
                                    <h3 className="outline-kind-heading">{group.spec.title}</h3>
                                    {onStartPhrase !== undefined ? (
                                        <button
                                            type="button"
                                            className="outline-heading-add"
                                            data-testid={`outline-start-instance-${group.spec.key}`}
                                            aria-label={`New ${group.spec.title} instance`}
                                            aria-haspopup="dialog"
                                            aria-expanded={startOpen}
                                            title={`New ${group.spec.title} instance — choose a started phrase and a clean compiled version of it for this new row's Seed, or write one`}
                                            onClick={() => openStart(group.spec.key)}
                                        >
                                            +
                                        </button>
                                    ) : null}
                                </div>
                            </li>
                            {group.rows.map((phrase) => {
                        // S2 — THE ROW'S ADDRESS. A kind-level row (a kind nobody started, or the whole rail before
                        // instances existed) has none, and the kind key is its identity; an instance row is addressed by
                        // its id, which is what `?phrase=` carries and what every start body names. `foldKey` keeps the
                        // fold independent per row, so folding Summary 1 does not fold Summary 2.
                        const rowId = phrase.id;
                        const foldKey = rowId ?? phrase.key;
                        const isInstance = rowId !== undefined;
                        // WORKSPACE LABEL (2026-11-30) — the one question that decides whether this row grows a name
                        // control: the host wired the verb, the row IS an instance, and the instance has started. Any
                        // half of that is a press with no row behind it, so the rail shows nothing at all.
                        const canRename = onRenamePhrase !== undefined && isInstance && phrase.started === true;
                        // T4 (2026-11-30) — the per-instance lifecycle press. `PhraseInstanceRow.stopped` decides
                        // Resume-vs-Stop, and the press addresses THIS row id; an unstarted kind row has no instance
                        // row behind it, so it keeps its Start behavior and grows no lifecycle control.
                        const phraseStopped = phrase.stopped === true;
                        const phraseLifecycle: 'stop' | 'resume' | undefined =
                            rowId === undefined
                                ? undefined
                                : phraseStopped
                                  ? onResumePhrase === undefined
                                      ? undefined
                                      : 'resume'
                                  : onStopPhrase === undefined
                                    ? undefined
                                    : 'stop';
                        // The row this frame's READS describe. Every frame-derived mark below (the ready tick, the
                        // overall score, the start/open prompts, the pending and unread lines) is computed from this
                        // frame's rows, so it belongs to the focused instance alone — a second Summary row wearing them
                        // would claim a verdict the server never gave it.
                        const isFocusedRow = !isInstance || rowId === focusedRowOf(phrase.key);
                        // THE selection test, widened to a row. A selection that addresses an instance lights that row; a
                        // selection that addresses none lights the kind row, or the DEFAULT instance of that kind — which
                        // is what preserves today's behaviour exactly on a book with one instance of each kind.
                        const isActiveRow =
                            selection.panel === phrase.key && (selection.phrase ?? focusedRowOf(phrase.key)) === rowId;
                        // T4 (AC2b) — a CUSTOM phrase has no record rows: the loop has never been told to write
                        // it, so there are no groups, entries or chapters behind the row. It is a real rail row
                        // that opens a real pane (its findings and directives), and nothing more — the preset
                        // branches below are keyed on the pipeline's keys and never fire for a custom key.
                        const recordChildren: OutlineChildSpec[] =
                            phrase.custom === true
                                ? []
                                : phrase.key === 'summary'
                                  ? grouped
                                      ? groupChildren(view)
                                      : summaryChildren(revisions)
                                  : // T-W4 — Phrase ②'s rows are the chapter entries, and ONLY on the grouped
                                    // pipeline. A classic book's rail row opens the §4.3 records pane, which lists
                                    // its own plotlines in the content area; putting those records in the rail as
                                    // well would put two Plotlines lists on screen at once.
                                    phrase.key === 'plotlines'
                                    ? groupedPlotlines
                                        ? plotlineChildren(view)
                                        : []
                                    : // T6 (2026-11-28) — PHRASE ③'s rows, and the three answers are the LANE's, never a
                                      // guess off which list happens to be non-empty:
                                      //   · the chapter PROSE entries, when the phrase's rows are the surface;
                                      //   · NOTHING on a grouped-Plotlines book that has not been handed over yet — its
                                      //     ③ pane is the Open card, and rows for chapters the phrase has not written
                                      //     would open panes with nothing in them (the T-W4 reason, one phrase over);
                                      //   · the §4.6 CHAPTER records on the classic lane, the only thing that book's
                                      //     phase 3 has. They navigate as `{panel:'narrative', ref:<chapter id>}`, which
                                      //     `StoryView` routes to those same records and `story-nav.selectionExists`
                                      //     resolves against `view.chapters` — rail row, pane and stale-ref guard all
                                      //     describing one chapter.
                                      phrase.key === 'narrative'
                                      ? narrativeSurface
                                          ? narrativeChildren(view)
                                          : groupedPlotlines
                                            ? []
                                            : chapters.map((chapter) => ({
                                                  ref: chapter.id,
                                                  title: `Chapter ${chapter.order} — ${chapter.title}`
                                              }))
                                      : // T2 (2026-11-28) — the `characters` branch that used to sit here drew its rows from
                                        // `view.cast`, and both are gone: Characters left the phrase vocabulary for the
                                        // rail's KNOWLEDGE section, and the cast collection left the Story payload for the
                                        // workspace's knowledge rows (the cast map below is the classic Chapters lane's
                                        // §4.6 records, which is what any phrase row that is not Summary/Plotlines/Narrative
                                        // has always opened).
                                        chapters.map((chapter) => ({
                                            ref: chapter.id,
                                            title: `Chapter ${chapter.order} — ${chapter.title}`
                                        }));

                        // U-25 — the Seed is EVERY phrase's first child, whatever the phrase's record rows happen
                        // to be (grouped, sampled, or none at all). It is prepended rather than appended because the
                        // Seed is the phrase's input: reading the list top-down reads the pipeline in order. This is
                        // also what makes a classic-pipeline Phrase ② gain a children list — it had no rows before,
                        // and its Seed is now a row the Author can open without leaving the rail.
                        // T4 — a CUSTOM phrase is the one exception: it has no Start and no copied Seed (nothing
                        // wrote its text), so it gets NO children at all rather than a Seed row whose pane would
                        // promise a read the wire has never carried.
                        // S2 — a NON-FOCUSED instance lists its Seed and nothing else: the record rows the frame holds
                        // belong to the focused row, and clicking the sibling focuses it (and refetches with `?phrase=`)
                        // before it claims any rows of its own.
                        const children: OutlineChildSpec[] =
                            phrase.custom === true || !isFocusedRow ? [] : [seedChild(), ...recordChildren];

                        // S2 — attention is a read of THIS frame's rows, so it rides the focused row only.
                        const phraseAttention = isFocusedRow ? attentionFor(view, phrase.key) : undefined;
                        // U-21: fold state is per ROW, so folding Summary 1 leaves Summary 2 open.
                        const isCollapsed = collapsed.has(foldKey);
                        // The ONE condition that decides whether the rows exist: expanded AND non-empty. It
                        // drives both the `<ul>` below and the header's `aria-controls`, so the IDREF can never
                        // point at a list that is not in the DOM (folded phrase, or a phrase with no children).
                        //
                        // U-25 — SINCE EVERY PHRASE CARRIES ITS SEED ROW, `children` is never empty: the only state
                        // that hides a phrase's list is the fold. A classic-pipeline Phrase ②, which had no rows at
                        // all before, now has exactly one (its Seed), so its header gains `aria-controls` and its
                        // `<ul>` exists — which is the point: the phrase's Seed was unreachable from the rail.
                        const showsChildren = !isCollapsed && children.length > 0;

                        return (
                            <li
                                className={`outline-phase${isInstance ? ' outline-phase--instance' : ''}`}
                                key={foldKey}
                            >
                                <button
                                    type="button"
                                    className={`outline-item outline-item--phrase${isActiveRow ? ' outline-item--active' : ''}${attentionClass(phraseAttention)}`}
                                    aria-current={isActiveRow ? 'page' : undefined}
                                    // U-21: the header doubles as the disclosure control for this phrase's rows.
                                    // `aria-expanded` is ALWAYS present and current — it is the state a reader
                                    // announces. `aria-controls` is only meaningful while the list it names is in
                                    // the DOM, and a folded list (and a childless phrase's list) is UNMOUNTED
                                    // below, which is what drops its rows from tab order; pointing at a removed
                                    // id would be a dangling IDREF, so the attribute is omitted with the list.
                                    // `aria-current` stays a SEPARATE concern: folding a phrase does not
                                    // un-select it, and selecting a phrase does not fold it.
                                    aria-expanded={!isCollapsed}
                                    aria-controls={showsChildren ? outlineChildrenId(foldKey) : undefined}
                                    data-attention={phraseAttention?.tone}
                                    title={phraseAttention?.label}
                                    onClick={() => {
                                        // U-21: one click folds, the next unfolds — on the WHOLE header, because a
                                        // second control (a chevron) would be chrome the rail has never had and
                                        // the package's other disclosure rows put the toggle on the row itself.
                                        toggleCollapsed(foldKey);
                                        // …and navigation still fires on EVERY click, even when this phrase is
                                        // already the selection. That is a shell invariant, not an accident:
                                        // clicking the phrase row is how the Author drops a revision ref and
                                        // clears the selected-agent thread view, and an early return here would
                                        // leave the content area on a stale child of a phrase it just folded.
                                        // S2 - the press addresses THIS row: an instance row carries its id, which is what
                                        // moves the frame's `?phrase=` focus (and refetches the frame focused on it), and a
                                        // kind-level row carries nothing, which is the server's default instance.
                                        onSelect({
                                            panel: phrase.key,
                                            ...(rowId === undefined ? {} : { phrase: rowId })
                                        });
                                    }}
                                >
                                    {/* T4 (AC2b) — THE NUMBER PRINTS ONLY WHEN THERE IS ONE. The presets' ①②③ is
                                        pipeline vocabulary the rail owns; a custom phrase is a phrase the Author
                                        added beside the pipeline, and numbering it would claim a rung the loop
                                        never assigned. `number: 0` is how `story-nav.customPhraseSpec` spells
                                        "no number", and this span is the whole rule — the row's accessible name
                                        is then just the title, which is what the add form typed. */}
                                    {/* S2 (2026-11-29) — THE `Phrase N` CHIP IS GONE, and the row's name is the wire's own.
                                        The number was a rung in a three-step pipeline; the pipeline is a family tree now
                                        ("There could be Summary 1, Summary 2, and then from Summary 1, Summary 2, users
                                        can sample out Plotline 1, Plotline 2"), and the projection names each row
                                        (`api.ts:PhraseInstanceRow.label`). `phraseLabel` is the one spelling: an instance
                                        row prints its `label` VERBATIM, and an UNLABELED row prints its phrase id (the
                                        kind key), never the built-in title — that is T4 R3, and it is why `Summary 1`
                                        and `Summary 2` are two rows. Nothing here rebuilds a name from `key` + ordinal. */}
                                    <span className="outline-name">{phraseLabel(phrase)}</span>
                                    {phraseAttention ? <AttentionMark attention={phraseAttention} /> : null}
                                    {isFocusedRow && phrase.key === 'summary' && ready ? (
                                        <span className="outline-ready" title="ready for review">
                                            <CheckIcon />
                                            <span className="sr-only">ready for review</span>
                                        </span>
                                    ) : null}
                                    {/* T2 (2026-11-28) — the old `phrase.key === 'characters' && cast.length === 0`
                                        "start" tick is gone with the row: `characters` left the numbered phrase list,
                                        and the people it counted are workspace knowledge rows now. The Knowledge
                                        section below owns the one honest "ask to build it" affordance instead
                                        (`knowledge-pane.tsx`'s Start button), so the rail does not grow a second,
                                        cast-shaped hint that could disagree with it. */}
                                    {/* B4 (2026-12-02) — THE KIND-LEVEL START/OPENED MARKS ARE GONE. These four spans read
                                        the `phrase_started` map (`plotlinesStart`, `narrativeStart`, `plotlinesStartedNow`,
                                        `narrativeStartedNow`) and printed a word about the KIND on every row of that
                                        kind. With independent instances that is not evidence about the row under the
                                        cursor: Summary 1 signed off says nothing about Summary 2, and a kind's first
                                        instance is not "the phrase started". The row's own state badge and its
                                        Stop/Resume are the whole per-instance report here; Sign off and Delete live in
                                        the phrase detail pane's action bar. */}
                                    {/* S2 (2026-11-29) — THE INSTANCE'S OWN SIGN, read off ITS ROW (`signed_off`), not off
                                        the frame: an instance is signed off or it is not, and a book with three Summaries
                                        cannot answer that question from one projection. It is the per-instance half of
                                        what the Accept writes, and it prints on every instance row — focused or not —
                                        because it is row data rather than a read of the focused frame's rows. */}
                                    {isInstance ? (
                                        <span
                                            className="outline-state outline-state--writer"
                                            data-testid={rowId === undefined ? undefined : `outline-state-${rowId}`}
                                            // B4 — THE BADGE IS THE ROW'S OWN STATE (signed off → stopped → open), read
                                            // from THIS row's flags. `story.phase` and the kind-level `phrase_started`
                                            // map are not evidence about one instance: two Summary rows can be in
                                            // opposite states, and the phase pointer is the legacy model the
                                            // per-instance controls no longer consult.
                                            title={
                                                phrase.signedOff === true
                                                    ? 'this instance is signed off; its compiled result is what a downstream phrase seeds from'
                                                    : phrase.stopped === true
                                                      ? 'this instance is stopped: its crew hold is on, and its text still exists'
                                                      : 'this instance is open: its groups are still moving'
                                            }
                                        >
                                            {phraseSpecStatusWord(phrase)}
                                        </span>
                                    ) : null}
                                    {/* T3 — the phrase's OVERALL score, the mean of the five groups. It rides the
                                        Summary header because the header is the one row that stands for the whole
                                        Overview, and it is the number the Author compares between passes. The
                                        leading space is a word boundary, not layout: an accessible name is built
                                        from TEXT, so without it the row reads "…ready for review84%" (the same fix
                                        R6 pinned for the child rows below). Absent means never scored, and a `0%`
                                        there would claim a review that never ran. */}
                                    {overallScore === undefined || !isFocusedRow || phrase.key !== 'summary' ? null : (
                                        <>
                                            {' '}
                                            <span
                                                className="outline-score outline-score--header"
                                                data-testid="outline-phrase-score"
                                                aria-label={`Overall score ${overallScore}%`}
                                                title={overallScoreTooltip(view)}
                                            >
                                                {overallScore}%
                                            </span>
                                        </>
                                    )}
                                </button>

                                {/* WORKSPACE LABEL (2026-11-30) — THE ROW'S OWN NAME POPUP, and the trigger that opens
                                    it. They sit AFTER the header button rather than inside it — a nested button is not
                                    markup, and the header's click is fold-plus-navigate, which a rename must not steal.
                                    The editor is a modal over the desk, so it does not reflow the row it names.

                                    STARTED ROWS ONLY, and that is the whole honesty rule for this affordance: a kind
                                    placeholder ("narrative", nobody started it) has no `PhraseInstanceRow` on the
                                    server, so there is no row to PATCH and no label to display afterwards. A control
                                    there would promise a write that lands nowhere. `phrase.started` is the wire's own
                                    answer, read once by `story-contract.phraseInstanceStarted` in
                                    `story-nav.phraseInstanceSpec`, so the rail, the Seed pane and the picker cannot
                                    disagree about which rows are real.

                                    ONE ROW AT A TIME, addressed by its ROW ID: three Summary instances are three rows,
                                    and the name belongs to the one under the cursor. */}
                                {canRename && rowId !== undefined && renameRowId === rowId ? (
                                    <InstanceLabelEditor
                                        rowId={rowId}
                                        initial={namedLabel(phrase)}
                                        onRename={(phraseRowId, label) => onRenamePhrase?.(phraseRowId, label)}
                                        onClose={() => setRenameRowId(null)}
                                    />
                                ) : null}
                                {canRename && rowId !== undefined && renameRowId !== rowId ? (
                                    <button
                                        type="button"
                                        className="outline-rename"
                                        data-testid={`outline-rename-${rowId}`}
                                        aria-label={`label ${phraseLabel(phrase)}`}
                                        // The tooltip teaches the two states the field accepts, because the difference
                                        // between saving a name and clearing one is invisible until it is too late.
                                        title={
                                            namedLabel(phrase) === ''
                                                ? `label ${phraseLabel(phrase)} — this row shows its phrase id until you name it`
                                                : `change the label on ${namedLabel(phrase)} — blank clears it back to “${phrase.key}”`
                                        }
                                        onClick={() => setRenameRowId(rowId)}
                                    >
                                        label
                                    </button>
                                ) : null}

                                {/* T4 (2026-11-30) — THE ROW'S OWN ON/OFF. It sits AFTER the header button, a sibling
                                    for the same reason the label press does: a button inside a button is not markup and
                                    the header's click is fold-plus-navigate. The visible word is exactly `Stop` or
                                    `Resume`, driven by THIS row's `stopped` bit (never by the workspace status or a
                                    transient run count), and the press addresses the row id so two Summary instances
                                    stay independent. No `onSelect` is fired here. */}
                                {phraseLifecycle !== undefined && rowId !== undefined ? (
                                    <button
                                        type="button"
                                        className="outline-lifecycle"
                                        data-action={phraseLifecycle}
                                        data-testid={`outline-phrase-lifecycle-${rowId}`}
                                        title={
                                            phraseLifecycle === 'resume'
                                                ? `resume ${phraseLabel(phrase)} — hand this phrase back to the sweep; every other hold stays stopped`
                                                : `stop ${phraseLabel(phrase)} — halt dispatch and kill in-flight runs for this phrase only`
                                        }
                                        onClick={() => {
                                            if (phraseLifecycle === 'resume') {
                                                onResumePhrase?.(rowId);
                                                return;
                                            }

                                            onStopPhrase?.(rowId);
                                        }}
                                    >
                                        {phraseLifecycle === 'resume' ? 'Resume' : 'Stop'}
                                    </button>
                                ) : null}

                                {/* B4 (2026-12-02) — SIGN OFF AND DELETE ARE NOT RAIL CONTROLS. The pane's action bar
                                    (`PhraseInstanceBar`) renders the same two verbs for the instance under the cursor,
                                    beside the text they sign or discard; a second pair on the rail duplicated the
                                    decision and crowded a 320px navigator. The row keeps its state badge and its
                                    Stop/Resume, which ARE navigation-scale state. */}

                                {/* T4 (AC2c) — THE REMOVE AFFORDANCE, CUSTOM ROWS ONLY, and only where the host
                                    binds the verb. It sits AFTER the header button rather than inside it (a nested
                                    button is not markup, and the header's own click is fold-plus-navigate, which
                                    a delete must not steal). A preset never grows one: presets are not deletable
                                    rows, `DELETE /phrases/:key` refuses them, and the desk does not offer a press
                                    it knows is a refusal. */}
                                {/* WORKSPACE (2026-11-29) — the "remove" affordance is gone. The rail lists the three
                                    kinds the platform ships, and a preset is not a deletable row: the wire would
                                    refuse it (`DELETE /phrases/:key` takes customs only), so the button was always a
                                    press whose honest outcome was a refusal sentence (U-16). Rows the Author started
                                    are retired by deleting the workspace, not by editing the catalog. */}

                                {/* U-21: a folded phrase renders NO list at all, so its rows leave the DOM and the
                                    tab order rather than sitting there hidden — the point of the request is to
                                    clear the rail. Nothing is deleted: the rows come back exactly as they were,
                                    with their strikes, badges and tooltips, on the next click. A phrase with no
                                    children has nothing to disclose, so it renders no list either way. */}
                                {/* S2 - the list's id is the ROW'S, so sibling instances of one kind each own a list:
                                    three Plotlines rows all rendering `id="outline-children-plotlines"` would break the
                                    `aria-controls` IDREF above and every query that asks a row for its children. A
                                    kind-level row keeps the id it has always had, because its `foldKey` IS its key. */}
                                {showsChildren ? (
                                    <ul className="outline-children" id={outlineChildrenId(foldKey)}>
                                        {children.map((child) => {
                                            const childAttention = attentionFor(view, phrase.key, child.ref);

                                            return (
                                                <li key={child.ref}>
                                                    <button
                                                        type="button"
                                                        // U-25 — the Seed row is a child row (`.outline-child`, so it
                                                        // folds, indents and navigates like every other leaf) that
                                                        // KEEPS the rail's `.outline-item--seed` hook: the stylesheet's
                                                        // one rule for "a Seed row" (`app.css:1624`) and the class the
                                                        // acceptance check for "no top-level Seed row" reads, beside
                                                        // the `data-testid="outline-seed"` the rail puts on it.
                                                        // The order of the two class names in this attribute changes
                                                        // NOTHING in ink: at equal specificity (one class each) the
                                                        // gap comes out `.outline-child`'s 5px because that rule sits
                                                        // LATER IN THE STYLESHEET (`app.css:1689`, after the seed
                                                        // rule at 1624) — cascade source order, not attribute order.
                                                        // The seed rule's own `gap: 8px` is therefore always
                                                        // overridden today; it stays as the hook, and a rule meant to
                                                        // win from here has to out-specify `.outline-child`.
                                                        className={`outline-child${child.seed === true ? ' outline-item--seed' : ''}${isActive(selection, phrase.key, child.ref) ? ' outline-child--active' : ''}${attentionClass(childAttention)}`}
                                                        data-attention={childAttention?.tone}
                                                        data-state={child.state}
                                                        // U-25 — the one hook the Seed row adds: a phrase's Seed is the
                                                        // only child row a test needs to name without its title
                                                        // (every phrase's row is literally titled `Seed`).
                                                        data-testid={child.seed === true ? 'outline-seed' : undefined}
                                                        title={childTooltip(child, childAttention)}
                                                        // S2 (2026-11-29) - the child carries its PARENT ROW's address, so opening a
                                                        // group under Summary 2 does not drop the frame back to the default
                                                        // instance: rail row, pane and every write body keep naming the same row.
                                                        onClick={() =>
                                                            onSelect({
                                                                panel: phrase.key,
                                                                ref: child.ref,
                                                                ...(rowId === undefined ? {} : { phrase: rowId })
                                                            })
                                                        }
                                                    >
                                                        <span className="outline-label">
                                                            <span className="outline-name">{child.title}</span>
                                                            {/* The row's current revision, right beside its
                                                                name (`Premise v2`). The text node between the
                                                                two spans is a word boundary, not layout: an
                                                                accessible name is built from TEXT, so without
                                                                it the row would read "Premisev2" (the same rule
                                                                T5 pinned for the discarded row). */}
                                                            {child.version === undefined ? null : (
                                                                <>
                                                                    {' '}
                                                                    <span
                                                                        className="outline-version"
                                                                        data-testid="outline-group-version"
                                                                    >
                                                                        {`v${child.version}`}
                                                                    </span>
                                                                </>
                                                            )}
                                                        </span>
                                                        {/* R1 — the lock word, first thing after the title: a reader
                                                            scanning the rail learns which sections are settled before
                                                            reading any of their counts. It sits BEFORE the row's
                                                            separator block (line 452's `<> </>`), and carries its own
                                                            leading space, because an accessible name is built from
                                                            text nodes between elements — the same rule T5 pinned for
                                                            the discarded row and R6 pinned for the state word. Without
                                                            it the row would read "PremiseLocked". */}
                                                        {child.locked === true ? <LockMark /> : null}
                                                        {/* R6 — a GROUP row's one state word. A group has no engine
                                                            state string (`data-state` above stays unset for group
                                                            rows, so they never take the struck-out `discarded`
                                                            mark), so the honest marks are the write's own: the
                                                            Writer holds this group's job, or nothing has been
                                                            written yet. Plain text in the row, so the word is in
                                                            the accessible name and survives greyscale; the pill's
                                                            border and colour (`app.css`) only add speed. */}
                                                        {/* R6 — the row-level space the accessible name needs. An
                                            accessible name is built from TEXT, and flex `gap` is not text: with no
                                            separator the row reads "Premise1 open Critical or Major finding". This
                                            is the same fix T5 pinned for the discarded row (its `' '` text node
                                            sits between the two spans, out of reach of the name's final trim), and
                                            the same reasoning applies to the state word, the badge and the
                                            attention mark. A run of these spaces collapses to one, so a row that
                                            also carries `DiscardedMark` is unaffected. */}
                                                        {child.mark !== undefined ||
                                                        (child.findings !== undefined && child.findings > 0) ||
                                                        childAttention !== undefined ? (
                                                            <> </>
                                                        ) : null}
                                                        {child.mark !== undefined ? (
                                                            <span
                                                                className={`outline-state outline-state--${child.markTone ?? 'todo'}`}
                                                                data-testid="outline-group-state"
                                                            >
                                                                {child.mark}
                                                            </span>
                                                        ) : null}
                                                        {/* T4/R2 + R6: the visible mark is this row's struck name
                                                            (`data-state` drives the stylesheet); the word lives in
                                                            an `sr-only` span so a reader still says it, and the
                                                            row stays a plain button the Author can still select
                                                            — the only way to open that draft and read its reason
                                                            (T4/R1), parked history included. */}
                                                        {child.state === DISCARDED_STATE ? <DiscardedMark /> : null}
                                                        {/* R6: a GROUP row needs the same word boundary BETWEEN its state
                                                            word and its badge, or the name reads "Theme writer2 open…".
                                                            `DiscardedMark` already emits its own leading space (line 159),
                                                            so sampling rows keep their existing names untouched. */}
                                                        {child.mark !== undefined ? ' ' : null}
                                                        {child.findings !== undefined && child.findings > 0 ? (
                                                            <span
                                                                className="outline-badge"
                                                                title={`${child.findings} open Critical or Major finding${child.findings === 1 ? '' : 's'}`}
                                                                aria-label={`${child.findings} open Critical or Major finding${child.findings === 1 ? '' : 's'}`}
                                                            >
                                                                {child.findings}
                                                            </span>
                                                        ) : null}
                                                        {/* R6: the same separator again before the attention mark —
                                                            a row can carry a name, a state word, a badge AND a
                                                            mark, and every one of those contributions needs a word
                                                            boundary in front of it or the name runs them together
                                                            ("…finding1 open finding…"). */}
                                                        {childAttention ? (
                                                            <>
                                                                {child.findings !== undefined && child.findings > 0
                                                                    ? ' '
                                                                    : null}
                                                                <AttentionMark attention={childAttention} />
                                                            </>
                                                        ) : null}
                                                        {/* T3 — the group's latest percentage, the LAST thing in the
                                                            row, so it lands at the right end of the column: the name
                                                            span already holds `flex: 1`, so this number needs no
                                                            margin of its own. `84%` alone is not a name, hence the
                                                            `aria-label`; the direction of travel — the half of the
                                                            request a 320px rail cannot fit — rides `title`, the same
                                                            split the badge above it uses. Absent means NEVER scored:
                                                            an unscored group prints nothing, because `0%` is a score
                                                            the Critic actually gave and printing one would be a lie. */}
                                                        {child.score === undefined ? null : (
                                                            <>
                                                                {' '}
                                                                <span
                                                                    className="outline-score"
                                                                    data-testid="outline-group-score"
                                                                    aria-label={`Score ${child.score}%`}
                                                                    title={scoreTooltip(
                                                                        child.score,
                                                                        child.previousScore
                                                                    )}
                                                                >
                                                                    {child.score}%
                                                                </span>
                                                            </>
                                                        )}
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                ) : null}
                                {/* R6 / U6 — a group-managed book whose phrase read has NOT landed. The five groups
                                    are part of the contract, so the rail says the rows are on their way instead of
                                    showing a phrase with nothing under it, which reads as an empty book. One line,
                                    not a spinner (U-11), and it is gone the moment `GET /stories/:id/phrases`
                                    answers — including when it answers with five unwritten groups, which is a real
                                    state and gets real rows. A folded phrase keeps showing nothing (U-21 unmounts the
                                    rows on purpose). */}
                                {isFocusedRow &&
                                phrase.key === 'summary' &&
                                grouped &&
                                !phraseLoaded(view) &&
                                !isCollapsed ? (
                                    phraseReadError(view) === undefined ? (
                                        /* Pending: the read is in flight and the rows will arrive with it. */
                                        <p className="outline-pending" data-testid="outline-phrase-pending">
                                            reading the Summary groups…
                                        </p>
                                    ) : (
                                        /* R-T2/F2 — the read FAILED. A rail that keeps promising "reading…"
                                           over a 503 hides the only actionable fact the desk has: the server's
                                           own sentence, plus the fact that the groups exist and are merely
                                           unread. Kept to one line like the pending state (U-11), and the
                                           Story's other rows stay exactly where they were. */
                                        <p
                                            className="outline-pending outline-pending--error"
                                            data-testid="outline-phrase-error"
                                            title={phraseReadError(view)}
                                        >
                                            {`Summary groups unread: ${phraseReadError(view)}`}
                                        </p>
                                    )
                                ) : null}
                                {/* T-W4 / U6 — the SAME three answers for Phrase ②: rows on their way, rows unread,
                                    or nothing to show. The gating differs from Summary's in one honest way: Phrase ②
                                    is fetched on demand (only when the dial is on or the surface is already open —
                                    `state.ts:phraseDetailWanted`), so a classic, unstarted book has NO read and must
                                    not render a loading line for a route it never called. That is why the line hangs
                                    off `groupedPlotlines` (the Setting's answer) and not off the selection: an Author
                                    standing on the §4.3 records pane gets no Phrase ② furniture at all. */}
                                {isFocusedRow && phrase.key === 'plotlines' && groupedPlotlines && !isCollapsed ? (
                                    !plotlinesDetailLanded ? (
                                        phraseDetailReadError(view) === undefined ? (
                                            /* Pending: the read is in flight and the entries arrive with it. */
                                            <p className="outline-pending" data-testid="outline-plotlines-pending">
                                                reading the chapter entries…
                                            </p>
                                        ) : (
                                            /* R-T2/F2, restated for the second phrase: the entries exist and are
                                               merely unread, and the server's own sentence is the actionable fact. */
                                            <p
                                                className="outline-pending outline-pending--error"
                                                data-testid="outline-plotlines-error"
                                                title={phraseDetailReadError(view)}
                                            >
                                                {`Chapter entries unread: ${phraseDetailReadError(view)}`}
                                            </p>
                                        )
                                    ) : plotlinesStartedNow && recordChildren.length === 0 ? (
                                        /* The phrase started on the grouped pipeline and the read answered with NO
                                           entries — the brief has not been accepted yet, so the chapter entries have
                                           not been materialized. This is a real state, not a loading one, and it
                                           names the wait above the empty list. */
                                        <p className="outline-pending" data-testid="outline-plotlines-empty">
                                            no chapter entries yet — the phrase's brief has to be accepted before the
                                            chapters exist
                                        </p>
                                    ) : null
                                ) : null}
                                {/* T6 (2026-11-28) — the SAME three answers for PHRASE ③, and the same gate as the
                                    store's (`narrativeSurface` ⇔ `state.ts:narrativeDetailWanted`): a book that was
                                    never handed over to the phrase has no Narrative read to wait for, so it gets no
                                    loading line and no failure line — its ③ pane is the Open card, and the rail says
                                    nothing rather than promising a route it never called. */}
                                {isFocusedRow && phrase.key === 'narrative' && narrativeSurface && !isCollapsed ? (
                                    !narrativeDetailLanded ? (
                                        narrativeDetailReadError(view) === undefined ? (
                                            /* Pending: the prose read is in flight and its rows arrive with it. */
                                            <p className="outline-pending" data-testid="outline-narrative-pending">
                                                reading the Narrative chapters…
                                            </p>
                                        ) : (
                                            /* R-T2/F2, third time: the chapters exist and are merely unread, and the
                                               server's own sentence is the actionable fact the rail owes the Author. */
                                            <p
                                                className="outline-pending outline-pending--error"
                                                data-testid="outline-narrative-error"
                                                title={narrativeDetailReadError(view)}
                                            >
                                                {`Narrative chapters unread: ${narrativeDetailReadError(view)}`}
                                            </p>
                                        )
                                    ) : recordChildren.length === 0 ? (
                                        /* Started, read landed, and the read carries NO rows: the CONTRACT half of the
                                           copied Seed — the chapter contracts the sign-off composed next to the frozen
                                           Summary (T10) — declared no chapters to expand. A real state, said as one, and
                                           the honest one for a rail that would otherwise show a phrase with nothing
                                           under it. */
                                        <p className="outline-pending" data-testid="outline-narrative-empty">
                                            no chapter entries yet — the Seed this phrase copied declared no chapters to
                                            expand
                                        </p>
                                    ) : null
                                ) : null}
                            </li>
                        );
                            })}
                        </Fragment>
                    ))}
                </ol>
                {/* S2 (2026-11-29) — the instance read FAILED. The rail above is then the KIND fallback rather than a
                    verdict about the book, and the server's own sentence (L-13) is the actionable fact: without this
                    line an Author with four Summaries looks at a rail showing one and concludes the other three are
                    gone. An ABSENT list with no error is a read still in flight, which gets no line (U-11). */}
                {instancesFailed.length === 0 ? null : (
                    <p
                        className="outline-pending outline-pending--error"
                        data-testid="outline-instances-error"
                        title={view.phraseInstancesError ?? undefined}
                    >
                        {`phrase instances unread: ${instancesFailed}`}
                    </p>
                )}
                {/* T4 (AC2a) / WORKSPACE (2026-11-29) — the "+ phrase" ADD form is GONE, and with it the workspace's
                    ability to invent a phrase KIND. The upgrade fixes the pipeline at three phrases (Summary,
                    Plotlines, Narrative), so the rail's list is `railPhraseSpecs` — the presets — and a form that
                    POSTed a fourth kind would be a row the rail never draws and the loop never signs off. The
                    catalog read still feeds the start form's kind list and every pane title, so the wire is not
                    ignored; it just has no add verb hanging off it in the rail. */}
                {/* S2 (2026-11-29) / WORKSPACE LABEL (2026-11-30) — the opened START ask is a modal over the desk
                    (`.outline-start-backdrop`), opened by the `+` beside the `Phrases` heading above (the old
                    `+ new phrase` toggle at the foot of the rail is gone). Two different verbs still, and still two
                    different routes: this one starts a ROW of a kind this workspace already has, and `+ phrase`
                    (`POST /phrases`, add a workspace KIND) is retired. */}
                {startOpen && onStartPhrase !== undefined ? (
                    <InstanceStartForm
                        catalog={phrases}
                        instances={view.phraseInstances}
                        initialKind={startKind ?? undefined}
                        onClose={() => setStartOpen(false)}
                        onStart={onStartPhrase}
                        onLoadVersions={onLoadPhraseVersions}
                    />
                ) : null}
            </div>

            {/* T2 (2026-11-28) — KNOWLEDGE: the workspace's four subdirectories, listed OUTSIDE the numbered
                pipeline and outside the per-Story folders. Through T-W4 this section was `Supplements` with one
                entry — the per-Story cast sheet the crew builds from the Summary. The product word is now
                KNOWLEDGE, and the rows are the WORKSPACE's: one Characters / Locations / Items set for the whole
                workspace, opened from any Story and kept when one is deleted. The section reuses the folder row's
                class because the row IS the same kind of thing — a panel the content area opens with no number, no
                state, and no phrase behind it — and the navigation is the selection it always was
                (`{panel:'characters'}` etc.), so the pane, the title helper and the stale-ref guard needed no change
                to answer it. The heading is the rename the Author sees; the entries under it are the new surface. */}
            <div className="outline-group">
                {/* NESTED UNDER ITS HEADING (2026-11-30) — "Characters, Locations, Items should be nested below
                    Knowledge". They already were, in reading order; what they were not was VISIBLE. The rail's section
                    headings carry no weight of their own, so a flat list under a small uppercase word read as four
                    more top-level destinations, and the Author could not tell which rows the heading owns. The phrase
                    tree solved the same problem two sections up: `flattenPhraseTree`'s depth paints an indent plus a
                    left guide line (`.outline-phase--depth-*`, `styles/app.css`), because an indented row with no line
                    reads as "further down the list". This list takes the SAME step at the same measure —
                    `outline-folders--nested` is one indent (12px) and one guide line — so the four rows hang off
                    `Knowledge` at exactly the distance a child phrase hangs off its parent. The class rides the LIST
                    rather than each row: heading and rows are one group, and a guide line that broke between two rows
                    would claim the four of them are unrelated. Settings is not in this list at all (WORKSPACE
                    SETTINGS, 2026-11-30): it rides the workspace row's gear, outside the shelves. */}
                <h2 className="outline-heading">Knowledge</h2>
                <ul className="outline-folders outline-folders--nested" data-testid="outline-knowledge">
                    {STORY_KNOWLEDGE.map((entry) => {
                        const knowledgeAttention = attentionFor(view, entry.key);
                        // T4 (2026-11-30) — EACH SHELF HAS ITS OWN HOLD. The state is read from the workspace row's
                        // `stopped_knowledge`, keyed by the category itself, so Locations' hold cannot flip Characters
                        // and no individual knowledge entry is ever addressed.
                        const knowledgeStopped = stoppedKnowledge.has(entry.key);
                        const knowledgeAction: 'stop' | 'resume' | undefined = knowledgeStopped
                            ? onResumeKnowledge === undefined
                                ? undefined
                                : 'resume'
                            : onStopKnowledge === undefined
                              ? undefined
                              : 'stop';
                        // T11 — THE SHELF'S ENTITY ROWS. `knowledgeEntries` answers `[]` for every unread or
                        // unknown-kind frame, so this list exists only when the read landed AND named a row.
                        // The fold is the same per-address mechanism the phrases use (`collapsed` is a Set
                        // of panel keys), so folding Skills cannot fold Items, and a refetch does not reset it.
                        const shelfEntries = knowledgeReadLanded(knowledge)
                            ? knowledgeEntries(knowledge, entry.key)
                            : [];
                        // T4 (2026-12-01) — THE SHELF'S HEADCOUNT. `(N)` is how many entity rows this shelf
                        // holds, printed only when the read has LANDED: an unread frame has no count, and a `0`
                        // there would claim an empty shelf the desk has not seen. It is its own node beside the
                        // title rather than part of `.outline-name`, because that span is the rail's row label
                        // alone (`testing/rail-queries.ts`); the count is data ABOUT the shelf, not its name.
                        const shelfCount = knowledgeReadLanded(knowledge) ? shelfEntries.length : undefined;
                        const shelfCollapsed = collapsed.has(entry.key);
                        const shelfChildrenShown = !shelfCollapsed && shelfEntries.length > 0;
                        const shelfChildrenId = `outline-knowledge-children-${entry.key}`;

                        return (
                            <li key={entry.key} className="outline-folder">
                                {/* The navigation row and its compact presses share ONE flex line; the entity
                                    children hang below the row as a block list. Keeping the flex wrapper a
                                    div (rather than the li it used to be) is what lets a shelf have both. */}
                                <div className="outline-folder-row">
                                {/* T11 — THE SHELF'S DISCLOSURE, at the LEFT of the row. A sibling of the
                                    navigation button (nested buttons are invalid), rendered only when the shelf
                                    HAS child rows: a chevron on an empty shelf would promise a list that does
                                    not exist. Leading the flex line is what makes the fold read as the tree
                                    disclosure it is — the affordance that owns the rows below sits before the
                                    label, never after it, in the place the section's guide line used to occupy.
                                    It carries the IDREF only while its list is in the DOM, so a collapsed shelf
                                    has no dangling `aria-controls`. */}
                                {shelfEntries.length > 0 ? (
                                    <button
                                        type="button"
                                        className="outline-disclosure"
                                        data-expanded={shelfChildrenShown ? 'true' : 'false'}
                                        aria-expanded={shelfChildrenShown}
                                        aria-controls={shelfChildrenShown ? shelfChildrenId : undefined}
                                        aria-label={`${shelfCollapsed ? 'show' : 'hide'} ${entry.title} entries`}
                                        title={
                                            shelfCollapsed
                                                ? `show the ${entry.title} rows`
                                                : `hide the ${entry.title} rows`
                                        }
                                        data-testid={`outline-knowledge-fold-${entry.key}`}
                                        onClick={() => toggleCollapsed(entry.key)}
                                    >
                                        {shelfCollapsed ? '▸' : '▾'}
                                    </button>
                                ) : null}
                                <button
                                    type="button"
                                    className={`outline-item outline-item--folder${isActive(selection, entry.key) ? ' outline-item--active' : ''}${attentionClass(knowledgeAttention)}`}
                                    aria-current={isActive(selection, entry.key) ? 'page' : undefined}
                                    data-attention={knowledgeAttention?.tone}
                                    title={knowledgeAttention?.label}
                                    onClick={() => {
                                        // Navigation only. The fold is the sibling chevron to the left: a shelf
                                        // row that also folded would hide the list the moment the Author opened
                                        // it, and the requirement is a VISIBLE entity list. A press on the row
                                        // still drops an entity ref and returns to the shelf's overview.
                                        onSelect({ panel: entry.key });
                                    }}
                                    data-testid={`outline-knowledge-${entry.key}`}
                                >
                                    {/* T4 (2026-12-01) — the count rides the label wrapper, so `Characters (3)`
                                        reads as one label and the row's marks still group at the far end. The
                                        wrapper is the same `.outline-label` the child rows use for `Premise v2`:
                                        it carries the row's growth, and the name shrinks inside it. */}
                                    <span className="outline-label">
                                        <span className="outline-name">{entry.title}</span>
                                        {shelfCount === undefined ? null : (
                                            <span
                                                className="outline-count"
                                                data-testid={`outline-knowledge-count-${entry.key}`}
                                            >
                                                ({shelfCount})
                                            </span>
                                        )}
                                    </span>
                                    {knowledgeAttention ? <AttentionMark attention={knowledgeAttention} /> : null}
                                </button>
                                {/* T4 — the shelf's Stop/Resume is a SIBLING of the navigation button (nested buttons
                                    are invalid), and its visible label is exactly Stop or Resume. Clicking it does not
                                    select the shelf: the row's own hold is the whole verb. */}
                                {knowledgeAction !== undefined ? (
                                    <button
                                        type="button"
                                        className="outline-lifecycle"
                                        data-action={knowledgeAction}
                                        data-testid={`outline-knowledge-lifecycle-${entry.key}`}
                                        title={
                                            knowledgeAction === 'resume'
                                                ? `resume ${entry.title} — hand this shelf back to the sweep; the other shelves stay stopped`
                                                : `stop ${entry.title} — halt this shelf's crew only`
                                        }
                                        onClick={() => {
                                            if (knowledgeAction === 'resume') {
                                                onResumeKnowledge?.(entry.key);
                                                return;
                                            }

                                            onStopKnowledge?.(entry.key);
                                        }}
                                    >
                                        {knowledgeAction === 'resume' ? 'Resume' : 'Stop'}
                                    </button>
                                ) : null}
                                </div>

                                {/* T11 — THE ENTITY CHILDREN. Each is addressed by its ID, never its name:
                                    two characters can share a name, and a name-keyed row could open the wrong
                                    one. The row reuses the phrase-child classes, so indentation, focus and the
                                    rail's leaf look are one language; the extra `data-knowledge-*` hooks let a
                                    test prove which shelf a row belongs to. */}
                                {shelfChildrenShown ? (
                                    <ul
                                        className="outline-children outline-knowledge-children"
                                        id={shelfChildrenId}
                                        data-testid={`outline-knowledge-entries-${entry.key}`}
                                    >
                                        {shelfEntries.map((child) => (
                                            <li key={child.id}>
                                                <button
                                                    type="button"
                                                    className={`outline-child${isActive(selection, entry.key, child.id) ? ' outline-child--active' : ''}`}
                                                    data-testid={`outline-knowledge-entry-${child.id}`}
                                                    data-knowledge-kind={entry.key}
                                                    data-knowledge-id={child.id}
                                                    data-importance={child.importance}
                                                    title={`${child.name} · ${entry.title} · ${child.importance}`}
                                                    onClick={() =>
                                                        onSelect({ panel: entry.key, ref: child.id })
                                                    }
                                                >
                                                    <span className="outline-name">{child.name}</span>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                ) : null}
                            </li>
                        );
                    })}
                    {/* T6 (2026-12-01) — THE CROSS-KIND RESEARCH DESTINATION, last under the same heading.
                        WHY IT IS A ROW HERE AND NOT IN A SHELF. The Author asked for the research list to be a
                        destination of its own ("Research Requests should go under Knowledge ... clickable and
                        selected"), and the list spans every kind: leaving it inside each shelf pane printed the
                        same queue four times and made the Author find it by opening a kind they did not want. The
                        row reuses the shelf row's vocabulary (`outline-item outline-item--folder`, the active
                        border and `aria-current="page"`) because it is the same class of destination — an
                        un-numbered panel the content area opens, with no phrase behind it. It is deliberately NOT
                        wrapped in `.outline-folder`: that class is the SHELF (disclosure + count + hold), and this
                        row owns none of those. A press is navigation only, and the selection carries no ref: the
                        pane is the whole queue, not one request. */}
                    {STORY_RESEARCH.map((entry) => (
                        <li key={entry.key} className="outline-research">
                            <button
                                type="button"
                                className={`outline-item outline-item--folder${isActive(selection, entry.key) ? ' outline-item--active' : ''}`}
                                aria-current={isActive(selection, entry.key) ? 'page' : undefined}
                                data-testid={`outline-knowledge-${entry.key}`}
                                onClick={() => onSelect({ panel: entry.key })}
                            >
                                <span className="outline-label">
                                    <span className="outline-name">{entry.title}</span>
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        </nav>
    );
}

export default StoryOutline;
