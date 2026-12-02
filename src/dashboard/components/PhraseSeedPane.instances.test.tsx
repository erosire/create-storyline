// SEED PICKER (2026-12-01) — THE SEED PANE'S VISIBLE SOURCE PICKER, AND WHAT PICKING ONE DOES.
//
// The Author's report: standing on a Summary's Seed in the Plotlines rail, the pane said "Write the Seed for
// plotlines…" and hinted "Other ways to seed this Plotlines: copy a Seed that already exists", with NO dropdown in
// sight — the select lived inside a `<details>` that opened only after a pick nobody could make. The requirement:
// list ALL started phrases, status-labelled, a clean/signed-off Summary first, and FILL the seed field for review
// when one is picked (never start on the pick itself).
//
// B4 (2026-12-02) — THE PICK IS NOW TWO CHOICES: WHICH PHRASE, AND WHICH CLEAN COMPILED VERSION of it. A source
// pick reads `GET …/phrases/:phraseId/versions`; the second select names one of the selectable versions, newest
// first, and choosing it fills the field with that version's text. The Start copies that exact version while the
// field still holds its text (`{source:'phrase', from_phrase_id, from_vector_hash}`), and ONE edit makes the same
// press the Author's own Seed (`{source:'custom', text}`).
//
// Five rules are pinned here, on the pane the Author actually sees:
//
//   1. THE PICKER IS VISIBLE — the primary branch renders the labelled select with no disclosure click, and the old
//      `phrase-seed-alternatives` area is not on this path at all;
//   2. THE OPTIONS ARE EVERY OTHER STARTED PHRASE, in `allPhraseSeedCandidates` order (Summary first, signed off
//      first), each printed as `kind · label — state`;
//   3. PICKING READS, IT DOES NOT START — the select calls `loadPhraseVersions(storyId, phraseId)`, the second
//      select names one of the clean versions, and choosing it puts that version's text in the field; no start verb
//      and no `submitPhraseSeed` is called;
//   4. AN UNCHANGED FIELD STARTS AS THE CHOSEN VERSION (`{source:'phrase', from_phrase_id, from_vector_hash}` —
//      lineage kept), and ONE EDIT turns the same press into the Author's own Seed (`{source:'custom', text}`);
//   5. THE READ'S FAILURES KEEP THE FIELD — loading shuts the Start, an empty answer says "No clean version yet",
//      a rejected read says so quietly, and none of them erases what the Author had typed.
import { describe, expect, it } from 'vitest';
import { fireEvent, render, waitFor } from '@testing-library/react';

import { PhraseSeedPane } from './PhraseSeedPane';
import { ALL_STORY_PHRASES, phraseInstanceSpec } from './story-nav';
import {
    fixtureActions,
    fixtureCleanVersion,
    fixturePhrase,
    fixturePhraseInstances,
    fixturePhraseVersions,
    fixtureView
} from '../testing/story-fixtures';
import type { StoryPhraseSpec } from './story-nav';
import type { PhraseInstanceRow, PhraseVersionsResult } from '../api';
import type { StorySeedActions, StoryViewData } from './story-contract';

/** The kind the platform starts from a copied Seed. */
const PLOTLINES: StoryPhraseSpec = ALL_STORY_PHRASES.find((row) => row.key === 'plotlines')!;
/** The tree's root kind, whose Seed comes from outside the tree. */
const SUMMARY: StoryPhraseSpec = ALL_STORY_PHRASES.find((row) => row.key === 'summary')!;

const ROWS = fixturePhraseInstances();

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
        /** Replace the versions read for one case (empty answer, rejection, a deferred promise). */
        load?: (storyId: string, phraseId: string) => Promise<PhraseVersionsResult> | PhraseVersionsResult;
    } = {}
) {
    const fixture = fixtureActions();
    const load = options.load ?? ((_: string, id: string) => fixturePhraseVersions(id));
    // The versions read IS a member of `StoryActions` (B4), and the fixture already records it; this wrapper replaces
    // the answer while keeping the recorder, so the assertions below read `calls.loadPhraseVersions` exactly like
    // every other verb (`calls.startPhrase`).
    const actions: StorySeedActions = {
        ...fixture.actions,
        loadPhraseVersions: (storyId: string, id: string) => {
            (fixture.calls.loadPhraseVersions ??= []).push([storyId, id]);

            return load(storyId, id);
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

/** The clean-version select's options as `[value, text]` pairs — the second choice's whole list. */
function versionOptions(find: (testId: string) => HTMLElement): Array<[string, string]> {
    return Array.from(find('phrase-seed-version').querySelectorAll('option')).map((option) => [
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

        // THE OPTIONS: the placeholder, then every started row, in the picker's own order — Summary 1 (signed off)
        // before Summary 2 (open), then the Plotlines rows. The status is in the text because two rows can share a
        // kind and the difference that matters is what state they are in.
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
        expect(calls.loadPhraseVersions).toBeUndefined();
        expect(calls.startPhrase).toBeUndefined();
        expect(calls.submitPhraseSeed).toBeUndefined();
    });

    it('fills the field from the picked phrase’s chosen clean version, then starts with `from_vector_hash`', async () => {
        const { find, absent, calls } = mount(seedView());

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_1' } });

        // B4 — THE SOURCE PICK IS A READ OF THE VERSIONS. The row id and the story are the exact two arguments the
        // read takes; nothing was started, and the field is still empty because no VERSION has been chosen yet.
        await waitFor(() => expect(calls.loadPhraseVersions).toEqual([['s1', 'ph_summary_1']]));
        expect(calls.startPhrase).toBeUndefined();
        expect(calls.submitPhraseSeed).toBeUndefined();
        expect((find('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe('');
        expect((find('phrase-seed-source') as HTMLSelectElement).value).toBe('ph_summary_1');

        // THE SECOND SELECT: the versions the route answered, newest first, printed by `phraseVersionOptionLabel`.
        await waitFor(() =>
            expect(versionOptions(find)).toEqual([
                ['', 'Choose a clean version…'],
                ['vhash_clean_2', 'Premise v2 · Promise v1 — chosen'],
                ['vhash_clean_1', 'Premise v1 · Promise v1']
            ])
        );

        // THE START IS SHUT UNTIL A VERSION IS CHOSEN — the field alone is not the provenance.
        expect((find('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(true);
        expect(find('phrase-seed-custom-submit').getAttribute('title')).toBe(
            'Choose a clean version from that phrase first.'
        );

        fireEvent.change(find('phrase-seed-version'), { target: { value: 'vhash_clean_2' } });

        const field = find('phrase-seed-custom-text') as HTMLTextAreaElement;

        expect(field.value).toBe('## Premise\nThe clean compiled text of the version.');
        expect(calls.startPhrase).toBeUndefined();
        // R2.2 — no loaded paragraph: the filled field is the feedback, and the picker's value still names the row.
        expect(absent('phrase-seed-source-loaded')).toBe(true);
        // The press now NAMES the source, because the field still holds that version's text.
        expect(find('phrase-seed-custom-submit').textContent).toBe('Start Plotlines from Summary · Summary 1');
        expect(find('phrase-seed-custom-submit').getAttribute('title')).toBe(
            'Start this phrase on Summary · Summary 1’s clean version Premise v2 · Promise v1 — copied whole into the new phrase as its own Seed (D-72).'
        );

        fireEvent.click(find('phrase-seed-custom-submit'));

        // B4 — UNCHANGED MEANS THE PHRASE ARM WITH THE HASH: the route copies that exact clean compiled version and
        // records the lineage (`from_phrase_id` + `from_vector_hash`).
        expect(calls.startPhrase).toEqual([
            [
                's1',
                'plotlines',
                { source: 'phrase', from_phrase_id: 'ph_summary_1', from_vector_hash: 'vhash_clean_2' }
            ]
        ]);
        expect(calls.submitPhraseSeed).toBeUndefined();
    });

    it('sends the Author’s own text after one edit — the same press, the custom arm', async () => {
        const { find, absent, calls } = mount(seedView());

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_2' } });
        await waitFor(() =>
            expect(versionOptions(find).map((option) => option[0])).toEqual(['', 'vhash_clean_2', 'vhash_clean_1'])
        );
        fireEvent.change(find('phrase-seed-version'), { target: { value: 'vhash_clean_2' } });

        const field = find('phrase-seed-custom-text') as HTMLTextAreaElement;

        expect(field.value).toBe('## Premise\nThe clean compiled text of the version.');
        // The label says "this Seed" again — the field is no longer that version's text, and the button may not
        // claim it.
        fireEvent.change(field, { target: { value: 'six chapters of my own, no frame story' } });

        expect(find('phrase-seed-custom-submit').textContent).toBe('Start Plotlines from this Seed');
        expect(absent('phrase-seed-source-loaded')).toBe(true);

        fireEvent.click(find('phrase-seed-custom-submit'));

        // B4 — EDITED MEANS `source:'custom'`: the Author now owns the bytes, so the Start writes no lineage (no
        // `from_vector_hash`) and the generic desk verb (which may write a first Summary's premise) is the one that
        // presses.
        expect(calls.submitPhraseSeed).toEqual([
            ['s1', 'plotlines', { source: 'custom', text: 'six chapters of my own, no frame story' }]
        ]);
        expect(calls.startPhrase).toBeUndefined();
    });

    it('shows a started row as the read-only receipt, not a picker that could re-seed it (B4)', () => {
        // B4 replaced the old "exclude the row under the cursor from the list" case: a started row is READ-ONLY now,
        // so the source select is not on its surface at all — there is no picker to offer the row to itself. The
        // exclusion by id survives in `allPhraseSeedCandidates` for the rail's start form, but this pane never
        // reaches it while the spec has an id.
        const { find, absent } = mount(seedView(), phraseInstanceSpec(ROWS[1]));

        expect(absent('phrase-seed-source')).toBe(true);
        expect(absent('phrase-seed-version')).toBe(true);
        expect(find('phrase-seed-state').textContent).toBe('started');
    });

    it('starts from a picked phrase’s version on a book with no compiled Summary — the picker never borrowed the compiled gate', async () => {
        // No compiled Overview: the retired compiled press used to be shut here and say why. R2.2 removed that press
        // from the unstarted leaf; the picker is the way to seed from another phrase, and its own gate is the
        // candidate list plus the versions route, never the Summary's compiled flag.
        const { find, absent, calls } = mount(seedView({ compiled: false }));

        expect(absent('phrase-seed-compiled')).toBe(true);
        expect(absent('phrase-seed-refusal')).toBe(true);
        expect(absent('phrase-seed-note')).toBe(true);
        expect(calls.startPhrase).toBeUndefined();

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_1' } });
        await waitFor(() =>
            expect(versionOptions(find).map((option) => option[0])).toEqual(['', 'vhash_clean_2', 'vhash_clean_1'])
        );
        fireEvent.change(find('phrase-seed-version'), { target: { value: 'vhash_clean_1' } });
        fireEvent.click(find('phrase-seed-custom-submit'));

        // The picked press answers the ROUTE's phrase arm, whose only precondition is the chosen clean version,
        // never the compiled Summary's flag.
        expect(calls.startPhrase).toEqual([
            [
                's1',
                'plotlines',
                { source: 'phrase', from_phrase_id: 'ph_summary_1', from_vector_hash: 'vhash_clean_1' }
            ]
        ]);
    });

    it('leaves no second copy press on the unstarted leaf, even after a source pick (R2.2)', async () => {
        // The compiled arm used to sit beside the field; the requirement replaced it with the dropdown as the way to
        // seed from another phrase. The source pick only reads versions; the one Start is the only press.
        const { find, absent, calls } = mount(seedView());

        expect(absent('phrase-seed-compiled')).toBe(true);
        expect(absent('phrase-seed-refusal')).toBe(true);

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_1' } });
        await waitFor(() =>
            expect(versionOptions(find).map((option) => option[0])).toEqual(['', 'vhash_clean_2', 'vhash_clean_1'])
        );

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
            // B4 — THE SUMMARY'S DEFAULT OPTION IS THE STORY SEED: this kind's own Seed is `story.idea`, written
            // through the premise PATCH on the first press, so the placeholder names that arm instead of a pick.
            ['', 'The Story Seed — your own words'],
            ['ph_plotlines_1', 'Plotlines · Plotlines 1 — open'],
            ['ph_plotlines_2', 'Plotlines · Plotlines 2 — open'],
            ['ph_plotlines_3', 'Plotlines · Plotlines 3 — open']
        ]);
        // The select offers the read; nothing is sent until the Author picks a source (and then a version).
        expect(calls.loadPhraseVersions).toBeUndefined();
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

describe('PhraseSeedPane — the versions read’s states (B4)', () => {
    it('shuts the Start while the versions read is out, then asks for a version once it lands', async () => {
        let settle: ((value: PhraseVersionsResult) => void) | undefined;

        const { find, absent } = mount(seedView(), PLOTLINES, {
            load: () =>
                new Promise<PhraseVersionsResult>((resolve) => {
                    settle = resolve;
                })
        });

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_1' } });

        // THE FLIGHT: the version select is on screen, disabled, and says it is reading; the one press is inert
        // until a version is chosen. R2.2 removed the "Reading …" paragraph — the selects and the button's title
        // are the state now.
        expect(absent('phrase-seed-source-loading')).toBe(true);
        expect(absent('phrase-seed-version-empty')).toBe(true);
        expect((find('phrase-seed-version') as HTMLSelectElement).disabled).toBe(true);
        expect(versionOptions(find)).toEqual([['', 'Reading clean versions…']]);
        expect((find('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(true);
        expect(find('phrase-seed-custom-submit').getAttribute('title')).toBe(
            'Reading that phrase’s clean versions — the press is shut until one is chosen.'
        );

        settle!(fixturePhraseVersions('ph_summary_1'));

        await waitFor(() =>
            expect(versionOptions(find).map((option) => option[0])).toEqual(['', 'vhash_clean_2', 'vhash_clean_1'])
        );
        expect(absent('phrase-seed-source-loaded')).toBe(true);
        // The read landed; the press is still shut until a VERSION is named, which is the new second choice.
        expect((find('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(true);
        expect(find('phrase-seed-custom-submit').getAttribute('title')).toBe(
            'Choose a clean version from that phrase first.'
        );
    });

    it('answers an empty versions list with "No clean version yet" and keeps a draft typed after the pick', async () => {
        const { find, calls } = mount(seedView(), PLOTLINES, {
            load: () => fixturePhraseVersions('ph_summary_2', [])
        });

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_2' } });
        // A SOURCE CHANGE CLEARS THE FIELD ON PURPOSE (the previous source's text under a new selection would be a
        // lineage the Author did not mean), so the draft is typed AFTER the pick and before the answer lands. The
        // rule under test is that the READ's empty answer does not erase it.
        fireEvent.change(find('phrase-seed-custom-text'), { target: { value: 'a draft of my own' } });

        await waitFor(() => expect(find('phrase-seed-version-empty')).toBeTruthy());

        expect(find('phrase-seed-version-empty').textContent).toBe(
            'No clean version yet — that phrase has nothing certified to hand on. Write a Seed instead, or pick another phrase.'
        );
        // The version select names the state and is disabled; the source read is what happened, with the row's id.
        expect((find('phrase-seed-version') as HTMLSelectElement).disabled).toBe(true);
        expect(versionOptions(find)).toEqual([['', 'No clean version yet']]);
        expect(calls.loadPhraseVersions).toEqual([['s1', 'ph_summary_2']]);
        // AN EMPTY VERSIONS READ IS NOT PERMISSION TO CLEAR THE AUTHOR'S DRAFT...
        expect((find('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe('a draft of my own');
        // ...and no press can claim the row: the field does not hold a chosen version, so the one Start is shut by
        // the missing version (not by the field's text).
        expect((find('phrase-seed-custom-submit') as HTMLButtonElement).disabled).toBe(true);
        expect(find('phrase-seed-custom-submit').getAttribute('title')).toBe('No clean version yet');
    });

    it('prints the server’s sentence when the versions read rejects, and keeps a draft typed after the pick', async () => {
        const { find, calls } = mount(seedView(), PLOTLINES, {
            load: () => Promise.reject(new Error('the phrase row is not readable'))
        });

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_1' } });
        fireEvent.change(find('phrase-seed-custom-text'), { target: { value: 'a draft of my own' } });

        await waitFor(() => expect(find('phrase-seed-source-error')).toBeTruthy());

        // L-13 — the server's own words, quoted rather than rewritten; the row is named by the picker's title.
        expect(find('phrase-seed-source-error').textContent).toBe(
            'Could not read Summary · Summary 1’s clean versions: the phrase row is not readable'
        );
        expect((find('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe('a draft of my own');
        // The load is over: the version select says there is nothing to choose and the press is shut for that same
        // reason, not because it is still reading.
        expect(versionOptions(find)).toEqual([['', 'No clean version yet']]);
        expect(find('phrase-seed-custom-submit').getAttribute('title')).toBe('No clean version yet');
        expect(calls.loadPhraseVersions).toEqual([['s1', 'ph_summary_1']]);
    });

    it('lets a second pick supersede a slow first versions read — the list never describes the wrong row', async () => {
        // Two reads, the FIRST answering LAST. The token guard is the only thing that keeps the version list on the
        // row the Author is pointing at, and a select they changed twice is exactly this frame.
        const first: Array<(value: PhraseVersionsResult) => void> = [];
        const { find } = mount(seedView(), PLOTLINES, {
            load: (_storyId, id) =>
                new Promise<PhraseVersionsResult>((resolve) => {
                    if (id === 'ph_summary_1') {
                        first.push(resolve);

                        return;
                    }

                    resolve(
                        fixturePhraseVersions(id, [
                            fixtureCleanVersion({
                                vector_hash: 'vhash_summary_2',
                                label: 'Summary 2 · v1',
                                text: '## Premise\nThe second Summary’s clean text.'
                            })
                        ])
                    );
                })
        });

        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_1' } });
        fireEvent.change(find('phrase-seed-source'), { target: { value: 'ph_summary_2' } });

        await waitFor(() =>
            expect(versionOptions(find).map((option) => option[0])).toEqual(['', 'vhash_summary_2'])
        );

        // The stale answer arrives now; it may not write the version list under the new source.
        first.forEach((resolve) => resolve(fixturePhraseVersions('ph_summary_1')));

        await waitFor(() =>
            expect(versionOptions(find).map((option) => option[0])).toEqual(['', 'vhash_summary_2'])
        );
        // The press still names the second row once ITS version is chosen, never Summary 1's.
        fireEvent.change(find('phrase-seed-version'), { target: { value: 'vhash_summary_2' } });
        expect(find('phrase-seed-custom-submit').textContent).toBe('Start Plotlines from Summary · Summary 2');
        expect((find('phrase-seed-custom-text') as HTMLTextAreaElement).value).toBe(
            '## Premise\nThe second Summary’s clean text.'
        );
    });
});
