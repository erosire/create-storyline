// T4 / PER-PIECE LIFECYCLE (2026-11-30) — the store's scoped verbs, and the one aggregate Stop that remains.
//
// The store is the only memory (P1): a lifecycle press does not patch `stopped`/`stopped_knowledge` by hand. It
// POSTs the scoped route and then `mutate`'s fan-out re-reads the Story, the phrase instances and the knowledge frame,
// so the rail's Resume-vs-Stop control is driven by the server's refreshed state in the frame the Author pressed it.
//
// The aggregate rule is pinned from both directions: `stopAll` still issues the per-Story Stop, and there is no
// `store.resume` at all — the workspace can be stopped as a whole but resumed only piece by piece.
import { describe, expect, it } from 'vitest';

import type { ApiClient } from './api';
import { fakeHarness, storyRow } from './testing/shell-fakes';

/** The call list of one mocked client method, as plain argument tuples. */
function callsOf(client: ApiClient, method: keyof ApiClient): unknown[][] {
    return (client[method] as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

describe('the store — scoped lifecycle verbs (T4)', () => {
    it('sends the phrase row id and refreshes the Story, instances and the desk', async () => {
        const { client, store } = fakeHarness([storyRow('s1')]);

        await store.stopPhrase('s1', 'ph_summary_2');

        expect(callsOf(client, 'stopPhrase')).toEqual([['s1', 'ph_summary_2']]);
        // `mutate`'s choreography is what makes the rail flip without a hand-patch: the phrase instance read and the
        // Story read both run after the verb.
        expect(callsOf(client, 'getStoryPhraseInstances')).toEqual([['s1']]);
        expect(callsOf(client, 'getStory')).toEqual([['s1']]);
    });

    it('resumes one phrase instance without touching a sibling or the whole Story', async () => {
        const { client, store } = fakeHarness([storyRow('s1')]);

        await store.resumePhrase('s1', 'ph_summary_1');

        expect(callsOf(client, 'resumePhrase')).toEqual([['s1', 'ph_summary_1']]);
        // The scoped Resume is NOT the retired aggregate verb, and it never fans out to every Story.
        expect(callsOf(client, 'stop')).toEqual([]);
        expect('resume' in store).toBe(false);
    });

    it('sends each knowledge shelf as its own category', async () => {
        const { client, store } = fakeHarness([storyRow('s1')]);

        await store.stopKnowledge('s1', 'locations');
        await store.resumeKnowledge('s1', 'items');

        expect(callsOf(client, 'stopKnowledge')).toEqual([['s1', 'locations']]);
        expect(callsOf(client, 'resumeKnowledge')).toEqual([['s1', 'items']]);
        // `mutate`'s fan-out re-reads the Story (which carries the shelf holds) and the Story's knowledge projection,
        // so a shelf's hold cannot stay stale on the rail.
        expect(callsOf(client, 'getStory')).toEqual([['s1'], ['s1']]);
        expect(callsOf(client, 'getStoryKnowledge')).toEqual([['s1'], ['s1']]);
    });
});

describe('the store — the one aggregate lifecycle verb (T4)', () => {
    it('Stop everything still stops every working workspace and skips the already-stopped one', async () => {
        const ready = storyRow('ready_book', { status: 'ready' });
        const running = storyRow('running_book', { status: 'pending', pending_kind: 'drained', active_runs: 2 });
        const stopped = storyRow('stopped_book', { status: 'stopped', active_runs: 0 });
        const done = storyRow('done_book', { status: 'completed' });
        const { client, store } = fakeHarness([ready, running, stopped, done]);

        await store.reload();

        const results = await store.stopAll();

        // The cord reaches the books that could still be working, and does not re-stop a halted one or a finished one.
        expect(callsOf(client, 'stop')).toEqual([['ready_book'], ['running_book']]);
        expect(results).toHaveLength(2);
        // There is no aggregate resume on the store, by name or by route.
        expect('resume' in store).toBe(false);
    });
});
