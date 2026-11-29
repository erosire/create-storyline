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
//     sign-off composed, compiled arm only (T3's pin #5, T10);
//   · a plotlines accept's receipt prints under the Plotlines pane alone, and not on the ③ pane the pointer moved to.
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { StoryView } from './StoryView';
import { narrativeGroupRef, phraseSeedRef } from './story-nav';
import { NOW, fixtureActions, fixtureCompletion, fixtureView } from '../testing/story-fixtures';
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
        expect(paneTitles(container)).toContain('Narrative');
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
        // S2 (2026-11-29) — the heading is the rail row's WORD ("Narrative"), and the classic records pane
        // would print that same word, so the absence can no longer be proved by name. It is proved by the
        // pane's own node two lines above, and the count is the belt: exactly ONE pane names this phrase.
        expect(paneTitles(container).filter((title) => title === 'Narrative')).toHaveLength(1);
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
        // THE HEADING NAMES THE ROW, NOT THE ARTIFACT CLASS: the rail says `Narrative` for every book, and a pane
        // heading of `Chapters` under a row lit on `Narrative` is one thing with two names.
        expect(paneTitles(container)).toContain('Narrative');
        // And none of the prose surface: this book has no Narrative phrase to open (T3's pin #4).
        expect(screen.queryByTestId('narrative-overview')).toBeNull();
        expect(screen.queryByTestId('narrative-open-card')).toBeNull();
    });

    it('narrows the classic pane to the chapter the rail row names', () => {
        const chapters = fixtureView().chapters;
        const { container } = mount(classicFrame(), { panel: 'narrative', ref: chapters[1].id });

        expect(container.querySelectorAll('.sv-chapter-row')).toHaveLength(1);
        expect(paneTitles(container)).toContain('Narrative');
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
});

describe('StoryView — the classic `chapters` panel is untouched on both lanes', () => {
    it('renders the records panel for the `chapters` selection on the prose lane', () => {
        const { container } = mount(proseFrame(), { panel: 'chapters' });

        expect(container.querySelector('.sv-chapters')).toBeTruthy();
        expect(container.querySelectorAll('.sv-chapter-row')).toHaveLength(4);
        // The heading here is the `chapters` panel's own: the rail row above it says `Chapters`, and the pane agrees
        // — the two names belong to two rows, and neither borrows the other's (`Narrative` is the ③ row's
        // heading, and only the ③ route may print it).
        expect(paneTitles(container)).toContain('Chapters');
        expect(container.querySelector('[data-testid="narrative-overview"]')).toBeNull();
    });

    it('renders the same records panel for the `chapters` selection on the classic lane', () => {
        const { container } = mount(classicFrame(), { panel: 'chapters' });

        expect(container.querySelectorAll('.sv-chapter-row')).toHaveLength(4);
        expect(paneTitles(container)).toContain('Chapters');
        // The classic book's ③ row and its `chapters` row open the SAME records (T3's pin #7), and the difference
        // between the two routes is the heading, which names the row the Author clicked.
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
            // completion surfaces (L-25b).
            expect(label).not.toContain('→');
            expect(container.querySelector('.sv-lock-statement')?.textContent).toBe(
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
                'It deleted 2 Ideas tray rows. “Open Narrative from the Summary and contracts” on the Narrative pane is the verb that finishes the handoff (L-25a / D-72).'
        );
    });
});

describe('StoryView — the ③ Seed row opens the phrase’s own copied text', () => {
    it('shows the Seed the Start copied — Summary plus contracts — read-only, with the compiled arm only', () => {
        const { container } = mount(proseFrame(), { panel: 'narrative', ref: phraseSeedRef() });

        // THE SEED PANE IS THE WHOLE CONTENT AREA: the phrase's overview and the phase controls describe its output,
        // and the Author is reading its input (U-25).
        expect(screen.getByTestId('phrase-seed-pane')).toBeTruthy();
        expect(paneTitles(container)).toContain('Narrative · Seed');
        expect(screen.queryByTestId('narrative-overview')).toBeNull();
        expect(screen.getByTestId('phrase-seed-state').textContent).toBe('started');
        // THE SOURCE IS THE SIGN-OFF'S OWN PACKAGE (T10): the Seed carries the accepted Summary the lock froze AND
        // every chapter contract. Crediting Phrase ① ALONE with the prose's source is the R12 defect one phrase over,
        // and naming the contracts alone under-states the text the Critic verifies each chapter against. `seed_chars`
        // here is the fixture's own true length (377), so the number cannot be a pane-invented constant.
        expect(screen.getByTestId('phrase-seed-chars').textContent).toBe(
            'Narrative started on its own Seed: these 377 characters, copied once at Start — the Seed its Plotlines sign-off composed: the accepted Summary, then every chapter’s contract in order, one entry per contract.'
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
        // ONE ARM ONLY (T3's pin #5): the route has no `custom` body, so the paste form is not offered at all.
        expect(screen.queryByTestId('phrase-seed-custom-open')).toBeNull();
        expect(screen.queryByTestId('phrase-seed-custom-text')).toBeNull();
        expect(screen.getByTestId('phrase-seed-oneway')).toBeTruthy();
    });

    it('offers the phrase its own words when it has not been opened, and sends the compiled arm', async () => {
        const { calls } = mount(readyFrame(), { panel: 'narrative', ref: phraseSeedRef() });

        expect(screen.getByTestId('phrase-seed-state').textContent).toBe('ready to open');
        // THE SENTENCE IS THE OPEN CARD'S, word for word: two panes, one press, one account of what it does.
        expect(screen.getByTestId('phrase-seed-note').textContent).toBe(
            'Opening Narrative composes this phrase’s Seed out of its Plotlines sign-off — the accepted Summary that sign-off froze, then every chapter’s contract, in chapter order — and writes one chapter entry per chapter the contracts declare, each expanded into full prose beat for beat, so the Seed the prose is written from carries the Overview AND the contracts; the Critic verifies every chapter against that whole Seed, so the prose has to hold the beats in order, the guardrails exactly, and the active-voice story format (L-25a, D-72). The plotlines are signed off, so this press only opens the phrase and moves the loop’s pointer into phase 3. There is no brief of your own to type: this phrase has the compiled arm only.'
        );
        const button = screen.getByTestId('phrase-seed-compiled');

        expect(button.textContent).toBe('Open Narrative from the Summary and contracts');
        expect(button.hasAttribute('disabled')).toBe(false);

        fireEvent.click(button);
        await Promise.resolve();

        expect(calls.startPhrase).toEqual([['s1', 'narrative', { source: 'compiled' }]]);
    });

    it('says a classic-lane book has no Narrative phrase, rather than waiting for a Start that never comes', () => {
        mount(classicFrame(), { panel: 'narrative', ref: phraseSeedRef() });

        expect(screen.getByTestId('phrase-seed-state').textContent).toBe('no Narrative phrase');
        expect(screen.getByTestId('phrase-seed-refusal').textContent).toBe(
            'This Story signs its Plotlines on the classic lane, so phase 3 is the classic chapters pipeline — the accept promised no Narrative start, and the Chapters pane is that phase’s surface.'
        );
        expect(screen.getByTestId('phrase-seed-compiled').hasAttribute('disabled')).toBe(true);
        // No paste arm here either: the phrase does not have one, gate or no gate.
        expect(screen.queryByTestId('phrase-seed-custom-open')).toBeNull();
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
