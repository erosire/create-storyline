// T2 (2026-11-28) + WORKSPACE (2026-11-29) — THE WORKSPACE KNOWLEDGE ROUTES, pinned at the wire.
//
// WHY A SEPARATE FILE FROM `api.test.ts`: the desk already has `/stories/:id/knowledge` (the Story's
// harness article tree, `StoryKnowledgeTree`). This suite is the OTHER knowledge surface — a workspace's
// Characters/Locations/Items — and the two must never be confused, so the pins here are deliberately about
// the PATH AND THE SCOPE: `/knowledge?story_id=` is the whole product decision (Knowledge belongs to the
// workspace, is read per workspace, and dies with it), and a client that silently went back to a global read
// — or to `storyPath`, which is the other surface — would compile, pass every pane test, and quietly put one
// book's answers in front of every other book.
//
// WHAT ELSE IS PINNED: the POST's body keys exactly as the server validates them (`story_id`, `kind`,
// `subject`, `brief?`) — the scope is a TOP-LEVEL BODY FIELD on the write, since a POST has no query here —
// the POST answering a REQUEST record rather than an entry, and the envelope the list route emits.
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

describe('api — the workspace knowledge surface (T2, R1, W-DESK)', () => {
    it('reads ONE workspace\'s grouped entries from GET /v1/storyline/knowledge?story_id=', async () => {
        const surface = {
            characters: [{ id: 'kn-char-hale', kind: 'characters', name: 'Hale' }],
            locations: [{ id: 'kn-loc-stack', kind: 'locations', name: 'The sealed stack' }],
            items: [{ id: 'kn-item-bell', kind: 'items', name: 'The harbour tide bell' }],
            skills: [{ id: 'kn-skill-indexing', kind: 'skills', name: 'Index reading' }]
        };

        respondWith(surface);

        // The body is returned UNTOUCHED: the grouping is the server's, and a client that flattened or
        // re-sorted it would make the panes' kind buckets disagree with the wire.
        expect(await api.getWorkspaceKnowledge('story_1')).toEqual(surface);
        // THE SCOPE IS A QUERY PARAMETER, NEVER A PATH SEGMENT. `/stories/story_1/knowledge` is the other
        // surface (the 9-section tree), and `/knowledge` with no scope is the global read the upgrade retires.
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/knowledge?story_id=story_1`, method: 'GET' });
    });

    // THE NEAR-MISS THIS PIN EXISTS FOR. `getStoryKnowledge` is `/stories/:id/knowledge` and answers a
    // completely different shape (harness articles, nine sections). Both are called "knowledge" and both now
    // name a Story, so the difference lives in WHERE the id sits: a query for the workspace, a path for the
    // book. Two reads of one Story id, two different URLs, pinned side by side so a refactor cannot merge them.
    it("keeps the workspace read apart from the Story's 9-section knowledge tree", async () => {
        respondWith({ characters: [], locations: [], items: [], skills: [] });
        await api.getWorkspaceKnowledge('story_1');
        const workspace = lastFetch();

        respondWith({ story_id: 'story_1', story_title: 'Hollow Sea', sections: [], degraded: false });
        await api.getStoryKnowledge('story_1');
        const storyTree = lastFetch();

        expect(workspace).toEqual({ url: `${API_ROOT}/knowledge?story_id=story_1`, method: 'GET' });
        expect(storyTree).toEqual({ url: `${API_ROOT}/stories/story_1/knowledge`, method: 'GET' });
    });

    // An unset scope sends NO request-shaped guess: `knowledgeQuery` trims and drops it, so an empty id cannot
    // put a bare `?story_id=` on the wire and read as "filtered by nothing" against a route that treats an empty
    // scope as no scope. The client still asks — the blank is the caller's bug, and the URL says so plainly.
    it('sends no scope segment at all for a blank Story id, rather than a bare `?story_id=`', async () => {
        respondWith({ characters: [], locations: [], items: [], skills: [] });

        await api.getWorkspaceKnowledge('   ');

        expect(lastFetch()).toEqual({ url: `${API_ROOT}/knowledge`, method: 'GET' });
    });

    // The scope goes through `URLSearchParams`, so an id that needs encoding is encoded — the same rule every
    // other query in the client follows, and the reason the value is never interpolated by hand.
    it('encodes the Story id in the scope parameter', async () => {
        respondWith({ characters: [], locations: [], items: [], skills: [] });

        await api.getWorkspaceKnowledge('story 1');

        expect(lastFetch()).toEqual({ url: `${API_ROOT}/knowledge?story_id=story+1`, method: 'GET' });
    });

    // T4 (AC0) — THE FROZEN 201 SHAPE: `{ request, dispatch }`. The route answers the request AND the dispatch
    // naming the workspace it landed in (`{story_id, work_item_ref, note}` — C7/S4: all three REQUIRED, and
    // `story_id` is the one the AUTHOR'S body named, no longer a nullable server guess), and the client UNWRAPS to
    // the request row — the desk's contract with `state.ts` and the pane has always been "the answer is
    // the REQUEST". A client that returned the envelope would put `.subject` one level too deep and every
    // pane's confirmation line would print `undefined`.
    it('posts the request to /knowledge/requests with exactly {story_id, kind, subject, brief} and unwraps the 201', async () => {
        const created: Record<string, unknown> = {
            id: 'kreq_new',
            rev: 1,
            created_at: '2026-11-09T10:00:00.000Z',
            updated_at: '2026-11-09T10:00:00.000Z',
            kind: 'items',
            subject: 'the harbour tide bell',
            brief: 'what it signals, and when it lies',
            // T4 — the row's field is `status`, and the canonical row carries NO requester field.
            // T19 — `origin` and both projected read flags are required on the actual wire; the create
            // route has not armed a queue row yet, so `work_item_ref` is omitted entirely.
            status: 'pending',
            origin: 'author',
            story_id: 's1',
            entry_missing: false,
            target_missing: false,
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
                story_id: 's1',
                kind: 'items',
                subject: 'the harbour tide bell',
                brief: 'what it signals, and when it lies'
            })
        ).toEqual(created);
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/knowledge/requests`,
            method: 'POST',
            // KEY ORDER IS PART OF THE PIN: the body is the caller's object, assembled with the workspace first
            // and the optional `brief` spread on, so a body that always carried `brief: undefined` would
            // serialise as a missing key either way — and the test below pins the no-brief case separately.
            body: '{"story_id":"s1","kind":"items","subject":"the harbour tide bell","brief":"what it signals, and when it lies"}'
        });
    });

    // T11 — AN ENTITY ASK CARRIES THE ROW ID SEPARATELY. `target_id` is optional on the wire and
    // sits between the subject and the brief, so a consumer of the body can tell "asked about this
    // shelf" from "asked about this row"; the category-only body above sends no key at all.
    it('carries an optional target_id after the subject, and omits it for a shelf-level ask', async () => {
        respondWith({ request: { id: 'kreq_new', kind: 'items', subject: 'the bell', status: 'pending' } });

        await api.createKnowledgeRequest({
            story_id: 's1',
            kind: 'items',
            subject: 'the bell',
            target_id: 'kn-item-bell',
            brief: 'what it signals'
        });

        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/knowledge/requests`,
            method: 'POST',
            body: '{"story_id":"s1","kind":"items","subject":"the bell","target_id":"kn-item-bell","brief":"what it signals"}'
        });
    });

    it('omits `brief` from the POST body when the Author left it blank', async () => {
        respondWith({ request: { id: 'kreq_new', kind: 'locations', subject: 'the salt road', status: 'pending' } });

        await api.createKnowledgeRequest({ story_id: 's1', kind: 'locations', subject: 'the salt road' });

        // THE WORKSPACE STILL TRAVELS. Dropping `brief` must not drop the scope: a request logged without
        // `story_id` is an answer that belongs to no workspace, which is the thing the upgrade removed.
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/knowledge/requests`,
            method: 'POST',
            body: '{"story_id":"s1","kind":"locations","subject":"the salt road"}'
        });
    });

    it("lists ONE workspace's requests from GET /knowledge/requests?story_id=, in the server's order and paging like the other lists", async () => {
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
        expect(await api.listKnowledgeRequests('story_1')).toEqual(rows);
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/knowledge/requests?story_id=story_1`, method: 'GET' });

        // THE EMPTY WORKSPACE, IN THE SHAPE THE ROUTE ACTUALLY ANSWERS IT: `{ requests: [] }`, not `[]`. A client
        // that spread the body would read an empty list as an absent one and the pane would render nothing at
        // all rather than "no requests yet".
        respondWith({ requests: [] });
        expect(await api.listKnowledgeRequests('story_1')).toEqual([]);

        // The shared `pageQuery` params, not a hand-built query string: an `&`-vs-`?` slip here is invisible
        // in the pane and fatal against the real route. The ORDER is what `knowledgeQuery` assembles — the page
        // window first, then the scope — and the route reads them independently, so the pin is the exact string.
        respondWith({ requests: [] });
        await api.listKnowledgeRequests('story_1', { limit: 20, offset: 40 });
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/knowledge/requests?limit=20&offset=40&story_id=story_1`,
            method: 'GET'
        });
    });

    // T11 — THE ENTRY DELETE AT THE WIRE. The shelf and the row are PATH segments (both encoded), the
    // workspace and optional revision are QUERY parameters, and the answer is `{deleted:<id>}`. The
    // revision is a row guard, not a page window: it rides after `story_id` and only when supplied.
    it('deletes one entry from /knowledge/:kind/:id with the workspace and optional rev in the query', async () => {
        respondWith({ deleted: 'kn-item-bell' });

        expect(await api.deleteKnowledge('story_1', 'items', 'kn item/bell', 4)).toEqual({
            deleted: 'kn-item-bell'
        });
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/knowledge/items/kn%20item%2Fbell?story_id=story_1&rev=4`,
            method: 'DELETE'
        });

        // No revision is no `rev` at all — the route's unconditional delete, not `rev=0`.
        respondWith({ deleted: 'kn-char-hale' });
        await api.deleteKnowledge('story_1', 'characters', 'kn-char-hale');
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/knowledge/characters/kn-char-hale?story_id=story_1`,
            method: 'DELETE'
        });

        // The scope is dropped only when blank, exactly like the reads (`knowledgeQuery`'s rule).
        respondWith({ deleted: 'kn-skill-indexing' });
        await api.deleteKnowledge('   ', 'skills', 'kn-skill-indexing');
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/knowledge/skills/kn-skill-indexing`,
            method: 'DELETE'
        });
    });

    // W-DESK's scope rule at the client: every knowledge verb named here takes the workspace, so no caller can
    // read or log Knowledge outside one. `getStoryKnowledge` keeps its path scope because it is the Story
    // projection's article tree, not the workspace's rows.
    it('takes the workspace on every knowledge read and on the request body', () => {
        const names = Object.keys(api).filter((name) => /knowledge/i.test(name));

        expect(names).toEqual([
            'getStoryKnowledge',
            'getWorkspaceKnowledge',
            'createKnowledgeRequest',
            'listKnowledgeRequests',
            // T11 — the entry DELETE. It is a knowledge verb by name and by route, and it takes the
            // workspace as its first argument (the query's `story_id`), so the rule below must name it.
            'deleteKnowledge',
            // T4 (2026-11-30) — the two category-level hold verbs. They are knowledge verbs by NAME and by route
            // (`/stories/:id/knowledge/:kind/...`), so the scope rule below must account for them explicitly.
            'stopKnowledge',
            'resumeKnowledge'
        ]);
        // Arity is the proof: 1 (the workspace) and 1 (the body, which carries `story_id`) and 2 (the workspace
        // plus page options) and 2 (the Story plus the shelf kind). `api.ts` declares them as object-literal arrows,
        // so `.length` counts real params.
        expect([
            api.getWorkspaceKnowledge.length,
            api.createKnowledgeRequest.length,
            api.listKnowledgeRequests.length,
            api.stopKnowledge.length,
            api.resumeKnowledge.length,
            api.deleteKnowledge.length
        ]).toEqual([1, 1, 2, 2, 2, 4]);
        expect(api.getStoryKnowledge.length).toBe(1);
    });
});
