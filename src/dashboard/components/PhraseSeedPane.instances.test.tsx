// SEED PICKER (2026-12-01) — THE SEED PANE'S VISIBLE SOURCE PICKER, AND WHAT PICKING ONE DOES.
//
// The Author's report: standing on a Summary's Seed in the Plotlines rail, the pane said "Write the Seed for
// plotlines…" and hinted "Other ways to seed this Plotlines: copy a Seed that already exists", with NO dropdown in
// sight — the select lived inside a `<details>` that opened only after a pick nobody could make. The requirement:
// list ALL started phrases, status-labelled, a clean/signed-off Summary first, and FILL the seed field for review
// when one is picked (never start on the pick itself).
//
// Five rules are pinned here, on the pane the Author actually sees:
//
//   1. THE PICKER IS VISIBLE — the primary branch renders the labelled select with no disclosure click, and the old
//      `phrase-seed-alternatives` area is not on this path at all;
//   2. THE OPTIONS ARE EVERY OTHER STARTED PHRASE, in `allPhraseSeedCandidates` order (Summary first, signed off
//      first), each printed as `kind · label — state`; the row under the cursor is never an option;
//   3. PICKING READS, IT DOES NOT START — the select calls `loadPhraseSeedText(storyId, key, phraseId)` and puts the
//      answer in the field; no start verb and no `submitPhraseSeed` is called;
//   4. AN UNCHANGED FIELD STARTS AS THE PHRASE (`{source:'phrase', from_phrase_id}` — lineage kept), and ONE EDIT
//      turns the same press into the Author's own Seed (`{source:'custom', text}`);
//   5. THE READ'S THREE FAILURES KEEP THE FIELD — loading shuts the Start, an empty answer and a rejected read say
//      so quietly, and neither erases what the Author had typed.
import { describe, expect, it } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/react';

import { PhraseSeedPane } from './PhraseSeedPane';
import { ALL_STORY_PHRASES, phraseInstanceSpec } from './story-nav';
import { fixtureActions, fixturePhrase, fixturePhraseInstances, fixtureView } from '../testing/story-fixtures';
import type { StoryPhraseSpec } from './story-nav';
import type { PhraseInstanceRow } from '../api';
import type { StorySeedActions, StoryViewData } from './story-contract';

/** The kind the platform starts from a copied Seed. */
const PLOTLINES: StoryPhraseSpec = ALL_STORY_PHRASES.find((row) => row.key === 'plotlines')!;
/** The tree's root kind, whose Seed comes from outside the tree. */
const SUMMARY: StoryPhraseSpec = ALL_STORY_PHRASES.find((row) => row.key === 'summary')!;

const ROWS = fixturePhraseInstances();

/** The text each fixture row hands on — the answer `loadPhraseSeedText` gives unless a test overrides it. */
const LOADED: Record<string, string> = {
    ph_summary_1: '## Premise\nThe compiled Overview of Summary 1.',
    ph_summary_2: 'Summary 2 is open, and its text is still moving.',
    ph_plotlines_1: 'Chapter 1 of the salt road.',
    ph_plotlines_2: 'Chapter 1 of the second salt road.',
    ph_plotlines_3: 'Chapter 1 of the third salt road.'
};

/**
 * A grouped book with a compiled Overview and a Plotlines phrase nobody has started yet.
 *
 * SEED PICKER (2026-12-01b) — the instance list is a first-class parameter here, because the pane now distinguishes
 * its three wire states: `instances: null` is "the read has not landed", `instances: []` is a landed answer with no
 * rows, and `instancesError` is the read's failure sentence. `undefined` keeps the fixture family.
 */
function seedView(
    over: {
        started?: boolean;
        compiled?: boolean;
        instances?: PhraseInstanceRow[] | null;
        instancesError?: string;
    } = {}
): StoryViewData {
    return {
        ...fixtureView({
            phrase: fixturePhrase(),
            phraseInstances: over.instances === undefined ? ROWS : over.instances,
            activePhraseId: 'ph_summary_1'
        }),
        ...(over.instancesError === undefined ? {} : { phraseInstancesError: over.instancesError }),
        plotlines_mode: 'groups',
        phrase_started: { summary: true, plotlines: over.started === true },
        summary_compiled: over.compiled !== false
    };
}

/** The placeholder the select shows when there is at least one candidate to pick. */
const SOURCE_PLACEHOLDER = 'Take the Seed from another phrase…';

function mount(
    view: StoryViewData,
    phrase: StoryPhraseSpec = PLOTLINES,
    options: {
        withActions?: boolean;
        /** Replace the read for one case (empty answer, rejection, a deferred promise). */
        load?: (storyId: string, phraseKey: string, phraseId: string) => Promise<string> | string;
    } = {}
) {
    const fixture = fixtureActions();
    const load =
        options.load ?? ((_: string, __: string, id: string) => LOADED[id] ?? '');
    // The read is NOT a member of `StoryActions` (it is the pane's own widened verb — `StorySeedTextActions`), so the
    // fixture has no recorder for it; this wrapper is the recorder, and the assertions below read its argument list
    // exactly like every other verb's (`calls.loadPhraseSeedText`).
    const actions: StorySeedActions = {
        ...fixture.actions,
        loadPhraseSeedText: (storyId: string, key: string, id: string) => {
            (fixture.calls.loadPhraseSeedText ??= []).push([storyId, key, id]);

            return load(storyId, key, id);
        }
    };

    const rendered = render(
        <PhraseSeedPane
            view={view}
            actions={options.withActions === false ? {} : actions}
            phrase={phrase}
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
        calls: fixture.calls,
        find,
        absent: (testId: string): boolean => rendered.container.querySelector(`[data-testid="${testId}"]`) === null
    };
}

/** The picker's options as `[value, text]` pairs — the whole R4 gate in one assertion. */
function sourceOptions(find: (testId: string) => HTMLElement): Array<[string, string]> {
    return Array.from(find('phrase-seed-source').querySelectorAll('option')).map((option) => [
        option.value,
        option.textContent ?? ''
    ]);
}

describe('PhraseSeedPane — the visible Seed picker (SEED PICKER, R4)', () => {
    it('shows the picker with no disclosure click, every started phrase status-labelled and Summary first', () => {
        const { find, absent, calls } = mount(seedView());

        // R2 — THE FIX ITSELF, AND NOW THE WHOLE LEAF: the select is in the DOM on the frame the Author opens, with
        // no visible label and no note. Its aria-label names it, and the collapsed area that used to hide it is not
        // on this path. A test that clicked a `<details>` first would pass on the broken desk.
        expect(find('phrase-seed-source')).toBeTruthy();
        expect(absent('phrase-seed-alternatives')).toBe(true);
        expect(find('phrase-seed-source').getAttribute('aria-label')).toBe('Take the Seed from another phrase');
        // R2.1 — THE DROPDOWN SITS ABOVE THE FIELD. The Author chooses a source, reviews the text it fills, then
        // presses the one Start.
        expect(
            find('phrase-seed-source').compareDocumentPosition(find('phrase-seed-custom-text')) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).not.toBe(0);

        // THE OPTIONS: the placeholder, then every started row EXCEPT the one under the cursor, in the picker's own
        // order — Summary 1 (signed off) before Summary 2 (open), then the Plotlines rows. The status is in the text
        // because two rows can share a kind and the difference that matters is what state they are in.
        expect(sourceOptions(find)).toEqual([
            ['', SOURCE_PLACEHOLDER],
            ['ph_summary_1', 'Summary · Summary 1 — signed off'],
            ['ph_summary_2', 'Summary · Summary 2 — open'],
            ['ph_plotlines_1', 'Plotlines · Plotlines 1 — open'],
            ['ph_plotlines_2', 'Plotlines · Plotlines 2 — open'],
            ['ph_plotlines_3', 'Plotlines · Plotlines 3 — open']
        ]);
        // R2.2 — THE STATIC PICK NOTE IS GONE. The fill is the feedback, and the select's aria-label says what it is.
        expect(absent('phrase-seed-source-note')).toBe(true);
        expect(absent('phrase-seed-source-loaded')).toBe(true);
        expect(absent('phrase-seed-source-loading')).toBe(true);
        expect(absent('phrase-seed-source-pending')).toBe(true);
        expect(absent('phrase-seed-source-empty')).toBe(true);
        expect(absent('phrase-seed-source-error')).toBe(true);

        // NOTHING IS READ OR STARTED BY RENDERING.
        expect(calls.loadPhraseSeedText).toBeUndefined();
        expect(calls.startPhrase).toBeUndefined();
        expect(calls.submitPhraseSeed).toBeUndefined();
    });

    it('fills the field from the picked phrase, then starts from it unchanged with `from_phrase_id`', async () => {
        const { find, absent, calls } = mount(seedView());

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_1' } });

        // R5 — THE PICK IS A READ. The row id, the kind and the story are the exact three arguments the read takes;
        // nothing was started, and the field is the ONLY thing that moves.
        await waitFor(() => expect(calls.loadPhraseSeedText).toEqual([['s1', 'summary', 'ph_summary_1']]));
        const field = find('phrase-seed-custom-text') as HTMLTextAreaElement;

        await waitFor(() => expect(field.value).toBe(LOADED.ph_summary_1 ?? ''));
        expect(calls.startPhrase).toBeUndefined();
        expect(calls.submitPhraseSeed).toBeUndefined();
        // R2.2 — no loaded paragraph: the filled field is the feedback, and the picker's value still names the row.
        expect(absent('phrase-seed-source-loaded')).toBe(true);
        expect((find('phrase-seed-source') as HTMLSelectElement).value).toBe('ph_summary_1');
        // The press now NAMES what it will copy, because the field still holds that phrase's text.
        expect(find('phrase-seed-custom-submit').textContent).toBe('Start Plotlines from Summary · Summary 1');
        expect(find('phrase-seed-custom-submit').getAttribute('title')).toBe(
            'Start this phrase on the Seed Summary · Summary 1 already carries — copied whole into the new phrase as its own Seed (D-72).'
        );

        fireEvent.click(find('phrase-seed-custom-submit'));

        // R5 — UNCHANGED MEANS THE PHRASE ARM: the route copies that instance's compiled result and records the
        // lineage (`from_phrase_id`), exactly the body the old relabelled copy button sent.
        expect(calls.startPhrase).toEqual([['s1', 'plotlines', { source: 'phrase', from_phrase_id: 'ph_summary_1' }]]);
        expect(calls.submitPhraseSeed).toBeUndefined();
    });

    it('sends the Author’s own text after one edit — the same press, the custom arm', async () => {
        const { find, absent, calls } = mount(seedView());

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_2' } });
        const field = find('phrase-seed-custom-text') as HTMLTextAreaElement;

        await waitFor(() => expect(field.value).toBe(LOADED.ph_summary_2 ?? ''));
        // The label says "this Seed" again — the field is no longer that row's text, and the button may not claim it.
        fireEvent.change(field, { target: { value: 'six chapters of my own, no frame story' } });

        expect(find('phrase-seed-custom-submit').textContent).toBe('Start Plotlines from this Seed');
        expect(absent('phrase-seed-source-loaded')).toBe(true);

        fireEvent.click(find('phrase-seed-custom-submit'));

        // R5 — EDITED MEANS `source:'custom'`: the Author now owns the bytes, so the Start writes no lineage and the
        // generic desk verb (which may write a first Summary's premise) is the one that presses.
        expect(calls.submitPhraseSeed).toEqual([
            ['s1', 'plotlines', { source: 'custom', text: 'six chapters of my own, no frame story' }]
        ]);
        expect(calls.startPhrase).toBeUndefined();
    });

    it('never offers the row under the cursor, whatever the kind it names', () => {
        // The pane opened on `ph_plotlines_1`: seeding a phrase from its own row would be a re-seed, and D-72 says a
        // copied Seed never moves.
        const { find } = mount(
            seedView(),
            { ...phraseInstanceSpec(ROWS[1]), key: 'narrative', number: 3, label: 'Narrative 1' }
        );

        expect(sourceOptions(find).map((option) => option[0])).toEqual([
            '',
            'ph_summary_1',
            'ph_summary_2',
            'ph_plotlines_2',
            'ph_plotlines_3'
        ]);
    });

    it('starts from a picked phrase on a book with no compiled Summary — the picker never borrowed the compiled gate', async () => {
        // No compiled Overview: the retired compiled press used to be shut here and say why. R2.2 removed that press
        // from the unstarted leaf; the picker is the way to seed from another phrase, and its own gate is the
        // candidate list plus the start verb, never the Summary's flag.
        const { find, absent, calls } = mount(seedView({ compiled: false }));

        expect(absent('phrase-seed-compiled')).toBe(true);
        expect(absent('phrase-seed-refusal')).toBe(true);
        expect(absent('phrase-seed-note')).toBe(true);
        expect(calls.startPhrase).toBeUndefined();

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_1' } });
        await waitFor(() => expect((find('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe(LOADED.ph_summary_1 ?? ''));
        fireEvent.click(find('phrase-seed-custom-submit'));

        // The picked press answers the ROUTE's phrase arm, whose only precondition is the candidate list's own
        // (the row has text), never the compiled Summary's flag — so it goes out on a book with nothing compiled.
        expect(calls.startPhrase).toEqual([['s1', 'plotlines', { source: 'phrase', from_phrase_id: 'ph_summary_1' }]]);
    });

    it('leaves no second copy press on the unstarted leaf, even after a pick (R2.2)', async () => {
        // The compiled arm used to sit beside the field; the requirement replaced it with the dropdown as the way to
        // seed from another phrase. The pick fills the one field, and the one Start is the only press.
        const { find, absent, calls } = mount(seedView());

        expect(absent('phrase-seed-compiled')).toBe(true);
        expect(absent('phrase-seed-refusal')).toBe(true);

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_1' } });
        await waitFor(() => expect((find('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe(LOADED.ph_summary_1 ?? ''));

        expect(absent('phrase-seed-compiled')).toBe(true);
        expect(absent('phrase-seed-refusal')).toBe(true);
        expect(calls.startPhrase).toBeUndefined();
        expect(calls.submitPhraseSeed).toBeUndefined();
    });

    it('opens the root kind onto the workspace too, with the Summary’s own rows as candidates', () => {
        // WORKSPACE (2026-11-29) — a Summary may start from a Plotline's Seed exactly as a Plotline starts from a
        // Summary's. The picker is the same select; only the heading and the pressed verb differ. The book is
        // name-only for the Summary (no Summary row has started), or this leaf would be the receipt branch, which has
        // no field for a pick to fill.
        const base = fixtureView({
            phrase: fixturePhrase(),
            phraseInstances: ROWS.filter((row) => row.key !== 'summary'),
            activePhraseId: 'ph_summary_1'
        });
        const { find, calls } = mount(
            {
                ...base,
                plotlines_mode: 'groups',
                phrase_started: { summary: false, plotlines: false },
                summary_compiled: false
            },
            SUMMARY
        );

        expect(sourceOptions(find)).toEqual([
            ['', SOURCE_PLACEHOLDER],
            ['ph_plotlines_1', 'Plotlines · Plotlines 1 — open'],
            ['ph_plotlines_2', 'Plotlines · Plotlines 2 — open'],
            ['ph_plotlines_3', 'Plotlines · Plotlines 3 — open']
        ]);
        // The select offers the read; nothing is sent until the Author presses one.
        expect(calls.loadPhraseSeedText).toBeUndefined();
        expect(calls.startPhrase).toBeUndefined();
    });

    it('says so quietly when no other phrase has started yet, through the placeholder and a disabled select', () => {
        // A LANDED read with no rows (`[]`), on the row under the cursor: the feature must still be VISIBLE (the report
        // was about an invisible control), so the select stays on screen with the empty state in its placeholder
        // option and no paragraph underneath (R2.2 removed that paragraph).
        const { find, absent } = mount(seedView({ instances: [] }), phraseInstanceSpec(ROWS[1]));

        expect(sourceOptions(find)).toEqual([['', 'No other started phrases yet']]);
        expect((find('phrase-seed-source') as HTMLSelectElement).disabled).toBe(true);
        // The retired paragraph and the other list states are absent.
        expect(absent('phrase-seed-source-empty')).toBe(true);
        expect(absent('phrase-seed-source-pending')).toBe(true);
        expect(absent('phrase-seed-source-error')).toBe(true);
    });

    it('says the list is still being read through the placeholder and keeps the select disabled', () => {
        // `phraseInstances: null` is `state.ts`'s "not heard yet" (`story-contract.phraseInstancesRead` is false). The
        // pane may not claim the workspace is empty, and the select is on screen but disabled with the pending state
        // in its placeholder.
        const { find, absent } = mount(seedView({ instances: null }));

        expect(sourceOptions(find)).toEqual([['', 'Reading other phrases…']]);
        expect((find('phrase-seed-source') as HTMLSelectElement).disabled).toBe(true);
        expect(absent('phrase-seed-source-pending')).toBe(true);
        expect(absent('phrase-seed-source-empty')).toBe(true);
        expect(absent('phrase-seed-source-error')).toBe(true);
    });

    it('prints one failed-read line and never pretends the workspace is empty', () => {
        // The third state: `phraseInstancesError` is `state.ts:failureText`'s sentence for the failed instance read.
        // The pane prints that one compact line (the store's own words) and must NOT reach for “No other started
        // phrases yet.”.
        const { find, absent } = mount(
            seedView({ instances: null, instancesError: 'the instance route is offline' })
        );

        expect(find('phrase-seed-source-error').textContent).toBe(
            'Could not read other phrases: the instance route is offline'
        );
        expect((find('phrase-seed-source') as HTMLSelectElement).disabled).toBe(true);
        expect(sourceOptions(find)).toEqual([['', SOURCE_PLACEHOLDER]]);
        expect(absent('phrase-seed-source-pending')).toBe(true);
        expect(absent('phrase-seed-source-empty')).toBe(true);
    });

    it('keeps a stale but usable list selectable when a later read failed', () => {
        // A failure beside rows already in the frame: `state.ts` writes the error slot and keeps what it answered, and
        // a picker that vanished over a usable list would be the invisible-list defect again. The error is stated, the
        // select stays usable, and the empty state is still not printed.
        const { find, absent } = mount(
            seedView({ instances: ROWS, instancesError: 'the refresh failed' })
        );

        expect(find('phrase-seed-source-error').textContent).toBe(
            'Could not read other phrases: the refresh failed'
        );
        expect((find('phrase-seed-source') as HTMLSelectElement).disabled).toBe(false);
        expect(sourceOptions(find)).toHaveLength(6);
        expect(sourceOptions(find)[0]).toEqual(['', SOURCE_PLACEHOLDER]);
        expect(absent('phrase-seed-source-pending')).toBe(true);
        expect(absent('phrase-seed-source-empty')).toBe(true);
    });

    it('renders no select where the shell wires no read — a control whose answer nobody can fetch', () => {
        // U-16, the read's half: the field stays (it has its own verb), but the select is gone rather than a control
        // that would fill the field with nothing. R2.2 removed the separate compiled press from this leaf.
        const { absent, find } = mount(seedView(), PLOTLINES, { withActions: false });

        expect(absent('phrase-seed-source')).toBe(true);
        expect(absent('phrase-seed-compiled')).toBe(true);
        expect(absent('phrase-seed-refusal')).toBe(true);
        expect((find('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(true);
        expect(find('phrase-seed-custom-refusal').textContent).toBe(
            'The phrase start route is not available in this shell.'
        );
    });
});

describe('PhraseSeedPane — the pick-read’s three failures (SEED PICKER, R5)', () => {
    it('shuts the Start while the read is out, and drops the guard when the text lands', async () => {
        let settle: ((value: string) => void) | undefined;

        const { find, absent } = mount(seedView(), PLOTLINES, {
            load: () =>
                new Promise<string>((resolve) => {
                    settle = resolve;
                })
        });

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_1' } });

        // THE FLIGHT: the one press is inert because the field is about to be replaced — a press here would start on
        // a draft the Author did not mean. R2.2 removed the "Reading …" paragraph; the disabled button and its title
        // are the state now.
        expect(absent('phrase-seed-source-loading')).toBe(true);
        expect((find('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(true);
        expect(find('phrase-seed-custom-submit').getAttribute('title')).toBe(
            'Reading that phrase’s text — the press is shut until the field holds it.'
        );

        settle!('## Premise\nThe compiled Overview of Summary 1.');

        await waitFor(() =>
            expect((find('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe(
                '## Premise\nThe compiled Overview of Summary 1.'
            )
        );
        expect(absent('phrase-seed-source-loaded')).toBe(true);
        expect((find('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(false);
    });

    it('answers an empty read with a quiet line and leaves the field exactly as it was', async () => {
        const { find, calls } = mount(seedView(), PLOTLINES, { load: () => '' });

        fireEvent.change(find('phrase-seed-custom-text'), { target: { value: 'a draft of my own' } });
        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_2' } });

        await waitFor(() => expect(find('phrase-seed-source-error')).toBeTruthy());

        expect(find('phrase-seed-source-error').textContent).toBe(
            'Summary · Summary 2 has no text to hand on yet — nothing was loaded, and this field is unchanged.'
        );
        // R5 — A FAILED READ IS NOT PERMISSION TO CLEAR THE AUTHOR'S DRAFT.
        expect((find('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe('a draft of my own');
        // And no press can claim the row: the field does not hold its text, so the submit is still the custom one.
        expect(find('phrase-seed-custom-submit').textContent).toBe('Start Plotlines from this Seed');
        expect(calls.loadPhraseSeedText).toEqual([['s1', 'summary', 'ph_summary_2']]);
    });

    it('prints the server’s sentence when the read rejects, and keeps the draft', async () => {
        const { find, absent } = mount(seedView(), PLOTLINES, {
            load: () => Promise.reject(new Error('the phrase row is not readable'))
        });

        fireEvent.change(find('phrase-seed-custom-text'), { target: { value: 'a draft of my own' } });
        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_1' } });

        await waitFor(() => expect(find('phrase-seed-source-error')).toBeTruthy());

        // L-13 — the server's own words, quoted rather than rewritten.
        expect(find('phrase-seed-source-error').textContent).toBe(
            'Could not read Summary · Summary 1: the phrase row is not readable'
        );
        expect((find('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe('a draft of my own');
        // The loading line is gone with the answer, and the Start is live again on the draft.
        expect(absent('phrase-seed-source-loading')).toBe(true);
        expect((find('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(false);
    });

    it('lets a second pick supersede a slow first read — the field never holds the wrong row’s text', async () => {
        // Two reads, the FIRST answering LAST. The token guard is the only thing that keeps the field on the row the
        // Author is pointing at, and a select they changed twice is exactly this frame.
        const first: Array<(value: string) => void> = [];
        const { find, absent } = mount(seedView(), PLOTLINES, {
            load: (_storyId, _key, id) =>
                new Promise<string>((resolve) => {
                    if (id === 'ph_summary_1') {
                        first.push(resolve);

                        return;
                    }

                    resolve(LOADED.ph_summary_2 ?? '');
                })
        });

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_1' } });
        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_2' } });

        await waitFor(() =>
            expect((find('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe(LOADED.ph_summary_2 ?? '')
        );

        // The stale answer arrives now; it may not write.
        first.forEach((resolve) => resolve('STALE TEXT FROM SUMMARY 1'));

        await waitFor(() =>
            expect((find('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe(LOADED.ph_summary_2 ?? '')
        );
        // R2.2 — no loaded paragraph: the button names the row whose text the field still holds.
        expect(absent('phrase-seed-source-loaded')).toBe(true);
        expect(find('phrase-seed-custom-submit').textContent).toBe('Start Plotlines from Summary · Summary 2');
    });
});
