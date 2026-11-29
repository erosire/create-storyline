// T2 (2026-11-28) — THE WORKSPACE KNOWLEDGE ROUTES, pinned at the wire.
//
// WHY A SEPARATE FILE FROM `api.test.ts`: the desk already has `/stories/:id/knowledge` (the Story's
// harness article tree, `StoryKnowledgeTree`). This suite is the OTHER knowledge surface — the workspace's
// Characters/Locations/Items — and the two must never be confused, so the pins here are deliberately about
// the PATH: `/knowledge` with no Story in it is the whole product decision (workspace-scoped, survives a
// Story deletion), and a client that silently started calling `storyPath` would compile, pass every pane
// test, and quietly put the rows back under one book.
//
// WHAT ELSE IS PINNED: the POST's body keys exactly as the server validates them (`kind`, `subject`,
// `brief?`), the POST answering a REQUEST record rather than an entry, and the fact that no method here
// takes a Story id at all.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_ROOT, api } from './api';

/** The fetch call api.ts actually made: [url, init]. */
function lastFetch(): { url: string; method: string; body?: string } {
    const calls = (fetch as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock.calls;
    const [url, init] = calls[calls.length - 1] as [string, RequestInit];
    return { url, method: init.method ?? 'GET', body: typeof init.body === 'string' ? init.body : undefined };
}

/** A stub that answers one JSON body and lets the test read the request it received. */
function respondWith(body: unknown) {
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK', json: async () => body }))
    );
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('api — the workspace knowledge surface (T2, R1)', () => {
    it('reads the grouped entries from GET /v1/storyline/knowledge, with no Story in the path', async () => {
        const surface = {
            characters: [{ id: 'kn-char-hale', kind: 'characters', title: 'Hale' }],
            locations: [{ id: 'kn-loc-stack', kind: 'locations', title: 'The sealed stack' }],
            items: [{ id: 'kn-item-bell', kind: 'items', title: 'The harbour tide bell' }]
        };

        respondWith(surface);

        // The body is returned UNTOUCHED: the grouping is the server's, and a client that flattened or
        // re-sorted it would make the panes' kind buckets disagree with the wire.
        expect(await api.getWorkspaceKnowledge()).toEqual(surface);
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/knowledge`, method: 'GET' });
    });

    // THE NEAR-MISS THIS PIN EXISTS FOR. `getStoryKnowledge` is `/stories/:id/knowledge` and answers a
    // completely different shape (harness articles, nine sections). Both are called "knowledge", so the
    // difference lives in the path and nowhere else.
    it("keeps the workspace read apart from the Story's 9-section knowledge tree", async () => {
        respondWith({ characters: [], locations: [], items: [] });
        await api.getWorkspaceKnowledge();
        const workspace = lastFetch();

        respondWith({ story_id: 'story_1', story_title: 'Hollow Sea', sections: [], degraded: false });
        await api.getStoryKnowledge('story_1');
        const storyTree = lastFetch();

        expect(workspace).toEqual({ url: `${API_ROOT}/knowledge`, method: 'GET' });
        expect(storyTree).toEqual({ url: `${API_ROOT}/stories/story_1/knowledge`, method: 'GET' });
    });

    // T4 (AC0) — THE FROZEN 201 SHAPE: `{ request, dispatch }`. The route answers the request AND the
    // dispatch it bound the research to (`{story_id, work_item_ref?, note?}`), and the client UNWRAPS to
    // the request row — the desk's contract with `state.ts` and the pane has always been "the answer is
    // the REQUEST". A client that returned the envelope would put `.subject` one level too deep and every
    // pane's confirmation line would print `undefined`.
    it('posts the request to /knowledge/requests with exactly {kind, subject, brief} and unwraps the 201', async () => {
        const created: Record<string, unknown> = {
            id: 'kreq_new',
            rev: 1,
            created_at: '2026-11-09T10:00:00.000Z',
            updated_at: '2026-11-09T10:00:00.000Z',
            kind: 'items',
            subject: 'the harbour tide bell',
            brief: 'what it signals, and when it lies',
            // T4 — the row's field is `status`, and the canonical row carries NO requester field.
            status: 'pending',
            story_id: 's1',
            requested_at: '2026-11-09T10:00:00.000Z'
        };

        respondWith({
            request: created,
            dispatch: { story_id: 's1', work_item_ref: 'wi_research_s1_bell', note: 'bound to the open book' }
        });

        // THE ANSWER IS THE REQUEST, NOT AN ENTRY AND NOT THE ENVELOPE. A client typed to return an entry
        // would let the pane claim research landed the moment the Author pressed the button; a client that
        // returned the envelope would make the pane read `.subject` off the wrong object.
        expect(
            await api.createKnowledgeRequest({
                kind: 'items',
                subject: 'the harbour tide bell',
                brief: 'what it signals, and when it lies'
            })
        ).toEqual(created);
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/knowledge/requests`,
            method: 'POST',
            // KEY ORDER IS PART OF THE PIN: the body is assembled with the optional `brief` spread on, so a
            // body that always carried `brief: undefined` would serialise as a missing key either way — and
            // the test below pins the no-brief case separately.
            body: '{"kind":"items","subject":"the harbour tide bell","brief":"what it signals, and when it lies"}'
        });
    });

    it('omits `brief` from the POST body when the Author left it blank', async () => {
        respondWith({ request: { id: 'kreq_new', kind: 'locations', subject: 'the salt road', status: 'pending' } });

        await api.createKnowledgeRequest({ kind: 'locations', subject: 'the salt road' });

        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/knowledge/requests`,
            method: 'POST',
            body: '{"kind":"locations","subject":"the salt road"}'
        });
    });

    it("lists every request from GET /knowledge/requests, in the server's order and paging like the other lists", async () => {
        const rows = [
            { id: 'kreq-bell', kind: 'items', subject: 'the harbour tide bell', status: 'fulfilled' },
            { id: 'kreq-ledger', kind: 'items', subject: 'the sealed ledger', status: 'pending' }
        ];

        // D1 (2026-11-29) — THE WIRE ANSWERS AN ENVELOPE, AND THIS IS WHERE THAT IS PINNED. The route's body is
        // `KnowledgeRequestList` (`packages/underload/storyline/src/server/api/contract.ts:358`), built at
        // `routes.ts:2035`: `{ requests: [...] }`, `requests` required. Until today this stub answered a BARE
        // ARRAY — the same shape every desk fake answered — which is exactly why the pane could be broken
        // against a real server while this suite, the state suite and the mounted desk were all green. The
        // client now types the envelope (`api.ts:KnowledgeRequestList`) and unwraps it; the assertion below is
        // the desk's contract (the ROWS) read off an envelope-shaped response.
        respondWith({ requests: rows });
        expect(await api.listKnowledgeRequests()).toEqual(rows);
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/knowledge/requests`, method: 'GET' });

        // THE EMPTY WORKSPACE, IN THE SHAPE THE ROUTE ACTUALLY ANSWERS IT: `{ requests: [] }`, not `[]`. A client
        // that spread the body would read an empty list as an absent one and the pane would render nothing at
        // all rather than "no requests yet".
        respondWith({ requests: [] });
        expect(await api.listKnowledgeRequests()).toEqual([]);

        // The shared `pageQuery` helper, not a hand-built query string: an `&`-vs-`?` slip here is invisible
        // in the pane and fatal against the real route.
        respondWith({ requests: [] });
        await api.listKnowledgeRequests({ limit: 20, offset: 40 });
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/knowledge/requests?limit=20&offset=40`, method: 'GET' });
    });

    // R1's delete rule at the client: NOTHING in this surface takes a Story id, so there is no per-story
    // route left to delete rows through — a Story deletion cannot reach these three routes at all.
    it('offers no Story-scoped knowledge read or write, so no caller can scope a request to a book', () => {
        const names = Object.keys(api).filter((name) => /knowledge/i.test(name));

        expect(names).toEqual([
            'getStoryKnowledge',
            'getWorkspaceKnowledge',
            'createKnowledgeRequest',
            'listKnowledgeRequests'
        ]);
        // Arity is the proof: 0, 1 (the body) and 0/1 (page options) — never a leading story id.
        expect([
            api.getWorkspaceKnowledge.length,
            api.createKnowledgeRequest.length,
            api.listKnowledgeRequests.length
        ]).toEqual([0, 1, 1]);
        expect(api.getStoryKnowledge.length).toBe(1);
    });
});
