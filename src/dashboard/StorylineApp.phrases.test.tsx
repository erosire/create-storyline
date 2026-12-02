// WORKSPACE (2026-11-29) — THE PHRASE SURFACE AS THE DESK ACTUALLY SHIPS IT: the real rail, the real content
// area, the real directive bar, over a fake server.
//
// This file used to be the CUSTOM-PHRASE suite: a workspace could invent a fourth kind, and every case here proved
// one leg of that round trip (catalog row → rail row → pane → directive bar). The upgrade retired the fourth kind,
// and the WIRING questions this file exists for are the same ones with different answers:
//
//   1. DOES THE DESK SHOW ONLY THE THREE KINDS? The rail's rows come from `GET /stories/:id/phrases`; the catalog
//      comes from `GET /phrases`. A workspace that still CARRIES a custom row — a book made before the upgrade —
//      must not grow a fourth row: the rail's list is the preset set (`story-nav.railPhraseSpecs`), and a fourth
//      row would name a phrase the loop has no criteria, roles, or Seed rule for.
//   2. IS THE CATALOG READ STILL HONORED? The desk must not quietly stop reading `GET /phrases`: the rail's start
//      form and every pane title still come off it. So the suite pins BOTH halves at once — the custom key IS in
//      the store's `phraseCatalog`, and it is NOT on the rail. Pinning only the second half would also pass with a
//      desk that dropped the route.
//   3. IS THERE NO ADD/REMOVE AFFORDANCE LEFT? "+ phrase" POSTed a kind, and `DELETE /phrases/:key` refuses a
//      preset; both controls are gone, and leaving them asserted would pin markup the workspace cannot use.
//   4. DOES THE DIRECTIVE BAR STILL SPEAK THE PHRASE? Unchanged per kind, and every label comes off one
//      vocabulary (`story-nav.selectionFocus`), which is the claim the two per-kind cases make.
//   5. DOES THE WORKSPACE HAVE ITS OWN DESTINATION? Settings is the gear on the workspace list's row
//      (WORKSPACE SETTINGS, 2026-11-30), and the content area answers it with the workspace's Settings pane.
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, type RenderResult } from '@testing-library/react';

import { StorylineApp } from './StorylineApp';
import { click, fakeHarness, renderWithStore, storyRow, storyView, type } from './testing/shell-fakes';
import { fixturePhraseInstances } from './testing/story-fixtures';
import { PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW } from './testing/product-values';
import type { ApiClient, PhraseCatalogEntry, PhraseCreateInput, PhraseInstanceRow } from './api';

/**
 * The desk over one book, with the three phrase routes counted and the two catalog WRITE routes stateful: the
 * create appends the row the server assigned, the delete drops it, and `GET /phrases` answers whatever the writes
 * left. The statefulness survives from the old suite on purpose — it is what makes "the rail's list is the catalog
 * the desk re-read, filtered" a real claim rather than a fixture that happened to render.
 */
async function mountDesk(overrides: Partial<ApiClient> = {}) {
    let rows: PhraseCatalogEntry[] = [...PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW];

    const phrases: Partial<ApiClient> = {
        getPhraseCatalog: vi.fn(async () => rows.map((row) => ({ ...row }))),
        createPhrase: vi.fn(async (input: PhraseCreateInput): Promise<PhraseCatalogEntry> => {
            const created: PhraseCatalogEntry = { ...PHRASE_CUSTOM_ROW, ...input, custom: true };

            rows = [...rows, created];

            return { ...created };
        }),
        deletePhrase: vi.fn(async (key: string) => {
            rows = rows.filter((row) => row.key !== key);

            return { deleted: key };
        })
    };

    const harness = fakeHarness([storyRow('story_1', { title: 'Hollow Sea' })], [], {
        ...phrases,
        ...overrides
    });

    await harness.store.reload();
    await harness.store.openStory('story_1');

    let rendered!: RenderResult;

    await act(async () => {
        rendered = renderWithStore(<StorylineApp store={harness.store} />, harness.store);
    });

    return { ...harness, ...rendered };
}

/** The call list of one mocked route, as plain argument tuples. */
function callsOf(client: ApiClient, method: keyof ApiClient): unknown[][] {
    return (client[method] as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

/** The rail's phrase rows by name, in the order the rail prints them — the row list the Author actually reads. */
function railPhraseNames(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll<HTMLElement>('.outline-item--phrase')).map(
        (row) => row.querySelector('.outline-name')?.textContent ?? ''
    );
}

/** The rail's non-phrase rows by name: the knowledge directories, then the workspace's own destinations. */
function railOtherNames(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll<HTMLElement>('.outline-item--folder')).map(
        (row) => row.querySelector('.outline-name')?.textContent ?? ''
    );
}

/** Clicks a phrase row of the rail and lets the desk settle. */
async function pressPhrase(container: HTMLElement, title: string): Promise<void> {
    const row = Array.from(container.querySelectorAll<HTMLElement>('.outline-item--phrase')).find((element) =>
        element.textContent?.includes(title)
    ) as HTMLElement;

    await click(row);
}

/** The Seed child under one phrase row: its `li` owns the header button and the seed button as siblings. */
function seedRowFor(container: HTMLElement, title: string): HTMLElement {
    const row = Array.from(container.querySelectorAll<HTMLElement>('.outline-item--phrase')).find((element) =>
        element.textContent?.includes(title)
    );
    const seed = row?.closest('li')?.querySelector<HTMLElement>('[data-testid="outline-seed"]') ?? null;

    if (seed === null) throw new Error(`no Seed row under ${title}`);

    return seed;
}

describe('the desk — the workspace ships three phrase kinds (WORKSPACE)', () => {
    it("lists the book's phrase instances, and no row for a custom kind the workspace still carries", async () => {
        const { container, client, store } = await mountDesk();

        // The rail's rows are INSTANCES (`GET /stories/:id/phrases`), so the kinds print the projection's labels —
        // "Summary 1", "Plotlines 1-3" — and a kind with NO instance keeps a kind-level row. WORKSPACE LABEL
        // (2026-11-30) — that kind-level row prints its PHRASE ID (`narrative`), not its title: `story-nav.phraseLabel`
        // is the row authority, and an unlabeled row is named by the key the routes address. The pane heading beside
        // it still says `Narrative`, because a heading names a kind (`story-nav.phraseTitle`).
        expect(railPhraseNames(container)).toEqual(['Summary 1', 'Plotlines 1', 'Plotlines 2', 'Plotlines 3', 'narrative']);
        // The custom kind is still on the wire and still in the store, so the rail's four rows are a FILTER, not a
        // read the desk dropped: `world-bible` is a catalog row the desk holds and refuses to draw.
        expect(store.getSnapshot().phraseCatalog?.map((row) => row.key)).toEqual([
            ...PHRASE_CATALOG_ROWS.map((row) => row.key),
            PHRASE_CUSTOM_ROW.key
        ]);
        expect(callsOf(client, 'getPhraseCatalog').length).toBeGreaterThan(0);
        // AC4 — NO ROW WEARS A NUMBER. The presets used to keep a `Phrase 1/2/3` chip; the rail prints the
        // projection's label per instance and the kind's title otherwise, so nothing carries a number of the
        // desk's making — which is what the count below says out loud.
        expect(
            Array.from(container.querySelectorAll<HTMLElement>('.outline-item--phrase')).filter(
                (row) => row.querySelector('.outline-index') !== null
            )
        ).toHaveLength(0);
    });

    it('offers no add-phrase form and no remove affordance, and leaves the workspace its own destination', async () => {
        const { container } = await mountDesk();

        // "+ phrase" POSTed a KIND and the remove button DELETEd one. Neither is a press the workspace can make:
        // the pipeline is three kinds, and `DELETE /phrases/:key` refuses a preset. The controls are gone, so a
        // press on a stale DOM node is not a thing the Author can do either.
        expect(container.querySelector('[data-testid="outline-add-phrase"]')).toBeNull();
        expect(container.querySelector('[data-testid="outline-phrase-create"]')).toBeNull();
        expect(container.querySelector('[data-testid="outline-remove-world-bible"]')).toBeNull();
        expect(container.querySelectorAll('.outline-remove')).toHaveLength(0);
        // WHAT THE RAIL DOES OFFER besides the phrases: the workspace's three knowledge directories. The retired
        // folders (Continuity, Ideas, Digest) are not in the list, and neither is Settings — it is the gear on the
        // workspace row now (WORKSPACE SETTINGS, 2026-11-30), outside the rail.
        // T6 (2026-12-01) — the four shelves and the cross-kind destination under the Knowledge heading. The row is
        // not a phrase, so it prints with the other non-phrase rows; its selection opens the request list.
        expect(railOtherNames(container)).toEqual([
            'Characters',
            'Locations',
            'Items',
            'Skills',
            'Research Requests'
        ]);
    });

    it('addresses the directive bar at the phrase the rail is standing on, in each kind’s own words', async () => {
        const { container } = await mountDesk();

        await pressPhrase(container, 'Summary');

        // The label the bar prints and the label the rail row carries are one fact from the desk's vocabulary
        // (`story-nav.selectionFocus`), not two strings that happen to match.
        const bar = screen.getByTestId('directive-bar');

        expect(bar.getAttribute('data-focus')).toBe('Summary → Editor');
        expect(bar.querySelector('.directive-bar__label')?.textContent).toBe('Summary → Editor');

        // The second kind, addressed at the instance the Author pressed (Plotlines 2). The sentence names the KIND,
        // because the sentence is about the phrase, not the row — the row is what the rail stands on, and the bar
        // addresses the phrase it belongs to.
        await pressPhrase(container, 'Plotlines 2');

        expect(screen.getByTestId('directive-bar').getAttribute('data-focus')).toBe('Plotlines → Editor');
    });

    it('opens the workspace’s own Settings destination from the workspace row’s gear', async () => {
        await mountDesk();

        // WORKSPACE SETTINGS (2026-11-30) — the gear took the corner the `stopped` badge used to own on the workspace
        // row, and it is the only press that opens this pane now (the rail's worded Settings row is gone).
        await click(screen.getByTestId('story-row-settings-story_1'));

        expect(screen.getByRole('region', { name: 'Settings' })).toBeTruthy();
        // The folders the upgrade retired leave no pane behind either: a deep link that still names one resolves to
        // no surface, so a second telling of the phrase's work cannot appear under the workspace's own destination.
        for (const retired of ['Digest', 'Ideas', 'Continuity', 'Goal']) {
            expect(screen.queryByRole('region', { name: retired })).toBeNull();
        }
    });
});

// ALWAYS-ON (2026-12-02) — THE DIRECTIVE BAR IS NEVER ABSENT, AND AN UNWRITTEN SEED IS STILL A LIVE CHANNEL.
//
// The shell used to hide the bar on a Seed leaf whose phrase had not started (R2b), and the bar used to disable its
// field there (SEED-ONE-PRESS / R4). Both rules are gone: the bar is mounted ONCE, as the last child of the story
// region, whatever branch is on screen — so no branch (and no future branch) can suppress it. On a Seed leaf with no
// Phrase row yet the line is still sent as `{ text }` with `[]` refs, which is a body the directive route accepts.
describe('the desk — the directive bar is never absent (ALWAYS-ON)', () => {
    /** Enter on the field — the path a hidden or disabled control cannot prove. */
    async function pressEnter(element: HTMLElement) {
        await act(async () => {
            fireEvent.keyDown(element, { key: 'Enter' });
            await Promise.resolve();
            await Promise.resolve();
        });
    }

    it('keeps the bar, enabled, on an unstarted Narrative Seed leaf, and Enter sends text with no refs', async () => {
        // The projection is the EXPLICIT unstarted answer the old hide keyed on: Summary and Plotlines started,
        // Narrative not. An absent key is not a different case any more — nothing reads the flag.
        const { container, client } = await mountDesk({
            getStory: vi.fn(async () => ({
                ...storyView(storyRow('story_1', { title: 'Hollow Sea' })),
                phrase_started: { summary: true, plotlines: true, narrative: false }
            }))
        });

        // A REGULAR PANE STILL HAS ITS BAR.
        await pressPhrase(container, 'Plotlines 1');
        expect(screen.getByTestId('directive-bar')).toBeTruthy();

        // THE UNSTARTED SEED LEAF — the exact frame the bar used to disappear from. The Narrative kind row has no
        // instance, so its Seed pane is the live form rather than a receipt.
        await click(seedRowFor(container, 'narrative'));
        expect(screen.getByTestId('phrase-seed-pane')).toBeTruthy();
        expect(screen.getByTestId('phrase-seed-custom-text')).toBeTruthy();

        const bar = screen.getByTestId('directive-bar');
        // THE INVARIANT IS STRUCTURAL: the one bar is the story region's own last child, not a branch-local mount.
        expect(document.querySelector('[data-region="story"] > .directive-bar')).toBe(bar);
        expect(bar.getAttribute('data-focus')).toBe('Narrative → Seed → Editor');
        // Usable, not visible-but-inert.
        const input = screen.getByTestId('directive-input') as HTMLTextAreaElement;
        expect(input.disabled).toBe(false);
        expect(input.getAttribute('placeholder')).toBe('Tell the Editor what to change…');
        expect(screen.queryByTestId('directive-seed-hint')).toBeNull();

        await type(input, 'write the prose from the drowned archive');
        await pressEnter(input);

        // A Seed leaf with no phrase row addresses no artifact row: text + `[]` refs is the body the directive route
        // accepts for a phrase that has not been started.
        expect(client.sendDirective).toHaveBeenCalledTimes(1);
        expect(client.sendDirective).toHaveBeenCalledWith('story_1', 'write the prose from the drowned archive', []);
        expect((screen.getByTestId('directive-input') as HTMLTextAreaElement).value).toBe('');

        // A STARTED SEED LEAF KEEPS THE BAR, and so does a regular pane after it.
        await click(seedRowFor(container, 'Summary'));
        expect(screen.getByTestId('phrase-seed-pane')).toBeTruthy();
        expect(screen.getByTestId('directive-bar')).toBeTruthy();

        await pressPhrase(container, 'Summary');
        expect(screen.getByTestId('directive-bar')).toBeTruthy();
    });

    it('keeps the bar on the screenshot frame: Plotlines has an instance row but is not started', async () => {
        const { container } = await mountDesk({
            getStory: vi.fn(async () => ({
                ...storyView(storyRow('story_1', { title: 'Hollow Sea' })),
                phrase_started: { summary: true, plotlines: false }
            }))
        });

        // The reported workspace TEST: `plotlines · Seed` open with no Plotlines instance started.
        await click(seedRowFor(container, 'Plotlines'));

        expect(screen.getByTestId('phrase-seed-pane')).toBeTruthy();
        const bar = screen.getByTestId('directive-bar');
        expect(document.querySelector('[data-region="story"] > .directive-bar')).toBe(bar);
        expect(bar.getAttribute('data-focus')).toBe('Plotlines → Seed → Editor');

        const input = screen.getByTestId('directive-input') as HTMLTextAreaElement;
        expect(input.disabled).toBe(false);
        expect(input.getAttribute('placeholder')).toBe('Tell the Editor what to change…');
        expect(screen.queryByTestId('directive-seed-hint')).toBeNull();
    });
});

// B4 (2026-12-02) — SIGN OFF / DELETE LIVE IN THE PANE, NOT THE RAIL.
//
// The rail is a navigator: it carries each row's state badge and its Stop/Resume. Signing or discarding an instance is
// done from the detail pane the Author is reading (`PhraseInstanceBar`), so the rail renders none of those presses and
// the pane renders all of them for the instance under the cursor.
describe('the desk — instance actions live in the pane, never on the rail (B4)', () => {
    async function mountWithInstances(rows: PhraseInstanceRow[]) {
        return mountDesk({
            getStoryPhraseInstances: vi.fn(async () => rows.map((row) => ({ ...row })))
        });
    }

    it('renders no Sign off / Delete on the flat rail', async () => {
        const { container } = await mountDesk();

        // The negative is exact: not one rail node carries the old action class or either id prefix.
        expect(container.querySelectorAll('.outline-instance-action')).toHaveLength(0);
        expect(container.querySelector('[data-testid^="outline-phrase-signoff-"]')).toBeNull();
        expect(container.querySelector('[data-testid^="outline-phrase-delete-"]')).toBeNull();
        // Not vacuous: the rail still renders the rows, their own state badge and the lifecycle press.
        expect(container.querySelector('[data-testid^="outline-state-"]')).toBeTruthy();
        expect(container.querySelector('[data-testid^="outline-phrase-lifecycle-"]')).toBeTruthy();
    });

    it('keeps both verbs on the Summary and Plotlines detail panes', async () => {
        const { container } = await mountWithInstances(fixturePhraseInstances());

        // Summary 2 is open (not signed off), so both presses are honest.
        await pressPhrase(container, 'Summary 2');
        expect(screen.getByTestId('phrase-instance-bar').getAttribute('data-phrase-id')).toBe('ph_summary_2');
        expect(screen.getByTestId('phrase-instance-signoff')).toBeTruthy();
        expect(screen.getByTestId('phrase-instance-delete')).toBeTruthy();

        await pressPhrase(container, 'Plotlines 1');
        expect(screen.getByTestId('phrase-instance-bar').getAttribute('data-phrase-id')).toBe('ph_plotlines_1');
        expect(screen.getByTestId('phrase-instance-signoff')).toBeTruthy();
        expect(screen.getByTestId('phrase-instance-delete')).toBeTruthy();
    });

    it('keeps both verbs on the Narrative detail pane, and none on a Seed leaf', async () => {
        const narrative: PhraseInstanceRow = {
            ...fixturePhraseInstances()[1]!,
            id: 'ph_narrative_1',
            key: 'narrative',
            title: 'Narrative Phrase',
            label: 'Narrative 1',
            instance: 1,
            parent_phrase_id: 'ph_plotlines_1',
            signed_off: false,
            signed_off_at: null,
            signed_off_by: null
        };
        const { container } = await mountWithInstances([...fixturePhraseInstances(), narrative]);

        await pressPhrase(container, 'Narrative 1');
        expect(screen.getByTestId('phrase-instance-bar').getAttribute('data-phrase-id')).toBe('ph_narrative_1');
        expect(screen.getByTestId('phrase-instance-signoff')).toBeTruthy();
        expect(screen.getByTestId('phrase-instance-delete')).toBeTruthy();

        // A SEED LEAF IS NOT AN INSTANCE ACTION SURFACE: the pane form is above, and no bar for a row. The first
        // press folded the instance row, so the second opens it again before its Seed child can be pressed.
        await pressPhrase(container, 'Narrative 1');
        await click(seedRowFor(container, 'Narrative'));
        expect(screen.getByTestId('phrase-seed-pane')).toBeTruthy();
        expect(screen.queryByTestId('phrase-instance-bar')).toBeNull();
        expect(screen.queryByTestId('phrase-instance-signoff')).toBeNull();
        expect(screen.queryByTestId('phrase-instance-delete')).toBeNull();
    });
});
