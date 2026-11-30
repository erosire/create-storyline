// T6 (2026-11-28) — PHRASE ③'s rail vocabulary: the ref namespace, the landing rule, the row marks, the stale-ref
// guard, the title and the directive focus.
//
// WHY THE RAIL GETS ITS OWN SUITE: every name below is an ADDRESS the rail, the pane, the shell's selection and the
// directive bar all use, and none of them may be invented twice. The rail prints a ref, `StoryView` routes it,
// `selectionExists` decides whether it is stale, `selectionTitle` names it in the content column and
// `directiveFocus` puts it in the body the loop receives — five surfaces, one spelling each. Pinning the vocabulary
// here (rather than only through rendered DOM) is what makes a rename in one of the five a test failure instead of a
// silently dead rail row.
//
// THE PINS:
//   · `narrative-group:<uuid>` is a THIRD namespace, and it never resolves against Phrase ②'s contract rows;
//   · landing on Phrase ③ needs a proof of PHRASE ③ (the projection, the prose read, or a PLOTLINES receipt) — a
//     Summary receipt's `phrase_started:true` is evidence about Phrase ② and moves nothing here;
//   · the classic lane's ③ rows are §4.6 chapters addressed by BARE id, and the rail row, the pane and the stale-ref
//     guard all resolve the same chapter (T3's pin #4);
//   · `chapters` remains the phase word and the classic panel: the ③ rail row is `narrative`, and the two keys never
//     substitute for each other.
//   · T9 (2026-11-28) — PHASE ③'S ATTENTION rides the `narrative` rail row on BOTH lanes, addressed to the lane that
//     owns the ③ children: a §4.6 chapter ref on the classic lane (the row exists there), header-only on the prose
//     and not-yet-handed-over lanes (a chapter id is not a prose row's address).
import { describe, expect, it } from 'vitest';

import {
    DEFAULT_STORY_SELECTION,
    attentionFor,
    directiveFocus,
    narrativeGroupFocus,
    narrativeGroupRef,
    narrativeRailEntries,
    narrativeRailSurfaceOpen,
    narrativeReadyToStart,
    parseNarrativeGroupRef,
    phraseLandingSelection,
    phraseSeedRef,
    plotlineGroupRef,
    selectionExists,
    selectionTitle,
    storyAttention,
    summaryGroupRef
} from './story-nav';
import type { StorySelection } from './story-nav';
import {
    fixtureChapters,
    fixtureCompletion,
    fixtureFindings,
    fixtureIdeas,
    fixtureView
} from '../testing/story-fixtures';
import { narrativeDetailView, phraseDetailView } from '../testing/shell-fakes';
import type { StoryViewData } from './story-contract';
import type { PhraseDetailView, PhraseFindingRow, PhaseLockReceipt } from '../api';
// The two record types a phase-③ attention mark can be about (§4.x rows the rail addresses by id).
import type { Finding, Idea } from '../../types';

/** The prose read, three written chapters with `entry-narrative_` ids. */
const NARRATIVE = narrativeDetailView('s1');

/** A frame: the base Story view with the Story row, the phrase-③ read and the projection set per case. */
function frame(
    overrides: {
        story?: Partial<StoryViewData['story']>;
        narrativeDetail?: PhraseDetailView;
        started?: Record<string, boolean>;
    } = {}
): StoryViewData {
    const base = fixtureView();

    return {
        ...base,
        story: { ...base.story, plotlines_locked: false, ...(overrides.story ?? {}) },
        ...(overrides.narrativeDetail === undefined ? {} : { narrativeDetail: overrides.narrativeDetail }),
        ...(overrides.started === undefined ? {} : { phrase_started: overrides.started })
    };
}

/** Narrative started, its read landed: the frame the rail lists prose rows on. */
function startedFrame() {
    return frame({
        story: { plotlines_locked: true, phase: 'chapters' },
        narrativeDetail: NARRATIVE,
        started: { plotlines: true, narrative: true }
    });
}

/** Signed off on the CHAPTER-ENTRY lane, Narrative not open — the frame the rail's `open` mark appears on. */
function readyFrame() {
    return frame({ story: { plotlines_locked: true, plotlines_mode: 'groups' } });
}

/** Signed off on the CLASSIC lane: the ③ row's children are the §4.6 chapter records (T3's pin #4). */
function classicFrame() {
    return frame({ story: { plotlines_locked: true } });
}

function plotlinesReceipt(overrides: Partial<PhaseLockReceipt> = {}): PhaseLockReceipt {
    return {
        phase: 'plotlines',
        deleted_ideas: 0,
        next_phase: 'chapters',
        phrase_started: true,
        phrase_start_reason: '',
        ...overrides
    };
}

/** One finding aimed at a chapter row, scoped the way `projections.ts` scopes it. */
function finding(overrides: Partial<PhraseFindingRow> & { id: string }): PhraseFindingRow {
    const targeted = overrides.targeted ?? ['entry-narrative_chapter_2'];

    return {
        title: 'the chapter loses the guardrail in its middle',
        cost: 'critical',
        state: 'confirmed',
        seen_count: 1,
        group_refs: targeted,
        unscoped: false,
        targeted,
        resolved: [],
        missing: targeted,
        resolved_all: false,
        ...overrides
    };
}

describe('story-nav — Phrase ③ has its own ref namespace (U2, U6)', () => {
    it('writes and reads `narrative-group:<uuid>`, and reads nothing else as one', () => {
        expect(narrativeGroupRef('entry-narrative_chapter_2')).toBe('narrative-group:entry-narrative_chapter_2');
        expect(parseNarrativeGroupRef('narrative-group:entry-narrative_chapter_2')).toBe('entry-narrative_chapter_2');
        // THE NEIGHBOURING NAMESPACES ARE NOT THIS ONE. A prose entry and the contract row it was expanded from share
        // a chapter number and often a `key`; the prefix is the only thing that keeps a click on ③ from resolving
        // against ②'s contracts.
        expect(parseNarrativeGroupRef(plotlineGroupRef('entry-chapter_2'))).toBeUndefined();
        expect(parseNarrativeGroupRef(summaryGroupRef('grp-theme'))).toBeUndefined();
        expect(parseNarrativeGroupRef('entry-narrative_chapter_2')).toBeUndefined();
        expect(parseNarrativeGroupRef('narrative-group:')).toBeUndefined();
        expect(parseNarrativeGroupRef(undefined)).toBeUndefined();
        // The ref survives a round trip through the selection unchanged — the rail stores exactly what it prints.
        expect(narrativeGroupRef(parseNarrativeGroupRef('narrative-group:c-9') as string)).toBe('narrative-group:c-9');
    });

    it("resolves the ref against THIS phrase's live rows, and answers for no other panel", () => {
        const view = startedFrame();

        expect(
            narrativeGroupFocus(view, { panel: 'narrative', ref: narrativeGroupRef('entry-narrative_chapter_3') })
        ).toEqual(NARRATIVE.groups[2]);
        // A ref that names no live row (deleted, or from another Story) resolves to nothing, which is what lands the
        // Author on the phrase's overview instead of an empty pane.
        expect(narrativeGroupFocus(view, { panel: 'narrative', ref: narrativeGroupRef('entry-gone') })).toBeUndefined();
        expect(narrativeGroupFocus(view, { panel: 'narrative', ref: 'entry-narrative_chapter_3' })).toBeUndefined();
        expect(narrativeGroupFocus(view, { panel: 'narrative' })).toBeUndefined();
        // THE PANEL DECIDES FIRST: the same ref on Phrase ②'s panel resolves against ②'s rows, not ③'s.
        expect(
            narrativeGroupFocus(view, { panel: 'plotlines', ref: narrativeGroupRef('entry-narrative_chapter_3') })
        ).toBeUndefined();
        // A classic-lane view has no prose rows to resolve, so the ref is meaningless there.
        expect(
            narrativeGroupFocus(classicFrame(), {
                panel: 'narrative',
                ref: narrativeGroupRef('entry-narrative_chapter_1')
            })
        ).toBeUndefined();
    });
});

describe('story-nav — the rail asks the wire whether Phrase ③ has a surface, and when to offer the verb', () => {
    it('opens the surface on either proof, and offers `open` on exactly one frame', () => {
        // no surface: not started, no read (the ③ row lists the classic records, or nothing, per lane).
        expect(narrativeRailSurfaceOpen(frame())).toBe(false);
        expect(narrativeRailSurfaceOpen(classicFrame())).toBe(false);
        expect(narrativeRailSurfaceOpen(readyFrame())).toBe(false);
        // the projection, or the landed read: either one means the prose rows ARE the surface.
        expect(narrativeRailSurfaceOpen(frame({ started: { narrative: true } }))).toBe(true);
        expect(narrativeRailSurfaceOpen(frame({ narrativeDetail: NARRATIVE }))).toBe(true);
        expect(narrativeRailSurfaceOpen(startedFrame())).toBe(true);

        // The prompt is the pane's control (`narrativeOpenState === 'ready'`), one predicate for both surfaces.
        expect(narrativeReadyToStart(readyFrame())).toBe(true);
        expect(narrativeReadyToStart(frame())).toBe(false);
        expect(narrativeReadyToStart(classicFrame())).toBe(false);
        expect(narrativeReadyToStart(startedFrame())).toBe(false);
    });
});

describe("story-nav — the ③ row's children are the prose entries, addressed and marked off the wire", () => {
    it('lists one row per chapter, in seed order, with the ref that opens it', () => {
        expect(narrativeRailEntries(startedFrame()).map((row) => [row.ref, row.entry.title, row.written])).toEqual([
            ['narrative-group:entry-narrative_chapter_1', 'Chapter 1 — The Salt Road', true],
            ['narrative-group:entry-narrative_chapter_2', 'Chapter 2 — The Salt Road', true],
            ['narrative-group:entry-narrative_chapter_3', 'Chapter 3 — The Salt Road', true]
        ]);
    });

    it('carries the Reader mark as a number or as nothing — never as a zero (T5)', () => {
        expect(narrativeRailEntries(startedFrame()).map((row) => row.score)).toEqual([84, 71, undefined]);
        // The keys are added only when the pass ran, so a rail cannot print `undefined%` for a chapter nobody scored.
        const [first, , third] = narrativeRailEntries(startedFrame());

        expect(Object.prototype.hasOwnProperty.call(first, 'score')).toBe(true);
        expect(Object.prototype.hasOwnProperty.call(third, 'score')).toBe(false);
    });

    it("counts the findings the row owes, at the Story's blocking cost and in total", () => {
        const read = narrativeDetailView('s1', {
            findings: [
                finding({ id: 'fnd-critical' }),
                finding({ id: 'fnd-minor', cost: 'minor' }),
                // `unscoped:true` is how the projection marks "no groups named" (R3/U5); with the row scoped to
                // nothing it aims at the WHOLE phrase, so it answers to every chapter.
                finding({
                    id: 'fnd-unscoped',
                    unscoped: true,
                    targeted: [],
                    group_refs: [],
                    missing: [],
                    title: 'the chain loses the ledger'
                })
            ]
        });
        const rows = narrativeRailEntries(frame({ narrativeDetail: read, started: { narrative: true } }));

        // Chapter 2 carries the critical and the minor; the unscoped row answers to EVERY chapter (R3/U5), and the
        // blocking count is the dial-aware set only.
        expect(rows.map((row) => [row.openFindings, row.blockingFindings])).toEqual([
            [1, 1],
            [3, 2],
            [1, 1]
        ]);
    });

    it('marks a locked chapter, and only a locked one, through the shared lock read', () => {
        const read = narrativeDetailView('s1', {
            groups: NARRATIVE.groups.map((entry) =>
                entry.id === 'entry-narrative_chapter_1'
                    ? {
                          ...entry,
                          locked: true,
                          locked_revision: 2,
                          locked_by: 'author' as const,
                          locked_at: '2026-11-11T09:00:00.000Z'
                      }
                    : entry
            )
        });
        const rows = narrativeRailEntries(frame({ narrativeDetail: read, started: { narrative: true } }));

        expect(rows[0]).toMatchObject({ locked: true, lockedBy: 'author', lockedRevision: 2 });
        expect(rows[1].locked).toBeUndefined();
        expect(rows[1].lockedBy).toBeUndefined();
        expect(rows[1].lockedRevision).toBeUndefined();
    });

    it('marks the chapter the Writer is holding, and one never written, as separate states (R1, R4)', () => {
        const read = narrativeDetailView('s1', {
            groups: NARRATIVE.groups.map((entry) =>
                entry.id === 'entry-narrative_chapter_1'
                    ? { ...entry, writer_busy: true }
                    : entry.id === 'entry-narrative_chapter_3'
                      ? { ...entry, revision: 0 }
                      : entry
            )
        });
        const rows = narrativeRailEntries(frame({ narrativeDetail: read, started: { narrative: true } }));

        expect(rows.map((row) => [row.writerBusy, row.written])).toEqual([
            [true, true],
            [false, true],
            [false, false]
        ]);
    });

    it('lists NOTHING for a lane that has no prose phrase, or a read that has not landed', () => {
        expect(narrativeRailEntries(classicFrame())).toEqual([]);
        expect(narrativeRailEntries(frame())).toEqual([]);
        // The read said `classic` — the defensive frame: rows on the wire, no surface to show them on.
        expect(
            narrativeRailEntries(frame({ narrativeDetail: narrativeDetailView('s1', { mode: 'classic' }) }))
        ).toEqual([]);
    });
});

describe('story-nav — landing on Phrase ③ needs a Phrase-③ proof (T6)', () => {
    it('lands on the narrative panel from the projection, the read, or the PLOTLINES receipt', () => {
        expect(phraseLandingSelection(startedFrame(), 'narrative')).toEqual({ panel: 'narrative' });
        expect(phraseLandingSelection(frame({ narrativeDetail: NARRATIVE }), 'narrative')).toEqual({
            panel: 'narrative'
        });
        expect(phraseLandingSelection(frame(), 'narrative', plotlinesReceipt())).toEqual({ panel: 'narrative' });
        // THE LEG DISCRIMINATOR. A Summary accept's `phrase_started:true` is the act of opening PHRASE ②; reading it
        // as evidence about Narrative would land the desk on a pane the server never opened.
        expect(
            phraseLandingSelection(frame(), 'narrative', {
                ...plotlinesReceipt(),
                phase: 'summary' as const,
                next_phase: 'plotlines' as const
            })
        ).toBeUndefined();
        // And Phrase ② keeps its own leg: the plotlines receipt proves Narrative, not Phrase ②.
        expect(phraseLandingSelection(frame(), 'plotlines', plotlinesReceipt())).toBeUndefined();
        expect(phraseLandingSelection(frame({ started: { plotlines: true } }), 'plotlines')).toEqual({
            panel: 'plotlines'
        });
        // NOTHING PROVES IT: the accept landed and its start leg refused. The desk stays where the Author was.
        expect(
            phraseLandingSelection(frame(), 'narrative', plotlinesReceipt({ phrase_started: false }))
        ).toBeUndefined();
        expect(phraseLandingSelection(classicFrame(), 'narrative')).toBeUndefined();
        expect(phraseLandingSelection(undefined, 'narrative', plotlinesReceipt())).toBeUndefined();
        // A kind the desk has no panel for lands nowhere, whatever the proof says.
        expect(phraseLandingSelection(startedFrame(), 'chapters')).toBeUndefined();
    });
});

describe('story-nav — the ③ selection resolves the chapter the rail row named, on either lane', () => {
    it('keeps a prose-entry ref alive while the read is in flight and drops it once the read says the row is gone (U6)', () => {
        const ref = narrativeGroupRef('entry-narrative_chapter_2');

        // Read landed, row present.
        expect(selectionExists(startedFrame(), { panel: 'narrative', ref })).toBe(true);
        // Read NOT landed: an unread chapter is not a deleted one, so the selection survives and the pane shows its
        // pending line rather than falling back to the overview.
        expect(selectionExists(frame({ started: { narrative: true } }), { panel: 'narrative', ref })).toBe(true);
        // Landed, and the UUID is not among the rows: gone (a backtrack, a re-import), and the guard replaces it.
        const withoutChapter2 = frame({
            narrativeDetail: narrativeDetailView('s1', { groups: NARRATIVE.groups.slice(0, 1) }),
            started: { narrative: true }
        });

        expect(selectionExists(withoutChapter2, { panel: 'narrative', ref })).toBe(false);
        // A ref from another phrase\'s namespace is not this panel\'s row, even when the uuid is live over there.
        expect(
            selectionExists(startedFrame(), { panel: 'narrative', ref: plotlineGroupRef('entry-narrative_chapter_2') })
        ).toBe(false);
    });

    it("accepts a BARE §4.6 chapter id on the ③ panel, because that is what the classic lane's rows carry", () => {
        const chapters = fixtureChapters();
        const selection: StorySelection = { panel: 'narrative', ref: chapters[0].id };

        // The rail puts these refs there (`StoryOutline`'s classic branch), `StoryView` routes them to the chapter
        // records, and the guard has to agree — otherwise every classic-lane ③ click would fall back to an overview
        // the pane never renders.
        expect(selectionExists(classicFrame(), selection)).toBe(true);
        expect(selectionExists(startedFrame(), selection)).toBe(true);
        expect(selectionExists(classicFrame(), { panel: 'narrative', ref: 'c-gone' })).toBe(false);
        // The synthetic Seed row is accepted on every phrase, Phrase ③ included (U-25).
        expect(selectionExists(classicFrame(), { panel: 'narrative', ref: phraseSeedRef() })).toBe(true);
        expect(selectionExists(startedFrame(), { panel: 'narrative', ref: phraseSeedRef() })).toBe(true);
    });
});

describe('story-nav — one name per chapter, across the rail, the title and the directive bar', () => {
    it('titles a prose entry by its own title, and a classic-lane row by the §4.6 composition', () => {
        expect(selectionTitle(startedFrame(), { panel: 'narrative' })).toBe('narrative');
        expect(
            selectionTitle(startedFrame(), { panel: 'narrative', ref: narrativeGroupRef('entry-narrative_chapter_2') })
        ).toBe('narrative · Chapter 2 — The Salt Road');
        // The Seed leaf titles through the one helper every surface uses (U-25).
        expect(selectionTitle(startedFrame(), { panel: 'narrative', ref: phraseSeedRef() })).toBe('narrative · Seed');
        // THE CLASSIC LANE: the ③ row's child is a §4.6 chapter, and it takes the composition the `chapters` panel
        // gives the same record — one record, one name, two routes.
        const chapters = fixtureChapters();
        const classicTitle = selectionTitle(classicFrame(), { panel: 'narrative', ref: chapters[0].id });

        expect(classicTitle).toBe(`narrative · Chapter ${chapters[0].order} — ${chapters[0].title}`);
        expect(classicTitle).toBe(
            selectionTitle(classicFrame(), { panel: 'chapters', ref: chapters[0].id }).replace('chapters', 'narrative')
        );
        // A prefixed ref that names no prose row titles nothing extra — the stale state the guard already routes away.
        expect(selectionTitle(startedFrame(), { panel: 'narrative', ref: narrativeGroupRef('entry-gone') })).toBe(
            'narrative'
        );
    });

    it('aims the directive at the chapter the Author is standing on, and at the prose set from the overview', () => {
        const view = startedFrame();

        expect(
            directiveFocus(view, { panel: 'narrative', ref: narrativeGroupRef('entry-narrative_chapter_2') })
        ).toEqual({
            label: 'Narrative → Chapter 2 — The Salt Road → Editor',
            target: 'the Chapter 2 — The Salt Road chapter of the Narrative phrase',
            placeholder:
                'e.g. rewrite chapter 2 — the salt road to land its beats in order · keep the chapters around it',
            refs: ['entry-narrative_chapter_2']
        });
        // THE OVERVIEW addresses the whole prose set, in the order the seed declares it — the ids are the addresses
        // the revise route takes, never an index.
        expect(directiveFocus(view, { panel: 'narrative' })).toEqual({
            label: 'Narrative → Editor',
            target: 'the chapter prose',
            placeholder: 'e.g. put this chapter back in active voice · keep the beat order',
            refs: ['entry-narrative_chapter_1', 'entry-narrative_chapter_2', 'entry-narrative_chapter_3']
        });
        // A classic-lane click on a §4.6 chapter row aims at THAT chapter, not at an empty prose set.
        const chapters = fixtureChapters();

        expect(directiveFocus(classicFrame(), { panel: 'narrative', ref: chapters[0].id })).toEqual({
            label: `Narrative → Chapter ${chapters[0].order} — ${chapters[0].title} → Editor`,
            target: 'this chapter',
            placeholder: 'e.g. kill the mentor here · make it colder',
            refs: [chapters[0].id]
        });
        // A classic-lane overview has no prose rows to name, and says so in its own target.
        expect(directiveFocus(classicFrame(), { panel: 'narrative' })).toEqual({
            label: 'Narrative → Editor',
            target: 'the Narrative phrase',
            placeholder: 'e.g. put this chapter back in active voice · keep the beat order',
            refs: []
        });
        // The `chapters` panel keeps its own sentences — the two phase-③ surfaces are different lists, and the
        // narrative branch sitting first in the routing may not swallow them.
        expect(directiveFocus(classicFrame(), { panel: 'chapters' }).label).toBe('Chapters → Editor');
    });

    it('leaves the phrase default selection on the Summary, and never invents a ③ selection', () => {
        expect(DEFAULT_STORY_SELECTION).toEqual({ panel: 'summary' });
        expect(selectionTitle(startedFrame(), DEFAULT_STORY_SELECTION)).toBe('summary');
        // A Phrase ② read is not a Phrase ③ read: the two details are separate slots, and the rail for ③ has no rows
        // to show when only ② has landed.
        const onlyPhraseTwo = {
            ...frame({ story: { plotlines_locked: true, plotlines_mode: 'groups' } }),
            phraseDetail: phraseDetailView('s1')
        };

        expect(narrativeRailEntries(onlyPhraseTwo)).toEqual([]);
        expect(selectionExists(onlyPhraseTwo, { panel: 'narrative', ref: narrativeGroupRef('entry-chapter_1') })).toBe(
            true
        );
    });
});

// ---------------------------------------------------------------------------
// T9 (2026-11-28) — PHASE ③'S ATTENTION RIDES THE `narrative` RAIL ROW, ON BOTH LANES
//
// THE DEFECT THIS CLOSES. `storyAttention` filed every phase-③ mark under `{panel:'chapters'}`, a panel the rail has
// stopped printing a row for: T6's rail lists Summary ① / Plotlines ② / Narrative ③, so a "the prose needs you"
// mark lit NOTHING while Summary and Plotlines lit normally. The Author watched a rail with no dot on the one phrase
// they were being asked about.
//
// WHY THE REF CANNOT SIMPLY BE KEPT. `attentionFor` matches panel AND ref, and a child row is only ever marked by
// the ref the rail itself printed (`StoryOutline:750`). The ③ row's children are §4.6 chapter ids on the CLASSIC
// lane and `narrative-group:<uuid>` prose rows on the chapter-entry lane, and on a grouped book that has not been
// handed over there are no record rows at all. A finding's or Idea's `target_ref` is a chapter row id on every lane,
// so keeping it verbatim off the classic lane would produce a mark no rail row carries — invisible, which is the
// failure mode a routing "fix" would have shipped. The rule below is `StoryOutline`'s own ③-children ternary, in
// the same order and off the same two predicates: ref on the classic lane, header-only everywhere else.
// ---------------------------------------------------------------------------

describe('storyAttention — phase ③ needs you on the row that exists (T9)', () => {
    /** The phase-③ marks only: this suite is about WHERE ③'s attention lands, not about the other panels' marks. */
    const narrativeMarks = (view: StoryViewData) => storyAttention(view).filter((item) => item.panel === 'narrative');

    /** A §4.x finding aimed at chapter `c1`, confirmed, and outside the Story's `auto_approve` dial (`['critical','major']`). */
    function findingOn(over: Partial<Finding> & { target_ref: string }): Finding {
        return {
            ...fixtureFindings()[1],
            state: 'confirmed',
            cost: 'minor',
            related_refs: [],
            ...over
        };
    }

    /** An open Idea pinned to one artifact (`unit_ref`), in the Story's own phase. */
    function ideaOn(over: Partial<Idea> & { unit_ref: string }): Idea {
        // `proposed` is the open end of §4.17's lifecycle: `isDecidedIdea` answers false for it, which is the
        // gate `storyAttention` uses before it marks an Idea at all.
        return { ...fixtureIdeas()[0], state: 'proposed', phase: 'chapters', ...over };
    }

    /** One lane, spelled by name, so every case below reads the same way and the lane question cannot drift. */
    function lane(name: 'classic' | 'ready' | 'prose', over: Partial<StoryViewData> = {}): StoryViewData {
        const base = name === 'classic' ? classicFrame() : name === 'ready' ? readyFrame() : startedFrame();

        // THE STORY IS NOT WAITING ON ANYTHING in these frames unless the case says so. The fixture Story is held
        // on `idea_selection`, and C6 (2026-11-29) draws NO rail mark for that hold — it used to light the CURRENT
        // PHRASE's row (and before the upgrade, the `ideas` folder), which on a phase-③ frame is the very row every
        // assertion below reads. The field is still cleared so a frame is silent by construction whatever the rail's
        // Idea rule becomes. A case that wants a hold sets `pending_kind` itself (the stalled/sign-off pins do).
        return {
            ...base,
            story: { ...base.story, pending_kind: 'none' },
            ideas: [],
            findings: [],
            completion_preview: null,
            ...over
        };
    }

    // T4 (AC1) — WHAT THESE CASES GREW. A finding now carries a `phrase_key` (`fixtureFindings()[1]` says
    // `chapters`, and `findingPanel` folds that onto the rail's ③ row), and `storyAttention`'s approval-work
    // mark moved OFF the retired story-level Findings panel and ONTO the owning phrase. So every frame here
    // that carries approval work now leads with one header mark naming the count — and on the lanes whose
    // ref would be dropped, the dedupe (panel + ref) folds the ref-less `open finding` mark INTO that
    // header mark, which is the honest outcome: one dot, one sentence, on the row that exists.
    it('marks the §4.6 chapter on the CLASSIC lane, where the rail’s ③ children really are those records', () => {
        const view = lane('classic', { findings: [findingOn({ id: 'f-c1', target_ref: 'c1' })] });

        expect(narrativeMarks(view)).toEqual([
            { panel: 'narrative', label: '1 finding to approve', tone: 'awaiting' },
            { panel: 'narrative', ref: 'c1', label: 'open finding', tone: 'awaiting' }
        ]);
        // THE BADGE HALF: `StoryOutline` asks `attentionFor(view,'narrative',<child ref>)` per row, so the ref this
        // emits is exactly what lights the chapter's own rail row, and nothing else.
        expect(attentionFor(view, 'narrative', 'c1')?.label).toBe('open finding');
    });

    it("drops the ref on the PROSE lane, because a chapter id is not a prose row's address", () => {
        // The same finding, the same chapter, one lane over. `attentionFor` would never match `c1` to a rail row here
        // (the ③ children are `narrative-group:entry-narrative_chapter_*`), so a kept ref would be a dot nobody sees.
        const view = lane('prose', { findings: [findingOn({ id: 'f-c1', target_ref: 'c1' })] });
        const [mark] = narrativeMarks(view);

        // T4 — the ref-less halves collapse to the ONE header mark the phrase carries: the approval count.
        expect(narrativeMarks(view)).toEqual([{ panel: 'narrative', label: '1 finding to approve', tone: 'awaiting' }]);
        // ABSENT, NOT `undefined`: the rail's header lookup is `attentionFor(view,'narrative')` with NO ref, and an
        // own-property `ref` is what would stop this mark reaching it.
        expect('ref' in mark).toBe(false);
        expect(attentionFor(view, 'narrative')?.label).toBe('1 finding to approve');
        // And a prose row's own ref carries no mark, which is the pane's badge row, not an invisible attention dot.
        expect(attentionFor(view, 'narrative', narrativeGroupRef('entry-narrative_chapter_1'))).toBeUndefined();
    });

    it('drops the ref on a grouped book that has not been handed over either — its ③ row has no record children', () => {
        // `readyFrame` is the frame the pane's `Open Narrative` control is live on: Phrase ② signed off on the
        // chapter-entry lane, Narrative not started. The rail's ③ row lists only its Seed, so a chapter ref would
        // strand the mark exactly as it does on the prose lane.
        const view = lane('ready', { findings: [findingOn({ id: 'f-c1', target_ref: 'c1' })] });

        expect(narrativeMarks(view)).toEqual([{ panel: 'narrative', label: '1 finding to approve', tone: 'awaiting' }]);
        expect(attentionFor(view, 'narrative')?.label).toBe('1 finding to approve');
    });

    it('collapses several chapters into ONE header mark off the classic lane, and keeps them separate on it', () => {
        const findings = [
            findingOn({ id: 'f-c1', target_ref: 'c1' }),
            findingOn({ id: 'f-c2', target_ref: 'c2', fingerprint: 'fp-c2-voice' })
        ];

        // Classic lane: two rows, two dots — one per chapter the Author will have to reopen — under the ONE
        // approval mark the phrase carries (T4: two findings, both `chapters`-keyed, so the count is TWO).
        expect(narrativeMarks(lane('classic', { findings }))).toEqual([
            { panel: 'narrative', label: '2 findings to approve', tone: 'awaiting' },
            { panel: 'narrative', ref: 'c1', label: 'open finding', tone: 'awaiting' },
            { panel: 'narrative', ref: 'c2', label: 'open finding', tone: 'awaiting' }
        ]);
        // Prose lane: the ref is dropped, and `storyAttention`'s dedupe (panel + ref) folds the pair — and the
        // ref-less header halves — into the one mark the header can carry. The per-chapter detail stays where it
        // is true: the entries' own finding counts.
        expect(narrativeMarks(lane('prose', { findings }))).toEqual([
            { panel: 'narrative', label: '2 findings to approve', tone: 'awaiting' }
        ]);
    });

    it('leaves an Idea pinned to a chapter OFF the rail — nothing on the desk decides it (W-DESK)', () => {
        const ideas = [ideaOn({ id: 'i-c1', unit_ref: 'c1' })];

        // The `ideas` folder and `IdeasTray` were the surfaces these marks pointed at, and the upgrade removed
        // both; and since the IDEAS correction (2026-11-29) the queue publishes no idea row either
        // (`server/api/projections.ts:queueItems`), so NO surface on the desk asks anybody to decide one. A chapter
        // row marked "Idea for this chapter" promised a list the pane under it does not
        // print, so the marks are gone rather than retargeted.
        expect(narrativeMarks(lane('classic', { ideas }))).toEqual([]);
        expect(narrativeMarks(lane('prose', { ideas }))).toEqual([]);
        // Nothing anywhere else on the rail either — C6 (2026-11-29) took the last Idea mark with it, so neither a
        // backlog nor the `pending_kind:'idea_selection'` hold lights a row (the next test pins the hold).
        expect(storyAttention(lane('classic', { ideas })).filter((item) => item.label.includes('Idea'))).toEqual([]);
    });

    // C6 (2026-11-29) — AND THE HOLD DRAWS NOTHING EITHER. The upgrade kept one Idea mark for
    // `pending_kind:'idea_selection'`, on the phrase the crew is standing in; its press opened a pane with no Ideas
    // in it, and the loop makes this selection without the Author now, so the rail's honest answer is no mark. The
    // approval frame is pinned alongside it because the marks that STAY are the ones with a button under them, and
    // that rule is untouched.
    it('draws no mark for an Idea hold, and keeps the marks the Author can act on', () => {
        const held = { story: { ...lane('classic').story, pending_kind: 'idea_selection' as const } };

        // Nothing else on the row: the hold used to be the row's whole sentence, and now the row says nothing.
        expect(narrativeMarks(lane('classic', held))).toEqual([]);
        expect(storyAttention(lane('classic', held)).filter((item) => item.label.includes('Idea'))).toEqual([]);

        // Approval work on the same row: the work is the sentence with a button under it, Idea hold or not.
        const busy = lane('classic', { ...held, findings: [findingOn({ id: 'f-c1', target_ref: 'c1' })] });

        expect(narrativeMarks(busy)).toEqual([
            { panel: 'narrative', label: '1 finding to approve', tone: 'awaiting' },
            { panel: 'narrative', ref: 'c1', label: 'open finding', tone: 'awaiting' }
        ]);
    });

    it('puts the completion proposal on the ③ header, on both lanes, and never on `chapters`', () => {
        const withPreview = { completion_preview: fixtureCompletion() };

        expect(narrativeMarks(lane('classic', withPreview))).toEqual([
            { panel: 'narrative', label: 'completion proposed', tone: 'finished' }
        ]);
        expect(narrativeMarks(lane('prose', withPreview))).toEqual([
            { panel: 'narrative', label: 'completion proposed', tone: 'finished' }
        ]);
        // A chapter-level mark and the book-level proposal still coexist WHEN NOTHING ELSE OWNS THE HEADER: the
        // first two assertions show the proposal on the ③ header on both lanes. Add approval work to the same
        // phrase and it becomes the header's mark — `storyAttention` keeps ONE item per (panel, ref), and T4's
        // approve mark is ref-less exactly like the proposal is, so the approve count is what the row prints.
        // The proposal is not lost: the pane prints it above its own list, and it keeps the rail whenever the
        // phrase has no approval work of its own (the two lanes above, and the `findings: []` case below).
        expect(
            narrativeMarks(lane('classic', { ...withPreview, findings: [findingOn({ id: 'f-c1', target_ref: 'c1' })] }))
        ).toEqual([
            { panel: 'narrative', label: '1 finding to approve', tone: 'awaiting' },
            { panel: 'narrative', ref: 'c1', label: 'open finding', tone: 'awaiting' }
        ]);
    });

    it('moves the stall and the sign-off to the ③ row when the loop is IN phase ③, and leaves phase ① and ② alone', () => {
        // `currentPhrase` is the loop's phase translated into the RAIL's key: the two systems name the same three
        // stages, and `'chapters'` is the loop's word for the stage the rail calls Narrative.
        expect(
            narrativeMarks(lane('classic', { story: { ...classicFrame().story, pending_kind: 'stalled' } }))
        ).toEqual([{ panel: 'narrative', label: 'stuck', tone: 'stalled' }]);
        expect(
            narrativeMarks(lane('classic', { story: { ...classicFrame().story, pending_kind: 'phase_signoff' } }))
        ).toEqual([{ panel: 'narrative', label: 'sign off', tone: 'awaiting' }]);
        // The neighbouring phases keep their own rows — this is a translation, not a move of everything to ③.
        // (`revisions: []` so no Summary-draft chip joins the filtered set: this case is about which PANEL the
        // stall/sign-off mark addresses, and the filter has to answer for exactly that one mark.)
        expect(
            storyAttention({
                ...lane('classic'),
                revisions: [],
                story: { ...lane('classic').story, phase: 'summary', pending_kind: 'stalled' }
            }).filter((item) => item.panel === 'summary' || item.panel === 'narrative')
        ).toEqual([{ panel: 'summary', label: 'stuck', tone: 'stalled' }]);
        expect(
            storyAttention({
                ...lane('classic'),
                revisions: [],
                story: { ...lane('classic').story, phase: 'plotlines', pending_kind: 'phase_signoff' }
            }).filter((item) => item.panel === 'plotlines' || item.panel === 'narrative')
        ).toEqual([{ panel: 'plotlines', label: 'sign off', tone: 'awaiting' }]);
    });

    it('emits NO `chapters` mark at all, whatever phase-③ work a frame carries', () => {
        // THE OLD PANEL IS DEAD AS AN ATTENTION TARGET. `chapters` survives as the PHASE word, as a pane, and as a
        // selection the classic lane still routes (`selectionExists` above); what it can no longer be is the panel
        // name on a mark, because the rail prints no row with that key to light.
        const busy = lane('classic', {
            completion_preview: fixtureCompletion(),
            findings: [findingOn({ id: 'f-c1', target_ref: 'c1' })],
            ideas: [ideaOn({ id: 'i-c1', unit_ref: 'c1' })]
        });

        expect(storyAttention(busy).filter((item) => item.panel === 'chapters')).toEqual([]);
        // ONE mark per chapter row: `storyAttention`'s dedupe keys on panel + ref, so two claims naming the same
        // chapter share one mark — the first one built wins, and findings come first because they are approval
        // work. This is the rule the mark had under `chapters` too; T9 moved the panel, not the dedupe.
        // T4 adds the phrase's own approval mark on the SAME row and with the SAME (absent) ref as the completion
        // proposal, so the proposal folds into it rather than doubling the row's dot — and the `findings: []`
        // assertion below is the pin that the proposal still rides the rail the moment the phrase owes nothing.
        expect(storyAttention(busy).filter((item) => item.panel === 'narrative')).toEqual([
            { panel: 'narrative', label: '1 finding to approve', tone: 'awaiting' },
            { panel: 'narrative', ref: 'c1', label: 'open finding', tone: 'awaiting' }
        ]);
        // The Idea is off the rail now (W-DESK): with the Ideas folder and the tray gone, the queue is where an
        // undecided Idea gets decided, so the only mark left on this row is the proposal the pane prints above it.
        expect(
            storyAttention({ ...busy, findings: [] })
                .filter((item) => item.panel === 'narrative')
                .map((item) => [item.ref, item.label])
        ).toEqual([[undefined, 'completion proposed']]);
        expect(
            storyAttention({ ...busy, story: { ...busy.story, pending_kind: 'phase_signoff' } }).filter(
                (item) => item.panel === 'chapters'
            )
        ).toEqual([]);
        expect(
            storyAttention(lane('prose', { completion_preview: fixtureCompletion() })).filter(
                (item) => item.panel === 'chapters'
            )
        ).toEqual([]);
    });
});
