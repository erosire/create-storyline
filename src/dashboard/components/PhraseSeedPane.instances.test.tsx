// S2 (2026-11-29) + WORKSPACE (2026-11-29) — THE SEED PANE PICKS WHICH PHRASE'S TEXT THE NEXT PHRASE COPIES.
//
// On a book that has branched, "start Phrase ② from the compiled Summary" is no longer one press: the Summary has become
// several, and each may have its own compiled result. The Author's words for the move — "from Summary 1, Plotline 1" —
// need a control that says WHICH Seed is copied, so the pane keeps a seed-source picker and the start body keeps
// `from_phrase_id` (AC3 + AC5). The WORKSPACE upgrade changed WHICH rows the picker may name: a Seed is now any phrase's
// text in this workspace, so the candidate list is EVERY OTHER STARTED INSTANCE of ANY kind (`story-contract.
// phraseSeedCandidates`) — an open Summary and a sibling Plotlines row are both legitimate sources, and only a phrase's
// OWN row is excluded, because seeding a phrase from itself would move a Seed that D-72 says never moves.
// Four rules are pinned here:
//
//   1. THE OPTIONS ARE EVERY OTHER STARTED ROW IN THE WORKSPACE, whatever its kind, plus the Story's own compiled
//      result as the default. The desk does not pre-filter by what the route is thought to prefer; the rail's
//      "+ new phrase" form reads the same rule, so the two surfaces cannot offer different parents for one book.
//   2. THE RAIL'S PRESS PRESELECTS, AND THE Author's OWN PICK WINS. The rail's "+ from this Seed" arrives as `seedFrom`;
//      a pick in the select is local and only ever overrides it — a re-render from the rail may not overwrite a choice
//      the Author just made in this control.
//   3. THE BUTTON LABELS THE SEED. "The compiled Summary" is not one thing on a branched book, so the label names the
//      instance whose text is about to be copied, and the payload is `{source:'phrase', from_phrase_id}` — the route's
//      phrase arm, never a body carrying two arms' keys.
//   4. NO PHRASE IS ITS OWN SOURCE. The row under the cursor is never an option, at any kind — including the root
//      kind, whose pane now offers the picker too, because the workspace's other phrases are its upstream.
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
    it("offers this Story's own compiled result plus every other started phrase in the workspace", () => {
        const { find } = mount(seedView());

        // EXACT, and the point of the workspace rule: the default option is the arm the desk has always had, and the
        // rows below it are EVERY started instance that is not the one under the cursor — the open `Summary 2` and the
        // sibling Plotlines rows included, because a Seed is now any phrase's text in this workspace, not only the
        // compiled result of an upstream kind. A row's label still says which of them carry a compiled vector, so the
        // Author can tell a compiled hand-off from a plain copy of text.
        expect(sourceOptions(find)).toEqual([
            ['', "this Story's own compiled result"],
            ['ph_summary_1', 'Summary 1'],
            ['ph_summary_2', 'Summary 2'],
            ['ph_plotlines_1', 'Plotlines 1 — seed ab12cd3'],
            ['ph_plotlines_2', 'Plotlines 2 — seed ab12cd3'],
            ['ph_plotlines_3', 'Plotlines 3 — seed 9f8e7d6'],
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
        // A shut control that nobody pressed sent nothing, and the pane still offers the pick — of EVERY other started
        // row, not just an upstream kind — rather than going blank.
        expect(calls.startPhrase ?? []).toEqual([]);
        expect(sourceOptions(find).map((option) => option[0])).toEqual([
            '',
            'ph_summary_1',
            'ph_summary_2',
            'ph_plotlines_1',
            'ph_plotlines_2',
            'ph_plotlines_3',
        ]);

        // A picked instance is the route's PHRASE arm, whose only precondition the candidate list already applied
        // (`startCompiled` says so): the press goes out even though this Story's own Overview was never compiled, and
        // the body names the row it copies rather than the flag the compiled arm reads.
        const withPick = mount(seedView({ compiled: false }), PLOTLINES, { seedFrom: 'ph_summary_1' });

        fireEvent.click(withPick.find('phrase-seed-compiled'));

        expect(withPick.calls.startPhrase).toEqual([
            ['s1', 'plotlines', { source: 'phrase', from_phrase_id: 'ph_summary_1' }]
        ]);
    });

    it('opens the root kind onto the workspace too, and never an instance as its own parent', () => {
        const { calls, find } = mount(seedView(), SUMMARY);

        // WORKSPACE (2026-11-29) — a Summary used to render no select at all, because the rule above it said its Seed
        // could only come from outside the tree. The upgrade reversed that: a Seed is any phrase's text in this
        // workspace, so a Summary may start from a Plotline's Seed exactly as a Plotline starts from a Summary's. The
        // "no pick" option is the Author's own text rather than a compiled result this kind does not have.
        expect(sourceOptions(find)).toEqual([
            ['', 'a Seed you write yourself'],
            ['ph_summary_1', 'Summary 1'],
            ['ph_summary_2', 'Summary 2'],
            ['ph_plotlines_1', 'Plotlines 1 — seed ab12cd3'],
            ['ph_plotlines_2', 'Plotlines 2 — seed ab12cd3'],
            ['ph_plotlines_3', 'Plotlines 3 — seed 9f8e7d6'],
        ]);
        // The select offers the copy; nothing is sent until the Author presses one.
        expect(calls.startPhrase ?? []).toEqual([]);

        // An INSTANCE pane excludes its OWN row from the candidates, whatever the kinds involved: seeding a phrase
        // from the very instance under the cursor would be a re-seed, and D-72 says a copied Seed never moves.
        // The pane opened on a Plotlines row that is starting the PROSE phrase next: `number: 3` is the narrative
        // kind's catalog rung (the order the list is sorted by), and `id` stays the PLOTLINES row the Author is on.
        const pane = mount(seedView(), {
            ...phraseInstanceSpec(ROWS[1]),
            key: 'narrative',
            number: 3,
            label: 'Narrative 1'
        });

        // Every started row EXCEPT the one under the cursor — `ph_plotlines_1` here, a row the old lineage rule would
        // have refused anyway as a sibling, and the Summary rows this rule now admits in sorted kind order.
        expect(sourceOptions(pane.find).map((option) => option[0])).toEqual([
            '',
            'ph_summary_1',
            'ph_summary_2',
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
