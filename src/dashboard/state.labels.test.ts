// WORKSPACE LABEL (2026-11-30) — `renamePhrase`: the store half of naming ONE instance row.
//
// The rail, the Seed pane and the picker all show the same rows, so a name written from a rail row has to land in the
// ONE place that holds them: `snapshot.phraseInstances[storyId]`. Three rules, and the tests below are each one of them:
//
//   1. THE WRITE IS ADDRESSED BY ROW ID. `PATCH /stories/:id/phrases/:phraseId/label` (`api.ts:patchPhraseLabel`) —
//      an instance row, never the kind, because two `summary` rows in one workspace carry two names. The store trims
//      before the wire so the frame it paints and the row the route stores cannot differ by whitespace.
//   2. THE ANSWERED ROW IS COMMITTED IN PLACE, and the rest of the rail is byte-identical. The route answers the row
//      it wrote (`routes.ts`), which is what `mutate`'s fan-out re-read agrees with; the in-place commit is what makes
//      the rail say the new name in the frame the Author pressed Save in, instead of waiting a round-trip. A row the
//      cache never carried is NOT inserted — the rail lists rows the read answered, and inventing one out of order
//      would put a row on the tree that no read has ever claimed.
//   3. A REFUSAL CHANGES NO ROW. `mutate` answers `null` and puts the server's sentence on the shell's one error line
//      (L-13); a cache patched ahead of a refused write is a rail showing a name the server never took.
//
// Call lists are asserted as EXACT argument tuples, the way `state.instances.test.ts` does it, so a phantom argument
// or a label that reached the wire untrimmed fails here rather than in a pane.
import { describe, expect, it, vi } from 'vitest';

import { ApiError, type ApiClient, type PhraseInstanceRow } from './api';
import { fakeHarness, storyRow } from './testing/shell-fakes';
import { fixturePhraseInstances } from './testing/story-fixtures';

/** The call list of one mocked client method, as plain argument tuples. */
function callsOf(client: ApiClient, method: keyof ApiClient): unknown[][] {
    return (client[method] as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

/** The store's chain settles one microtask at a time; a write's refresh needs both ticks. */
async function flush(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * A branched book, opened, with TWO Summaries on the rail.
 *
 * THE FAKE HAS TO MOVE THE ROW, the way the route does. `testing/shell-fakes.tsx` keeps one mutable copy of the
 * instance rows for exactly this reason, and this file needs the same pair with a fixture that has two Summary rows
 * (`fixturePhraseInstances`, where the desk-wide list has one): the read answers the mutable copy, and
 * `patchPhraseLabel` edits it — trim, blank clears to the row's own key, and an id the list does not carry is the
 * route's 404. A harness that answered the fixture fresh on every read would let a test commit a rename and then
 * watch its own re-read erase it, which is the fake disagreeing with the server it stands in for.
 *
 * `overrides` lets a case replace either leg (the refusal pair), which is the standing rule for a fake default.
 */
async function harness(overrides: Partial<ApiClient> = {}) {
    const rows = fixturePhraseInstances().map((row) => ({ ...row }));

    const built = fakeHarness([storyRow('s1')], [], {
        getStoryPhraseInstances: vi.fn(async () => rows.map((row) => ({ ...row }))),
        patchPhraseLabel: vi.fn(async (storyId: string, phraseId: string, input: { label: string }) => {
            const index = rows.findIndex((row) => row.id === phraseId);

            if (index < 0) throw new ApiError(404, `no phrase instance ${phraseId} in this story`, storyId);

            const trimmed = input.label.trim();
            const renamed = { ...rows[index]!, label: trimmed === '' ? rows[index]!.key : trimmed };

            rows.splice(index, 1, renamed);

            return { ...renamed };
        }),
        ...overrides
    });

    await built.store.openStory('s1');
    await flush();

    return built;
}

/** One Story's rows out of the snapshot, as the rail sees them. */
const rowsOf = (store: ReturnType<typeof fakeHarness>['store'], id = 's1'): PhraseInstanceRow[] =>
    store.getSnapshot().phraseInstances[id] ?? [];

describe('the store — one row, one name (T4 R3)', () => {
    it('writes the trimmed name to the ROW ID, and answers the row the route returned', async () => {
        const { client, store } = await harness();

        const row = await store.renamePhrase('s1', 'ph_plotlines_2', '  Plotlines the second  ');
        await flush();

        // ONE call, and the arguments are the route's: the Story, the ROW, and a body with the trimmed label.
        expect(callsOf(client, 'patchPhraseLabel')).toEqual([['s1', 'ph_plotlines_2', { label: 'Plotlines the second' }]]);
        expect(row?.label).toBe('Plotlines the second');
    });

    it('replaces the pressed row in the rail and leaves every sibling byte-identical', async () => {
        const { store } = await harness();
        const before = rowsOf(store);

        await store.renamePhrase('s1', 'ph_plotlines_2', 'Plotlines the second');
        await flush();

        const after = rowsOf(store);

        // The tree is the same tree: five rows, same ids, same order. A rename is a NAME, not a re-parent.
        expect(after.map((row) => row.id)).toEqual(before.map((row) => row.id));
        expect(after.find((row) => row.id === 'ph_plotlines_2')?.label).toBe('Plotlines the second');

        // Every OTHER row is what the read answered, untouched — including the sibling that shares the kind. The
        // label is per INSTANCE, and a store that patched by `key` would have renamed `ph_plotlines_1` as well.
        expect(after.filter((row) => row.id !== 'ph_plotlines_2')).toEqual(
            before.filter((row) => row.id !== 'ph_plotlines_2')
        );
        expect(after.find((row) => row.id === 'ph_plotlines_1')?.label).toBe('Plotlines 1');
    });

    it('names one row of a kind without touching the other row of that kind, in either direction', async () => {
        const { client, store } = await harness();

        await store.renamePhrase('s1', 'ph_summary_2', 'The quiet Summary');
        await flush();

        expect(callsOf(client, 'patchPhraseLabel')).toEqual([['s1', 'ph_summary_2', { label: 'The quiet Summary' }]]);

        const after = rowsOf(store);

        expect(after.find((row) => row.id === 'ph_summary_2')?.label).toBe('The quiet Summary');
        expect(after.find((row) => row.id === 'ph_summary_1')?.label).toBe('Summary 1');
    });

    it('clears a name with a blank, and the row falls back to the phrase id the rail prints', async () => {
        const { client, store } = await harness();

        await store.renamePhrase('s1', 'ph_summary_1', '   ');
        await flush();

        // THE WIRE GETS THE BLANK, not the key: `''` is the instruction to remove the name, and pre-substituting
        // `summary` here would store a NAME that happens to spell the id.
        expect(callsOf(client, 'patchPhraseLabel')).toEqual([['s1', 'ph_summary_1', { label: '' }]]);

        // The route answers the row with its fallback name — the key (`api.ts:PhraseInstanceRow.label`) — and the
        // store files exactly that, which is what makes the rail print `summary` in the same frame.
        const row = rowsOf(store).find((existing) => existing.id === 'ph_summary_1');

        expect(row?.label).toBe('summary');
        // The rest of the row is the projection's own data, not something the desk rebuilt: the ordinal and the
        // parent edge are untouched by a rename.
        expect(row?.instance).toBe(1);
        expect(row?.parent_phrase_id).toBeNull();
    });

    it('re-reads the instance list after the write, so the rail agrees with the route that owns the row', async () => {
        const { client, store } = await harness();
        const before = callsOf(client, 'getStoryPhraseInstances').length;

        await store.renamePhrase('s1', 'ph_plotlines_1', 'River names');
        await flush();

        const reads = callsOf(client, 'getStoryPhraseInstances');

        // `mutate`'s touched-Story fan-out includes the instance read (`state.ts:mutate`): the committed row is the
        // fast frame, and the re-read is the frame that proves the server kept it.
        expect(reads).toHaveLength(before + 1);
        expect(reads[reads.length - 1]).toEqual(['s1']);
        expect(rowsOf(store).find((row) => row.id === 'ph_plotlines_1')?.label).toBe('River names');
    });

    it('keeps every row on a refusal, and puts the server’s sentence on the shell’s line', async () => {
        const { client, store } = await harness({
            patchPhraseLabel: vi.fn(async (): Promise<never> => {
                throw new ApiError(404, 'no phrase instance ph_plotlines_9 in this story', 's1');
            })
        });
        const before = rowsOf(store);

        const row = await store.renamePhrase('s1', 'ph_plotlines_9', 'a name for a row that is not there');
        await flush();

        // `null` is the store's "the write did not land" (`state.ts:mutate`), and the sentence is the server's.
        expect(row).toBeNull();
        expect(store.getSnapshot().error).toBe('no phrase instance ph_plotlines_9 in this story');
        // Nothing moved — not the row the Author pressed, and not the rows that share its kind.
        expect(rowsOf(store)).toEqual(before);
        expect(callsOf(client, 'patchPhraseLabel')).toEqual([
            ['s1', 'ph_plotlines_9', { label: 'a name for a row that is not there' }]
        ]);
    });

    it('does not insert a row the rail never listed, even when the route answers one', async () => {
        // A row deleted under the press: the route still answers the shape it wrote, and a cache that inserted it
        // would put an instance back on a tree that has moved on. The re-read files the truth one tick later.
        const ghost: PhraseInstanceRow = {
            ...fixturePhraseInstances()[0],
            id: 'ph_deleted_1',
            label: 'a row nobody listed'
        };
        const { store } = await harness({
            patchPhraseLabel: vi.fn(async (): Promise<PhraseInstanceRow> => ({ ...ghost }))
        });
        const before = rowsOf(store);

        const row = await store.renamePhrase('s1', 'ph_deleted_1', 'a row nobody listed');
        await flush();

        expect(row?.id).toBe('ph_deleted_1');
        expect(rowsOf(store)).toEqual(before);
        expect(rowsOf(store).some((existing) => existing.id === 'ph_deleted_1')).toBe(false);
    });
});
