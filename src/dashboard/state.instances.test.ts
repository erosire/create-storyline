// S2 (2026-11-29) — THE STORE HOLDS THE INSTANCE ROWS, THE FOCUS, AND THE `?phrase=` THAT FOLLOWS FROM IT.
//
// The rail, the Summary pane and the Seed pane each show a slice of one book, and on a branched book those slices only
// agree if ONE place decides which instance is live. Three rules decide it, and none is visible from a component:
//
//   1. THE ROWS ARE A READ OF THEIR OWN (`GET /stories/:id/phrases`), filed per Story. Its failure keeps its OWN slot
//      (`phraseInstanceErrors`) and leaves the rows ABSENT rather than `[]`: the rail falls back to the kind rows it
//      already renders, and a rail that printed an empty tree off a 503 would tell the Author a book with four Summaries
//      has none (the standing "unknown is not empty" rule).
//   2. THE FOCUS IS STORE STATE, NOT RAIL STATE (`activePhraseIds`). `?phrase=` is not a look: the group read answers
//      the focused instance's groups, the focused kind's detail read answers its entries, and every write body
//      addresses the same id. In a component, a refetch would silently drop the focus (P1). (The Story frame is not
//      one of those reads — `GET /stories/:id` ignores the query, `routes.ts:2213-2221`, so it is the plain read.)
//   3. THE FOCUS IS PER KIND. The desk holds the groups AND the chapter entries AND the prose rows at once, while
//      the focus names ONE row. So `?phrase=` rides only the reads of the focused row's OWN kind — asking the
//      Summary's route about a Plotlines row is refused, 409 for a row of another KIND and 404 for an id the book
//      does not hold (`projections.ts:2616`/`:2620`, answered at `routes.ts:1487-1494`) — and a focus naming a row
//      the read does not carry is cleared instead of sent, because `?phrase=` for a deleted instance is a 404 on
//      every phrase read of the book.
//
// The call lists are asserted as exact argument tuples, so an arity change (a phantom `undefined` second argument on a
// book that has one Summary, or a focus that rides a read it does not belong to) fails here rather than in a pane.
import { describe, expect, it, vi } from 'vitest';

import { ApiError, type ApiClient } from './api';
import { fakeHarness, storyRow } from './testing/shell-fakes';
import { fixturePhraseInstances, fixturePhraseVersions } from './testing/story-fixtures';

/** The call list of one mocked client method, as plain argument tuples. */
function callsOf(client: ApiClient, method: keyof ApiClient): unknown[][] {
    return (client[method] as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

/** The last call of a method — the one a focus change just caused. */
function lastCall(client: ApiClient, method: keyof ApiClient): unknown[] {
    const calls = callsOf(client, method);

    return calls[calls.length - 1] ?? [];
}

/** The store's chain settles one microtask at a time; a write's refresh needs both ticks. */
async function flush(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
}

/** A book that has branched: two Summaries, each with a Plotlines child, from the desk's own fixture. */
function harness(
    options: {
        getStoryPhraseInstances?: ApiClient['getStoryPhraseInstances'];
    } = {}
) {
    const { client, store } = fakeHarness([storyRow('s1')], [], {
        getStoryPhraseInstances: vi.fn(
            options.getStoryPhraseInstances ?? (async () => fixturePhraseInstances().map((row) => ({ ...row })))
        )
    });

    return { client, store };
}

describe('the store — the phrase instance list (S2)', () => {
    it('reads the instance rows with the Story, and files them per book', async () => {
        const { client, store } = harness();

        // UNREAD, not empty: the frame the rail paints its kind rows from.
        expect(store.getSnapshot().phraseInstances.s1).toBeUndefined();

        await store.openStory('s1');
        await flush();

        expect(callsOf(client, 'getStoryPhraseInstances')).toEqual([['s1']]);
        // The rail's own order arrives as the wire sent it — the tree is `story-nav`'s job, not a store sort.
        expect(store.getSnapshot().phraseInstances.s1?.map((row) => row.id)).toEqual([
            'ph_summary_1',
            'ph_plotlines_1',
            'ph_plotlines_2',
            'ph_summary_2',
            'ph_plotlines_3'
        ]);
        expect(store.getSnapshot().phraseInstanceErrors.s1).toBeUndefined();
        // No focus, so every read is still the server's default instance — the frame a book had before instances.
        expect(store.getSnapshot().activePhraseIds.s1).toBeUndefined();
        expect(callsOf(client, 'getStory')).toEqual([['s1']]);
    });

    it('keeps a failed instance read in its own slot, with the rows ABSENT rather than empty', async () => {
        const { client, store } = harness({
            getStoryPhraseInstances: async () => {
                throw new ApiError(503, 'the instance route is offline');
            }
        });

        await store.openStory('s1');
        await flush();

        // `[]` here would be a VERDICT: "this book holds no phrases". The honest frame is absent rows plus the server's
        // own sentence, which is what lets the rail render its kind fallback with a reason above it (L-13).
        expect(store.getSnapshot().phraseInstances.s1).toBeUndefined();
        expect(store.getSnapshot().phraseInstanceErrors.s1).toBe('the instance route is offline');
        // The failure is scoped to the instance route: the book itself, and the group read, are still current, so the
        // desk keeps painting the rest of the Story rather than blanking it.
        expect(store.getSnapshot().storyViews.s1).toBeTruthy();
        expect(store.getSnapshot().phraseErrors.s1).toBeUndefined();
        expect(callsOf(client, 'getPhrase')).toEqual([['s1']]);
    });
});

describe('the store — the instance focus decides `?phrase=`, per kind (S2)', () => {
    it('focuses a Summary instance and refetches the group read addressed to it, the frame unfocused', async () => {
        const { client, store } = harness();

        await store.openStory('s1');
        await flush();
        await store.setActivePhrase('s1', 'ph_summary_2');
        await flush();

        expect(store.getSnapshot().activePhraseIds.s1).toBe('ph_summary_2');
        // THE GROUP READ CARRIES THE ROW; THE STORY FRAME CARRIES NOTHING. `getPhrase` answers THAT instance's five
        // groups, and its options object is the wire's `?phrase=` segment (`api.ts:getPhrase`, the route that reads
        // it at `routes.ts:2273`). The frame IS refetched by the focus change, but `GET /stories/:id` never reads a
        // query (`routes.ts:2213-2221`; swagger `:419-422` declares no parameter) and answers the single `summary`
        // mirror row, so BOTH of its calls are the plain one-argument read. The whole call list is asserted: a second
        // element on either tuple is the inert send DESK-U5 removed.
        expect(callsOf(client, 'getStory')).toEqual([['s1'], ['s1']]);
        expect(lastCall(client, 'getPhrase')).toEqual(['s1', { phraseId: 'ph_summary_2' }]);
        // The OTHER kind's surface does not move at all: a Summary focus refetches the Summary's reads and nothing
        // else, so the chapter entries stay on the row the Author is not looking at. (D-4 closed the gap this pin
        // used to report as upstream: `getPhraseDetail` now takes `{phraseId}` and the store sends it — but a
        // SUMMARY focus may not address a PLOTLINES read, so on this frame the detail route is still not called.)
        expect(callsOf(client, 'getPhraseDetail')).toEqual([]);
    });

    it('leaves another kind’s reads unaddressed when the focus names a Plotlines row', async () => {
        const { client, store } = harness();

        await store.openStory('s1');
        await flush();
        await store.setActivePhrase('s1', 'ph_plotlines_1');
        await flush();

        expect(store.getSnapshot().activePhraseIds.s1).toBe('ph_plotlines_1');
        // ONE kind's row may not be sent to another kind's route, and the frame never carries one at all: the Story
        // read ignores the query (`routes.ts:2213-2221`, swagger `:419-422`), and the Summary's group read refuses a
        // Plotlines id with the 409 that names the row and the rail that takes it (`projections.ts:2620`,
        // `routes.ts:1490-1493`). So both keep the plain one-argument call — the same request a book with a single
        // Summary makes — whatever the rail is lit on. The whole Story call list is the pin: the focus change
        // refetches the frame, and NEITHER read gains a second argument.
        expect(callsOf(client, 'getStory')).toEqual([['s1'], ['s1']]);
        expect(lastCall(client, 'getPhrase')).toEqual(['s1']);
        // The focused row's OWN surface does move, which is the point of focusing it at all — and since D-4 it moves
        // ADDRESSED: `?phrase=` rides the detail read, so the chapter entries the pane shows are the focused row's
        // and not the kind's default row's. Before D-4 the third argument was never sent, which is the half of the
        // rail-versus-pane drift this package keeps calling by that name.
        expect(callsOf(client, 'getPhraseDetail')).toEqual([['s1', 'plotlines', { phraseId: 'ph_plotlines_1' }]]);
    });

    it('clears a focus that names a row the read does not carry, rather than 404ing every read', async () => {
        const { client, store } = harness();

        await store.openStory('s1');
        await flush();
        // The instance was deleted under the Author (or the id came from a stale selection object): the row is not in
        // the rail's own list, so it is not a focus.
        await store.setActivePhrase('s1', 'ph_plotlines_9');
        await flush();

        expect(store.getSnapshot().activePhraseIds.s1).toBeUndefined();
        expect(lastCall(client, 'getStory')).toEqual(['s1']);
        expect(lastCall(client, 'getPhrase')).toEqual(['s1']);
    });

    it('drops the focus on `null`, which is the server’s default instance', async () => {
        const { client, store } = harness();

        await store.openStory('s1');
        await flush();
        await store.setActivePhrase('s1', 'ph_summary_2');
        await flush();
        await store.setActivePhrase('s1', null);
        await flush();

        expect(store.getSnapshot().activePhraseIds.s1).toBeUndefined();
        // The reads go back to the shape every pre-instance caller describes — a one-argument call, no empty second
        // argument — which is what keeps a book that never branched on the request it has always made.
        expect(lastCall(client, 'getStory')).toEqual(['s1']);
        expect(lastCall(client, 'getPhrase')).toEqual(['s1']);
    });
});

describe('the store — starting an instance grows the rail (S2)', () => {
    it('posts the start body unchanged and re-reads the instance list, because the receipt is a NEW row', async () => {
        const { client, store } = harness();

        await store.openStory('s1');
        await flush();

        const readsBefore = callsOf(client, 'getStoryPhraseInstances').length;
        const started = await store.startPhrase('s1', 'plotlines', {
            source: 'phrase',
            from_phrase_id: 'ph_summary_1'
        });
        await flush();

        // THE BODY IS THE ROUTE'S, key for key: the picked parent travels as `from_phrase_id`, and the desk adds no
        // story id, no `vector_hash` (the combination list is U3's surface) and no invented ordinal.
        expect(callsOf(client, 'startPhrase')).toEqual([
            ['s1', 'plotlines', { source: 'phrase', from_phrase_id: 'ph_summary_1' }]
        ]);
        // The receipt's own arm, reported honestly: a start seeded from an instance says `phrase`.
        expect(started?.source).toBe('phrase');
        // And the rail re-reads: a second Summary or a new Plotlines child is a ROW, and a store that patched its own
        // copy would show a row the server never named (the label and the parent edge are the projection's).
        expect(callsOf(client, 'getStoryPhraseInstances').length).toBe(readsBefore + 1);
    });

    it('keeps the workspace catalog and the per-book instance list as two reads', async () => {
        const { client, store } = harness();

        await store.openStory('s1');
        await flush();

        // `GET /phrases` answers the KINDS every book shares; `GET /stories/:id/phrases` answers the ROWS this one
        // holds. Opening a book therefore pulls the rows and leaves the workspace catalog where it is (the catalog is
        // a first-paint read, pinned in `state.phrases.test.ts`), and the two land in two slots: collapsing them would
        // put another book's instances on this rail, or empty the rail on a workspace refusal.
        expect(callsOf(client, 'getPhraseCatalog')).toEqual([]);
        expect(callsOf(client, 'getStoryPhraseInstances')).toEqual([['s1']]);
        expect(store.getSnapshot().phraseCatalog ?? null).toBeNull();
        expect(store.getSnapshot().phraseInstances.s1).toHaveLength(5);
    });
});

describe('the store — the per-instance sign-off, hard delete and version read (B4)', () => {
    /** The fake's own mutable row list: sign-off edits it and delete removes from it, exactly as the route does. */
    function liveHarness() {
        return fakeHarness([storyRow('s1')]);
    }

    it('signs off the row by id, patches the cache from the answer, and re-reads the rail', async () => {
        const { client, store } = liveHarness();

        await store.openStory('s1');
        await flush();
        const readsBefore = callsOf(client, 'getStoryPhraseInstances').length;
        const signed = await store.signOffPhrase('s1', 'ph_plotlines_1');
        await flush();

        expect(callsOf(client, 'signOffPhrase')).toEqual([['s1', 'ph_plotlines_1']]);
        // The answer is the row the route wrote, and the store files it into the rail's cache before `mutate`'s
        // re-read confirms the list.
        expect(signed?.id).toBe('ph_plotlines_1');
        expect(signed?.signed_off).toBe(true);
        expect(
            store.getSnapshot().phraseInstances.s1?.find((row) => row.id === 'ph_plotlines_1')?.signed_off
        ).toBe(true);
        // The rail is re-read: a sign-off is a row change, and P1 keeps the server's answer authoritative.
        expect(callsOf(client, 'getStoryPhraseInstances').length).toBe(readsBefore + 1);
    });

    it('deletes the row by id, drops it from the cache, and clears the focus it named', async () => {
        const { client, store } = liveHarness();

        await store.openStory('s1');
        await flush();
        await store.setActivePhrase('s1', 'ph_plotlines_1');
        await flush();

        expect(store.getSnapshot().activePhraseIds.s1).toBe('ph_plotlines_1');

        const deleted = await store.deletePhraseInstance('s1', 'ph_plotlines_1');
        await flush();

        expect(callsOf(client, 'deletePhraseInstance')).toEqual([['s1', 'ph_plotlines_1']]);
        expect(deleted).toEqual({ deleted: 'ph_plotlines_1' });
        // The row is gone from the rail's cache, and the focus that named it with it: `?phrase=` for a deleted row
        // would 404 every phrase read of the book.
        expect(store.getSnapshot().phraseInstances.s1?.map((row) => row.id)).toEqual([
            'ph_summary_1',
            'ph_plotlines_2',
            'ph_plotlines_3'
        ]);
        expect(store.getSnapshot().activePhraseIds.s1).toBeUndefined();
        // The re-read confirms it: the fake's own list no longer carries the row either.
        expect(lastCall(client, 'getStoryPhraseInstances')).toEqual(['s1']);
    });

    it('leaves an UNRELATED focus alone when another row is deleted', async () => {
        const { store } = liveHarness();

        await store.openStory('s1');
        await flush();
        await store.setActivePhrase('s1', 'ph_plotlines_2');
        await flush();
        await store.deletePhraseInstance('s1', 'ph_plotlines_1');
        await flush();

        // Deleting a sibling is not a focus change: `ph_plotlines_2` still names a live row.
        expect(store.getSnapshot().activePhraseIds.s1).toBe('ph_plotlines_2');
    });

    it('reads one source’s clean versions and commits nothing — the pane owns the picker’s own state', async () => {
        const versions = fixturePhraseVersions('ph_summary_1');
        const { client, store } = liveHarness();

        await store.openStory('s1');
        await flush();

        expect(await store.loadPhraseVersions('s1', 'ph_summary_1')).toEqual(versions);
        expect(callsOf(client, 'getPhraseVersions')).toEqual([['s1', 'ph_summary_1']]);
        // No cache write: the versions belong to a row the Author is not standing on, and filing them into a
        // phrase read would move the pane under the cursor (the D-71 mis-slot class).
        expect(store.getSnapshot().phraseInstances.s1?.map((row) => row.id)).toEqual([
            'ph_summary_1',
            'ph_plotlines_1',
            'ph_plotlines_2',
            'ph_plotlines_3'
        ]);
    });
});

describe('the store — a start focuses the NEW instance (B4)', () => {
    it('commits the receipt’s row id as the frame’s focus, so the pane behind the start is the row it minted', async () => {
        const { client, store } = harness();

        await store.openStory('s1');
        await flush();

        await store.startPhrase('s1', 'plotlines', {
            source: 'phrase',
            from_phrase_id: 'ph_summary_1',
            from_vector_hash: 'vhash_clean_2'
        });
        await flush();

        // The body keeps the chosen hash (the route names the exact compiled combination)...
        expect(callsOf(client, 'startPhrase')).toEqual([
            [
                's1',
                'plotlines',
                { source: 'phrase', from_phrase_id: 'ph_summary_1', from_vector_hash: 'vhash_clean_2' }
            ]
        ]);
        // ...and the receipt's `phrase_id` is the focus, never the kind's default row: the server named the new
        // instance, and a desk that kept its old focus would show another row's groups behind a successful start.
        expect(store.getSnapshot().activePhraseIds.s1).toBe('phrase_plotlines_1');
    });
});
