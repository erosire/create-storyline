// T6 (2026-11-28) — PHRASE ③'s derivations: which surface phase 3 is, whether the phrase is open, and what the
// plotlines accept owes this book.
//
// WHY THIS SUITE EXISTS RATHER THAN THE PANE TESTS ALONE: every one of these answers is read by THREE surfaces — the
// rail's ③ row (its `open`/`started` marks), the pane (the Open card, the entry rows, the refusals) and the accept's
// own label/statement/receipt — and a rule pinned only in a DOM test can pass on one surface while the other two
// disagree. The defect class these functions exist to remove is exactly that: two surfaces, two derivations, two
// answers. So the derivations are pinned here, off the wire shapes, and the panes are pinned against the SAME words
// in their own files.
//
// THE PINS THIS SUITE HOLDS (the contract T3's server leg is written against):
//   1. `narrative` is the CATALOG KIND and `chapters` is the loop's PHASE — nothing here treats them as one word;
//   2. the phrase has NO Story dial: the read's own `mode` answers when it has landed and `phrase_started.narrative`
//      answers before it, and a ROW COUNT never decides anything (U6);
//   3. a classic-lane book has NO Narrative phrase at all (T3's pin #4) — it gets the classic sentence, not a verb;
//   4. the start is COMPILED-ARM ONLY (T3's pin #5) — the statement says so in words;
//   5. phase ③'s sign-off IS `status:'completed'` (L-25a) — a `chapters` receipt opens no phrase and says nothing.
import { describe, expect, it } from 'vitest';

import {
    isNarrativeGroups,
    isPlotlinesLockReceipt,
    isSummaryLockReceipt,
    lockCheck,
    lockOpensPhrase,
    narrativeDetailReadError,
    narrativeDetailReadLanded,
    narrativeEntries,
    narrativeEntryById,
    narrativeOpenRefusal,
    narrativeOpenState,
    narrativeOpenStatement,
    narrativeStarted,
    narrativeSurfaceView,
    phaseLockReceiptNotice,
    phraseThreeIsOpen,
    phraseTwoIsOpen,
    unwrittenNarrativeEntries,
    type StoryViewData
} from './story-contract';
import { fixtureView } from '../testing/story-fixtures';
import { narrativeDetailView, phraseDetailView } from '../testing/shell-fakes';
// `PhraseLockActor` is the DESK's word for the lock's author (`story-contract:groupLockActor`), not a wire type:
// the read carries `locked_by`, and the contract module owns the two-word set the panes print.
import type { NarrativeOpenState, PhraseLockActor } from './story-contract';
import type { PhraseDetailView, PhaseLockReceipt } from '../api';
import type { Story } from '../../types';

// ---------------------------------------------------------------------------
// The frames. Each one is ONE row of the table the rail, the pane and the accept all switch on, so a case that
// changes a fact changes a named frame rather than an inline object a reader has to decode.
// ---------------------------------------------------------------------------

/** The chapter-prose read, as `GET …/phrases/narrative` answers it: three written chapters, ids prefixed. */
const NARRATIVE = narrativeDetailView('s1');

/** A frame over an arbitrary base, with the Story row and the phrase reads set per case. */
function frame(
    overrides: {
        story?: Partial<Story>;
        narrativeDetail?: PhraseDetailView | null;
        narrativeDetailError?: string;
        started?: Record<string, boolean>;
    } = {}
): StoryViewData {
    const base = fixtureView();
    // THE BASE FIXTURE IS A BOOK DEEP IN THE LOOP (`fixtureStory` has its Plotlines signed), and every frame below is
    // defined by whether that row is set. So the helper states the row it means — `false` unless a case says
    // otherwise — rather than letting a fixture default answer the phase's question by accident.
    const story: Partial<Story> = { plotlines_locked: false, ...(overrides.story ?? {}) };

    return {
        ...base,
        story: { ...base.story, ...story },
        ...(overrides.narrativeDetail === undefined
            ? {}
            : { narrativeDetail: overrides.narrativeDetail === null ? undefined : overrides.narrativeDetail }),
        ...(overrides.narrativeDetailError === undefined
            ? {}
            : { narrativeDetailError: overrides.narrativeDetailError }),
        ...(overrides.started === undefined ? {} : { phrase_started: overrides.started })
    };
}

/** A book signed off on Plotlines on the CHAPTER-ENTRY lane, with Narrative not open: the frame the Open card is live on. */
function readyFrame() {
    return frame({ story: { plotlines_locked: true, plotlines_mode: 'groups' } });
}

/** A book signed off on Plotlines on the CLASSIC lane (no `plotlines_mode` — absent IS classic): T3's pin #4. */
function classicFrame() {
    return frame({ story: { plotlines_locked: true } });
}

/** A book whose Narrative phrase has started: its chapter entries ARE phase 3's surface. */
function startedFrame() {
    return frame({
        story: { plotlines_locked: true, phase: 'chapters' },
        narrativeDetail: NARRATIVE,
        started: { plotlines: true, narrative: true }
    });
}

/** The plotlines accept's receipt, on the leg the notice reads: `phrase_started:false` with the route's reason. */
function plotlinesReceipt(overrides: Partial<PhaseLockReceipt> = {}): PhaseLockReceipt {
    return {
        phase: 'plotlines',
        deleted_ideas: 2,
        next_phase: 'chapters',
        phrase_started: false,
        phrase_start_reason: 'the Narrative phrase row already exists',
        ...overrides
    };
}

/** The Summary accept's receipt — the OTHER leg, whose `phrase_started` says nothing about Narrative. */
function summaryReceipt(overrides: Partial<PhaseLockReceipt> = {}): PhaseLockReceipt {
    return {
        phase: 'summary',
        deleted_ideas: 2,
        voided_findings: 3,
        wontfixed_tasks: 1,
        next_phase: 'plotlines',
        phrase_started: false,
        phrase_start_reason: 'this Story has no compiled Summary to start the plotlines Phrase from (R5, D-76)',
        ...overrides
    };
}

describe('story-contract — PHRASE ③ is a phrase, and `chapters` is the phase under it (T6)', () => {
    it('reads the started word off the projection, never off rows', () => {
        // No `phrase_started` at all: an older build, and the answer is "not started" rather than a guess.
        expect(narrativeStarted(frame())).toBe(false);
        // The flag exists and names the OTHER phrase: `plotlines` started is not evidence about `narrative`.
        expect(narrativeStarted(frame({ started: { plotlines: true } }))).toBe(false);
        expect(narrativeStarted(frame({ started: { narrative: true } }))).toBe(true);
        // Rows on screen WITHOUT the row flag: the classic lane's book has chapters, and it is not a started
        // Narrative. This is the assertion that keeps a row count out of the answer.
        expect(narrativeStarted(frame({ narrativeDetail: NARRATIVE, started: { narrative: false } }))).toBe(false);
    });

    it("asks the wire which surface phase 3 is, in the wire's own order (no dial of its own)", () => {
        // Neither witness: a book that has never been handed over, and one that has no prose phrase at all.
        expect(isNarrativeGroups(frame())).toBe(false);
        expect(isNarrativeGroups(classicFrame())).toBe(false);
        // The projection answers in the frame BEFORE the read lands — the phrase row IS the entry model.
        expect(isNarrativeGroups(frame({ started: { narrative: true } }))).toBe(true);
        // A landed read answers with its OWN `mode`, and it outranks the flag in both directions.
        expect(isNarrativeGroups({ ...frame(), narrativeDetail: NARRATIVE })).toBe(true);
        expect(isNarrativeGroups({ ...frame({ started: { narrative: true } }), narrativeDetail: NARRATIVE })).toBe(
            true
        );
        expect(
            isNarrativeGroups({
                ...frame({ started: { narrative: true } }),
                narrativeDetail: narrativeDetailView('s1', { mode: 'classic' })
            })
        ).toBe(false);
    });

    it('separates a read in flight from a read that failed from a phrase with no rows (U6)', () => {
        expect(narrativeDetailReadLanded(frame())).toBe(false);
        expect(narrativeDetailReadLanded(frame({ narrativeDetail: null }))).toBe(false);
        expect(narrativeDetailReadLanded(frame({ narrativeDetail: NARRATIVE }))).toBe(true);

        expect(narrativeDetailReadError(frame())).toBeUndefined();
        expect(narrativeDetailReadError(frame({ narrativeDetailError: '' }))).toBe('');
        expect(narrativeDetailReadError(frame({ narrativeDetailError: 'fetch failed: 503' }))).toBe(
            'fetch failed: 503'
        );
    });
});

describe('story-contract — the chapter PROSE entries are keyed by UUID and ordered by the seed (U2)', () => {
    it('lists the chapters in composition order whatever order the read sent them in', () => {
        expect(narrativeEntries(startedFrame()).map((entry) => [entry.id, entry.key, entry.order])).toEqual([
            ['entry-narrative_chapter_1', 'chapter_1', 1],
            ['entry-narrative_chapter_2', 'chapter_2', 2],
            ['entry-narrative_chapter_3', 'chapter_3', 3]
        ]);

        // A refetch that shuffled the rows must not move the rail's chapter order: the sort is the display rule,
        // and identity stays the row's own id.
        const shuffled = narrativeDetailView('s1', { groups: [...NARRATIVE.groups].reverse() });

        expect(
            narrativeEntries(frame({ narrativeDetail: shuffled, started: { narrative: true } })).map((e) => e.id)
        ).toEqual(['entry-narrative_chapter_1', 'entry-narrative_chapter_2', 'entry-narrative_chapter_3']);
    });

    it('lists NO entries for a book whose phase 3 is not the prose loop — and says nothing about why', () => {
        // The two `[]`s are DIFFERENT states, and only `narrativeDetailReadLanded` tells them apart: the selectors
        // below answer "no rows", and the pane's own line answers "unread" / "no such phrase".
        expect(narrativeEntries(classicFrame())).toEqual([]);
        expect(narrativeEntries(frame())).toEqual([]);
        // A classic-lane read that DID land (the defensive frame): rows present, surface absent.
        expect(
            narrativeEntries({
                ...frame({ started: { narrative: true } }),
                narrativeDetail: narrativeDetailView('s1', { mode: 'classic' })
            })
        ).toEqual([]);
    });

    it('resolves one chapter by its id, and never by a neighbouring one', () => {
        const view = startedFrame();

        expect(narrativeEntryById(view, undefined)).toBeUndefined();
        expect(narrativeEntryById(view, 'entry-chapter_2')).toBeUndefined();
        expect(narrativeEntryById(view, 'entry-gone')).toBeUndefined();
        // THE PHRASE-② ENTRY ID RESOLVES TO NOTHING HERE. Prose rows and contract rows are two rows with two UUIDs,
        // and the `entry-narrative_` prefix on the fixture is what makes a cross-phrase ref fail loudly instead of
        // opening the wrong chapter (the mis-slot the ref prefixes exist to prevent).
        expect(narrativeEntryById(view, 'entry-chapter_1')).toBeUndefined();
        expect(narrativeEntryById(view, 'entry-narrative_chapter_2')).toEqual(NARRATIVE.groups[1]);
    });

    it('names the chapters the loop has not written, by `revision: 0` (R1)', () => {
        expect(unwrittenNarrativeEntries(startedFrame())).toEqual([]);

        const oneUnwritten = narrativeDetailView('s1', {
            groups: NARRATIVE.groups.map((entry) =>
                entry.id === 'entry-narrative_chapter_2' ? { ...entry, revision: 0 } : entry
            )
        });
        const unwritten = unwrittenNarrativeEntries(
            frame({ narrativeDetail: oneUnwritten, started: { narrative: true } })
        );

        expect(unwritten).toEqual([oneUnwritten.groups[1]]);
        expect(unwrittenNarrativeEntries(classicFrame())).toEqual([]);
    });

    it('swaps the phrase slot so every shared selector reads the prose rows (the pane has one set of rules)', () => {
        const view = startedFrame();

        expect(narrativeSurfaceView(view)).toEqual({
            ...view,
            phrase: NARRATIVE,
            phraseError: null
        });
        // The failure slot travels with the read, and the Story's own Summary read is left ALONE — the swap is the
        // pane's frame, not a rewrite of the store.
        const failed = frame({ narrativeDetailError: 'fetch failed: 503' });

        expect(narrativeSurfaceView(failed)).toEqual({ ...failed, phrase: null, phraseError: 'fetch failed: 503' });
        expect(narrativeSurfaceView(failed).phraseDetail).toBe(failed.phraseDetail);
    });
});

describe('story-contract — the four frames of phase ③, in one derivation the rail and the pane cannot disagree about', () => {
    it('answers `started` | `ready` | `classic` | `waiting` from the wire, never from a row count', () => {
        const table: Array<[string, StoryViewData, NarrativeOpenState]> = [
            ['Plotlines unsigned, Narrative unopened', frame(), 'waiting'],
            ['Plotlines signed on the classic lane', classicFrame(), 'classic'],
            ['Plotlines signed on the chapter-entry lane', readyFrame(), 'ready'],
            ['Narrative started', startedFrame(), 'started'],
            // A started phrase whose Plotlines row the desk has not re-read yet: the ROW is the answer.
            ['Narrative started, plotlines flag stale', frame({ started: { narrative: true } }), 'started'],
            // A landed prose read with no flag on the frame (the read is the stronger witness — the rows are in
            // front of the Author): still `started`, and the pane must not offer the verb that would 409.
            ['Narrative read landed, flag absent', frame({ narrativeDetail: NARRATIVE }), 'started']
        ];

        // One loop, one assertion per frame: the LABEL rides the expectation, so a failure names the frame that
        // moved rather than a row index in an anonymous array.
        for (const [label, view, expected] of table) {
            expect([label, narrativeOpenState(view)]).toEqual([label, expected]);
        }
    });

    it("refuses the verb with the contract's own sentence for each shut frame (U-16)", () => {
        const hasAction = true;

        // S2 (2026-11-29) — AN OPEN PHRASE IS NO LONGER A REFUSAL. The sentence this used to print ("one Narrative
        // phrase per Story") was the pre-instance wire's truth; `POST /phrases/narrative/start` now creates the NEXT
        // instance, so the state is a fact about which rows are on screen, not a limit on the press. The card still
        // says out loud that a second phrase is what appears (`NarrativeOpenCard`'s own notice).
        expect(narrativeOpenRefusal(startedFrame(), hasAction)).toBe('');
        // C5 (2026-11-29) — THE SENTENCE REFUSES THE COMPOSED ARM ONLY. It used to say the lane owed no Narrative
        // start at all, and the Seed pane read that as permission to hide the picker and the paste arm — a press the
        // route accepts (`routes.ts`, S3 takes `custom`/`phrase` on a derived kind), refused by the desk on the
        // strength of a rule the server no longer has.
        expect(narrativeOpenRefusal(classicFrame(), hasAction)).toBe(
            'This Story signs its Plotlines on the classic lane, so phase 3 is the classic chapters pipeline and this press has no composed Seed to copy (L-25a). Only the composed arm is shut: a Narrative phrase still starts on this book, from another phrase’s text or from a Seed you write.'
        );
        expect(narrativeOpenRefusal(frame(), hasAction)).toBe(
            'Accept the final Plotlines first: opening Narrative composes its Seed out of the accepted Summary and the chapter contracts that sign-off leaves behind, so there is nothing to hand over until the plotlines are signed off (L-7).'
        );
        // THE LIVE FRAME: the refusal is `''` only when the verb is really available (U-16 — an absent shell verb
        // names WHICH route is missing, and that is a different sentence from every blocker above).
        expect(narrativeOpenRefusal(readyFrame(), true)).toBe('');
        expect(narrativeOpenRefusal(readyFrame(), false)).toBe(
            'The phrase start route is not available in this shell, so Narrative cannot be opened from here.'
        );
        // C5 (2026-11-29) — AND THE LANE'S SENTENCE IS NO EXCEPTION. It promises "a Narrative phrase still starts
        // from another phrase's text or a Seed you write", which is only true where the pane renders those arms;
        // with no start verb the Seed pane renders neither, so the frame answers with the route's absence.
        expect(narrativeOpenRefusal(classicFrame(), false)).toBe(
            'The phrase start route is not available in this shell, so Narrative cannot be opened from here.'
        );
    });

    it("says what the press does, and where the phrase's other two Seed arms are (T3's pin #5, C5)", () => {
        const head =
            'Opening Narrative composes this phrase’s Seed out of its Plotlines sign-off — the accepted Summary that sign-off froze, then every chapter’s contract, in chapter order — and writes one chapter entry per chapter the contracts declare, each expanded into full prose beat for beat, so the Seed the prose is written from carries the Overview AND the contracts; the Critic verifies every chapter against that whole Seed, so the prose has to hold the beats in order, the guardrails exactly, and the active-voice story format (L-25a, D-72). ';
        // C5 (2026-11-29) — the tail used to end the sentence with "There is no brief of your own to type: this
        // phrase has the compiled arm only", which was the route's retired rule and, on the Seed pane, a denial of
        // the two controls printed under it. The clause now names this press's Seed AND points at the other arms.
        const tail =
            ' That composed Seed is the default, not the only Seed: the phrase’s Seed row offers the other two arms as well — start the phrase from another phrase’s text, or write a Seed of your own (S3).';

        // The ordinary frame: the plotlines are already signed, so the press only opens the phrase.
        expect(narrativeOpenStatement(readyFrame())).toBe(
            `${head}The plotlines are signed off, so this press only opens the phrase and moves the loop’s pointer into phase 3.${tail}`
        );
        // THE SIGN-OFF CLAUSE (T1 / R-T1b): starting a phrase that ENTERS a phase also signs the unsigned phase
        // below it, so the sentence says so instead of promising a lock-free press.
        expect(narrativeOpenStatement(frame())).toBe(
            `${head}The plotlines are not signed off yet, so this press signs them off in its own act as well: its lock, its closed internal proposals and the end of the runs still working Plotlines come with it (T1 / R-T1b).${tail}`
        );
        // T10 RE-PINS THIS, AND THE PROPERTY MOVES AGAIN. The sentence still credits the SIGN-OFF as the composer of
        // THIS press's Seed — neither Phrase ① alone (the R12 class) nor a typed brief. What C5 changes is the
        // second half: the brief is an arm of the phrase, just not of this press, so the sentence names it instead
        // of telling the Author the route has none.
        expect(narrativeOpenStatement(readyFrame())).not.toContain('from the compiled Summary');
        expect(narrativeOpenStatement(readyFrame())).toContain('its Plotlines sign-off');
        expect(narrativeOpenStatement(readyFrame())).toContain('write a Seed of your own');
        expect(narrativeOpenStatement(readyFrame())).not.toContain('compiled arm only');
    });
});

describe('story-contract — a phrase-③ proof names ITS OWN leg (T6)', () => {
    it('guards the two legs apart, because `phrase_started` means "the phrase after the phase this receipt names"', () => {
        expect(isSummaryLockReceipt(undefined)).toBe(false);
        expect(isSummaryLockReceipt(null)).toBe(false);
        expect(isSummaryLockReceipt(plotlinesReceipt())).toBe(false);
        expect(isSummaryLockReceipt(summaryReceipt())).toBe(true);

        expect(isPlotlinesLockReceipt(undefined)).toBe(false);
        expect(isPlotlinesLockReceipt(null)).toBe(false);
        expect(isPlotlinesLockReceipt(summaryReceipt())).toBe(false);
        expect(isPlotlinesLockReceipt(plotlinesReceipt())).toBe(true);
        // Phase ③'s lock IS `status:'completed'` (L-25a): it belongs to neither leg, because it has no next phrase.
        expect(isPlotlinesLockReceipt(plotlinesReceipt({ phase: 'chapters', next_phase: null }))).toBe(false);
    });

    it('accepts EITHER proof that Narrative is open, and refuses a proof from the other leg', () => {
        // 1. the projection;
        expect(phraseThreeIsOpen(frame({ started: { narrative: true } }))).toBe(true);
        // 2. a landed prose read;
        expect(phraseThreeIsOpen(frame({ narrativeDetail: NARRATIVE }))).toBe(true);
        // 3. the plotlines accept's own receipt, saying it started the phrase;
        expect(phraseThreeIsOpen(frame(), plotlinesReceipt({ phrase_started: true, phrase_start_reason: '' }))).toBe(
            true
        );
        // 4. NEITHER: the summary accept's `phrase_started:true` is evidence about PHRASE ②, and treating it as
        //    evidence about Narrative is the two-proof rule going wrong in the direction that moves the desk onto a
        //    pane the server never opened.
        expect(phraseThreeIsOpen(frame(), summaryReceipt({ phrase_started: true, phrase_start_reason: '' }))).toBe(
            false
        );
        // 5. a plotlines receipt that says the start did NOT happen, with no other witness.
        expect(phraseThreeIsOpen(frame(), plotlinesReceipt())).toBe(false);
        // A started phrase is still open when a stale receipt says otherwise (the receipt predates the Author's verb).
        expect(phraseThreeIsOpen(frame({ started: { narrative: true } }), plotlinesReceipt())).toBe(true);
        // THE PHRASE-② QUESTION KEEPS ITS OWN LEG, and reads the summary receipt only.
        expect(phraseTwoIsOpen(frame(), summaryReceipt({ phrase_started: true, phrase_start_reason: '' }))).toBe(true);
        expect(phraseTwoIsOpen(frame(), plotlinesReceipt({ phrase_started: true, phrase_start_reason: '' }))).toBe(
            false
        );
    });

    it('answers WHICH phrase a lock opens, from the receipt first and the pre-click phase second', () => {
        // The two legs.
        expect(lockOpensPhrase(summaryReceipt())).toBe('plotlines');
        expect(lockOpensPhrase(plotlinesReceipt())).toBe('narrative');
        // THE RECEIPT OUTRANKS `phaseBefore`, and that is not decoration: `mutate`'s refetch lands after the lock
        // has moved `story.phase`, so a caller reading the phase afterwards would hand this function the phase the
        // Story is on NOW and get the next phrase wrong.
        expect(lockOpensPhrase(plotlinesReceipt(), 'summary')).toBe('narrative');
        expect(lockOpensPhrase(summaryReceipt(), 'plotlines')).toBe('plotlines');
        // A build whose body carries no receipt falls back to the phase read BEFORE the verb.
        expect(lockOpensPhrase(null, 'summary')).toBe('plotlines');
        expect(lockOpensPhrase(undefined, 'plotlines')).toBe('narrative');
        // PHASE ③ OWNS NO ENTRY (L-25a: no fourth phase), and an unknown phase is the honest `undefined` — the desk
        // moves nothing rather than inventing a destination.
        expect(lockOpensPhrase(plotlinesReceipt({ phase: 'chapters', next_phase: null }))).toBeUndefined();
        expect(lockOpensPhrase(plotlinesReceipt({ phase: 'chapters', next_phase: null }), 'plotlines')).toBeUndefined();
        expect(lockOpensPhrase(null)).toBeUndefined();
        expect(lockOpensPhrase(null, 'chapters')).toBeUndefined();
    });
});

describe("story-contract — the phase-② accept's receipt, and the phase that has nothing to report", () => {
    it("prints the phase-② leg in the accept's own words, with the route's reason verbatim and the verb that finishes it", () => {
        // THE CHAPTER-ENTRY LANE: the card is the verb that finishes the handoff, and the sentence names it.
        expect(phaseLockReceiptNotice(plotlinesReceipt(), readyFrame())).toBe(
            'The accept landed: the plotlines are signed off, and Narrative did not open — the Narrative phrase row already exists. ' +
                'It closed 2 internal proposals. “Open Narrative from the Summary and contracts” on the Narrative pane is the verb that finishes the handoff (L-25a / D-72).'
        );
        // THE CLASSIC LANE (T3's pin #4): this book gets no Narrative row, so the sentence names the lane and says no
        // start is owed, rather than promising a verb the route would refuse.
        expect(phaseLockReceiptNotice(plotlinesReceipt(), classicFrame())).toBe(
            'The accept landed: the plotlines are signed off, and Narrative did not open — the Narrative phrase row already exists. ' +
                'It closed 2 internal proposals. This Story signs its Plotlines on the classic lane, so phase 3 stays the classic chapters pipeline and no Narrative start is owed (L-25a).'
        );
        // D-78b: a plotlines lock OMITS the Summary leg's leftover keys rather than zeroing them, and the honest
        // middle clause says nothing was swept. The counts that ARE on the wire print verbatim.
        expect(phaseLockReceiptNotice(plotlinesReceipt({ deleted_ideas: 0 }), classicFrame())).toBe(
            'The accept landed: the plotlines are signed off, and Narrative did not open — the Narrative phrase row already exists. ' +
                'It voided no findings, closed no tasks and swept no internal proposals. This Story signs its Plotlines on the classic lane, so phase 3 stays the classic chapters pipeline and no Narrative start is owed (L-25a).'
        );
        // AN ABSENT REASON IS THE ROUTE'S SILENCE, not the desk's guess about it.
        expect(phaseLockReceiptNotice(plotlinesReceipt({ phrase_start_reason: '' }), readyFrame())).toContain(
            'Narrative did not open — the route gave no reason.'
        );
    });

    it('says NOTHING for the three frames that have nothing to say, and each is a different reason', () => {
        // 1. no receipt at all — the desk invents no account of a lock that never happened.
        expect(phaseLockReceiptNotice(undefined, readyFrame())).toBe('');
        expect(phaseLockReceiptNotice(null, readyFrame())).toBe('');
        // 2. PHASE ③'s lock, which IS `status:'completed'` (L-25a) — no fourth phrase, and the completion surfaces
        //    own that answer.
        expect(
            phaseLockReceiptNotice(
                {
                    phase: 'chapters',
                    deleted_ideas: 0,
                    next_phase: null,
                    phrase_started: false,
                    phrase_start_reason: ''
                },
                startedFrame()
            )
        ).toBe('');
        // 3. the phrase is OPEN now (by projection or by the read), so the surface under the Author's eyes is the
        //    report and a paragraph would be a second account of the same fact.
        expect(phaseLockReceiptNotice(plotlinesReceipt({ phrase_started: true }), startedFrame())).toBe('');
        expect(
            phaseLockReceiptNotice(plotlinesReceipt(), {
                ...readyFrame(),
                narrativeDetail: NARRATIVE
            })
        ).toBe('');
        // THE PHASE-① LEG IS UNTOUCHED by any of this: its sentence still names Phrase 2 and the handoff card.
        expect(phaseLockReceiptNotice(summaryReceipt(), frame())).toBe(
            'The accept landed: the Summary is signed off, and the Plotlines phrase did not open — this Story has no compiled Summary to start the plotlines Phrase from (R5, D-76). ' +
                'It voided 3 open findings, closed 1 open task as wontfix and closed 2 internal proposals. ' +
                '“Start Plotlines from the compiled Summary” on the handoff card is the verb that finishes the handoff (D-72).'
        );
    });
});

describe("story-contract — the phase-② accept's own line names Narrative, on the lane that has it (U-16)", () => {
    /** Phase ② with the Goal passing and the round settled, so `lockCheck`'s reasons are not what is under test. */
    function phaseTwo(overrides: Partial<Story> = {}): StoryViewData {
        const view = frame({ story: { phase: 'plotlines', plotlines_locked: false, ...overrides } });

        return { ...view, goal: { ...view.goal, failing: [], phase_progress: '4/4' }, ideas: [] };
    }

    it('promises the Narrative start on the chapter-entry lane, in the acts the verb really performs', () => {
        const gate = lockCheck(phaseTwo({ plotlines_mode: 'groups' }));

        expect(gate.phase).toBe('plotlines');
        expect(gate.canLock).toBe(true);
        expect(gate.reasons).toEqual([]);
        expect(gate.statement).toBe(
            'Accepting the final plotlines makes every chapter entry propose-only for agents (D-6, L-7), freezes the contract every chapter is measured against (P4), closes this phase’s internal proposals in the same commit (D-36), and signs off this phrase only — Narrative starts when you press its own Start, from the Seed this sign-off composes (the accepted Summary it froze plus every chapter contract: one prose chapter per contract, expanded beat for beat in order and held to its guardrails exactly, each verified by the Critic against that whole Seed) or from a Seed of your own (L-25a / D-72).'
        );
        // A landed Phrase ② read answers the lane question ahead of the Setting, and the line follows it.
        const readSaysGroups = { ...phaseTwo(), phraseDetail: phraseDetailView('s1') };

        expect(lockCheck(readSaysGroups).statement).toBe(gate.statement);
    });

    it("promises NO start on the classic lane, and says which surface owns phase 3 instead (T3's pin #4)", () => {
        const gate = lockCheck(phaseTwo());

        expect(gate.statement).toBe(
            'Accepting the final plotlines makes every plotline propose-only for agents (D-6, L-7), freezes the contract every chapter is measured against (P4), and closes this phase’s internal proposals (D-36). This Story signs its Plotlines on the classic lane, so phase 3 stays the classic chapters pipeline and there is no Narrative phrase for this sign-off to hand over (L-25a).'
        );
        // A `mode:'classic'` read says the same thing as an absent Setting — the two witnesses agree, and neither
        // one reads a row count.
        const readSaysClassic = {
            ...phaseTwo({ plotlines_mode: 'groups' }),
            phraseDetail: phraseDetailView('s1', { mode: 'classic' })
        };

        expect(lockCheck(readSaysClassic).statement).toBe(gate.statement);
    });

    it('falls back to the plain lock sentence once the plotlines are signed, because the click cannot be made twice', () => {
        const view = frame({ story: { phase: 'plotlines', plotlines_locked: true, plotlines_mode: 'groups' } });

        expect(lockCheck(view).statement).toBe(
            'Locking the plotlines makes every plotline propose-only for agents (D-6, L-7), freezes the contract every chapter is measured against (P4), and closes the phase’s internal proposals (D-36).'
        );
        // PHASE ③ KEEPS ITS OWN SENTENCE in every frame: its lock is completion, and the counts live in the
        // completion surfaces (L-25b). No Narrative wording appears on it, started phrase or not.
        expect(lockCheck(frame({ story: { phase: 'chapters', plotlines_locked: true } })).statement).toBe(
            'Accepting completion locks the chapters exactly as the Summary and plotlines were locked (L-25a), and everything still open is closed with a count on it (L-25b).'
        );
        expect(lockCheck(startedFrame()).statement).toBe(lockCheck(frame({ story: { phase: 'chapters' } })).statement);
    });
});

describe('story-contract — the prose rows keep the lock vocabulary of every other phrase', () => {
    it('carries a lock actor through the row the rail and the pane read (L-24)', () => {
        const locked = narrativeDetailView('s1', {
            groups: NARRATIVE.groups.map((entry) =>
                entry.id === 'entry-narrative_chapter_1'
                    ? {
                          ...entry,
                          locked: true,
                          locked_revision: entry.revision,
                          locked_by: 'author' as PhraseLockActor,
                          locked_at: '2026-11-11T09:00:00.000Z'
                      }
                    : entry
            )
        });
        const view = frame({ narrativeDetail: locked, started: { narrative: true } });

        expect(narrativeEntries(view).map((entry) => entry.locked === true)).toEqual([true, false, false]);
        expect(narrativeEntryById(view, 'entry-narrative_chapter_1')?.locked_by).toBe('author');
        // The lock does not remove the row from the surface: the Author still reads the settled chapter, they just
        // cannot revise it (the refusal lives with the revise verb, same as on a Summary section).
        expect(narrativeEntries(view)).toHaveLength(3);
    });
});
