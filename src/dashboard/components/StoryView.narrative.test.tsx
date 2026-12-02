// T6 (2026-11-28) — PHRASE ③ IN THE CONTENT AREA: one route, two surfaces, and the close-out controls that belong
// to the PHASE rather than to either surface.
//
// WHY THIS FILE EXISTS BESIDE `NarrativePhrasePane.test.tsx`: that suite pins the pane's own copy and the one write
// its Author has. What only `StoryView` owns — and what breaks silently if it drifts — is WHICH surface the ③ row
// opens, for which book, and whether the phase's controls are present on both. The rail has one row named
// `Narrative` for every book (T3's pins #4 and #7), so the routing question is the LANE, and a pane that answered
// the lane while the rail answered the phrase would leave the Author reading a heading that disagrees with the row
// they clicked — the two-names-for-one-thing defect the rail vocabulary exists to stop.
//
// THE PINS:
//   · `{panel:'narrative'}` opens the chapter PROSE on the chapter-entry lane and the §4.6 chapter RECORDS on the
//     classic lane, and the records' heading names the rail row (`Narrative`);
//   · the lane question is the wire's (`isPlotlinesGroups`), never `phrase_started.narrative` — a book that has not
//     been handed over to the phrase still gets its prose surface, because that is what the rail lists;
//   · the classic `chapters` panel is untouched and stays reachable on BOTH lanes;
//   · completion (the whole-workspace `/complete` press) renders on both ③ surfaces, because phase ③'s sign-off IS
//     `status:'completed'` and there is no fourth phase (L-25a). B4 removed the phase-gated `Lock phase Chapters`
//     control: a phrase is signed off per instance, and completion is not a phrase sign-off;
//   · the ③ Seed row opens the phrase's OWN copied text — the Summary-plus-contracts Seed its Plotlines
//     sign-off composed (T10) — and a started row is a READ-ONLY receipt. An unstarted one offers the same
//     source + clean-version choice every kind does;
//   · the old phase-lock receipt has no surface any more: the control that printed it is gone.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { StoryView } from './StoryView';
import { narrativeGroupRef, phraseSeedRef } from './story-nav';
import { NOW, fixtureActions, fixtureCompletion, fixturePhraseInstances, fixtureView } from '../testing/story-fixtures';
import { narrativeDetailView } from '../testing/shell-fakes';
import type { StoryViewData } from './story-contract';
import type { PhaseLockReceipt } from '../api';
import type { Story } from '../../types';

/** The prose read, three written chapters whose ids carry the `entry-narrative_` prefix. */
const NARRATIVE = narrativeDetailView('s1');

/**
 * A frame over the fixture book, which is deep in the loop (`phase:'chapters'`, both locks signed). The three
 * fields that decide Phrase ③'s surface are set per case: the lane (`plotlines_mode`), the phrase row
 * (`phrase_started.narrative`) and the prose read.
 */
function frame(story: Partial<Story> = {}, extra: Partial<StoryViewData> = {}): StoryViewData {
    const base = fixtureView();

    return {
        ...base,
        ...extra,
        story: { ...base.story, ...story },
        goal: { ...base.goal, failing: [], phase_progress: '4/4' },
        ideas: []
    };
}

/** Narrative STARTED on the chapter-entry lane, its read landed: the frame the prose rows exist on. */
function proseFrame(extra: Partial<StoryViewData> = {}) {
    return frame(
        { phase: 'chapters', plotlines_locked: true, plotlines_mode: 'groups', status: 'ready', pending_kind: 'none' },
        { narrativeDetail: NARRATIVE, phrase_started: { plotlines: true, narrative: true }, ...extra }
    );
}

/** The CLASSIC lane (no `plotlines_mode` — absent IS classic): phase 3 is the §4.6 records, no phrase (T3's #4). */
function classicFrame(extra: Partial<StoryViewData> = {}) {
    return frame(
        { phase: 'chapters', plotlines_locked: true, status: 'ready', pending_kind: 'none' },
        { phrase_started: { plotlines: true, narrative: false }, ...extra }
    );
}

/** Signed off on Plotlines on the entry lane, Narrative never opened: the frame the Open card is live on. */
function readyFrame(extra: Partial<StoryViewData> = {}) {
    return frame(
        { phase: 'chapters', plotlines_locked: true, plotlines_mode: 'groups', status: 'ready', pending_kind: 'none' },
        { phrase_started: { plotlines: true, narrative: false }, ...extra }
    );
}

/**
 * B4 (2026-12-02) — THE STARTED NARRATIVE ROW. The Seed pane's receipt is row-derived, so a frame that expects one
 * must carry the instance row it is about; `phrase_started.narrative` alone is now only the lane/rail fact.
 */
function narrativeInstanceRow() {
    return {
        ...fixturePhraseInstances()[0],
        id: 'ph_narrative_1',
        key: 'narrative',
        instance: 1,
        label: 'narrative',
        seed_source: 'compiled' as const,
        parent_phrase_id: 'ph_plotlines_1',
        seed_from_vector_hash: 'vhash_narrative'
    };
}

function mount(
    view: StoryViewData,
    selection: { panel: string; ref?: string; phrase?: string } = { panel: 'narrative' }
) {
    const harness = fixtureActions();

    const rendered = render(
        <StoryView view={view} actions={harness.actions} now={NOW} selection={selection as never} />
    );

    return { ...rendered, ...harness };
}

/** The content area's pane heading — the words the Author reads under the rail row they clicked. */
function paneTitles(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll('h3.sv-pane-title')).map((node) => node.textContent ?? '');
}

describe('StoryView — the ③ row opens ONE surface per lane, and names the row it answers to', () => {
    it('opens the chapter prose on the chapter-entry lane, and nothing that belongs to the records', () => {
        const { container } = mount(proseFrame());

        expect(screen.getByTestId('narrative-overview')).toBeTruthy();
        expect(paneTitles(container)).toContain('narrative');
        // The three prose entries, in the seed's order, under the surface's own ids.
        expect(
            Array.from(container.querySelectorAll('[data-testid^="narrative-entry-chapter_"]')).map((row) =>
                row.getAttribute('data-testid')
            )
        ).toEqual(['narrative-entry-chapter_1', 'narrative-entry-chapter_2', 'narrative-entry-chapter_3']);
        // THE RECORDS ARE NOT HERE: the §4.6 chapter rows are the classic lane's artifact, and a book on the prose
        // loop has both kinds of row on the wire — showing both would be two surfaces for one phase.
        expect(container.querySelectorAll('.sv-chapter-row')).toHaveLength(0);
        expect(container.querySelector('.sv-chapters')).toBeNull();
        // S2 (2026-11-29) / T10 — the heading is the rail row's WORD, spelled the one way (`narrative`, the phrase
        // id, until the Author names an instance), and the classic records pane prints that same word, so the absence
        // can no longer be proved by name. It is proved by the pane's own node two lines above, and the count is the
        // belt: exactly ONE pane names this phrase.
        expect(paneTitles(container).filter((title) => title === 'narrative')).toHaveLength(1);
        // Started, so the card that opens the phrase is gone — the prose under the Author IS the report.
        expect(screen.queryByTestId('narrative-open-card')).toBeNull();
    });

    it('opens one chapter of prose when the rail’s ref addresses it', () => {
        const { container } = mount(proseFrame(), {
            panel: 'narrative',
            ref: narrativeGroupRef('entry-narrative_chapter_2')
        });

        expect(screen.getByTestId('narrative-pane-chapter_2')).toBeTruthy();
        expect(screen.queryByTestId('narrative-overview')).toBeNull();
        // WORKSPACE (2026-11-30) — Requirements stay on the phrase's overview, never under one prose entry.
        expect(container.querySelector('[data-testid="requirements-pane"]')).toBeNull();
    });

    it('refuses a Phrase-② entry ref on the prose surface, and falls back to the overview', () => {
        // `entry-chapter_2` is the CONTRACT row this chapter was expanded from — same chapter number, same title, a
        // different UUID on a different phrase. The prefixed ref is the only thing that keeps a click on ③ from
        // opening ②'s contract, so an unprefixed one must resolve to nothing rather than to the neighbouring row.
        const { container } = mount(proseFrame(), { panel: 'narrative', ref: narrativeGroupRef('entry-chapter_2') });

        expect(container.querySelector('[data-testid^="narrative-pane-"]')).toBeNull();
        expect(container.querySelector('[data-testid="narrative-overview"]')).toBeTruthy();
    });

    it('opens the §4.6 records on the classic lane, under the heading the rail row uses', () => {
        const { container } = mount(classicFrame());

        // Four chapter records, as the `chapters` panel shows them — the lane's phase 3 is these rows.
        expect(container.querySelectorAll('.sv-chapter-row')).toHaveLength(4);
        expect(container.querySelector('.sv-chapters')).toBeTruthy();
        // THE HEADING NAMES THE ROW, NOT THE ARTIFACT CLASS (T10): the rail spells its ③ row `narrative` for every
        // book until the Author names an instance, and the pane agrees. `Chapters` named the artifact class while the
        // row above named the phrase — one thing, two names, and the reason the fallback is gone.
        expect(paneTitles(container)).toContain('narrative');
        // And none of the prose surface: this book has no Narrative phrase to open (T3's pin #4).
        expect(screen.queryByTestId('narrative-overview')).toBeNull();
        expect(screen.queryByTestId('narrative-open-card')).toBeNull();
    });

    it('narrows the classic pane to the chapter the rail row names', () => {
        const chapters = fixtureView().chapters;
        const { container } = mount(classicFrame(), { panel: 'narrative', ref: chapters[1].id });

        expect(container.querySelectorAll('.sv-chapter-row')).toHaveLength(1);
        expect(paneTitles(container)).toContain('narrative');
        // WORKSPACE (2026-11-30) — Requirements stay on the phrase's overview, never under one chapter record.
        expect(container.querySelector('[data-testid="requirements-pane"]')).toBeNull();
    });

    it('asks the wire which lane the book is on, never the phrase flag', () => {
        // THE FRAME THAT PROVES IT: the entry lane, Phrase ③ not started. `phrase_started.narrative` is false, so a
        // route that asked the flag would open an empty prose pane — and the rail lists the prose rows for the same
        // book the moment the read lands, so pane and rail would disagree about the surface.
        const { container } = mount(readyFrame());

        expect(screen.getByTestId('narrative-open-card').getAttribute('data-state')).toBe('ready');
        expect(container.querySelectorAll('.sv-chapter-row')).toHaveLength(0);

        // The classic lane answers the same question with its own surface, started flag or not: a book on that lane
        // has NO Narrative phrase, and `phrase_started.narrative:false` is not the reason.
        const classic = mount(classicFrame({ phrase_started: { plotlines: true, narrative: false } as never }));

        expect(classic.container.querySelectorAll('.sv-chapter-row')).toHaveLength(4);
    });

    it('opens the Seed pane from the card — the one start surface with the source/version choice (B4)', () => {
        const onSelect = vi.fn();
        const harness = fixtureActions();

        render(
            <StoryView
                view={readyFrame()}
                actions={harness.actions}
                now={NOW}
                selection={{ panel: 'narrative' }}
                onSelect={onSelect}
            />
        );

        // The card's old `{source:'compiled'}` press is gone: it bypassed the source + clean-version choice that
        // now lives on the phrase's Seed pane (`PhraseSeedPane`) and in the rail's per-kind + form.
        expect(screen.queryByTestId('narrative-open')).toBeNull();
        expect(harness.calls.startPhrase).toBeUndefined();

        fireEvent.click(screen.getByTestId('narrative-open-seed'));

        expect(onSelect).toHaveBeenCalledWith({ panel: 'narrative', ref: phraseSeedRef() });
        expect(harness.calls.startPhrase).toBeUndefined();
    });
    // T10 / R3 — THE LABEL TRAVELS TO EITHER SURFACE. `phrasePaneTitle` is the only word either ③ surface prints, so
    // a named Narrative instance heads the prose overview AND the classic records pane, and the phrase ID heads them
    // when the frame focuses no row of that kind. The lane decides WHICH surface opens; it never decides what the
    // phrase is called — that was the second authority the review found (`Narrative` hardcoded on one pane,
    // `Chapters` passed in as the other's fallback).
    it('titles either ③ surface after a named instance, and after the phrase ID when none is focused (T10)', () => {
        const rows = [
            ...fixturePhraseInstances(),
            // A NAMED Phrase-③ row: the projection supplies the name, the desk renders it verbatim.
            { ...fixturePhraseInstances()[0], id: 'ph_narrative_1', key: 'narrative', instance: 1, label: 'the long tide' }
        ];

        const prose = mount(proseFrame({ phraseInstances: rows, activePhraseId: 'ph_narrative_1' }));

        expect(paneTitles(prose.container)).toContain('the long tide');
        expect(paneTitles(prose.container)).not.toContain('Narrative');

        const records = mount(classicFrame({ phraseInstances: rows, activePhraseId: 'ph_narrative_1' }));

        expect(paneTitles(records.container)).toContain('the long tide');
        expect(paneTitles(records.container)).not.toContain('Chapters');

        // And with the frame's focus on another kind's row, the ③ surfaces answer the KEY on both lanes — the rail
        // row above them spells it the same way.
        const unfocused = mount(classicFrame({ phraseInstances: rows, activePhraseId: 'ph_summary_1' }));

        expect(paneTitles(unfocused.container)).toContain('narrative');
    });
});

describe('StoryView — the classic `chapters` panel is untouched on both lanes', () => {
    it('renders the records panel for the `chapters` selection on the prose lane', () => {
        const { container } = mount(proseFrame(), { panel: 'chapters' });

        expect(container.querySelector('.sv-chapters')).toBeTruthy();
        expect(container.querySelectorAll('.sv-chapter-row')).toHaveLength(4);
        // T10 — the records pane is the ③ phrase's surface on either route, so it is titled by the ONE naming rule
        // (`narrative`, the phrase id, with no instance in focus) rather than by the artifact class. The rail row
        // above says the same word: a book's classic chapters hang off the ③ row (T3's pin #7), and a heading that
        // said `Chapters` there was the second name the rule retires.
        expect(paneTitles(container)).toContain('narrative');
        expect(container.querySelector('[data-testid="narrative-overview"]')).toBeNull();
    });

    it('renders the same records panel for the `chapters` selection on the classic lane', () => {
        const { container } = mount(classicFrame(), { panel: 'chapters' });

        expect(container.querySelectorAll('.sv-chapter-row')).toHaveLength(4);
        expect(paneTitles(container)).toContain('narrative');
        // The classic book's ③ row and its `chapters` row open the SAME records (T3's pin #7), and since T10 both
        // routes title that pane from the ③ phrase — ONE name for one set of records.
        expect(container.querySelector('[data-testid="narrative-overview"]')).toBeNull();
    });
});

describe('StoryView — phase ③’s close-out belongs to the phase, and to both of its surfaces', () => {
    /** The plotlines accept's receipt, on the leg the notice reads. */
    function plotlinesReceipt(): PhaseLockReceipt {
        return {
            phase: 'plotlines',
            deleted_ideas: 2,
            next_phase: 'chapters',
            phrase_started: false,
            phrase_start_reason: 'the Narrative phrase row already exists'
        };
    }

    it('puts the completion prompt on the prose pane as well as on the records pane (L-25a)', async () => {
        const prose = mount(proseFrame({ completion_preview: fixtureCompletion() } as never));

        expect(prose.container.querySelector('.sv-completion')).toBeTruthy();
        // The prompt is LIVE there, not decoration: the verb it offers writes the completion route.
        fireEvent.click(screen.getByRole('button', { name: 'Accept completion' }));
        await Promise.resolve();

        expect(prose.calls.acceptCompletion).toEqual([['s1']]);

        const classic = mount(classicFrame({ completion_preview: fixtureCompletion() } as never));

        expect(classic.container.querySelector('.sv-completion')).toBeTruthy();
    });

    it('prints no phase-③ lock on either surface (B4)', () => {
        // B4 — THE PHASE ACCEPT IS RETIRED. Phase ③'s close-out is the whole-workspace completion prompt
        // (`tests` above), not a `Lock phase Chapters` control: a phrase signs off per instance, and completion is
        // not a phrase sign-off. The absence is the same on both surfaces.
        for (const view of [proseFrame(), classicFrame()]) {
            const { container } = mount(view);

            expect(container.querySelector('.sv-phase-controls')).toBeNull();
            expect(container.querySelector('.sv-lock-button')).toBeNull();
            expect(screen.queryByRole('button', { name: 'Lock phase Chapters' })).toBeNull();
            expect(screen.queryByRole('button', { name: 'Accept final Summary' })).toBeNull();
        }
    });

    it('prints no phase-lock receipt anywhere — the control that reported it is gone (B4)', () => {
        // T4's receipt belonged to `PhaseControls`, which B4 removed. A frame may still carry the wire field; the
        // desk no longer has a surface that re-stories it, on the pane the pointer moved to or on the pane that
        // owned the press.
        for (const view of [proseFrame({ phaseLockReceipt: plotlinesReceipt() }), classicFrame({ phaseLockReceipt: plotlinesReceipt() })]) {
            const { container } = mount(view);

            expect(container.querySelector('[data-testid="phase-lock-receipt"]')).toBeNull();
            expect(container.querySelector('.sv-lock-receipt')).toBeNull();
        }

        const plotlines = mount(
            frame(
                {
                    phase: 'chapters',
                    plotlines_locked: true,
                    plotlines_mode: 'groups',
                    status: 'ready',
                    pending_kind: 'none'
                },
                { phrase_started: { plotlines: true, narrative: false }, phaseLockReceipt: plotlinesReceipt() }
            ),
            { panel: 'plotlines' }
        );

        expect(plotlines.container.querySelector('[data-testid="phase-lock-receipt"]')).toBeNull();
        expect(plotlines.container.textContent).not.toContain('The accept landed');
    });
});

describe('StoryView — the ③ Seed row opens the phrase’s own copied text', () => {
    it('shows the Seed the Start copied — Summary plus contracts — read-only, with no start control', () => {
        // B4 — the receipt is the started ROW's, so the frame carries the Narrative instance and the Seed ref names
        // it. Without that row, `phrase_started.narrative` alone is a startable kind placeholder.
        const row = narrativeInstanceRow();
        const { container } = mount(
            proseFrame({ phraseInstances: [...fixturePhraseInstances(), row] }),
            { panel: 'narrative', ref: phraseSeedRef(), phrase: row.id }
        );

        // THE SEED PANE IS THE WHOLE CONTENT AREA: the phrase's overview and the phase controls describe its output,
        // and the Author is reading its input (U-25).
        expect(screen.getByTestId('phrase-seed-pane')).toBeTruthy();
        expect(paneTitles(container)).toContain('narrative · Seed');
        expect(screen.queryByTestId('narrative-overview')).toBeNull();
        expect(screen.getByTestId('phrase-seed-state').textContent).toBe('started');
        // B4-C1 (2026-12-02) — THE SOURCE IS THE AUTHOR'S CHOICE, not a Plotlines sign-off. A start copies one clean
        // compiled version of any started phrase, the compiled arm, or the Author's own words; the Narrative seed
        // branch names that choice and no longer claims a sign-off composed it. `seed_chars` here is the fixture's own
        // true length (377), so the number cannot be a pane-invented constant.
        expect(screen.getByTestId('phrase-seed-chars').textContent).toBe(
            'narrative started on its own Seed: these 377 characters were copied once at Start from the source you chose — a clean version of any started phrase, the compiled arm, or words you wrote — and every chapter entry, revision and claim key is written against that text (D-72).'
        );
        expect(screen.getByTestId('phrase-seed-provenance').getAttribute('data-match')).toBe('compiled');
        expect(screen.getByTestId('phrase-seed-provenance').textContent).toBe(
            'This Seed was copied whole at the Start from the source and clean version you chose (R12, D-72, L-25a): its 377 characters may come from any started phrase, not only this Story’s Summary, and nothing has rewritten them since.'
        );
        // T10 GUARDS THE FIXTURE ITSELF, because the copy is only as honest as the read behind it: the Seed this
        // fixture answers MUST start with the accepted Summary block and MUST be as long as its own `seed_chars`,
        // or a future edit could slip back to contracts-only and every sentence above would go unproven again.
        const wireSeed = narrativeDetailView('s1');

        expect(wireSeed.seed).toMatch(/^## Premise[\s\S]*\n\nHeading: The Salt Road/);
        expect(wireSeed.seed_chars).toBe(wireSeed.seed?.length);
        expect(wireSeed.seed_head).toBe(wireSeed.seed);
        // THE HEADING IS MARKDOWN, and the contracts' own labels survive it (`##` source is the T2 defect).
        expect(screen.getByTestId('phrase-seed-head').textContent).toContain('The crossing is attempted.');
        // NO START CONTROL, AND THE REASON IS THE ROW, NOT THE KIND (C5): the pane is standing on the instance that
        // already copied this Seed, and D-72 says a copied Seed never moves — so there is nothing to offer until the
        // Author wants ANOTHER phrase, which is what the rail's Start arms make. The retired claim ("the route has no
        // `custom` body") is pinned away below, on the frames that do have the arms.
        expect(screen.queryByTestId('phrase-seed-custom-open')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-custom-text')).toBeNull();
        expect(screen.getByTestId('phrase-seed-oneway')).toBeTruthy();
    });

    it('offers the cleaned Seed leaf when the phrase has not been opened — no composed press (R2)', () => {
        mount(readyFrame(), { panel: 'narrative', ref: phraseSeedRef() });

        // R2.1/R2.2 — the unstarted Narrative leaf is the title, the picker, the field and one Start. The state word,
        // the open-statement and the separate composed press are gone from this branch.
        expect(screen.queryByTestId('phrase-seed-state')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-note')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-compiled')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-refusal')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-origin')).toBeNull();
        expect(screen.getByTestId('phrase-seed-custom-text')).toBeTruthy();
        expect(screen.getByTestId('phrase-seed-custom-submit').textContent).toBe('Start Narrative from this Seed');
        // The picker is visible even while its instance read has not landed; its placeholder says it is reading, and
        // it is disabled rather than offering a one-option list that would read as an empty workspace.
        const source = screen.getByTestId('phrase-seed-source') as HTMLSelectElement;

        expect(source.disabled).toBe(true);
        expect(source.querySelector('option')?.textContent).toBe('Reading other phrases…');
    });

    it('starts the classic-lane phrase from the Seed row — the text arms are the path (C5, R2)', async () => {
        // THE FRAME THE REVIEW NAMES: a book whose phase ③ is the classic chapters pipeline, opened on the ③ row's
        // own Seed. The pane used to print a lane sentence and no press at all.
        const view = classicFrame({ phraseInstances: fixturePhraseInstances() });
        const { calls } = mount(view, { panel: 'narrative', ref: phraseSeedRef() });

        // R2.2 — the lane's state word and the composed press/refusal are gone from the unstarted leaf. What is left
        // is the picker, the field and the one Start.
        expect(screen.queryByTestId('phrase-seed-state')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-refusal')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-compiled')).toBeNull();
        // THE ARM THAT USED TO BE HIDDEN HERE. The lane answers which SURFACE phase ③ is; it never decided which
        // start the route takes, and `routes.ts` (S3) takes `custom` and `phrase` on this kind like any other.
        // SEED-ONE-PRESS (R1) — the field is the path: its submit is shut by nothing but its own empty content.
        expect((screen.getByTestId('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(true);
        fireEvent.change(screen.getByTestId('phrase-seed-custom-text'), { target: { value: 'the flood, indexed' } });
        expect((screen.getByTestId('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(false);
        expect(
            Array.from(
                (screen.getByTestId('phrase-seed-source') as HTMLSelectElement).querySelectorAll('option')
            ).map((option) => option.value)
        ).toEqual(['', 'ph_summary_1', 'ph_summary_2', 'ph_plotlines_1', 'ph_plotlines_2', 'ph_plotlines_3']);

        // SEED PICKER (2026-12-01) + B4 (2026-12-02) — THE PICK IS TWO READS (versions, then a version), and the
        // ONE submit then sends the route's phrase arm with the hash. The removed composed press has nothing to do
        // with this press: the chosen clean version is the Seed.
        fireEvent.change(screen.getByTestId('phrase-seed-source'), { target: { value: 'ph_summary_1' } });

        await waitFor(() =>
            expect(
                Array.from(
                    (screen.getByTestId('phrase-seed-version') as HTMLSelectElement).querySelectorAll('option')
                ).map((option) => option.value)
            ).toEqual(['', 'vhash_clean_2', 'vhash_clean_1'])
        );

        fireEvent.change(screen.getByTestId('phrase-seed-version'), { target: { value: 'vhash_clean_2' } });

        const field = screen.getByTestId('phrase-seed-custom-text') as HTMLTextAreaElement;

        expect(field.value).toBe('## Premise\nThe clean compiled text of the version.');
        expect(calls.startPhrase).toBeUndefined();

        fireEvent.click(screen.getByTestId('phrase-seed-custom-submit'));

        expect(calls.startPhrase).toEqual([
            [
                's1',
                'narrative',
                {
                    source: 'phrase',
                    from_phrase_id: 'ph_summary_1',
                    from_vector_hash: 'vhash_clean_2'
                }
            ]
        ]);
    });

    it('reads Phrase ③’s Seed from the phrase-③ read, never from Phrase ②’s contracts', () => {
        // THE MIS-SLOT, IN COPY FORM: both reads are in the frame, and the pane must take the text from the one the
        // rail row addresses. The frame's override is 172 characters while Phrase ②'s compiled Overview Seed is 68
        // and the fixture's Narrative Seed is 377, so a number in the pane can only have come from the phrase read.
        // B4 — the receipt needs the started row, so the frame carries it and the ref names that row.
        const row = narrativeInstanceRow();
        const { container } = mount(
            proseFrame({
                phraseInstances: [...fixturePhraseInstances(), row],
                narrativeDetail: narrativeDetailView('s1', { seed_chars: 172 })
            }),
            { panel: 'narrative', ref: phraseSeedRef(), phrase: row.id }
        );

        expect(screen.getByTestId('phrase-seed-chars').textContent).toContain('172 characters');
        expect(container.textContent).not.toContain('A smuggler pays the tide to cross the salt road');
    });
});
