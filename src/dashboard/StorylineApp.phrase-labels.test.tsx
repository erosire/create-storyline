// T5-C2 (T7) — THE ONE PHRASE-NAMING RULE, PROVEN ON THE MOUNTED DESK.
//
// WHY THIS FILE EXISTS ALONGSIDE THE UNIT AND PANE SUITES. `story-nav.instances.test.ts` pins the rule at the source
// and `PhraseSeedPane.test.tsx` pins it at one pane, and both stayed green while the desk was actually naming a
// focused instance by its KIND: the helpers were right and the SPEC handed to them came from the catalog row, not from
// the instance row. Only a mount catches that — it is the wiring (`StoryView` → `phraseSurfaceSpec` → pane) that is
// under test here, with the real rail, the real Seed panes and the shell's own selection state.
//
// WHAT IS FIXED (the review's three findings about naming):
//   1. ONE custom label, three surfaces: rail row + pane title + pane prose print the SAME trimmed label of the
//      focused instance (`story-nav.phraseLabel` is the single authority; `phraseSeedTitle` titles the leaf and
//      `SeedPane` appends only Phrase ①'s own copy; `PhraseSeedPane` opens its sentence with `phraseTitle`);
//   2. an instance the Author never named is named by its PHRASE KEY in every one of those surfaces — no
//      pretty-title fallback, no desk-invented kind word (U3: the projection supplies names, the desk renders them);
//   3. the row that decides the name is addressed by ROW ID: two instances of ONE kind with different labels keep
//      their own names side by side, and pressing the other row retitles the pane without touching the rail.
import { describe, expect, it, vi } from 'vitest';
import { act, within, type RenderResult } from '@testing-library/react';

import { StorylineApp } from './StorylineApp';
import { click, fakeHarness, renderWithStore, storyRow } from './testing/shell-fakes';
import { PHRASE_INSTANCE_ROWS } from './testing/product-values';
import type { ApiClient, PhraseInstanceRow } from './api';

// ---------------------------------------------------------------------------
// fixtures — two instances of ONE kind, named differently
// ---------------------------------------------------------------------------

/** The row the Author named: the wire carries the trimmed label, and the desk must render it verbatim. */
const labelledRow = (): PhraseInstanceRow => ({ ...PHRASE_INSTANCE_ROWS[0], label: 'the salt road' });

/**
 * The row the Author left alone. `label: ''` is the older-build shape (a blank where today's projection answers the
 * key), which is the half that runs the DESK's fallback: every surface has to say `summary`, the phrase id. A row
 * whose label is already 'summary' would only prove the desk can echo the wire.
 */
const plainRow = (): PhraseInstanceRow => ({
    ...PHRASE_INSTANCE_ROWS[0],
    id: 'ph_summary_2',
    instance: 2,
    label: '',
    focused: false,
});

/**
 * The Seed pane's own sentence for one of these rows, verbatim from `PhraseSeedPane`. Both fixture rows are STARTED
 * instances, so the pane prints its RECEIPT (SEED-ONE-PRESS 2026-11-30 / R4) rather than the supply sentence it used
 * to print at every Summary alike — which is the ambiguity the Author's report named: a finished book and a name-only
 * one showed the same "write a Seed, press Start" leaf. The receipt heads with the instance word, and that head is
 * what C2 owns; the receipt's own wording is pinned in `PhraseSeedPane.test.tsx`.
 */
const seedPaneSeedSentence = (name: string) =>
    `${name} has started on the Seed you supplied, and the Editor works from that text now. A Seed is copied ONCE, and every group, chapter entry, revision and claim key of this instance is written against it (D-72).`;

/**
 * Mounts the WHOLE shell over one Story whose rail carries the two Summary rows, nothing stubbed: the rail, the
 * Seed panes and the shell's selection state are the parts the naming rule travels through.
 */
async function mountDesk(rows: PhraseInstanceRow[]) {
    const overrides: Partial<ApiClient> = {
        getStoryPhraseInstances: vi.fn(async () => rows.map((row) => ({ ...row }))),
    };

    const harness = fakeHarness([storyRow('story_1', { title: 'Hollow Sea' })], [], overrides);

    await harness.store.reload();
    await harness.store.openStory('story_1');

    let rendered!: RenderResult;

    await act(async () => {
        rendered = renderWithStore(<StorylineApp store={harness.store} />, harness.store);
    });

    return { ...harness, ...rendered };
}

/** The rail's phrase rows by name, in rail order — the names the Author actually reads. */
function railNames(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll<HTMLElement>('.outline-item--phrase')).map(
        (row) => row.querySelector('.outline-name')?.textContent ?? '',
    );
}

/** The Seed leaf of ONE instance row, or `null` when that row has no list on screen. */
function seedLeafOf(container: HTMLElement, rowId: string): HTMLElement | null {
    return container.querySelector<HTMLElement>(`#outline-children-${rowId} [data-testid="outline-seed"]`);
}

/** The phrase row of ONE instance, addressed by the state chip the rail keys on the ROW ID. */
function phraseRowOf(container: HTMLElement, rowId: string): HTMLElement | null {
    const chip = container.querySelector<HTMLElement>(`[data-testid="outline-state-${rowId}"]`);

    return chip === null ? null : (chip.closest('.outline-item--phrase') as HTMLElement | null);
}

/**
 * Presses the Seed leaf of ONE instance row — the press that produces `{panel, ref:'phrase-seed', phrase:rowId}`.
 *
 * WHY THE ROW IS PRESSED FIRST, AND SOMETIMES TWICE. Only the row the frame's reads describe grows a children list —
 * `StoryOutline.tsx:1180` gives a NON-focused sibling `children: []`, because the record rows the frame holds belong
 * to the focused row alone. Moving that focus is a row press (`StorylineApp.tsx:251` → `store.setActivePhrase`), and a
 * row press also folds the row it focuses (U-21 puts the toggle on the whole header), so the second press is what
 * opens the list it just grew. The row id is the only address either row has: their `key` is shared, and S2 gave every
 * instance its own `<ul id="outline-children-{rowId}">` for exactly that reason (`StoryOutline.tsx:1101`).
 */
async function pressSeedLeaf(container: HTMLElement, rowId: string) {
    let leaf = seedLeafOf(container, rowId);

    if (leaf === null) {
        await click(phraseRowOf(container, rowId)!);
        leaf = seedLeafOf(container, rowId);

        if (leaf === null) {
            await click(phraseRowOf(container, rowId)!);
            leaf = seedLeafOf(container, rowId);
        }
    }

    expect(leaf === null ? null : leaf).not.toBeNull();

    await click(leaf!);
}

/**
 * The Seed panes' titles, in DOM order — SEED-ONE-PRESS (2026-11-30 / R4) put the phrase's OWN Seed pane first and
 * moved Phrase ①'s premise sheet inside it, under the collapsed "where this Seed came from" line. The sheet is still
 * rendered (its title, its P5 badge and its D-3b measure are all still on the page); it simply stopped being a second
 * card stacked above the field.
 *
 * The roster column prints a pane title too (`Employee`), and this file is about the names of PHRASES, so the query
 * keeps the two Seed headings and lets the roster be whatever it is.
 */
function seedPaneTitles(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll<HTMLElement>('.sv-pane-title'))
        .map((node) => node.textContent ?? '')
        .filter((text) => text.includes('· Seed'));
}

// ---------------------------------------------------------------------------
// the rule, mounted
// ---------------------------------------------------------------------------

describe('the mounted desk names one instance the same way in the rail, the pane title and the pane prose (T5-C2)', () => {
    it('shows the same trimmed instance label on the rail row, the seed pane titles and the seed pane prose', async () => {
        const { container, store } = await mountDesk([labelledRow(), plainRow()]);

        // THE RAIL: each instance names itself, so the two rows are distinguishable before anything is pressed. The
        // other two kinds have no instance row in this fixture, so their kind-level rows print their KEYS — the same
        // rule one row up (`phraseLabel`), which is why the two Summaries and the two bare kinds read alike.
        expect(railNames(container)).toEqual(['the salt road', 'summary', 'plotlines', 'narrative']);

        await pressSeedLeaf(container, 'ph_summary_1');

        // THE TITLES: the leaf's heading and the premise sheet inside it both lead with the instance label — the same
        // `phraseSeedTitle` call, so a rail row, a pane heading and a title bar cannot say three things about one press.
        expect(seedPaneTitles(container)).toEqual([
            'the salt road · Seed',
            "the salt road · Seed — the Author's idea",
        ]);

        // THE PROSE: the pane's own sentence opens with that one word.
        expect(within(container).getByTestId('phrase-seed-receipt').textContent).toBe(seedPaneSeedSentence('the salt road'));

        // THE IDENTITY: the focus is recorded against the ROW the press addressed, not the kind both rows share.
        expect(store.getSnapshot().activePhraseIds['story_1']).toBe('ph_summary_1');

        // And the rail still prints both names after the press: focusing one instance never renames its sibling.
        expect(railNames(container)).toEqual(['the salt road', 'summary', 'plotlines', 'narrative']);
    });

    it('shows the phrase key — never a prettified kind word — for an instance the Author never named', async () => {
        const { container, store } = await mountDesk([labelledRow(), plainRow()]);

        await pressSeedLeaf(container, 'ph_summary_2');

        // Title, prose and rail all fall back to the KEY (`summary`), which is what the wire itself asserts.
        expect(seedPaneTitles(container)).toEqual(['summary · Seed', "summary · Seed — the Author's idea"]);
        expect(within(container).getByTestId('phrase-seed-receipt').textContent).toBe(seedPaneSeedSentence('summary'));
        expect(railNames(container)).toEqual(['the salt road', 'summary', 'plotlines', 'narrative']);
        expect(store.getSnapshot().activePhraseIds['story_1']).toBe('ph_summary_2');

        // THE DEFECT, pinned as an absence: the ordinal name the desk used to synthesize (`Summary 1`) and the kind's
        // title (`Summary`) are not what these surfaces print — U3 leaves name-making to the projection.
        expect(container.textContent).not.toContain('Summary 1');
        expect(container.textContent).not.toContain('Summary · Seed');
    });

    it('follows the pressed ROW, so two instances of one kind never share a name', async () => {
        const { container, store } = await mountDesk([labelledRow(), plainRow()]);

        await pressSeedLeaf(container, 'ph_summary_1');

        expect(seedPaneTitles(container)).toEqual(['the salt road · Seed', "the salt road · Seed — the Author's idea"]);

        await pressSeedLeaf(container, 'ph_summary_2');

        expect(seedPaneTitles(container)).toEqual(['summary · Seed', "summary · Seed — the Author's idea"]);
        expect(within(container).getByTestId('phrase-seed-receipt').textContent).toBe(seedPaneSeedSentence('summary'));
        expect(store.getSnapshot().activePhraseIds['story_1']).toBe('ph_summary_2');

        // And back again: the name follows the row that was pressed, which is the only address two rows of one kind
        // have in common — their `key` is shared, their labels are not.
        await pressSeedLeaf(container, 'ph_summary_1');

        expect(seedPaneTitles(container)).toEqual(['the salt road · Seed', "the salt road · Seed — the Author's idea"]);
        expect(within(container).getByTestId('phrase-seed-receipt').textContent).toBe(seedPaneSeedSentence('the salt road'));
        expect(store.getSnapshot().activePhraseIds['story_1']).toBe('ph_summary_1');
        expect(railNames(container)).toEqual(['the salt road', 'summary', 'plotlines', 'narrative']);
    });
});
