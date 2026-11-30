// T6 (2026-11-28) — PHRASE ③ IN THE RAIL: the ③ row's marks, its children, and the three answers about its read.
//
// WHY THE RAIL NEEDS ITS OWN SUITE BESIDE `StoryView.narrative.test.tsx`: the pane suite pins which SURFACE the ③
// row opens; this one pins what the row itself says. Both halves come from the same contract functions
// (`story-contract.narrativeOpenState`, `story-nav.narrativeRailEntries`), and that sharing is exactly what a
// component test cannot prove — a rail that painted `started` on a phrase the pane says is waiting would leave the
// Author pressing a row whose control is shut, which is the "the desk moved on without saying so" class.
//
// THE PINS:
//   · the rail prints exactly ONE ③ row, titled `Narrative` (`STORY_PHRASES`), and its children are the chapter
//     PROSE entries under `narrative-group:<uuid>` — never Phrase ②'s contract rows, whose ids differ only by the
//     `entry-narrative_` prefix;
//   · the header's marks come from the ONE open-state predicate: `open` only while the pane's button is live,
//     `started` only while the phrase ROW exists, nothing at all while the Plotlines are unsigned;
//   · a classic-lane book gets no prose rows and no pending line (it has no Narrative phrase and no read — T3's
//     pin #4), and its ③ row still carries the Seed row like every other phrase;
//   · the read's three answers (in flight / refused / landed with no rows) are one line each, with the server's own
//     sentence, and only while the store would actually have made that call.
import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

import { StoryOutline } from './StoryOutline';
import { DEFAULT_STORY_SELECTION, narrativeGroupRef, phraseSeedRef } from './story-nav';
import type { StorySelection } from './story-nav';
import { fixtureCompletion, fixtureFindings, fixtureStory, fixtureView } from '../testing/story-fixtures';
import { narrativeDetailView } from '../testing/shell-fakes';
import type { NarrativeRailEntry } from './story-nav';
import type { StoryViewData } from './story-contract';
import type { PhraseGroupRow, PhraseDetailView } from '../api';
// The record a phase-③ attention mark can name (§4.x chapter finding), and the Story row the frames widen.
import type { Finding, Story } from '../../types';

/** The prose read every started frame carries: three chapters, scores 84 / 71 / none. */
const NARRATIVE = narrativeDetailView('s1');

/**
 * A frame over the fixture book, with the three fields that decide Phrase ③'s rail set per case: the lane
 * (`plotlines_mode`), the phrase row (`phrase_started.narrative`) and the prose read (`narrativeDetail`).
 *
 * `fixtureStory` signs BOTH phase locks, so the 'unsigned' cases say so explicitly — leaving `plotlines_locked`
 * true while claiming the phrase is waiting is how a rail test ends up pinning a state the server never sends.
 */
function railFrame(story: Partial<Story> = {}, extra: Partial<StoryViewData> = {}): StoryViewData {
    const base = fixtureView();

    // T6 — the prose read and its failure slot are the frame's OWN keys (the store's third cache). The default is
    // "never fetched", which is one of the states under test, but a case that DOES pass one must win: spreading the
    // defaults after `extra` silently deleted every prose read the frames below hand in, and the rail then correctly
    // showed its pending line instead of the rows.
    const proseDefaults: Partial<StoryViewData> = { narrativeDetail: undefined, narrativeDetailError: undefined };

    return {
        ...base,
        ...proseDefaults,
        ...extra,
        story: { ...base.story, ...story }
    };
}

/** Narrative OPEN on the chapter-entry lane, its read landed. */
function startedFrame(extra: Partial<StoryViewData> = {}) {
    return railFrame(
        { plotlines_locked: true, plotlines_mode: 'groups' },
        { narrativeDetail: NARRATIVE, phrase_started: { plotlines: true, narrative: true }, ...extra }
    );
}

/** Signed off on Plotlines, chapter-entry lane, Narrative never opened: the frame the pane's button is live on. */
function readyFrame() {
    return railFrame(
        { plotlines_locked: true, plotlines_mode: 'groups' },
        { phrase_started: { plotlines: true, narrative: false } }
    );
}

/** The Plotlines accept has not run: there is nothing to hand over, so the ③ row promises neither mark. */
function waitingFrame() {
    return railFrame(
        { plotlines_locked: false, plotlines_mode: 'groups' },
        { phrase_started: { plotlines: false, narrative: false } }
    );
}

/** The CLASSIC lane (no `plotlines_mode`): phase 3 is the §4.6 records, and there is no Narrative phrase (T3 #4). */
function classicFrame() {
    return railFrame({ plotlines_locked: true }, { phrase_started: { plotlines: true, narrative: false } });
}

function mount(view: StoryViewData, onSelect?: (next: StorySelection) => void) {
    const selections: StorySelection[] = [];

    const rendered = render(
        <StoryOutline
            view={view}
            selection={DEFAULT_STORY_SELECTION}
            onSelect={(next) => {
                selections.push(next);
                onSelect?.(next);
            }}
        />
    );

    return { ...rendered, selections };
}

/** The ③ phrase header — addressed by its PRINTED word. WORKSPACE LABEL (2026-11-30): that word is the phrase id
 * (`narrative`), because this row is a KIND the fixture book never started — no instance row, so no label, and
 * `story-nav.phraseLabel` names an unlabeled row by the key its routes address. The pane heading beside the rail
 * still reads `Narrative`, because a heading names a kind (`story-nav.phraseTitle`). */
function narrativeRow(container: HTMLElement): HTMLButtonElement {
    return Array.from(container.querySelectorAll<HTMLButtonElement>('.outline-item--phrase')).find(
        (element) => element.querySelector('.outline-name')?.textContent === 'narrative'
    )!;
}

/** The ③ row's children, as `[testid-or-undefined, name, tooltip]`. */
function children(container: HTMLElement): Array<[string | null, string | null, string | null]> {
    return Array.from(container.querySelectorAll<HTMLElement>('#outline-children-narrative button.outline-child')).map(
        (row) => [
            row.getAttribute('data-testid'),
            row.querySelector('.outline-name')?.textContent ?? null,
            row.getAttribute('title')
        ]
    );
}

/** The prose entries' marks, read through the SAME rail rows the Author reads. */
function entryScores(container: HTMLElement): Array<string | null> {
    return Array.from(container.querySelectorAll<HTMLElement>('#outline-children-narrative button.outline-child')).map(
        (row) => row.querySelector('.outline-score')?.textContent ?? null
    );
}

describe('StoryOutline — the ③ row lists the chapter prose it owns, and nothing else', () => {
    it('prints exactly one row titled Narrative, with no phrase number, and keeps the classic Chapters row off the rail', () => {
        const { container } = mount(startedFrame());

        const named = Array.from(container.querySelectorAll<HTMLElement>('.outline-item--phrase')).filter(
            (element) => element.querySelector('.outline-name')?.textContent === 'narrative'
        );

        expect(named).toHaveLength(1);
        // S2 (2026-11-29) — the number chip is GONE. `Phrase 3` over a row the projection names `Narrative` (or
        // `Narrative 2`) was the numbering this task retires, and the rail invents no ordinal of its own.
        expect(named[0]?.querySelector('.outline-index')).toBeNull();
        // `chapters` is still a PHRASE in the catalog (the classic lane's panel and the loop's phase word), but the
        // rail prints one row per pipeline kind — a second row named Chapters would be the two-names defect.
        expect(
            Array.from(container.querySelectorAll<HTMLElement>('.outline-item--phrase')).map(
                (element) => element.querySelector('.outline-name')?.textContent
            )
        ).toEqual(['summary', 'plotlines', 'narrative']);
    });

    it('lists the Seed then the three prose entries, in the read’s own order, under Narrative alone', () => {
        const { container } = mount(startedFrame());

        // U-25's rule, one phrase over: every phrase's first child is its Seed, and Phrase ③'s Seed is the text its
        // Start copied (the Summary-plus-contracts package the sign-off composed).
        expect(children(container).map(([, name]) => name)).toEqual([
            'Seed',
            'Chapter 1 — The Salt Road',
            'Chapter 2 — The Salt Road',
            'Chapter 3 — The Salt Road'
        ]);
        // Each prose entry carries its chapter's current revision beside the title, read from the same
        // `PhraseGroupRow` the entry pane's head prints as `Revision N`.
        expect(
            Array.from(
                container.querySelectorAll(
                    '#outline-children-narrative .outline-child [data-testid="outline-group-version"]'
                )
            ).map((row) => row.textContent)
        ).toEqual(['v2', 'v2', 'v2']);
        expect(container.querySelector('#outline-children-narrative [data-testid="outline-seed"]')).toBeTruthy();
        // THE PARENT IS THE POINT: Phrase ③'s prose lives under `#outline-children-narrative`, and Phrase ②'s
        // contracts under `#outline-children-plotlines`. A store-side mis-slot shows up here as a chapter list
        // under the wrong header.
        expect(container.querySelectorAll('#outline-children-narrative button.outline-child')).toHaveLength(4);
        expect(
            Array.from(container.querySelectorAll('#outline-children-plotlines .outline-child .outline-name')).map(
                (row) => row.textContent
            )
        ).toEqual(['Seed']);
    });

    it('opens each prose entry under the narrative panel, and the phrase with the ref dropped', () => {
        const { container, selections } = mount(startedFrame());
        const rows = Array.from(
            container.querySelectorAll<HTMLButtonElement>('#outline-children-narrative button.outline-child')
        );

        fireEvent.click(rows[0]!);
        expect(selections[selections.length - 1]).toEqual({ panel: 'narrative', ref: phraseSeedRef() });

        // THE ADDRESS IS THE ROW'S UUID, prefixed. `narrative-group:entry-chapter_2` would open Phrase ②'s contract
        // pane, and an unprefixed id resolves to no live prose entry at all.
        fireEvent.click(rows[2]!);
        expect(selections[selections.length - 1]).toEqual({
            panel: 'narrative',
            ref: narrativeGroupRef('entry-narrative_chapter_2')
        });

        // U-21: the header still navigates (dropping the ref → the phrase's own surface) while folding its rows.
        fireEvent.click(narrativeRow(container));
        expect(selections[selections.length - 1]).toEqual({ panel: 'narrative' });
        expect(narrativeRow(container).getAttribute('aria-expanded')).toBe('false');
        expect(container.querySelector('#outline-children-narrative')).toBeNull();
    });

    it('carries the Reader’s marks on the prose rows, and prints nothing where no pass scored', () => {
        const { container } = mount(startedFrame());

        // 84 / 71 / absent: the third chapter has no score at all, and `0%` there would claim a pass that never ran.
        expect(entryScores(container)).toEqual([null, '84%', '71%', null]);
        expect(
            container.querySelectorAll('#outline-children-narrative .outline-score')[0]?.getAttribute('aria-label')
        ).toBe('Score 84%');
        // The direction of travel rides the tooltip, because the column cannot fit it.
        expect(container.querySelectorAll('#outline-children-narrative .outline-score')[0]?.getAttribute('title')).toBe(
            'Score 84% — the first pass over this group'
        );
    });

    it('marks a chapter locked in, naming the actor and the revision the lock stands on', () => {
        // The fixture tracks no lock, so the frame carries one: chapter 2 settled by the Author at Revision 2.
        const groups: PhraseGroupRow[] = NARRATIVE.groups.map((row) =>
            row.id === 'entry-narrative_chapter_2'
                ? {
                      ...row,
                      locked: true,
                      locked_revision: 2,
                      locked_by: 'author' as const,
                      locked_at: '2026-11-10T11:00:00.000Z'
                  }
                : row
        );

        const { container } = mount(startedFrame({ narrativeDetail: { ...NARRATIVE, groups } }));
        const rows = Array.from(
            container.querySelectorAll<HTMLElement>('#outline-children-narrative button.outline-child')
        );

        expect(rows.map((row) => row.querySelector('[data-testid="outline-group-lock"]')?.textContent ?? null)).toEqual(
            [null, null, 'Locked', null]
        );
        // The straight apostrophe is the source's own (`StoryOutline.tsx:lockTooltip`), and the row's name already
        // carries the word `Locked`; the tooltip adds only the two facts the 320px column cannot fit.
        expect(rows[2]?.getAttribute('title')).toBe(
            "Locked in at Revision 2 by author: this group's text is settled content — it cannot be revised from its pane, and the other groups adapt to it (R1)."
        );
    });

    it('keeps Phrase ③’s rows out of Phrase ②’s list, and their refs apart', () => {
        // THE CROSS-PHRASE DISCRIMINATOR: both reads are in the frame, both list three chapters with the SAME
        // titles, and the only difference on the wire is the id prefix. A slot mix-up here is invisible to any
        // assertion that reads a name.
        const { container } = mount(startedFrame({ phraseDetail: narrativeDetailView('s1') }));

        const narrativeRefs = Array.from(
            container.querySelectorAll<HTMLButtonElement>('#outline-children-narrative button.outline-child')
        ).map((row) => row.getAttribute('title') ?? '');
        const contractRows = Array.from(
            container.querySelectorAll<HTMLElement>('#outline-children-plotlines button.outline-child')
        );

        expect(contractRows).toHaveLength(4);
        expect(narrativeRefs[2]).not.toBe(contractRows[2]?.getAttribute('title'));
        expect(container.querySelectorAll('#outline-children-narrative .outline-score').length).toBe(2);
    });
});

describe('StoryOutline — the ③ header’s marks come from the same predicate as the pane’s button', () => {
    it('says `open` only on the frame where pressing the pane’s control works', () => {
        const { container } = mount(readyFrame());

        const mark = container.querySelector<HTMLElement>('[data-testid="outline-narrative-start"]');

        expect(mark?.textContent).toBe('open');
        // The tooltip names the pane's button by its REAL label (curly quotes are the source's own), so the mark and
        // the control the Author is one click from say the same words.
        expect(mark?.getAttribute('title')).toBe(
            'the Plotlines are signed off on the chapter-entry lane and Narrative is not open yet — the pane has a live \u201cOpen Narrative from the Summary and contracts\u201d button'
        );
        // No started word on the same frame: the phrase row does not exist, and a mark that read "no rows" as
        // "started" would call every un-handed-over book started.
        expect(container.querySelector('[data-testid="outline-narrative-state"]')).toBeNull();
        // And no rows below it: the prose does not exist yet, and its read was never requested.
        expect(children(container).map(([, name]) => name)).toEqual(['Seed']);
        expect(container.querySelector('[data-testid="outline-narrative-pending"]')).toBeNull();
    });

    it('names the lane on the started word, exactly as Phrase ②’s does', () => {
        const started = mount(startedFrame());

        expect(started.container.querySelector('[data-testid="outline-narrative-start"]')).toBeNull();
        expect(
            started.container.querySelector<HTMLElement>('[data-testid="outline-narrative-state"]')?.textContent
        ).toBe('started');
        expect(started.container.querySelector('[data-testid="outline-narrative-state"]')?.getAttribute('title')).toBe(
            'Narrative has started: its Seed is what its Plotlines sign-off composed — the accepted Summary plus every chapter contract — and each chapter’s prose is the surface you revise.'
        );

        // A started row on a book whose Plotlines dial now reads `classic`: the ROW is the stronger witness
        // (`narrativeRailSurfaceOpen` = the flag OR the landed read's mode), so the prose tooltip stays — the prose
        // really is the phrase's surface, whatever the dial says. A `started` word that changed its meaning with the
        // dial is the two-answers-for-one-flag defect the contract module exists to remove.
        const stale = mount(
            railFrame(
                { plotlines_locked: true, plotlines_mode: 'classic' },
                {
                    phrase_started: { plotlines: true, narrative: true },
                    narrativeDetail: NARRATIVE
                }
            )
        );

        expect(stale.container.querySelector('[data-testid="outline-narrative-start"]')).toBeNull();
        expect(stale.container.querySelector<HTMLElement>('[data-testid="outline-narrative-state"]')?.textContent).toBe(
            'started'
        );
        expect(stale.container.querySelector('[data-testid="outline-narrative-state"]')?.getAttribute('title')).toBe(
            'Narrative has started: its Seed is what its Plotlines sign-off composed — the accepted Summary plus every chapter contract — and each chapter’s prose is the surface you revise.'
        );
    });

    it('paints neither mark while the Plotlines are unsigned, and never a waiting word', () => {
        const { container } = mount(waitingFrame());

        expect(container.querySelector('[data-testid="outline-narrative-start"]')).toBeNull();
        expect(container.querySelector('[data-testid="outline-narrative-state"]')).toBeNull();
        // The row still exists and still carries its Seed row: the phase is reachable, it just has no prose and no
        // live verb yet.
        expect(narrativeRow(container)).toBeTruthy();
        expect(children(container).map(([, name]) => name)).toEqual(['Seed']);
        // And no pending line: `state.ts:narrativeDetailWanted` never calls the prose route for this book, so a
        // loading line would promise a flight the desk will not make.
        expect(container.querySelector('[data-testid="outline-narrative-pending"]')).toBeNull();
        expect(container.querySelector('[data-testid="outline-narrative-error"]')).toBeNull();
    });
});

describe('StoryOutline — a classic-lane book has no Narrative phrase, and its ③ row lists the records', () => {
    it('lists the §4.6 chapter records (not prose) under the classic book’s ③ row, and no read line', () => {
        const chapters = fixtureView().chapters;
        const { container, selections } = mount(classicFrame());

        // THE SAME SURFACE, ONE LIST. The classic book's phase 3 IS the §4.6 records and the ③ row opens that pane,
        // so the rail lists those records (the rail and the pane address the same chapters). The prose rows the
        // other lane paints are absent because the server wrote none (T3's pin #4), and the classic book's OWN
        // records never appear twice on screen: the rail lists them, the pane renders them for the selected one.
        expect(children(container).map(([, name]) => name)).toEqual([
            'Seed',
            ...chapters.map((chapter) => `Chapter ${chapter.order} — ${chapter.title}`)
        ]);
        // THE ADDRESS IS THE CHAPTER RECORD'S ID, not a prose entry: that is the pair `StoryView` routes back to
        // those same records, and `selectionExists` resolves against `view.chapters`.
        const rows = Array.from(
            container.querySelectorAll<HTMLButtonElement>('#outline-children-narrative button.outline-child')
        );

        fireEvent.click(rows[2]!);
        expect(selections[selections.length - 1]).toEqual({ panel: 'narrative', ref: chapters[1]!.id });
        // No read line of any kind: the store never calls the prose route for a book with no Narrative phrase, so a
        // loading line would promise a flight it will not make.
        expect(container.querySelector('[data-testid="outline-narrative-pending"]')).toBeNull();
        expect(container.querySelector('[data-testid="outline-narrative-error"]')).toBeNull();
        // The classic book grows neither mark: no verb to open, and no phrase row.
        expect(container.querySelector('[data-testid="outline-narrative-start"]')).toBeNull();
        expect(container.querySelector('[data-testid="outline-narrative-state"]')).toBeNull();
        // Its IDREF is still honest, because the Seed row keeps the list in the DOM (U-25).
        expect(narrativeRow(container).getAttribute('aria-controls')).toBe('outline-children-narrative');
    });

    it('still lists the prose the moment the phrase read says the entries are the surface', () => {
        // THE LANE QUESTION ASKED THE WAY THE STORE ASKS IT: `narrativeRailSurfaceOpen` answers from the phrase row
        // OR the landed read's `mode`. Here the flag is absent and only the read carries it, and the rows must
        // arrive anyway — the alternative is a rail that hides chapters the pane is showing.
        const { container } = mount(railFrame({ plotlines_locked: true }, { narrativeDetail: NARRATIVE }));

        expect(children(container).map(([, name]) => name)).toEqual([
            'Seed',
            'Chapter 1 — The Salt Road',
            'Chapter 2 — The Salt Road',
            'Chapter 3 — The Salt Road'
        ]);
    });
});

describe('StoryOutline — the prose read’s three answers, and no fourth', () => {
    it('says the chapters are being read while the read has not landed', () => {
        const frame = startedFrame({ narrativeDetail: undefined });
        const { container } = mount(frame);

        expect(container.querySelector<HTMLElement>('[data-testid="outline-narrative-pending"]')?.textContent).toBe(
            'reading the Narrative chapters…'
        );
        expect(container.querySelector('[data-testid="outline-narrative-error"]')).toBeNull();
        // The Seed row is still there — the rail's only claim while the read is in flight is the phrase's own state.
        expect(children(container).map(([, name]) => name)).toEqual(['Seed']);
    });

    it('prints the server’s own sentence when the prose read failed, and keeps the row alive', () => {
        // THE STORE'S OWN PAIRING: `refreshNarrativeDetail` clears the read and caches the sentence, so a failure is
        // ALWAYS `no read + a sentence` — a frame with both would be the desk inventing a state the store never
        // writes, and the rail's one error line sits in the not-landed branch.
        const { container } = mount(
            startedFrame({ narrativeDetail: undefined, narrativeDetailError: 'the phrase read timed out' })
        );

        const line = container.querySelector<HTMLElement>('[data-testid="outline-narrative-error"]');

        // R-T2/F2: the chapters exist and are merely unread, and the failure's own words are the actionable fact.
        expect(line?.textContent).toBe('Narrative chapters unread: the phrase read timed out');
        expect(line?.getAttribute('title')).toBe('the phrase read timed out');
        expect(container.querySelector('[data-testid="outline-narrative-pending"]')).toBeNull();
        expect(container.querySelector('[data-testid="outline-narrative-empty"]')).toBeNull();
        // The phrase's marks survive a failed read: the started word is about the phrase ROW, not about rows that
        // happen to be on screen.
        expect(container.querySelector<HTMLElement>('[data-testid="outline-narrative-state"]')?.textContent).toBe(
            'started'
        );
    });

    it('says the phrase has no chapters when the read landed with none', () => {
        const empty: PhraseDetailView = { ...NARRATIVE, groups: [], overview: '' };
        const { container } = mount(startedFrame({ narrativeDetail: empty }));

        // Started, read landed, zero rows: the CONTRACT half of the Seed it copied (the chapter contracts) declared nothing to expand.
        // That is a real state and gets a real sentence, not a loading line.
        expect(container.querySelector<HTMLElement>('[data-testid="outline-narrative-empty"]')?.textContent).toBe(
            'no chapter entries yet — the Seed this phrase copied declared no chapters to expand'
        );
        expect(container.querySelector('[data-testid="outline-narrative-pending"]')).toBeNull();
        expect(children(container).map(([, name]) => name)).toEqual(['Seed']);
    });

    it('drops every ③ line when the row is folded, while the phrase stays selectable', () => {
        const { container, selections } = mount(startedFrame());

        fireEvent.click(narrativeRow(container));
        expect(narrativeRow(container).getAttribute('aria-expanded')).toBe('false');
        // A folded list is UNMOUNTED (rows out of tab order), and so is every line that would sit inside it — the
        // dangling-IDREF rule the rail already holds for the other phrases.
        expect(container.querySelector('#outline-children-narrative')).toBeNull();
        expect(container.querySelector('[data-testid="outline-narrative-pending"]')).toBeNull();
        expect(container.querySelector('[data-testid="outline-narrative-empty"]')).toBeNull();
        expect(selections[selections.length - 1]).toEqual({ panel: 'narrative' });
        // The fold survives the rail's own re-render, and unfolding brings the rows back unchanged.
        fireEvent.click(narrativeRow(container));
        expect(children(container).map(([, name]) => name)).toEqual([
            'Seed',
            'Chapter 1 — The Salt Road',
            'Chapter 2 — The Salt Road',
            'Chapter 3 — The Salt Road'
        ]);
    });
});

// ---------------------------------------------------------------------------
// T9 (2026-11-28) — PHASE ③'S ATTENTION BADGE MUST REACH A RAIL ROW, ON BOTH LANES
//
// WHY THIS IS HERE AND NOT ONLY IN THE UNIT SUITE. `storyAttention` producing the right item is half the contract;
// the other half is `StoryOutline` matching it to a DOM row through `attentionFor(view, phrase.key, child.ref)`.
// Before T9 every phase-③ mark was filed under `{panel:'chapters'}` — a panel this rail prints NO row for — so a
// "the prose needs you" state lit nothing at all while Summary and Plotlines lit normally. The two lanes also take
// different addresses (the classic lane's ③ children are §4.6 chapter ids; the prose lane's are
// `narrative-group:<uuid>`), so each lane's rendering is pinned separately rather than assumed from one.
// ---------------------------------------------------------------------------

describe('StoryOutline — phase ③’s attention reaches a row on both lanes (T9)', () => {
    /**
     * A confirmed finding aimed at chapter `c1`, priced outside the fixture Story's
     * `auto_approve: ['critical','major']` dial, so it is genuinely approval work for the Author.
     */
    function findingOnC1(): Finding {
        return { ...fixtureFindings()[1], state: 'confirmed', cost: 'minor', related_refs: [] };
    }

    /** The ③ row's children as `[title, attention tone or null]` — the badge exactly as the Author reads it. */
    function childMarks(container: HTMLElement): Array<[string | null, string | null]> {
        return Array.from(
            container.querySelectorAll<HTMLElement>('#outline-children-narrative button.outline-child')
        ).map((row) => [row.querySelector('.outline-name')?.textContent ?? null, row.getAttribute('data-attention')]);
    }

    /** The classic lane with a frame-level override, so a case can hand in its own findings/ideas/preview. */
    function classicWith(extra: Partial<StoryViewData>): StoryViewData {
        return railFrame(
            { plotlines_locked: true },
            { phrase_started: { plotlines: true, narrative: false }, ...extra }
        );
    }

    it('lights the chapter ROW on the classic lane, where the ③ children are the §4.6 records', () => {
        const { container } = mount(classicWith({ findings: [findingOnC1()], ideas: [], completion_preview: null }));

        // The mark carries `ref:'c1'`, and this lane's child row is addressed by that id, so the dot lands on the
        // chapter the finding names — and on no other row.
        expect(childMarks(container)).toEqual([
            ['Seed', null],
            ['Chapter 1 — The Sealed Stack', 'awaiting'],
            ['Chapter 2 — Ghost Index', null],
            ['Chapter 3 — The Water Line', null],
            ['Chapter 4 — Act Two, Drowned', null]
        ]);
        // T4 (AC1) — THE HEADER IS NO LONGER CLEAN, AND THAT IS THE POINT. The row carries a `phrase_key`
        // (`fixtureFindings()[1]` says `chapters`, which folds onto this ③ row), and a `confirmed` claim outside the
        // auto-approve dial is approval work ON THE PHRASE: the story-level Findings folder used to hold that
        // sentence, and with the folder gone the count rides the phrase's own row. The distinction this case exists
        // for survives — the chapter that has to be reopened is still lit by its id, which a header-only mark
        // could not say.
        expect(narrativeRow(container).getAttribute('data-attention')).toBe('awaiting');
        expect(narrativeRow(container).getAttribute('title')).toBe('1 finding to approve');
    });

    it('lights the ③ HEADER on the prose lane, because a chapter id addresses none of its rows', () => {
        // The same finding on the chapter-entry lane. Marking by ref here would be invisible: `c1` matches neither
        // the Seed row nor any `narrative-group:entry-narrative_chapter_*` row, so the rail would carry a dot nobody
        // can see while the rail's own dot stayed dark.
        const { container } = mount(startedFrame({ findings: [findingOnC1()], ideas: [], completion_preview: null }));

        expect(narrativeRow(container).getAttribute('data-attention')).toBe('awaiting');
        // T4 (AC1) — the header's sentence is now the phrase's approval count, not the finding's own label: the
        // per-phrase mark and the ref-less `open finding` mark address the same row, and `storyAttention` keeps
        // one item per (panel, ref), the approval work first. The lane rule this case pins is untouched: the only
        // lit row is the header, because `c1` addresses none of this lane's children.
        expect(narrativeRow(container).getAttribute('title')).toBe('1 finding to approve');
        expect(childMarks(container)).toEqual([
            ['Seed', null],
            ['Chapter 1 — The Salt Road', null],
            ['Chapter 2 — The Salt Road', null],
            ['Chapter 3 — The Salt Road', null]
        ]);
    });

    it('lights the ③ header for the completion proposal on BOTH lanes, and no row is lit as `chapters`', () => {
        const classic = mount(classicWith({ findings: [], ideas: [], completion_preview: fixtureCompletion() }));
        const prose = mount(startedFrame({ findings: [], ideas: [], completion_preview: fixtureCompletion() }));

        // The proposal is the book, not one chapter, so it is the header's mark on either lane — and it is the SAME
        // words on both, which is the point of routing phase ③ through one rail row.
        expect(narrativeRow(classic.container).getAttribute('data-attention')).toBe('finished');
        expect(narrativeRow(classic.container).getAttribute('title')).toBe('completion proposed');
        expect(narrativeRow(prose.container).getAttribute('data-attention')).toBe('finished');
        expect(narrativeRow(prose.container).getAttribute('title')).toBe('completion proposed');
        // Exactly ONE phrase header carries it in each rail: the mark cannot leak to a second row, and the dead
        // `chapters` panel has no row to leak to.
        expect(classic.container.querySelectorAll('.outline-item--phrase[data-attention="finished"]')).toHaveLength(1);
        expect(prose.container.querySelectorAll('.outline-item--phrase[data-attention="finished"]')).toHaveLength(1);
    });
});

/** Kept in scope: the rail's own row shape, which the helpers above read through the DOM. */
type _Entry = NarrativeRailEntry;
export type { _Entry as NarrativeRailEntryProbe };

/** The Story row type the frames widen. */
type _Story = ReturnType<typeof fixtureStory>;
export type { _Story as NarrativeRailStoryProbe };
