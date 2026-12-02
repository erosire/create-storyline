import { describe, expect, it, vi } from 'vitest';
import { ApiError, UNREAD_WORKSPACE_KNOWLEDGE, type ApiClient, type WorkspaceKnowledgeSurface } from './api';
// The two ROW types are the dashboard's canonical mirrors (`types.ts`), not `api.ts` exports: `api.ts` imports them
// to describe its own verbs, and a test that asked `api.ts` for them would be reading a wire module for a shape the
// wire module only borrows.
import type { WorkspaceKnowledgeCategory, WorkspaceKnowledgeEntry, WorkspaceKnowledgeRequest } from '../types';
import { fakeHarness, storyRow } from './testing/shell-fakes';
import { fixtureKnowledgeEntries, fixtureKnowledgeRequests } from './testing/story-fixtures';

/*
 * WORKSPACE (2026-11-29) — KNOWLEDGE IS ONE WORKSPACE'S, AND THE CACHE HOLDS IT THAT WAY.
 *
 * Knowledge used to be a host-wide surface: one read, one slot, and every Story on the desk painted the same
 * Characters/Locations/Items rows. The upgrade made it the workspace's own — the rows are researched FOR this book,
 * and they are deleted WITH it — so the store keeps a FRAME PER WORKSPACE (`snapshot.workspaceKnowledge[storyId]`)
 * and every read names the workspace it is answering for. Ten rules are pinned here, at the store where they are
 * decided rather than in a pane:
 *
 *   1. NO FRAME BEFORE THE FIRST READ (`{}` — the shell hands the pane `UNREAD_WORKSPACE_KNOWLEDGE`, which is NOT
 *      the same claim as a landed surface with empty arrays);
 *   2. OPENING A WORKSPACE READS BOTH KNOWLEDGE ROUTES FOR THAT WORKSPACE AND ONLY THAT WORKSPACE;
 *   3. TWO WORKSPACES KEEP SEPARATE FRAMES — opening a second never repaints the first, and re-reading one leaves
 *      the other byte-identical;
 *   4. A REFUSAL LANDS IN ITS OWN FRAME (`entries: null` plus the server's sentence) and trips the shell's one
 *      error line ONLY for the workspace the Author is standing in;
 *   5. THE NEXT GOOD READ CLEARS IT;
 *   6. THE TWO FLIGHTS MERGE RATHER THAN OVERWRITE (`GET /knowledge` and `GET /knowledge/requests` fill one frame
 *      from two routes, and the slower one must not erase the faster one);
 *   6b. THE REQUEST ROUTE'S OUTCOME IS ITS OWN FRAME STATE (`requestsLanded` / `requestsError`): its success, its
 *      refusal and its in-flight state are never inferred from the entries read's `entries`/`error` (T6 correction);
 *   7. A RESEARCH REQUEST RE-READS THE WORKSPACE THE REQUEST NAMES, not the one on screen, and asks nothing at all
 *      when no workspace is open to file it against;
 *   8. DELETING A WORKSPACE DROPS ITS FRAME, and the survivor's frame stays;
 *   9. THE STREAM'S `runs` TICK re-reads the ACTIVE workspace only — first paint with no workspace open asks
 *      nothing of either route.
 *
 * Assertions are the exact record the shell renders (`toEqual` over the whole `workspaceKnowledge` object) and the
 * exact argument tuples the client received, so a scope that silently stopped travelling, or a frame that started
 * sharing rows between books, fails here rather than in a pane.
 */

/** The call list of one mocked client method, as plain argument tuples. */
function callsOf(client: ApiClient, method: keyof ApiClient): unknown[][] {
    return (client[method] as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

/**
 * The order in which one mocked route was invoked (Vitest's own per-mock counter). A test that has to pin
 * "the request was filed BEFORE the shelf was resumed" compares two of these arrays' numbers directly.
 */
function orderOf(client: ApiClient, method: keyof ApiClient): number[] {
    return (client[method] as unknown as { mock: { invocationCallOrder: number[] } }).mock.invocationCallOrder;
}

/** The store's chain settles one microtask at a time; a write's refresh needs both ticks. */
async function flush(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
}

/** A promise whose settlement the test owns — used to hold a pre-delete read in flight across the delete. */
function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((settle) => {
        resolve = settle;
    });

    return { promise, resolve };
}

/**
 * `s1` answers with the fixture rows; `s2` answers with THE SAME ROWS TAGGED, so a frame that leaked rows between
 * workspaces is visible as an exact-equality failure rather than as two arrays that happen to look alike.
 */
function surfaceFor(storyId: string): WorkspaceKnowledgeSurface {
    const base = fixtureKnowledgeEntries();

    if (storyId === 's1') return base;

    const stamp = (row: WorkspaceKnowledgeEntry): WorkspaceKnowledgeEntry => ({
        ...row,
        id: `${row.id}@${storyId}`,
        name: `${row.name} (${storyId})`
    });

    return {
        characters: base.characters.map(stamp),
        locations: base.locations.map(stamp),
        items: base.items.map(stamp),
        skills: base.skills.map(stamp)
    };
}

/** The request rows, tagged the same way. */
function requestsFor(storyId: string): WorkspaceKnowledgeRequest[] {
    if (storyId === 's1') return fixtureKnowledgeRequests();

    return fixtureKnowledgeRequests().map((row) => ({ ...row, id: `${row.id}@${storyId}` }));
}

/**
 * Two workspaces, one client, and the two halves of the surface mutable per book — because every rule below is
 * about WHICH workspace a read or a refusal belongs to, and a fake that answered one surface for both books could
 * not tell a scoped read from an unscoped one.
 */
function knowledgeHarness() {
    const surfaces: Record<string, WorkspaceKnowledgeSurface> = { s1: surfaceFor('s1'), s2: surfaceFor('s2') };
    const requests: Record<string, WorkspaceKnowledgeRequest[]> = { s1: requestsFor('s1'), s2: requestsFor('s2') };
    // THE TWO ROUTES REFUSE SEPARATELY, because the rules about a refusal are per-flight: the entries read owns the
    // frame's `error` slot, and the request read owns `requestsLanded`/`requestsError` (plus the shell's line for the
    // workspace on screen). Refusing "the workspace" as one switch could not tell those two states apart.
    const refused = new Set<string>();
    const refusedRequests = new Set<string>();
    let streamListener: ((kind: string, storyId?: string) => void) | undefined;

    const { client, store } = fakeHarness([storyRow('s1'), storyRow('s2')], [], {
        getWorkspaceKnowledge: vi.fn(async (storyId: string): Promise<WorkspaceKnowledgeSurface> => {
            if (refused.has(storyId)) throw new ApiError(503, `the knowledge route refused ${storyId}`);

            return surfaces[storyId] ?? surfaceFor(storyId);
        }),
        listKnowledgeRequests: vi.fn(async (storyId: string): Promise<WorkspaceKnowledgeRequest[]> => {
            if (refusedRequests.has(storyId))
                throw new ApiError(503, `the request route refused ${storyId}`);

            return requests[storyId] ?? requestsFor(storyId);
        }),
        // T11 — THE ENTRY DELETE MUTATES THE FAKE SERVER, not just the store. The assertion "exactly
        // one row left and its siblings stayed" is only meaningful if the refreshed GET disagrees with
        // the old frame; a fake that returned the same surface would pass whichever row the store
        // removed by hand. The request list is re-read too, and is deliberately left unchanged here so
        // the test can prove the delete did not rewrite a fulfilment id.
        deleteKnowledge: vi.fn(
            async (storyId: string, kind: WorkspaceKnowledgeCategory, entryId: string) => {
                const current = surfaces[storyId] ?? surfaceFor(storyId);

                surfaces[storyId] = {
                    ...current,
                    [kind]: current[kind].filter((row) => row.id !== entryId)
                };

                return { deleted: entryId };
            }
        ),
        // The stream double keeps the callback so a case below can fire a tick by hand instead of racing an poll.
        subscribeEvents: vi.fn((listener: (kind: string, storyId?: string) => void) => {
            streamListener = listener;

            return () => {
                streamListener = undefined;
            };
        })
    });

    const fireStream = (kind: string, storyId?: string): void => {
        streamListener?.(kind, storyId);
    };

    return { client, store, surfaces, requests, refused, refusedRequests, fireStream };
}

/** The frame the desk renders for a workspace whose both reads answered. */
const frame = (storyId: string) => ({
    entries: surfaceFor(storyId),
    requests: requestsFor(storyId),
    error: null,
    // T6 correction — the requests route's own outcome. Both routes answered in this helper, so the list is LANDED
    // (an empty list would still be landed) and the request pane may draw it.
    requestsLanded: true,
    requestsError: null
});

describe('the store — one knowledge frame per workspace (WORKSPACE)', () => {
    it('holds no frame at all before the first read, and the unread constant is not an empty surface', () => {
        const { store } = knowledgeHarness();

        // `{}` rather than a pre-seeded frame: the shell passes `UNREAD_WORKSPACE_KNOWLEDGE` for the workspace it
        // is standing in, and the pane reads THAT. An absent key and `entries: null` are the same honest answer
        // ("the desk does not know yet"); neither may be confused with `entries: {characters: [], …}`, which is the
        // verdict "this workspace knows nothing".
        expect(store.getSnapshot().workspaceKnowledge).toEqual({});
        // T6 correction — the unread frame also says BOTH routes are unknown: `requestsLanded` false is what keeps a
        // request pane on its pending line instead of inferring an empty queue from a route that never answered.
        expect(UNREAD_WORKSPACE_KNOWLEDGE).toEqual({
            entries: null,
            requests: [],
            error: null,
            requestsLanded: false,
            requestsError: null
        });
    });

    it('reads both knowledge routes for the workspace the Author opens, and only that workspace', async () => {
        const { client, store } = knowledgeHarness();

        await store.openStory('s1');
        await flush();

        // THE SCOPE TRAVELS AS AN ARGUMENT to the client, which turns it into `?story_id=` (`api.ts:knowledgeQuery`);
        // one call per route, addressed to the book on screen.
        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1']]);
        expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1']]);
        // The whole record, exactly: one frame, its rows, its requests, no error.
        expect(store.getSnapshot().workspaceKnowledge).toEqual({ s1: frame('s1') });
    });

    it('reads both knowledge routes for a workspace the Author just CREATED, scoped to the new id (C2)', async () => {
        const { client, store } = knowledgeHarness();

        // No workspace is open — the desk is on the create screen, which is where a workspace gets made.
        expect(store.getSnapshot().activeStoryId).toBe(null);

        await store.createStory({ title: 'Salt Road', idea: 'A lighthouse keeper trades names with the tide.' });
        await flush();

        // C2 — the create performs the SAME scoped pair `openStory` performs. Before this, `createStory` refreshed
        // only the Story, the phrase read and the rows list, so the Knowledge section of a workspace one frame old
        // rendered its unread placeholder (`knowledge-pending`) until the Author reloaded or opened another book.
        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['story_new']]);
        expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['story_new']]);
        // The frame is LANDED, with the three kinds of rows the rail's subdirectories print, and no error.
        expect(store.getSnapshot().workspaceKnowledge).toEqual({ story_new: frame('story_new') });
        // NOTHING UNSCOPED comes out of the create: no first-paint read for a workspace that did not exist yet, and
        // no `/knowledge` flight with no id on it. Every call names the workspace the create made active.
        expect(store.getSnapshot().activeStoryId).toBe('story_new');
        expect(store.getSnapshot().workspaceKnowledge.story_new?.entries?.characters.map((row) => row.id)).toEqual([
            'kn-char-hale@story_new',
            'kn-char-curator@story_new',
            'kn-char-vance@story_new'
        ]);
        expect(callsOf(client, 'getWorkspaceKnowledge').every(([scope]) => scope === 'story_new')).toBe(true);
        expect(callsOf(client, 'listKnowledgeRequests').every(([scope]) => scope === 'story_new')).toBe(true);
    });

    it('keeps one frame per workspace — opening a second never repaints the first', async () => {
        const { client, store } = knowledgeHarness();

        await store.openStory('s1');
        await flush();
        await store.openStory('s2');
        await flush();

        // Two scoped reads, and the second book never borrowed the first one's address.
        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1'], ['s2']]);
        expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1'], ['s2']]);
        // The whole record: BOTH frames, each with its OWN rows. Had the cache stayed the single host-wide slot it
        // used to be, `s2` would show `s1`'s Hale and the test would be comparing two identical arrays.
        expect(store.getSnapshot().workspaceKnowledge).toEqual({ s1: frame('s1'), s2: frame('s2') });

        // A re-read of one workspace leaves the other byte-identical, because the patch spreads the CURRENT record
        // at commit time and writes one key (`state.ts:patchWorkspaceFrame`).
        store.readWorkspaceKnowledge('s1');
        await flush();

        expect(store.getSnapshot().workspaceKnowledge.s2).toEqual(frame('s2'));
        expect(Object.keys(store.getSnapshot().workspaceKnowledge)).toEqual(['s1', 's2']);
    });

    it('re-reads only the workspace it was asked for, and takes the rows the server changed', async () => {
        const { client, store, surfaces } = knowledgeHarness();

        await store.openStory('s1');
        await store.openStory('s2');
        await flush();

        // Research landed a new row in `s1` while the Author was looking at `s2`.
        const extra: WorkspaceKnowledgeEntry = {
            ...surfaces.s1.characters[0]!,
            id: 'kn-char-marlow',
            name: 'Marlow',
            rev: 2
        };

        surfaces.s1 = { ...surfaces.s1, characters: [...surfaces.s1.characters, extra] };

        await store.readWorkspaceKnowledge('s1');
        await flush();

        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1'], ['s2'], ['s1']]);
        expect(store.getSnapshot().workspaceKnowledge.s1?.entries?.characters.map((row) => row.id)).toEqual([
            'kn-char-hale',
            'kn-char-curator',
            'kn-char-vance',
            'kn-char-marlow'
        ]);
        // `s2` still answers with its own three rows — the new character is not in its frame.
        expect(store.getSnapshot().workspaceKnowledge.s2?.entries?.characters.map((row) => row.id)).toEqual([
            'kn-char-hale@s2',
            'kn-char-curator@s2',
            'kn-char-vance@s2'
        ]);
    });

    it('coalesces two reads of one workspace into one flight per route', async () => {
        const { client, store } = knowledgeHarness();

        // The rail's Knowledge section mounts and the shell's own read fires on the same tick. `refresh` is keyed
        // by resource, so a pane that mounts twice costs one request per route — and the key NAMES the workspace,
        // which is what stops `s1`'s in-flight read from answering for `s2`.
        const first = store.readWorkspaceKnowledge('s1');
        const second = store.readWorkspaceKnowledge('s1');

        await Promise.all([first, second]);
        await flush();

        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1']]);
        expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1']]);
        expect(store.getSnapshot().workspaceKnowledge).toEqual({ s1: frame('s1') });
    });

    it('keeps a refusal inside its own workspace, with the server sentence and no invented empty surface', async () => {
        const { store, refused } = knowledgeHarness();

        refused.add('s1');

        await store.openStory('s1');
        await flush();

        // `entries: null` and NOT `{characters: [], …}`: the pane has to tell "the desk could not read" from "this
        // workspace knows nothing", and an empty surface committed off a 503 would print the second sentence over
        // the first. The request rows came from the OTHER route and stayed.
        expect(store.getSnapshot().workspaceKnowledge.s1).toEqual({
            entries: null,
            requests: requestsFor('s1'),
            error: 'the knowledge route refused s1',
            // T6 correction — the requests route answered even though the entries route refused: its own state is
            // landed, and that is exactly the cross-state the Research Requests pane must be able to render.
            requestsLanded: true,
            requestsError: null
        });
        // THE OPEN'S OWN SUCCESS CLEARS THE SHELL'S LINE. The refusal did set it mid-flight (`refreshWorkspaceKnowledge`
        // writes `error` only for the workspace the Author is standing in), and `openStory` is a `mutate`, whose
        // success commit ends with `{error: null}` — so the one host-wide strip does not carry a read that failed
        // INSIDE a successful open. That is not a lost refusal: the pane prints the FRAME's sentence
        // (`components/knowledge-pane.tsx`'s `knowledge-error`), which is the workspace-specific place for it.
        expect(store.getSnapshot().error).toEqual(null);

        // The SAME refusal on a read that is not part of a write re-reads into the strip, because nothing after it
        // clears the line: the Author sees the sentence rather than a rail that quietly stopped answering.
        await store.readWorkspaceKnowledge('s1');
        await flush();

        expect(store.getSnapshot().error).toEqual('the knowledge route refused s1');
        expect(store.getSnapshot().workspaceKnowledge.s1?.error).toEqual('the knowledge route refused s1');
    });

    it('refuses another workspace without disturbing the one the Author is standing in', async () => {
        const { store, refused } = knowledgeHarness();

        await store.openStory('s1');
        await flush();
        expect(store.getSnapshot().error).toEqual(null);

        // A background read for a workspace the rail is NOT on — the refusal still belongs to that workspace's
        // frame, and the one global line about the book on screen stays clean. Without this rule the Author would
        // get an error about a book they are not looking at, written over the workspace they are.
        refused.add('s2');
        await store.readWorkspaceKnowledge('s2');
        await flush();

        expect(store.getSnapshot().workspaceKnowledge.s2).toEqual({
            entries: null,
            requests: requestsFor('s2'),
            error: 'the knowledge route refused s2',
            requestsLanded: true,
            requestsError: null
        });
        expect(store.getSnapshot().error).toEqual(null);
        expect(store.getSnapshot().workspaceKnowledge.s1).toEqual(frame('s1'));
    });

    it('clears the frame error on the next successful read', async () => {
        const { store, refused } = knowledgeHarness();

        refused.add('s1');
        await store.openStory('s1');
        await flush();
        expect(store.getSnapshot().workspaceKnowledge.s1?.error).toEqual('the knowledge route refused s1');

        refused.delete('s1');
        await store.readWorkspaceKnowledge('s1');
        await flush();

        // The frame goes back to the whole landed surface, error cleared — the pane stops offering a retry for a
        // read that has since answered.
        expect(store.getSnapshot().workspaceKnowledge.s1).toEqual(frame('s1'));
    });

    it('records the requests route as still in flight while the entries read has landed', async () => {
        const { client, store } = knowledgeHarness();
        const held = deferred<WorkspaceKnowledgeRequest[]>();

        // Hold ONLY the requests route; the entries route answers normally. `openStory` awaits both, so the open is
        // still pending while the frame is inspected — which is exactly the mid-flight frame a pane can be handed.
        vi.mocked(client.listKnowledgeRequests).mockImplementationOnce(() => held.promise);

        const opening = store.openStory('s1');
        await flush();

        const inFlight = store.getSnapshot().workspaceKnowledge.s1;

        expect(inFlight?.entries).toEqual(surfaceFor('s1'));
        // The request state is EXPLICITLY unknown: no rows, not landed, no refusal. A pane must show the pending line,
        // never the empty queue, and it cannot borrow the entries read's success for the requests read's readiness.
        expect(inFlight?.requests).toEqual([]);
        expect(inFlight?.requestsLanded).toEqual(false);
        expect(inFlight?.requestsError).toEqual(null);

        held.resolve(requestsFor('s1'));
        await opening;
        await flush();

        expect(store.getSnapshot().workspaceKnowledge.s1).toEqual(frame('s1'));
    });

    it('merges the two flights into one frame instead of letting the slower one erase the faster', async () => {
        // THE ORDERING BUG THE FUNCTIONAL PATCH EXISTS FOR: the requests route answers first, the entries route
        // answers last, and a patch that spread the frame when its OWN read answered would commit `{entries,
        // requests: []}` over the list that had already landed.
        const { client, store } = knowledgeHarness();

        await store.openStory('s1');
        await flush();

        const landed = store.getSnapshot().workspaceKnowledge.s1!;

        expect(landed.requests.map((row) => row.id)).toEqual([
            'kreq-bell',
            'kreq-road',
            'kreq-vance',
            'kreq-archive',
            'kreq-ledger',
            'kreq-noise'
        ]);
        expect(landed.entries?.characters.map((row) => row.id)).toEqual([
            'kn-char-hale',
            'kn-char-curator',
            'kn-char-vance'
        ]);
        // Both routes, exactly once each — the merge is not a re-read.
        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1']]);
        expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1']]);
    });

    describe('the research request re-reads the workspace the request NAMES', () => {
        it('files the ask against the workspace on screen and re-reads that frame', async () => {
            const { client, store } = knowledgeHarness();

            await store.openStory('s1');
            await flush();

            const created = await store.requestKnowledge({ kind: 'items', subject: 'the harbour tide bell' });
            await flush();

            // THE BODY CARRIES THE WORKSPACE, added by the store when the caller did not name one.
            expect(callsOf(client, 'createKnowledgeRequest')).toEqual([
                [{ kind: 'items', subject: 'the harbour tide bell', story_id: 's1' }]
            ]);
            expect(created?.id).toEqual('kreq_new');
            // Both reads re-ran, for `s1` only: the answer belongs to the book the ask belongs to.
            expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1'], ['s1']]);
            expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1'], ['s1']]);
            expect(store.getSnapshot().workspaceKnowledge.s1).toEqual(frame('s1'));
        });

        it('re-reads the workspace the body named, not the one the rail is standing on', async () => {
            const { client, store } = knowledgeHarness();

            await store.openStory('s1');
            await flush();

            // A row left over from another book can still hand the binding an id; the request goes where the body
            // says, and the frame that re-reads is THAT one.
            await store.requestKnowledge({ story_id: 's2', kind: 'locations', subject: 'the sealed stack' });
            await flush();

            expect(callsOf(client, 'createKnowledgeRequest')).toEqual([
                [{ story_id: 's2', kind: 'locations', subject: 'the sealed stack' }]
            ]);
            expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1'], ['s2']]);
            expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1'], ['s2']]);
            // `s2` now has its own frame, and `s1`'s is exactly what the open left behind.
            expect(store.getSnapshot().workspaceKnowledge).toEqual({ s1: frame('s1'), s2: frame('s2') });
        });

        it('forwards the selected entity id as target_id, and omits it for a category-only ask', async () => {
            const { client, store } = knowledgeHarness();

            await store.openStory('s1');
            await flush();

            await store.requestKnowledge({
                kind: 'items',
                subject: 'what the bell signals',
                target_id: 'kn-item-bell'
            });
            await store.requestKnowledge({ kind: 'items', subject: 'another tide bell' });
            await flush();

            expect(callsOf(client, 'createKnowledgeRequest')).toEqual([
                [
                    {
                        kind: 'items',
                        subject: 'what the bell signals',
                        target_id: 'kn-item-bell',
                        story_id: 's1'
                    }
                ],
                [{ kind: 'items', subject: 'another tide bell', story_id: 's1' }]
            ]);
        });

        // R3 (2026-12-01) — EXPLICIT WINS. A shelf the caller names is the shelf the route receives, even when
        // the question's own words point at another one. The desk does not re-classify an Author's choice.
        it('forwards an explicit kind verbatim even when the question names another shelf', async () => {
            const { client, store } = knowledgeHarness();

            await store.openStory('s1');
            await flush();

            await store.requestKnowledge({ kind: 'characters', subject: 'the sword on the wall' });
            await flush();

            expect(callsOf(client, 'createKnowledgeRequest')).toEqual([
                [{ kind: 'characters', subject: 'the sword on the wall', story_id: 's1' }]
            ]);
        });

        // R3 — A MISSING KIND IS INFERRED FROM THE QUESTION, and the inferred shelf travels as the canonical wire
        // kind. The store still re-reads the workspace the request names, exactly as it does for an explicit shelf.
        it('infers a missing kind from the question and re-reads the workspace', async () => {
            const { client, store } = knowledgeHarness();

            await store.openStory('s1');
            await flush();

            const created = await store.requestKnowledge({ subject: 'Where is the sealed stack?' });
            await flush();

            expect(callsOf(client, 'createKnowledgeRequest')).toEqual([
                [{ subject: 'Where is the sealed stack?', story_id: 's1', kind: 'locations' }]
            ]);
            expect(created?.kind).toBe('locations');
            expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1'], ['s1']]);
            expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1'], ['s1']]);
        });

        // R3 — AMBIGUITY IS A REFUSAL, NOT A GUESS. Two shelves named in one question post nothing, re-read nothing,
        // and put the choice on the shell's error line; the caller gets `null` so the composer restores its text.
        it('files nothing and names the choice when the question names two shelves', async () => {
            const { client, store } = knowledgeHarness();

            await store.openStory('s1');
            await flush();

            const created = await store.requestKnowledge({ subject: 'which character found the sword?' });
            await flush();

            expect(created).toBeNull();
            expect(callsOf(client, 'createKnowledgeRequest')).toEqual([]);
            // Only the open's own two reads — the refusal added no frame read.
            expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1']]);
            expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1']]);
            expect(store.getSnapshot().error).toBe(
                'a knowledge request has to name a shelf — choose Characters, Locations, Items, or Skills'
            );
            expect(store.getSnapshot().workspaceKnowledge.s1).toEqual(frame('s1'));
        });

        it('files nothing when no workspace is open, and re-reads nothing', async () => {
            const { client, store } = knowledgeHarness();

            // C7 (2026-11-29) — THE PRESS DIES HERE, IT DOES NOT TRAVEL. The desk used to POST this body as it came
            // — no scope — on the strength of the server's retired fallback ("no id means the lowest OPEN Story
            // takes it"). S4 made the scope required: `server/api/contract.ts:KnowledgeRequestBody` 400s a request
            // that names no workspace, before anything is written. A round trip that is known to fail is not the
            // server's decision to make, so the store answers the press with no row at all, invents no scope, and
            // leaves every frame exactly as it was. (The Knowledge panes are unreachable with no workspace open;
            // this is the defensive arm for a host that wires the verb anyway.)
            const created = await store.requestKnowledge({ kind: 'characters', subject: 'Marlow' });
            await flush();

            expect(created).toBeNull();
            expect(callsOf(client, 'createKnowledgeRequest')).toEqual([]);
            expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([]);
            expect(callsOf(client, 'listKnowledgeRequests')).toEqual([]);
            expect(store.getSnapshot().workspaceKnowledge).toEqual({});
        });
    });

    /**
     * AUTO-RESUME (2026-12-02) — A REQUEST FILED AGAINST A HELD SHELF HANDS THAT SHELF BACK.
     *
     * The desk's request bar files the ask through `state.ts:requestKnowledge`, and a held shelf never runs it
     * (`server/loop/work.ts` skips held shelves), so the press used to leave a request nobody would pick up
     * until the Author found the rail's Resume. The store now runs the SAME scoped verb the rail runs
     * (`state.ts:resumeKnowledge` -> `POST /stories/:id/knowledge/:kind/resume`) after the request is created,
     * and only for the canonical kind the row's EFFECTIVE hold list says is held.
     *
     * The engine is untouched (P8): `resumeKnowledge` on a globally stopped Story opens the gate and clears
     * only that shelf, which is why this one check covers the D-37 whole-Story pause (all four kinds held) as
     * well as a single-shelf Stop.
     */
    describe('the research request resumes the held shelf it was filed against (AUTO-RESUME)', () => {
        /** One book whose row carries the effective holds the projection would send. */
        function heldHarness(stopped: WorkspaceKnowledgeCategory[], overrides: Partial<ApiClient> = {}) {
            return fakeHarness([storyRow('s1', { stopped_knowledge: stopped })], [], overrides);
        }

        it('files the request, resumes exactly the held shelf with the rail’s scoped verb, then re-reads', async () => {
            // THE D-37 SHAPE: a globally paused Story projects all four shelves as held, and the request names
            // one of them. The store reads the row's EFFECTIVE list, so this needs no `status`/`author_stop` test.
            const { client, store } = fakeHarness([
                storyRow('s1', {
                    status: 'stopped',
                    stopped_knowledge: ['characters', 'locations', 'items', 'skills']
                })
            ]);

            await store.openStory('s1');
            await flush();

            const created = await store.requestKnowledge({ kind: 'characters', subject: 'Marlow' });
            await flush();

            expect(callsOf(client, 'createKnowledgeRequest')).toEqual([
                [{ kind: 'characters', subject: 'Marlow', story_id: 's1' }]
            ]);
            // ONE shelf, by canonical kind, on the Story the body named — never the other three holds.
            expect(callsOf(client, 'resumeKnowledge')).toEqual([['s1', 'characters']]);
            // R3 — this is not an aggregate resume and never the whole-Story Stop.
            expect(callsOf(client, 'stop')).toEqual([]);
            // R1's ordering: the row is filed first, the shelf is released after it, and only then do the two
            // knowledge re-reads run (the released shelf's sweep is what those reads are for).
            const createdOrder = orderOf(client, 'createKnowledgeRequest');
            const resumeOrder = orderOf(client, 'resumeKnowledge');
            const readOrder = orderOf(client, 'getWorkspaceKnowledge');

            expect(createdOrder).toHaveLength(1);
            expect(resumeOrder).toHaveLength(1);
            // Two reads: the open's, and the press's (the resume's own mutate never reads workspace knowledge).
            expect(readOrder).toHaveLength(2);
            expect(createdOrder[0]).toBeLessThan(resumeOrder[0]!);
            expect(resumeOrder[0]).toBeLessThan(readOrder[1]!);
            // The success path left no refusal behind, and the request is still the answer.
            expect(created?.id).toBe('kreq_new');
            expect(store.getSnapshot().error).toBe(null);
        });

        it('resumes nothing when the row does not hold the requested shelf', async () => {
            // A sibling shelf is held. A Characters request must not touch it: the check is per canonical kind.
            const { client, store } = heldHarness(['locations']);

            await store.openStory('s1');
            await flush();

            await store.requestKnowledge({ kind: 'characters', subject: 'Marlow' });
            await flush();

            expect(callsOf(client, 'createKnowledgeRequest')).toEqual([
                [{ kind: 'characters', subject: 'Marlow', story_id: 's1' }]
            ]);
            expect(callsOf(client, 'resumeKnowledge')).toEqual([]);
            // The request list was still re-read: the press succeeded, it simply had no hold to clear.
            expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1'], ['s1']]);
        });

        it('resumes nothing when the request was refused', async () => {
            const { client, store } = heldHarness(['characters'], {
                createKnowledgeRequest: vi.fn(async () => {
                    throw new ApiError(400, 'a request for that subject is already open');
                })
            });

            await store.openStory('s1');
            await flush();

            const created = await store.requestKnowledge({ kind: 'characters', subject: 'Marlow' });
            await flush();

            // R2 — a press that filed nothing has no shelf to hand back, and the refusal is the shell's line.
            expect(created).toBeNull();
            expect(callsOf(client, 'resumeKnowledge')).toEqual([]);
            // No knowledge re-read either: the `if (created)` arm is the whole lifecycle gate.
            expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1']]);
            expect(store.getSnapshot().error).toBe('a request for that subject is already open');
        });

        it('returns the filed request when the resume itself is refused, and never re-files it', async () => {
            const { client, store } = heldHarness(['characters'], {
                resumeKnowledge: vi.fn(async () => {
                    throw new ApiError(503, 'the shelf cannot be resumed right now');
                })
            });

            await store.openStory('s1');
            await flush();

            const created = await store.requestKnowledge({ kind: 'characters', subject: 'Marlow' });
            await flush();

            // R4 — the request landed once and is still the answer; a failed resume is not a failed request.
            expect(created?.id).toBe('kreq_new');
            expect(callsOf(client, 'createKnowledgeRequest')).toHaveLength(1);
            expect(callsOf(client, 'resumeKnowledge')).toEqual([['s1', 'characters']]);
            // The request list re-read still ran, so the pane shows the filed row even while the hold stays.
            expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1'], ['s1']]);
            // The store's existing error convention carries the resume's own sentence.
            expect(store.getSnapshot().error).toBe('the shelf cannot be resumed right now');
        });
    });

    describe('the entry delete (T11)', () => {
        it('removes exactly the addressed row from the refreshed frame and leaves its siblings standing', async () => {
            const { client, store, surfaces } = knowledgeHarness();

            await store.openStory('s1');
            await flush();

            const outcome = await store.deleteKnowledge('s1', 'characters', 'kn-char-hale', 1);

            // The client got the whole address, revision included. No name, no index, no second row.
            expect(callsOf(client, 'deleteKnowledge')).toEqual([['s1', 'characters', 'kn-char-hale', 1]]);
            expect(outcome).toEqual({ ok: true, deleted: 'kn-char-hale' });
            // Both workspace reads re-ran — the entries because one row left, the requests because a
            // fulfilled request may now point at nothing.
            expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1'], ['s1']]);
            expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1'], ['s1']]);

            // The refreshed frame: ONE character gone, the other two standing, and the other shelves
            // byte-identical. The fake server was mutated, so this is the read's answer, not a patch.
            expect(store.getSnapshot().workspaceKnowledge.s1?.entries?.characters.map((row) => row.id)).toEqual([
                'kn-char-curator',
                'kn-char-vance'
            ]);
            expect(store.getSnapshot().workspaceKnowledge.s1?.entries?.locations).toEqual(
                surfaces.s1.locations
            );
            expect(store.getSnapshot().workspaceKnowledge.s1?.entries?.items).toEqual(surfaces.s1.items);
            expect(store.getSnapshot().workspaceKnowledge.s1?.entries?.skills).toEqual(surfaces.s1.skills);
            // The request list is the server's, not rewritten to drop a reference to the deleted row.
            expect(store.getSnapshot().workspaceKnowledge.s1?.requests).toEqual(requestsFor('s1'));
        });

        it('settles a pre-delete refresh before starting the post-delete read, so stale rows cannot win', async () => {
            const { client, store, surfaces, requests } = knowledgeHarness();

            await store.openStory('s1');
            await flush();

            const staleEntries = deferred<WorkspaceKnowledgeSurface>();
            const staleRequests = deferred<WorkspaceKnowledgeRequest[]>();
            const freshEntries = deferred<WorkspaceKnowledgeSurface>();
            const freshRequests = deferred<WorkspaceKnowledgeRequest[]>();
            const preDeleteEntries = surfaces.s1;
            const preDeleteRequests = requests.s1;
            let entryReads = 0;
            let requestReads = 0;

            // Two calls per route are expected: the held pre-delete refresh, then the delete's own
            // post-delete read. `freshEntries` stays open until the test releases it.
            client.getWorkspaceKnowledge = vi.fn(() => {
                entryReads += 1;

                return entryReads === 1 ? staleEntries.promise : freshEntries.promise;
            });
            client.listKnowledgeRequests = vi.fn(() => {
                requestReads += 1;

                return requestReads === 1 ? staleRequests.promise : freshRequests.promise;
            });

            // A refresh is already in flight BEFORE the delete; its answers are the pre-delete snapshot.
            void store.readWorkspaceKnowledge('s1');
            await flush();
            expect({ entryReads, requestReads }).toEqual({ entryReads: 1, requestReads: 1 });

            const latestRequests = requestsFor('s1').map((row) => ({
                ...row,
                note: 're-read after the delete',
                updated_at: '2026-12-01T00:00:00.000Z'
            }));

            client.deleteKnowledge = vi.fn(
                async (storyId: string, kind: WorkspaceKnowledgeCategory, entryId: string) => {
                    const current = surfaces[storyId] ?? surfaceFor(storyId);

                    surfaces[storyId] = {
                        ...current,
                        [kind]: current[kind].filter((row) => row.id !== entryId)
                    };
                    requests[storyId] = latestRequests;

                    return { deleted: entryId };
                }
            );

            let deletionSettled = false;
            const deletion = store.deleteKnowledge('s1', 'characters', 'kn-char-hale', 1).then((outcome) => {
                deletionSettled = true;

                return outcome;
            });

            await flush();
            // The delete succeeded server-side, but the store is waiting on the stale flight instead of
            // coalescing its replacement into it; no post-delete request has been issued yet.
            expect(deletionSettled).toBe(false);
            expect({ entryReads, requestReads }).toEqual({ entryReads: 1, requestReads: 1 });

            // Release the stale answers. Their patches land first — the deleted row is visible again — and
            // only then does the delete start genuinely fresh reads.
            staleEntries.resolve(preDeleteEntries);
            staleRequests.resolve(preDeleteRequests);
            await flush();

            expect(store.getSnapshot().workspaceKnowledge.s1?.entries?.characters.map((row) => row.id)).toContain(
                'kn-char-hale'
            );
            expect(store.getSnapshot().workspaceKnowledge.s1?.requests).toEqual(preDeleteRequests);
            expect(deletionSettled).toBe(false);
            expect({ entryReads, requestReads }).toEqual({ entryReads: 2, requestReads: 2 });

            // The post-delete answers are the last words: the row stays gone and the newest requests win.
            freshEntries.resolve(surfaces.s1);
            freshRequests.resolve(latestRequests);

            await expect(deletion).resolves.toEqual({ ok: true, deleted: 'kn-char-hale' });
            await flush();

            expect(store.getSnapshot().workspaceKnowledge.s1?.entries?.characters.map((row) => row.id)).toEqual([
                'kn-char-curator',
                'kn-char-vance'
            ]);
            expect(store.getSnapshot().workspaceKnowledge.s1?.requests).toEqual(latestRequests);
        });

        it('preserves the frame and returns the server sentence when the route refuses', async () => {
            const { client, store } = knowledgeHarness();

            await store.openStory('s1');
            await flush();

            client.deleteKnowledge = vi.fn(async () => {
                throw new ApiError(409, 'the deciding entry cannot be deleted while a request holds it');
            });

            const outcome = await store.deleteKnowledge('s1', 'characters', 'kn-char-hale', 2);

            expect(outcome).toEqual({
                ok: false,
                error: 'the deciding entry cannot be deleted while a request holds it'
            });
            // A refusal performs no refresh: the frame the Author was reading is exactly where it was.
            expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1']]);
            expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1']]);
            expect(store.getSnapshot().workspaceKnowledge.s1).toEqual(frame('s1'));
            // The sentence is in the shell's one line as well (L-13), for a host that prints it at the top.
            expect(store.getSnapshot().error).toBe(
                'the deciding entry cannot be deleted while a request holds it'
            );
        });

        it('files nothing when the workspace or the entry id is blank', async () => {
            const { client, store } = knowledgeHarness();

            await store.openStory('s1');
            await flush();

            const noWorkspace = await store.deleteKnowledge('   ', 'characters', 'kn-char-hale');
            const noEntry = await store.deleteKnowledge('s1', 'characters', '   ');

            expect(noWorkspace).toEqual({
                ok: false,
                error: 'a knowledge delete needs a workspace and an entry id'
            });
            expect(noEntry).toEqual({
                ok: false,
                error: 'a knowledge delete needs a workspace and an entry id'
            });
            expect(callsOf(client, 'deleteKnowledge')).toEqual([]);
            expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1']]);
        });
    });

    it('asks nothing of either route when there is no workspace to answer for', async () => {
        const { client, store } = knowledgeHarness();

        await store.readWorkspaceKnowledge();
        await flush();

        // `?story_id=` absent would be an unscoped read — the leak the upgrade closes — so the verb resolves
        // without a flight rather than sending one.
        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([]);
        expect(callsOf(client, 'listKnowledgeRequests')).toEqual([]);
        expect(store.getSnapshot().workspaceKnowledge).toEqual({});
    });

    it('keeps the entries a workspace already has when only the REQUEST read refuses', async () => {
        const { store, refusedRequests } = knowledgeHarness();

        await store.openStory('s1');
        await flush();
        expect(store.getSnapshot().workspaceKnowledge.s1).toEqual(frame('s1'));

        refusedRequests.add('s1');
        await store.readWorkspaceKnowledge('s1');
        await flush();

        // Two routes, two honest answers: the rows the workspace knows are NOT voided by a failure to list the
        // research the Author pressed, and the frame's `error` slot — which the shelf panes print OVER the entry
        // list — stays clean so the rows keep rendering. T6 correction: the request refusal has its OWN state in the
        // frame, so the Research Requests pane can print the real sentence over the rows an earlier read delivered
        // (those rows stay — the failure is about the latest read, not about what the workspace knows).
        expect(store.getSnapshot().workspaceKnowledge.s1?.entries).toEqual(surfaceFor('s1'));
        expect(store.getSnapshot().workspaceKnowledge.s1?.error).toEqual(null);
        expect(store.getSnapshot().workspaceKnowledge.s1?.requestsError).toEqual(
            'the request route refused s1'
        );
        // The last requests read did not answer, so the pane may not claim an empty or current queue.
        expect(store.getSnapshot().workspaceKnowledge.s1?.requestsLanded).toEqual(false);
        // ...and the rows the last GOOD read delivered are still on the frame.
        expect(store.getSnapshot().workspaceKnowledge.s1?.requests).toEqual(requestsFor('s1'));
        // The shell's one line still names the refusal for the workspace on screen.
        expect(store.getSnapshot().error).toEqual('the request route refused s1');
    });

    it('clears a request refusal on the next successful requests read', async () => {
        const { store, refusedRequests } = knowledgeHarness();

        refusedRequests.add('s1');
        await store.openStory('s1');
        await flush();

        expect(store.getSnapshot().workspaceKnowledge.s1?.requestsError).toEqual(
            'the request route refused s1'
        );

        refusedRequests.delete('s1');
        await store.readWorkspaceKnowledge('s1');
        await flush();

        // A success is the proof the queue is current again: the request error clears and the frame is exactly the
        // both-landed frame. (The shell's one-line `error` is cleared by a successful MUTATE, not by a plain re-read —
        // the same rule every cached refusal follows, pinned in `state.knowledge.test.ts`'s entries-refusal case.)
        expect(store.getSnapshot().workspaceKnowledge.s1).toEqual(frame('s1'));
    });

    it('re-reads the active workspace on reload, and none when the desk is on the create screen', async () => {
        const { client, store } = knowledgeHarness();

        await store.openStory('s1');
        await flush();

        await store.reload();
        await flush();

        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1'], ['s1']]);
        expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1'], ['s1']]);

        // Back on the create screen: "reload the desk" has no workspace to name, so the two routes stay quiet.
        store.closeStory();
        await store.reload();
        await flush();

        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1'], ['s1']]);
        expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1'], ['s1']]);
        // The frame survives a close for exactly the reason the rail keeps its rows: the Author may come back.
        expect(store.getSnapshot().workspaceKnowledge).toEqual({ s1: frame('s1') });
    });

    it('drops the deleted workspace frame, and leaves the other workspace rows standing', async () => {
        const { store } = knowledgeHarness();

        await store.openStory('s1');
        await store.openStory('s2');
        await flush();
        expect(Object.keys(store.getSnapshot().workspaceKnowledge)).toEqual(['s1', 's2']);

        await store.deleteStory('s1');
        await flush();

        // Knowledge goes WITH its workspace (D3): the cache key goes too, so a re-created book that takes the id
        // cannot inherit the deleted one's rows, and the create screen cannot paint them.
        expect(store.getSnapshot().workspaceKnowledge).toEqual({ s2: frame('s2') });
    });

    it('re-reads the ACTIVE workspace on a stream tick, and first paint with no workspace asks nothing', async () => {
        const { client, store, fireStream } = knowledgeHarness();

        const unsubscribe = store.start();
        await flush();

        // FIRST PAINT ON THE CREATE SCREEN: the desk opens with no workspace, and both knowledge routes need one,
        // so first paint sends neither read rather than an unscoped one.
        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([]);
        expect(callsOf(client, 'listKnowledgeRequests')).toEqual([]);

        await store.openStory('s1');
        await flush();
        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1']]);

        // The Researcher's thread closing is what writes a knowledge row, so a `runs` tick is the honest moment to
        // re-read — for the workspace the Author is standing in.
        fireStream('runs');
        await flush();

        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1'], ['s1']]);
        expect(callsOf(client, 'listKnowledgeRequests')).toEqual([['s1'], ['s1']]);

        // A story event about ANOTHER book re-reads that book's rows not at all: the event is not addressed to the
        // workspace on screen, and `s2` has no frame to refresh.
        fireStream('story', 's2');
        await flush();

        expect(callsOf(client, 'getWorkspaceKnowledge')).toEqual([['s1'], ['s1']]);
        expect(store.getSnapshot().workspaceKnowledge).toEqual({ s1: frame('s1') });

        unsubscribe();
    });
});
