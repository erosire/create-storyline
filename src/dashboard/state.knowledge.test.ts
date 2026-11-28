// T2 (2026-11-28) — THE WORKSPACE KNOWLEDGE SURFACE IN THE STORE.
//
// A component test can prove the pane prints rows; it cannot answer the two questions this surface lives or
// dies on, and both are questions about WHEN and HOW OFTEN the desk asks:
//
//   1. THE READ IS WORKSPACE-SCOPED. `GET /knowledge` takes no Story, the rows are shared by every book, and a
//      Story deletion leaves them standing. A store that read them per Story would compile, render, and put the
//      rows back under one book through the back door — so the pins below are CALL COUNTS and ARGUMENT LISTS,
//      not rendered ink: exactly one flight for the whole desk, and never a story id in the arguments.
//   2. UNREAD IS NOT EMPTY. `entries: null` is the desk not knowing; `characters: []` is the workspace having
//      no rows. A store that committed an empty surface after a 503 would let the pane tell the Author the
//      workspace is empty when the desk merely could not read it — so a refusal keeps `null` and caches the
//      server's own sentence (the `phraseCatalog: null` rule).
//
// The verbs are pinned on the same two rules: a knowledge REQUEST re-reads the two workspace routes and NO
// Story route, and `deleteStory` drops the book's caches without touching the rows that outlive it.
import { describe, expect, it, vi } from 'vitest';

import { ApiError, type ApiClient, type KnowledgeRequestInput, type StreamKind } from './api';
import { fakeHarness, storyRow } from './testing/shell-fakes';
import { fixtureKnowledgeEntries, fixtureKnowledgeFrame, fixtureKnowledgeRequests } from './testing/story-fixtures';

/** The call list of one mocked client method, as plain argument tuples. */
function callsOf(client: ApiClient, method: keyof ApiClient): unknown[][] {
    return (client[method] as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

/**
 * A stream handler is synchronous and the refresh it starts is not, so a test that fires an event has to let
 * the store's chain settle before reading the snapshot (the same two-tick flush the phrase suites use).
 */
async function flush(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * The desk with the workspace surface in the state the test asks for. The stream handler is captured so the
 * event-driven refreshes are testable, and all three knowledge routes are counted mocks even when the test
 * drives `testing/shell-fakes.tsx`'s default answers.
 */
function harness(
    options: {
        getWorkspaceKnowledge?: ApiClient['getWorkspaceKnowledge'];
        listKnowledgeRequests?: ApiClient['listKnowledgeRequests'];
        createKnowledgeRequest?: ApiClient['createKnowledgeRequest'];
    } = {}
) {
    const stream: { handler?: (kind: StreamKind, storyId?: string) => void } = {};
    const client = fakeHarness([storyRow('s1'), storyRow('s2')], [], {
        getWorkspaceKnowledge: vi.fn(options.getWorkspaceKnowledge ?? (async () => fixtureKnowledgeEntries())),
        createKnowledgeRequest: vi.fn(
            options.createKnowledgeRequest ??
                (async (input: KnowledgeRequestInput) => ({
                    id: 'kreq_new',
                    rev: 1,
                    created_at: '2026-11-09T10:00:00.000Z',
                    updated_at: '2026-11-09T10:00:00.000Z',
                    kind: input.kind,
                    subject: input.subject,
                    ...(input.brief === undefined ? {} : { brief: input.brief }),
                    // T4 (AC0) — the canonical POST answer: `status`, no `requested_by`.
                    status: 'pending' as const,
                    // D5 (2026-11-29) — the row carries the binding pair the mirror now requires. This harness
                    // opens `s1` and `s2`, and the create route binds the LOWEST open id (`routes.ts:2114`);
                    // nothing here has run a sweep, so no queue row exists yet.
                    story_id: 's1',
                    work_item_ref: null
                }))
        ),
        listKnowledgeRequests: vi.fn(options.listKnowledgeRequests ?? (async () => fixtureKnowledgeRequests())),
        subscribeEvents: vi.fn((handler: (kind: StreamKind, storyId?: string) => void) => {
            stream.handler = handler;

            return () => {
                stream.handler = undefined;
            };
        })
    });

    return { ...client, stream };
}

describe('the store — the knowledge read is the workspace\'s, taken once (T2, R1)', () => {
    it('starts UNREAD rather than empty, so no pane can claim an empty workspace on the first frame', () => {
        const { store } = fakeHarness([], []);

        // The empty snapshot is the state a pane renders its loading line from. Committing
        // `{characters:[],locations:[],items:[]}` here is the bug that makes "no characters yet" a lie.
        expect(store.getSnapshot().workspaceKnowledge).toEqual({ entries: null, requests: [], error: null });
    });

    it('reads the surface and its requests with the first paint, before any Story is open', async () => {
        const { client, store } = harness();

        store.start();
        await flush();

        const frame = store.getSnapshot().workspaceKnowledge;

        // Both routes, once each, with the server's rows committed as they were answered — the grouping is the
        // server's and the store re-sorts nothing.
        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(1);
        expect(client.listKnowledgeRequests).toHaveBeenCalledTimes(1);
        expect(frame.entries).toEqual(fixtureKnowledgeEntries());
        expect(frame.requests.map((row) => row.id)).toEqual(fixtureKnowledgeRequests().map((row) => row.id));
        expect(frame.error).toBeNull();
        // The rail's three rows are on screen beside EVERY story, which is why the read is not deferred to the
        // moment a Knowledge pane opens.
        expect(store.getSnapshot().activeStoryId).toBeNull();
    });

    // THE PIN THAT KEEPS THE PRODUCT DECISION HONEST: the read takes no Story, and opening, switching, or
    // closing a book costs nothing on this route.
    it('asks for no per-Story knowledge read when a Story opens, switches, or closes', async () => {
        const { client, store } = harness();

        store.start();
        await flush();
        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([[]]);

        await store.openStory('s1');
        await store.openStory('s2');
        store.closeStory();
        await flush();

        // Still exactly one flight, and its argument list is EMPTY on every call.
        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(1);
        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([[]]);
        // The STORY's own knowledge tree is a different route and does re-read per book — the two surfaces stay
        // two slots, and this is where that is visible rather than merely intended.
        expect(callsOf(client, 'getStoryKnowledge').map((call) => call[0])).toEqual(['s1', 's2']);
        expect(store.getSnapshot().knowledge.s2).toBeDefined();
    });

    it('keeps the refusal as a refusal: entries stay null, the server sentence is cached, and the requests stand', async () => {
        const { store } = harness({
            getWorkspaceKnowledge: async () => {
                throw new ApiError(503, 'the knowledge route is offline');
            }
        });

        store.start();
        await flush();

        const frame = store.getSnapshot().workspaceKnowledge;

        expect(frame.entries).toBeNull();
        expect(frame.error).toBe('the knowledge route is offline');
        // The requests are a separate read that ANSWERED, and a failed entries read clears none of them.
        expect(frame.requests.map((row) => row.id)).toEqual(fixtureKnowledgeRequests().map((row) => row.id));
        // And the shell's strip carries it too, like every other cached refusal (L-13).
        expect(store.getSnapshot().error).toBe('the knowledge route is offline');
    });

    // THE MANUAL REFRESH. "Reload the desk" is what an Author presses when they believe research just answered,
    // and the knowledge rows are workspace-scoped data exactly like the story rows, the roster and the phrase
    // catalog this verb already re-reads — so a reload that left them at their last poll is the defect.
    it('re-reads the surface when the desk reloads, with no Story open', async () => {
        const { client, store } = harness();

        await store.reload();

        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(1);
        expect(client.listKnowledgeRequests).toHaveBeenCalledTimes(1);
        expect(store.getSnapshot().activeStoryId).toBeNull();
        expect(store.getSnapshot().workspaceKnowledge.entries).toEqual(fixtureKnowledgeEntries());
    });

    // ONE SLOT, TWO ROUTES, AND NO ORDERING GUARANTEE. `start()` fires `GET /knowledge` and
    // `GET /knowledge/requests` together, and both patches merge the same snapshot field. A patch that spreads
    // the slot as it looked WHEN ITS OWN READ ANSWERED is stale by the time `refresh` commits it one microtask
    // later — and the desk ends up showing a request list over an entry surface it never fetched (or the rows
    // with no list). Both orders are pinned, because the real network produces either one.
    it('lets neither route erase the other\'s rows, whichever of the two answers first', async () => {
        const slower = async <T,>(value: T, ms: number): Promise<T> => {
            await new Promise((resolve) => setTimeout(resolve, ms));

            return value;
        };

        // Entries LAST: the request commit used to spread a slot whose `entries` were still null.
        const slowEntries = harness({
            getWorkspaceKnowledge: async () => slower(fixtureKnowledgeEntries(), 20),
            listKnowledgeRequests: async () => fixtureKnowledgeRequests()
        });

        slowEntries.store.start();
        await new Promise((resolve) => setTimeout(resolve, 40));

        expect(slowEntries.store.getSnapshot().workspaceKnowledge).toEqual({
            entries: fixtureKnowledgeEntries(),
            requests: fixtureKnowledgeRequests(),
            error: null
        });

        // Entries FIRST: the mirror case, where the later request commit used to carry the rows forward by
        // accident rather than by construction.
        const fastEntries = harness({
            getWorkspaceKnowledge: async () => fixtureKnowledgeEntries(),
            listKnowledgeRequests: async () => slower(fixtureKnowledgeRequests(), 20)
        });

        fastEntries.store.start();
        await new Promise((resolve) => setTimeout(resolve, 40));

        expect(fastEntries.store.getSnapshot().workspaceKnowledge).toEqual({
            entries: fixtureKnowledgeEntries(),
            requests: fixtureKnowledgeRequests(),
            error: null
        });
    });

    it('keeps a landed surface when only the REQUEST read refuses, and keeps the rows rather than inventing an empty list', async () => {
        const { store } = harness({
            listKnowledgeRequests: async () => {
                throw new ApiError(500, 'the request route is offline');
            }
        });

        store.start();
        await flush();

        const frame = store.getSnapshot().workspaceKnowledge;

        expect(frame.entries).toEqual(fixtureKnowledgeEntries());
        // `requests` is still the empty list from the unread snapshot — the read that would have filled it
        // refused, and a CLEARED list would read as "nothing has ever been asked". The frame's own `error` is
        // the entries read's sentence, so it stays null here (the strip carries this one).
        expect(frame.requests).toEqual([]);
        expect(frame.error).toBeNull();
    });
});

describe('the store — a knowledge request is a workspace write (T2, R6)', () => {
    const input = {
        kind: 'locations',
        subject: 'the drowned gauge station',
        brief: 'whether the flood year is on the record'
    } satisfies KnowledgeRequestInput;

    it('posts the body unchanged, answers the REQUEST record, and re-reads both workspace routes', async () => {
        const { client, store } = harness();

        store.start();
        await flush();

        const created = await store.requestKnowledge(input);
        await flush();

        // EXACTLY the form's object on the wire: the desk adds no story id, no cast-shaped field, no
        // `requested_by` guess.
        expect(callsOf(client, 'createKnowledgeRequest')).toEqual([[input]]);
        expect(created).toMatchObject({
            id: 'kreq_new',
            kind: 'locations',
            subject: input.subject,
            // T4 (AC0) — the request row answers with `status`; the field name is part of the contract.
            status: 'pending'
        });
        // Both workspace reads ran once more — the request list gains the row the Author just pressed, and a
        // Researcher that already holds the answer commits the entry inside the same request.
        expect(client.listKnowledgeRequests).toHaveBeenCalledTimes(2);
        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(2);
    });

    // THE SCOPE PROOF. Every story-scoped verb passes a `touchedStoryId` to `mutate`, which is what pulls the
    // Story payload, the story tree and the phrase read back into the frame. A knowledge request belongs to no
    // book, so none of those may move — and a verb that passed the open Story out of habit would show up here
    // as extra flights, not as a wrong pixel.
    it('re-reads no Story route at all, because the request belongs to no book', async () => {
        const { client, store } = harness();

        await store.openStory('s1');
        const before = {
            getStory: callsOf(client, 'getStory').length,
            getStoryKnowledge: callsOf(client, 'getStoryKnowledge').length,
            getPhrase: callsOf(client, 'getPhrase').length
        };

        await store.requestKnowledge(input);
        await flush();

        expect(callsOf(client, 'getStory').length).toBe(before.getStory);
        expect(callsOf(client, 'getStoryKnowledge').length).toBe(before.getStoryKnowledge);
        expect(callsOf(client, 'getPhrase').length).toBe(before.getPhrase);
        // The open book is still open, and its own frame is exactly as it was: the press moved the workspace
        // slot and nothing else.
        expect(store.getSnapshot().activeStoryId).toBe('s1');
        expect(store.getSnapshot().workspaceKnowledge.entries).toEqual(fixtureKnowledgeEntries());
    });

    it('answers null and leaves the frame intact when the route refuses', async () => {
        const { client, store } = harness({
            createKnowledgeRequest: async () => {
                throw new ApiError(409, 'a request for that subject is already open');
            }
        });

        store.start();
        await flush();

        expect(await store.requestKnowledge(input)).toBeNull();

        // The pane keys its confirmation off the returned record, so a refusal must not fake one; and the frame
        // is byte-for-byte what it was. `error` ON THE FRAME is the entries read's refusal, and a failed POST is
        // not that — it is the shell's line. Blanket-clearing the rows here would make a 409 read as though the
        // workspace had lost its knowledge.
        expect(store.getSnapshot().workspaceKnowledge).toEqual(fixtureKnowledgeFrame());
        expect(store.getSnapshot().error).toBe('a request for that subject is already open');
        // Neither workspace read re-ran past `start()`'s pair: a write that failed re-reads nothing.
        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(1);
        expect(client.listKnowledgeRequests).toHaveBeenCalledTimes(1);
    });

    it('re-reads both workspace routes on demand, and coalesces a burst into one flight each', async () => {
        const { client, store } = harness();

        // The rail's re-read: "did research land since I last looked".
        await store.readWorkspaceKnowledge();
        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(1);
        expect(client.listKnowledgeRequests).toHaveBeenCalledTimes(1);

        // Coalescing: `refresh` keys an in-flight flight by resource, so a pane mounting twice (or the rail and
        // a stream event on the same tick) costs one request each, not one per caller.
        await Promise.all([store.readWorkspaceKnowledge(), store.readWorkspaceKnowledge()]);
        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(2);
        expect(client.listKnowledgeRequests).toHaveBeenCalledTimes(2);
    });
});

describe('the store — a Story deletion leaves the workspace rows standing (T2, R1)', () => {
    it('drops the deleted book\'s caches and none of the knowledge frame', async () => {
        const { client, store } = harness();

        store.start();
        await store.openStory('s1');
        await flush();

        const before = store.getSnapshot().workspaceKnowledge;

        expect(before.entries).not.toBeNull();

        await store.deleteStory('s1');
        await flush();

        // Byte-for-byte the same frame: the entries and the requests outlive the book that was looking at them.
        expect(store.getSnapshot().workspaceKnowledge).toEqual(before);
        // The book's own caches ARE gone (the rule R1/T4 pin for the other slots), which is what makes the
        // frame's survival a DECISION rather than an oversight.
        expect(store.getSnapshot().storyViews.s1).toBeUndefined();
        expect(store.getSnapshot().knowledge.s1).toBeUndefined();
        // And the delete starts no knowledge re-read: the route cannot have changed a row the Story never owned.
        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(1);
        expect(client.listKnowledgeRequests).toHaveBeenCalledTimes(1);
    });
});

describe('the store — the stream is what says a knowledge row moved (T2)', () => {
    // The Researcher's thread CLOSING is what writes an entry, so `runs` is the honest moment to re-read; and a
    // `story` event is one book's business, which must not pay for a workspace read on every Writer install.
    it('re-reads the surface on a run event and on a workspace-wide event, and on neither a story-scoped one', async () => {
        const { client, store, stream } = harness();

        store.start();
        await flush();
        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(1);

        stream.handler?.('runs');
        await flush();
        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(2);
        expect(client.listKnowledgeRequests).toHaveBeenCalledTimes(2);

        // A `story` event with NO story id is the workspace speaking, and the knowledge surface is the one
        // product datum the desk holds at that scope.
        stream.handler?.('story');
        await flush();
        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(3);
        expect(client.listKnowledgeRequests).toHaveBeenCalledTimes(3);

        // The same kind WITH an id is one book's news: the story reads move, the workspace rows do not. The
        // book has to be the open one for the story branch to run at all (an event about a book the desk is
        // not on refreshes only the list and the queue).
        await store.openStory('s1');
        await flush();
        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(3);
        expect(client.listKnowledgeRequests).toHaveBeenCalledTimes(3);

        stream.handler?.('story', 's1');
        await flush();
        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(3);
        expect(client.listKnowledgeRequests).toHaveBeenCalledTimes(3);
        expect(callsOf(client, 'getStory').map((call) => call[0])).toContain('s1');
    });

    it('collapses an event burst into one flight per route, so a Researcher fan-out is not a poll', async () => {
        const { client, store, stream } = harness();

        store.start();
        await flush();

        // Five events in the same tick — three closing Researcher threads, a workspace notice, and a queue
        // churn. One extra flight per knowledge route, because the flights were still in flight.
        stream.handler?.('runs');
        stream.handler?.('runs');
        stream.handler?.('runs');
        stream.handler?.('story');
        stream.handler?.('queue');
        await flush();

        expect(client.getWorkspaceKnowledge).toHaveBeenCalledTimes(2);
        expect(client.listKnowledgeRequests).toHaveBeenCalledTimes(2);
    });
});
