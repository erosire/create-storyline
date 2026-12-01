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
//   · `PhaseThreeControls` (the completion prompt, the phase-③ accept) renders on both ③ surfaces, because phase
//     ③'s sign-off IS `status:'completed'` and there is no fourth phase (L-25a);
//   · the ③ Seed row opens the phrase's OWN copied text — the Summary-plus-contracts Seed its Plotlines
//     sign-off composed (T10) — and while the phrase has no copied text yet it offers all THREE Seed arms, on
//     both lanes: the composed press, another phrase's text, and the Author's own (W-DESK C5 retired the
//     "compiled arm only" rule this suite used to pin);
//   · a plotlines accept's receipt prints under the Plotlines pane alone, and not on the ③ pane the pointer moved to.
import { describe, expect, it } from 'vitest';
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

function mount(view: StoryViewData, selection: { panel: string; ref?: string } = { panel: 'narrative' }) {
    const harness = fixtureActions();
    // SEED PICKER (2026-12-01) — the pane's read verb; `shellActions` binds it in the app, and the visible select
    // renders only where the shell can answer it. The text is one fixed sentence, so a case that loads it can assert
    // the exact field.
    const actions = {
        ...harness.actions,
        loadPhraseSeedText: async () => 'the flood, indexed from another phrase'
    };

    const rendered = render(
        <StoryView view={view} actions={actions} now={NOW} selection={selection as never} />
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

    it('opens the phrase from the card, with the compiled arm and nothing else (T3’s pin #5)', async () => {
        const { calls } = mount(readyFrame());
        const button = screen.getByTestId('narrative-open');

        expect(button.hasAttribute('disabled')).toBe(false);
        fireEvent.click(button);
        await Promise.resolve();

        expect(calls.startPhrase).toEqual([['s1', 'narrative', { source: 'compiled' }]]);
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

    it('shows the phase-③ lock on both surfaces, with the completion sentence and no fourth phrase', () => {
        for (const view of [proseFrame(), classicFrame()]) {
            const { container } = mount(view);
            const label = container.querySelector('.sv-lock-button')?.textContent;

            expect(label).toBe('Lock phase Chapters');
            // Phase ③'s lock IS `status:'completed'`: no arrow, no phrase after it, and the counts live in the
            // completion surfaces (L-25b). The sentence is the confirmation's, read on the button's `title`.
            expect(label).not.toContain('→');
            expect(container.querySelector('.sv-lock-button')?.getAttribute('title')).toBe(
                'Accepting completion locks the chapters exactly as the Summary and plotlines were locked (L-25a), and everything still open is closed with a count on it (L-25b).'
            );
        }
    });

    it('keeps the plotlines accept’s receipt on the Plotlines pane, where the press happened', () => {
        // THE FRAME THE ACCEPT MADE: the pointer is in phase 3, so the ③ pane is what the Author is looking at — and
        // its control did not press the plotlines accept, so it prints nothing (`acceptPhase` defaults to the
        // current phase, and the receipt's own `phase` is `plotlines`).
        const prose = mount(proseFrame({ phaseLockReceipt: plotlinesReceipt() }));

        expect(prose.container.querySelector('[data-testid="phase-lock-receipt"]')).toBeNull();

        const classic = mount(classicFrame({ phaseLockReceipt: plotlinesReceipt() }));

        expect(classic.container.querySelector('[data-testid="phase-lock-receipt"]')).toBeNull();

        // THE PANE THAT OWNED THE PRESS still reports it, after the pointer moved.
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

        expect(plotlines.container.querySelector('[data-testid="phase-lock-receipt"]')?.textContent).toBe(
            'The accept landed: the plotlines are signed off, and Narrative did not open — the Narrative phrase row already exists. ' +
                'It closed 2 internal proposals. “Open Narrative from the Summary and contracts” on the Narrative pane is the verb that finishes the handoff (L-25a / D-72).'
        );
    });
});

describe('StoryView — the ③ Seed row opens the phrase’s own copied text', () => {
    it('shows the Seed the Start copied — Summary plus contracts — read-only, with no start control', () => {
        const { container } = mount(proseFrame(), { panel: 'narrative', ref: phraseSeedRef() });

        // THE SEED PANE IS THE WHOLE CONTENT AREA: the phrase's overview and the phase controls describe its output,
        // and the Author is reading its input (U-25).
        expect(screen.getByTestId('phrase-seed-pane')).toBeTruthy();
        expect(paneTitles(container)).toContain('narrative · Seed');
        expect(screen.queryByTestId('narrative-overview')).toBeNull();
        expect(screen.getByTestId('phrase-seed-state').textContent).toBe('started');
        // THE SOURCE IS THE SIGN-OFF'S OWN PACKAGE (T10): the Seed carries the accepted Summary the lock froze AND
        // every chapter contract. Crediting Phrase ① ALONE with the prose's source is the R12 defect one phrase over,
        // and naming the contracts alone under-states the text the Critic verifies each chapter against. `seed_chars`
        // here is the fixture's own true length (377), so the number cannot be a pane-invented constant.
        expect(screen.getByTestId('phrase-seed-chars').textContent).toBe(
            'narrative started on its own Seed: these 377 characters, copied once at Start — the Seed its Plotlines sign-off composed: the accepted Summary, then every chapter’s contract in order, one entry per contract.'
        );
        expect(screen.getByTestId('phrase-seed-provenance').getAttribute('data-match')).toBe('compiled');
        expect(screen.getByTestId('phrase-seed-provenance').textContent).toContain(
            'This Seed is the package its Plotlines sign-off composed'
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

        // SEED PICKER (2026-12-01) — THE PICK FILLS THE FIELD (it does not start anything), and the removed composed
        // press has nothing to do with this press: the picked row's text is the Seed. The ONE submit then sends the
        // route's phrase arm.
        fireEvent.change(screen.getByTestId('phrase-seed-source'), { target: { value: 'ph_summary_1' } });

        const field = screen.getByTestId('phrase-seed-custom-text') as HTMLTextAreaElement;

        await waitFor(() => expect(field.value).toBe('the flood, indexed from another phrase'));
        expect(calls.startPhrase).toBeUndefined();

        fireEvent.click(screen.getByTestId('phrase-seed-custom-submit'));

        expect(calls.startPhrase).toEqual([
            ['s1', 'narrative', { source: 'phrase', from_phrase_id: 'ph_summary_1' }]
        ]);
    });

    it('reads Phrase ③’s Seed from the phrase-③ read, never from Phrase ②’s contracts', () => {
        // THE MIS-SLOT, IN COPY FORM: both reads are in the frame, and the pane must take the text from the one the
        // rail row addresses. The frame's override is 172 characters while Phrase ②'s compiled Overview Seed is 68
        // and the fixture's Narrative Seed is 377, so a number in the pane can only have come from the phrase read.
        const { container } = mount(proseFrame({ narrativeDetail: narrativeDetailView('s1', { seed_chars: 172 }) }), {
            panel: 'narrative',
            ref: phraseSeedRef()
        });

        expect(screen.getByTestId('phrase-seed-chars').textContent).toContain('172 characters');
        expect(container.textContent).not.toContain('A smuggler pays the tide to cross the salt road');
    });
});
