// T4 (2026-11-29) — CUSTOM PHRASES AS THE AUTHOR MEETS THEM: the real rail, the real pane, the real directive
// bar, over a fake server.
//
// `StoryOutline.phrases.test.tsx` hands the rail a catalog prop and `state.phrases.test.ts` hands the store a
// route. Neither can answer the questions this file is about, because every one of them is a WIRING question:
//
//   1. DOES THE DESK ACTUALLY SHOW THE WORKSPACE'S ROWS? The rail's custom rows come from `GET /phrases` through
//      the store's `phraseCatalog` slot (`StorylineApp.tsx:266`). A component suite cannot tell that slot from a
//      prop a test happened to pass, and the desk is where a missing prop would show up as a rail that never
//      grows — the exact defect AC2 reports.
//   2. DOES A PRESS TRAVEL? "+ phrase" → the form's input → `store.createPhrase` → `POST /phrases` → the catalog
//      re-read → a row in the rail, with no reload in between. That chain crosses four files, and the honest
//      assertion is the rail's own row list AFTER the press, plus the route's exact argument tuple.
//   3. DOES THE REST OF THE DESK SPEAK THE PHRASE? The pane heading, the findings heading and the directive bar
//      each title the same row off the same catalog. If one of them kept its own vocabulary, the Author would
//      see "world-bible" in one place and "World Bible" in another and would be right to distrust both.
//
// AC1 shows up here as the shape of the content area: NO story-level Findings row on the rail, and the phrase the
// rail is standing on carries its own findings section under a heading that names it.
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, type RenderResult } from '@testing-library/react';

import { StorylineApp } from './StorylineApp';
import { click, fakeHarness, renderWithStore, storyRow } from './testing/shell-fakes';
import { PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW } from './testing/product-values';
import { ApiError, type ApiClient, type PhraseCatalogEntry, type PhraseCreateInput } from './api';

/**
 * The desk over one book, with the three phrase routes counted and the two write routes STATEFUL: the create
 * appends the row the server assigned, the delete drops it, and `GET /phrases` answers whatever the writes left.
 * A stateless fake would let a desk that never re-read the catalog pass these cases on a rail that happened to
 * render the fixture — the statefulness is what makes "the row appears because the desk asked" a real claim.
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

/** Clicks a phrase row of the rail and lets the desk settle. */
async function pressPhrase(container: HTMLElement, title: string): Promise<void> {
    const row = Array.from(container.querySelectorAll<HTMLElement>('.outline-item--phrase')).find((element) =>
        element.textContent?.includes(title)
    ) as HTMLElement;

    await click(row);
}

describe("the desk — the workspace's phrase is a row, a pane, and a sentence (T4, AC2)", () => {
    it("lists the custom phrase under the catalog's title, after the numbered presets", async () => {
        const { container } = await mountDesk();

        // S2 (2026-11-29) — the rail's rows are INSTANCES (`GET /stories/:id/phrases`), so the preset rungs print
        // the projection's labels ("Summary 1", "Plotlines 1-3"), and only a kind with NO instance keeps a
        // kind-level row - which is why `Narrative` and the workspace's custom phrase still read as titles.
        expect(railPhraseNames(container)).toEqual([
            'Summary 1',
            'Plotlines 1',
            'Plotlines 2',
            'Plotlines 3',
            'Narrative',
            'World Bible'
        ]);
        // S2 (2026-11-29) — NO ROW WEARS A NUMBER. The presets used to keep a `Phrase 1/2/3` chip and the custom
        // row had none to keep, and that asymmetry was itself the numbering the request retired. The rail now prints
        // the projection's label per instance and the kind's title otherwise, so no row carries a number of the
        // desk's making — which is what the count below says out loud.
        const customRow = Array.from(container.querySelectorAll<HTMLElement>('.outline-item--phrase')).find((row) =>
            row.textContent?.includes('World Bible')
        )!;

        expect(customRow.querySelector('.outline-index')).toBeNull();
        expect(
            Array.from(container.querySelectorAll<HTMLElement>('.outline-item--phrase')).filter(
                (row) => row.querySelector('.outline-index') !== null
            )
        ).toHaveLength(0);
    });

    it('opens the phrase as a phrase: its catalog identity, and its own findings section', async () => {
        const { container } = await mountDesk();

        await pressPhrase(container, 'World Bible');

        expect(screen.getByRole('region', { name: 'Phrase — World Bible' })).toBeTruthy();
        // AC1 — the claims list rides the phrase, and its heading names the phrase rather than a folder.
        expect(screen.getByRole('region', { name: 'Findings — World Bible' })).toBeTruthy();
        // The rail never grew a story-level Findings row to open instead, and the folders that remain do.
        expect(screen.queryByText('Findings')).toBeNull();
        expect(screen.getByText('Digest')).toBeTruthy();
    });

    it('addresses the directive bar at the phrase the rail is standing on', async () => {
        const { container } = await mountDesk();

        await pressPhrase(container, 'World Bible');

        const bar = screen.getByTestId('directive-bar');

        // The label the bar prints and the label the rail row carries are one fact from `GET /phrases`. (The
        // focus object's own sentence and placeholder are pinned in `story-nav.phrases.test.ts`; the bar renders
        // the label and sends the refs, and its well keeps its own fixed prompt.)
        expect(bar.getAttribute('data-focus')).toBe('World Bible → Editor');
        expect(bar.querySelector('.directive-bar__label')?.textContent).toBe('World Bible → Editor');
    });

    it("keeps a preset's sentence byte-for-byte while the workspace carries a custom row", async () => {
        const { container } = await mountDesk();

        await pressPhrase(container, 'Summary');

        expect(screen.getByTestId('directive-bar').getAttribute('data-focus')).toBe('Summary → Editor');
    });
});

describe('the desk — adding and removing a phrase, with no reload in between (T4, AC2)', () => {
    it('posts the phrase the form was given, and the rail shows the row the re-read answered', async () => {
        const { container, client, store } = await mountDesk();

        await click(container.querySelector('[data-testid="outline-add-phrase"]') as HTMLElement);

        fireEvent.change(screen.getByTestId('outline-phrase-key'), { target: { value: 'themes' } });
        fireEvent.change(screen.getByTestId('outline-phrase-title'), { target: { value: 'Themes' } });
        // `click` is the desk's own settle helper: the press fires an async store verb, and the rail only moves
        // once the catalog re-read it starts has committed.
        await click(screen.getByTestId('outline-phrase-create'));

        expect(callsOf(client, 'createPhrase')).toEqual([[{ key: 'themes', title: 'Themes' }]]);
        // The rail is the receipt: the row the create route appended is on it, in catalog order, and the desk
        // never reloaded or re-opened the book to get there.
        expect(railPhraseNames(container)).toEqual([
            'Summary 1',
            'Plotlines 1',
            'Plotlines 2',
            'Plotlines 3',
            'Narrative',
            'World Bible',
            'Themes'
        ]);
        expect(callsOf(client, 'getPhraseCatalog').length).toBeGreaterThan(1);
        expect(store.getSnapshot().phraseCatalog?.map((row) => row.key)).toEqual([
            ...PHRASE_CATALOG_ROWS.map((row) => row.key),
            'world-bible',
            'themes'
        ]);
    });

    it('removes the custom row through its own button, and leaves the preset rows standing', async () => {
        const { container, client, store } = await mountDesk();

        await click(container.querySelector('[data-testid="outline-remove-world-bible"]') as HTMLElement);

        expect(callsOf(client, 'deletePhrase')).toEqual([['world-bible']]);
        expect(railPhraseNames(container)).toEqual([
            'Summary 1',
            'Plotlines 1',
            'Plotlines 2',
            'Plotlines 3',
            'Narrative'
        ]);
        // A preset never grows the affordance, so the desk cannot offer a press the route would refuse.
        expect(container.querySelector('[data-testid="outline-remove-summary"]')).toBeNull();
        expect(container.querySelectorAll('.outline-remove')).toHaveLength(0);
    });

    it("keeps the phrase out of the rail when the route refuses, and says the server's sentence", async () => {
        const { container, client, store } = await mountDesk({
            // Counted, like every route these cases read: a bare async fn has no call list to assert.
            createPhrase: vi.fn(async () => {
                throw new ApiError(409, 'a phrase named bibles already exists');
            })
        });

        await click(container.querySelector('[data-testid="outline-add-phrase"]') as HTMLElement);

        fireEvent.change(screen.getByTestId('outline-phrase-key'), { target: { value: 'bibles' } });
        fireEvent.change(screen.getByTestId('outline-phrase-title'), { target: { value: 'Bibles' } });
        await click(screen.getByTestId('outline-phrase-create'));

        expect(callsOf(client, 'createPhrase')).toEqual([[{ key: 'bibles', title: 'Bibles' }]]);
        // Nothing appeared, because nothing was created — and the refusal is the server's own line, not a
        // paraphrase or a silent rail.
        // S2 (2026-11-29) — the rail's rows are INSTANCES (`GET /stories/:id/phrases`), so the preset rungs print
        // the projection's labels ("Summary 1", "Plotlines 1-3"), and only a kind with NO instance keeps a
        // kind-level row - which is why `Narrative` and the workspace's custom phrase still read as titles.
        expect(railPhraseNames(container)).toEqual([
            'Summary 1',
            'Plotlines 1',
            'Plotlines 2',
            'Plotlines 3',
            'Narrative',
            'World Bible'
        ]);
        expect(store.getSnapshot().error).toBe('a phrase named bibles already exists');
    });
});
