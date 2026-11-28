// T4 (2026-11-29) — THE STORE'S CUSTOM-PHRASE VERBS: WORKSPACE WRITES, AND THE CATALOG IS THE RECEIPT.
//
// `StoryOutline` can only show a row the store has. Two rules decide whether the desk's add/remove flow is real
// or theatre, and neither is visible from a component:
//
//   1. THE WRITE BELONGS TO THE WORKSPACE, NOT TO THE OPEN BOOK. A custom phrase is a `GET /phrases` row that
//      every Story's rail lists, so `createPhrase`/`removePhrase` go through `mutate` WITHOUT a touched story id
//      — the `requestKnowledge` precedent (`state.knowledge.test.ts`). The proof is a call count: a verb that
//      passed the open Story out of habit would re-pull `getStory`, the story tree and the phrase read, and the
//      Author's open book would flicker on every phrase they add.
//   2. THE CATALOG RE-READ IS THE REPAINT. The rail derives its custom rows from `phraseCatalog`, so a write
//      that did not re-run that one read would leave the row missing until a reload, and the add form's own
//      collision check (which reads the same rows) would refuse a key the server had already deleted. The
//      assertion below is therefore "exactly one extra `getPhraseCatalog`, after the write answered" plus the
//      committed slot's exact rows — not "the rail eventually showed it".
//
// A refusal is pinned too: `mutate` answers `null`, no refresh runs, and the catalog keeps the rows it had. A
// failed POST is not a reason to tell the Author the workspace has no phrases.
import { describe, expect, it, vi } from 'vitest';

import { ApiError, type ApiClient, type PhraseCatalogEntry, type PhraseCreateInput } from './api';
import { fakeHarness, storyRow } from './testing/shell-fakes';
import { PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW } from './testing/product-values';

/** The call list of one mocked client method, as plain argument tuples. */
function callsOf(client: ApiClient, method: keyof ApiClient): unknown[][] {
    return (client[method] as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

/** The store's chain settles one microtask at a time; a write's refresh needs both ticks. */
async function flush(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
}

/** The row the Author adds, spelled once so the POST body, the receipt and the rail's expectation are one fact. */
const CREATE_INPUT = {
    key: 'themes',
    title: 'Themes',
    description: 'What the book keeps repeating.'
} satisfies PhraseCreateInput;

// The row the fake server appends — the same spread the fake's `createPhrase` performs, so the expectation below
// is the wire's answer rather than a second hand-written copy that could drift.
const THEMES_ROW: PhraseCatalogEntry = { ...PHRASE_CUSTOM_ROW, ...CREATE_INPUT, custom: true };

/**
 * A desk whose `GET /phrases` answers a SERVER-side list that the write routes move: the create appends the row,
 * the delete drops it. That statefulness is the point — the store is only correct if it asks the server again
 * rather than patching its own copy, and a fake that answered the same rows forever could not tell the two.
 */
function harness(
    options: {
        getPhraseCatalog?: ApiClient['getPhraseCatalog'];
        createPhrase?: ApiClient['createPhrase'];
        deletePhrase?: ApiClient['deletePhrase'];
    } = {}
) {
    let rows: PhraseCatalogEntry[] = [...PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW];

    const client = fakeHarness([storyRow('s1'), storyRow('s2')], [], {
        getPhraseCatalog: vi.fn(
            options.getPhraseCatalog ?? (async () => rows.map((row) => ({ ...row })))
        ),
        createPhrase: vi.fn(
            options.createPhrase ??
                (async (input: PhraseCreateInput) => {
                    const created: PhraseCatalogEntry = { ...PHRASE_CUSTOM_ROW, ...input, custom: true };

                    rows = [...rows, created];

                    return { ...created };
                })
        ),
        deletePhrase: vi.fn(
            options.deletePhrase ??
                (async (key: string) => {
                    rows = rows.filter((row) => row.key !== key);

                    return { deleted: key };
                })
        )
    });

    return { ...client, rows: () => rows };
}

describe('the store — the phrase catalog is a workspace read (T4, AC2)', () => {
    it('reads the catalog with the first paint, before any Story is open', async () => {
        const { client, store } = harness();

        // UNREAD, not empty: the snapshot a rail renders its preset-only frame from.
        expect(store.getSnapshot().phraseCatalog).toBeNull();

        store.start();
        await flush();

        expect(callsOf(client, 'getPhraseCatalog')).toEqual([[]]);
        expect(store.getSnapshot().phraseCatalog).toEqual([...PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW]);
        expect(store.getSnapshot().phraseCatalogError).toBeNull();
    });

    it('keeps the refusal a refusal: the catalog stays unread and the server sentence is cached', async () => {
        const { client, store } = harness({
            getPhraseCatalog: async () => {
                throw new ApiError(503, 'the phrase route is offline');
            }
        });

        store.start();
        await flush();

        // `null` is the frame the rail renders the PRESETS from. Committing `[]` here would let the desk claim
        // the workspace has no custom phrases because a route was down.
        expect(store.getSnapshot().phraseCatalog).toBeNull();
        expect(store.getSnapshot().phraseCatalogError).toBe('the phrase route is offline');
        expect(store.getSnapshot().error).toBe('the phrase route is offline');
        expect(callsOf(client, 'getPhraseCatalog')).toEqual([[]]);
    });
});

describe('the store — adding a phrase is a workspace write (T4, AC2)', () => {
    it('posts the form’s body unchanged, answers the created row, and re-reads the catalog once', async () => {
        const { client, store } = harness();

        store.start();
        await flush();

        const created = await store.createPhrase(CREATE_INPUT);
        await flush();

        // EXACTLY the form's object on the wire: the desk adds no story id and no invented flags.
        expect(callsOf(client, 'createPhrase')).toEqual([[CREATE_INPUT]]);
        expect(created).toMatchObject({ key: 'themes', title: 'Themes', custom: true });
        // Boot's read, then ONE re-run — and the re-run is what moves the slot.
        expect(callsOf(client, 'getPhraseCatalog')).toEqual([[], []]);
        expect(store.getSnapshot().phraseCatalog).toEqual([
            ...PHRASE_CATALOG_ROWS,
            PHRASE_CUSTOM_ROW,
            THEMES_ROW
        ]);
    });

    // THE SCOPE PROOF, same shape as `requestKnowledge`'s: a phrase belongs to every book, so none of them may
    // be pulled by a write that adds one.
    it('re-reads no Story route, because the phrase belongs to every book and to none', async () => {
        const { client, store } = harness();

        await store.openStory('s1');

        const before = {
            getStory: callsOf(client, 'getStory').length,
            getStoryKnowledge: callsOf(client, 'getStoryKnowledge').length,
            getPhrase: callsOf(client, 'getPhrase').length
        };

        await store.createPhrase(CREATE_INPUT);
        await flush();

        expect(callsOf(client, 'getStory').length).toBe(before.getStory);
        expect(callsOf(client, 'getStoryKnowledge').length).toBe(before.getStoryKnowledge);
        expect(callsOf(client, 'getPhrase').length).toBe(before.getPhrase);
        // The book is still open, untouched, while the workspace gained a row.
        expect(store.getSnapshot().activeStoryId).toBe('s1');
    });

    it('answers null and moves no row when the route refuses the add', async () => {
        const { client, store } = harness({
            createPhrase: async () => {
                throw new ApiError(409, 'a phrase named themes already exists');
            }
        });

        store.start();
        await flush();

        expect(await store.createPhrase(CREATE_INPUT)).toBeNull();

        // A failed POST re-reads nothing — the catalog keeps exactly the rows the boot read answered, so the rail
        // and the form's collision check keep agreeing with the server rather than with a guess.
        expect(callsOf(client, 'getPhraseCatalog')).toEqual([[]]);
        expect(store.getSnapshot().phraseCatalog).toEqual([...PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW]);
        // The refusal is the shell's line, and it is the server's sentence, not a paraphrase.
        expect(store.getSnapshot().error).toBe('a phrase named themes already exists');
        expect(store.getSnapshot().phraseCatalogError).toBeNull();
    });
});

describe('the store — removing a phrase is the same write, backwards (T4, AC2c)', () => {
    it('deletes by key, and the re-read is what takes the row off the rail', async () => {
        const { client, store } = harness();

        store.start();
        await flush();

        const removed = await store.removePhrase('world-bible');
        await flush();

        // The route's own address is the KEY, and only the key: `DELETE /phrases/:key`, customs only.
        expect(callsOf(client, 'deletePhrase')).toEqual([['world-bible']]);
        expect(removed).toEqual({ deleted: 'world-bible' });
        expect(callsOf(client, 'getPhraseCatalog')).toEqual([[], []]);
        // The custom is gone and the presets are standing: a refresh that answered the preset rows is the
        // server's answer, and the desk does not re-add the row it just deleted.
        expect(store.getSnapshot().phraseCatalog).toEqual(PHRASE_CATALOG_ROWS);
        expect(store.getSnapshot().phraseCatalog?.some((row) => row.custom === true)).toBe(false);
    });

    it('re-reads no Story route when a phrase is removed, and leaves the open book alone', async () => {
        const { client, store } = harness();

        await store.openStory('s1');

        const before = {
            getStory: callsOf(client, 'getStory').length,
            getStoryKnowledge: callsOf(client, 'getStoryKnowledge').length,
            getPhrase: callsOf(client, 'getPhrase').length
        };

        await store.removePhrase('world-bible');
        await flush();

        expect(callsOf(client, 'getStory').length).toBe(before.getStory);
        expect(callsOf(client, 'getStoryKnowledge').length).toBe(before.getStoryKnowledge);
        expect(callsOf(client, 'getPhrase').length).toBe(before.getPhrase);
        expect(store.getSnapshot().activeStoryId).toBe('s1');
    });

    it('answers null and keeps the row when the route refuses the delete', async () => {
        const { client, store } = harness({
            deletePhrase: async () => {
                throw new ApiError(400, 'a preset phrase cannot be removed');
            }
        });

        store.start();
        await flush();

        expect(await store.removePhrase('summary')).toBeNull();
        expect(callsOf(client, 'getPhraseCatalog')).toEqual([[]]);
        expect(store.getSnapshot().phraseCatalog).toEqual([...PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW]);
        expect(store.getSnapshot().error).toBe('a preset phrase cannot be removed');
    });
});
