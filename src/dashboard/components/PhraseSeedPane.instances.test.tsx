// S2 (2026-11-29) — THE SEED PANE PICKS WHICH INSTANCE'S COMPILED RESULT THE NEXT PHRASE COPIES.
//
// On a book that has branched, "start Phrase ② from the compiled Summary" is no longer one press: the Summary has become
// several, and each may have its own compiled result. The Author's words for the move — "from Summary 1, Summary 2,
// users can sample out Plotline 1, Plotline 2" — need a control that says WHICH Seed is copied, so the pane gains a
// seed-source picker and the start body gains `from_phrase_id` (AC3 + AC5). Four rules are pinned here:
//
//   1. THE OPTIONS ARE THE UPSTREAM ROWS WITH A COMPILED RESULT TO HAND ON (`story-contract.phraseSeedCandidates`):
//      signed off, or themselves seeded from a compiled result. The open `Summary 2` is NOT an option, so the desk never
//      offers a Seed the route would refuse — and the list is the same rule the rail's "+ new phrase" form uses, so the
//      two surfaces cannot offer different parents for one book.
//   2. THE RAIL'S PRESS PRESELECTS, AND THE Author's OWN PICK WINS. The rail's "+ from this Seed" arrives as `seedFrom`;
//      a pick in the select is local and only ever overrides it — a re-render from the rail may not overwrite a choice
//      the Author just made in this control.
//   3. THE BUTTON LABELS THE SEED. "The compiled Summary" is not one thing on a branched book, so the label names the
//      instance whose text is about to be copied, and the payload is `{source:'phrase', from_phrase_id}` — the route's
//      phrase arm, never a body carrying two arms' keys.
//   4. A ROOT KIND OFFERS NOTHING. A Summary has nothing upstream, so its Seed is pasted; the pane renders no select
//      rather than an empty one, and an instance's own row is never a candidate for itself.
import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

import { PhraseSeedPane } from './PhraseSeedPane';
import { ALL_STORY_PHRASES, phraseInstanceSpec } from './story-nav';
import { fixtureActions, fixturePhrase, fixturePhraseInstances, fixtureView } from '../testing/story-fixtures';
import type { StoryPhraseSpec } from './story-nav';
import type { StoryViewData } from './story-contract';

/** The kind the platform starts from a copied Seed. */
const PLOTLINES: StoryPhraseSpec = ALL_STORY_PHRASES.find((row) => row.key === 'plotlines')!;
/** The tree's root kind, whose Seed comes from outside the tree. */
const SUMMARY: StoryPhraseSpec = ALL_STORY_PHRASES.find((row) => row.key === 'summary')!;

const ROWS = fixturePhraseInstances();

/** A grouped book with a compiled Overview and a Plotlines phrase nobody has started yet. */
function seedView(over: { started?: boolean; compiled?: boolean } = {}): StoryViewData {
    return {
        ...fixtureView({ phrase: fixturePhrase(), phraseInstances: ROWS, activePhraseId: 'ph_summary_1' }),
        plotlines_mode: 'groups',
        phrase_started: { summary: true, plotlines: over.started === true },
        summary_compiled: over.compiled !== false
    };
}

function mount(
    view: StoryViewData,
    phrase: StoryPhraseSpec = PLOTLINES,
    props: { seedFrom?: string; withActions?: boolean } = {}
) {
    const { actions, calls } = fixtureActions();
    const rendered = render(
        <PhraseSeedPane
            view={view}
            actions={props.withActions === false ? {} : actions}
            phrase={phrase}
            {...(props.seedFrom === undefined ? {} : { seedFrom: props.seedFrom })}
        />
    );

    // This RTL build gives `render()` no `screen` of its own, and a case that mounts twice would otherwise find two
    // pickers in `document.body` — so the queries are bound to THIS container.
    const find = (testId: string): HTMLElement => {
        const found = rendered.container.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

        if (found === null) throw new Error(`no [data-testid="${testId}"] in the Seed pane`);

        return found;
    };

    return {
        ...rendered,
        actions,
        calls,
        find,
        absent: (testId: string): boolean => rendered.container.querySelector(`[data-testid="${testId}"]`) === null
    };
}

/** The picker's options as `[value, text]` pairs — the whole AC3 gate in one assertion. */
/** The picker's options as `[value, text]` pairs, read from the render the caller holds. */
function sourceOptions(find: (testId: string) => HTMLElement): Array<[string, string]> {
    return Array.from(find('phrase-seed-source').querySelectorAll('option')).map((option) => [
        option.value,
        option.textContent ?? ''
    ]);
}

describe('PhraseSeedPane — the seed-source picker (AC3 / AC5)', () => {
    it('offers this Story’s own compiled result plus every upstream instance with one to hand on', () => {
        const { find } = mount(seedView());

        // EXACT. The default option is the arm the desk has always had; `Summary 1` is signed off, so its compiled
        // vector is a Seed. `Summary 2` is OPEN and its own Seed was pasted, so nothing compiled exists to copy — the
        // route would refuse it, and the desk does not offer a press it knows is a refusal.
        expect(sourceOptions(find)).toEqual([
            ['', "this Story's own compiled result"],
            ['ph_summary_1', 'Summary 1']
        ]);
        // The sentence that says what picking one does, so the control cannot read like a re-seed of the row above it.
        expect(find('phrase-seed-source-note').textContent).toContain(
            'Picking one starts a NEW phrase beside the ones you already have'
        );
        expect(find('phrase-seed-source-note').textContent).toContain(
            'the instance you picked stays exactly where it stands'
        );
    });

    it('takes the rail’s press as the preselection and names the Seed on the button', () => {
        // The rail's "+ from this Seed" press arrives as `seedFrom`; the select shows it, and the label says which
        // instance's text the press is about to copy.
        const { find } = mount(seedView(), PLOTLINES, { seedFrom: 'ph_summary_1' });

        expect((find('phrase-seed-source') as HTMLSelectElement).value).toBe('ph_summary_1');
        expect(find('phrase-seed-compiled').textContent).toBe('Start Plotlines from Summary 1');
    });

    it('starts the next instance with `from_phrase_id`, and leaves the row it copied alone', () => {
        const { calls, find } = mount(seedView(), PLOTLINES, { seedFrom: 'ph_summary_1' });

        fireEvent.click(find('phrase-seed-compiled'));

        // THE BODY IS THE ROUTE'S PHRASE ARM — one key, no `text`, no invented `vector_hash` (the list of clean
        // combinations of a Summary is U3's surface, and `seed_from_vector_hash` names the PARENT's own provenance).
        expect(calls.startPhrase).toEqual([['s1', 'plotlines', { source: 'phrase', from_phrase_id: 'ph_summary_1' }]]);
    });

    it('lets the Author’s own pick override the rail’s preselection, back to the Story’s compiled Overview', () => {
        const { calls, find } = mount(seedView(), PLOTLINES, { seedFrom: 'ph_summary_1' });

        // The pick is LOCAL state: the rail's prop keeps saying `ph_summary_1`, and the Author's choice wins anyway —
        // including the choice of the DEFAULT option, which is the pick a `''` value means.
        fireEvent.change(find('phrase-seed-source'), { target: { value: '' } });

        expect(find('phrase-seed-compiled').textContent).toBe('Start Plotlines from the compiled Summary');

        fireEvent.click(find('phrase-seed-compiled'));

        // The pre-instance arm exactly, so an unbranched book sends the body it always sent.
        expect(calls.startPhrase).toEqual([['s1', 'plotlines', { source: 'compiled' }]]);
    });

    it('keeps the compiled arm’s own gate, and starts anyway when a Seed source is picked', () => {
        // No compiled Overview: the default arm is shut (there is no text to copy) and says why.
        const { find, calls } = mount(seedView({ compiled: false }));

        expect((find('phrase-seed-compiled') as HTMLButtonElement).disabled).toBe(true);
        expect(find('phrase-seed-refusal').textContent).toContain('no compiled Summary');
        // A shut control that nobody pressed sent nothing, and the pane still offers the pick rather than going blank.
        expect(calls.startPhrase ?? []).toEqual([]);
        expect(sourceOptions(find).map((option) => option[0])).toEqual(['', 'ph_summary_1']);

        // A picked instance is the route's PHRASE arm, whose only precondition the candidate list already applied
        // (`startCompiled` says so): the press goes out even though this Story's own Overview was never compiled, and
        // the body names the row it copies rather than the flag the compiled arm reads.
        const withPick = mount(seedView({ compiled: false }), PLOTLINES, { seedFrom: 'ph_summary_1' });

        fireEvent.click(withPick.find('phrase-seed-compiled'));

        expect(withPick.calls.startPhrase).toEqual([
            ['s1', 'plotlines', { source: 'phrase', from_phrase_id: 'ph_summary_1' }]
        ]);
    });

    it('offers no picker for the root kind, and never an instance as its own parent', () => {
        const { calls, absent } = mount(seedView(), SUMMARY);

        // A Summary has nothing upstream: its Seed is the Author's paste, so a one-option select would be a control
        // that says nothing.
        expect(absent('phrase-seed-source')).toBe(true);
        expect(calls.startPhrase ?? []).toEqual([]);

        // An INSTANCE pane excludes its OWN row from the candidates, even where its kind is upstream of itself: seeding
        // a phrase from the very instance under the cursor would be a re-seed, and D-72 says a copied Seed never moves.
        // The pane opened on a Plotlines row that is starting the PROSE phrase next: `number: 3` is the narrative
        // kind's catalog rung (the order the candidate rule reads), and `id` stays the PLOTLINES row the Author is on.
        const pane = mount(seedView(), {
            ...phraseInstanceSpec(ROWS[1]),
            key: 'narrative',
            number: 3,
            label: 'Narrative 1'
        });

        // Every upstream row EXCEPT the one under the cursor: `ph_plotlines_1` is upstream of Narrative and has a
        // compiled result, and it is still not an option, because seeding it from itself would be a re-seed (D-72).
        expect(sourceOptions(pane.find).map((option) => option[0])).toEqual([
            '',
            'ph_summary_1',
            'ph_plotlines_2',
            'ph_plotlines_3'
        ]);
    });

    it('renders no picker where the shell wires no start verb', () => {
        // U-16 again: a control whose route the host has not bound is not a control.
        const { absent } = mount(seedView(), PLOTLINES, { seedFrom: 'ph_summary_1', withActions: false });

        expect(absent('phrase-seed-source')).toBe(true);
    });
});
