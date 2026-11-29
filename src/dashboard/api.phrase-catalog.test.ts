// T4 (2026-11-29) — THE WORKSPACE PHRASE CATALOG, pinned on the WIRE.
//
// `api.phrases.test.ts` pins the SUMMARY PHRASE routes — `/stories/:id/phrases/...`, the group workspace one
// book owns. This file pins the OTHER `/phrases`, the one with no Story in its path: the workspace's phrase
// catalog, which AC2 gives the Author two new verbs on. The two surfaces share a word and a suffix, and the
// difference is entirely in the path, so a client that reached for `storyPath` here would compile, pass every
// pane and every store test (those call fakes), and put a workspace row back under one book.
//
// What is asserted as TEXT rather than a snapshot, and why each one matters:
//   - `GET /phrases` / `POST /phrases` / `DELETE /phrases/:key`, none of them under `/stories/` — the row is
//     workspace-owned, every book's rail lists it, and `DELETE` addresses it by its KEY (uuid-less on purpose:
//     the key is what every other phrase route takes for a custom row);
//   - the POST body's exact keys, in the order the server validates them (`key`, `title`, and `description`
//     ONLY when the Author typed one — an empty or `undefined` description must not arrive as `""`, which the
//     route would store as a phrase with a blank sentence);
//   - the answers returned UNTOUCHED: the created row is what the rail renders (`custom: true` included), and the
//     delete receipt is the store's signal to re-read, so reshaping either would make the rail disagree with the
//     server about what exists;
//   - a refusal's sentence VERBATIM (`ApiError.status` + `message`), because for these two verbs the sentence is
//     the Author's next action — "a phrase named summary already exists" says which key to change.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_ROOT, ApiError, api } from './api';
import type { PhraseCatalogEntry } from './api';

/** The fetch call api.ts actually made: [url, method, body]. */
function lastFetch(): { url: string; method: string; body?: string } {
    const calls = (fetch as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock.calls;
    const [url, init] = calls[calls.length - 1] as [string, RequestInit];

    return { url, method: init.method ?? 'GET', body: typeof init.body === 'string' ? init.body : undefined };
}

/** A stub that answers one JSON body, so the test can read the request the client actually built. */
function respondWith(body: unknown): void {
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK', json: async () => body }))
    );
}

/** A stub that refuses, with the server's own sentence in the body. */
function refuseWith(status: number, error: string): void {
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: false, status, statusText: 'Conflict', json: async () => ({ error }) }))
    );
}

/** The row the workspace's one custom phrase is, spelled the way the route answers it. */
const WORLD_BIBLE: PhraseCatalogEntry = {
    key: 'world-bible',
    title: 'World Bible',
    description: 'What the workspace knows about the world itself.',
    order: 4,
    enabled: true,
    starts_on_demand: false,
    starts_on_create: false,
    entry_policy: 'none',
    brief_kind: 'none',
    seed_source: 'story_idea',
    enters_phase: null,
    custom: true
};

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("api — GET /phrases is the workspace's catalog (AC2)", () => {
    it('reads the catalog from the bare route and returns the rows untouched, flags included', async () => {
        const rows = [
            {
                key: 'summary',
                title: 'Summary',
                description: 'The Overview the loop signs off.',
                order: 1,
                enabled: true,
                starts_on_demand: false,
                starts_on_create: true,
                entry_policy: 'static_groups',
                brief_kind: 'seed_brief',
                seed_source: 'story_idea',
                enters_phase: 'summary'
            },
            WORLD_BIBLE
        ];

        respondWith(rows);

        // Untouched, and in the server's order: the rail lists customs in the order they were added, and a client
        // that sorted or filtered here would decide what the Author is allowed to have.
        expect(await api.getPhraseCatalog()).toEqual(rows);
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/phrases`, method: 'GET' });
    });
});

describe('api — POST /phrases adds a phrase the Author named (AC2)', () => {
    it('posts key, title and description to the bare route, and answers the created row', async () => {
        respondWith(WORLD_BIBLE);

        const created = await api.createPhrase({
            key: 'world-bible',
            title: 'World Bible',
            description: 'What the workspace knows about the world itself.'
        });

        expect(created).toEqual(WORLD_BIBLE);
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/phrases`,
            method: 'POST',
            body: JSON.stringify({
                key: 'world-bible',
                title: 'World Bible',
                description: 'What the workspace knows about the world itself.'
            })
        });
    });

    // THE KEY THAT MUST NOT BE THERE. The add form drops a blank description, and the client sends what it is
    // given — so a phrase with no sentence arrives with NO `description` key rather than `""` or `undefined`, and
    // the route never sees an empty string it would have to guess about.
    it('sends no description key at all when the Author left the field empty', async () => {
        respondWith({ ...WORLD_BIBLE, description: '' });

        await api.createPhrase({ key: 'themes', title: 'Themes' });

        expect(lastFetch().body).toBe('{"key":"themes","title":"Themes"}');
    });

    it('raises the collision sentence verbatim, because it names the key to change', async () => {
        refuseWith(409, 'a phrase named summary already exists');

        const failure = await api
            .createPhrase({ key: 'summary', title: 'My Summary' })
            .catch((error: unknown) => error);

        expect(failure).toBeInstanceOf(ApiError);
        expect((failure as ApiError).status).toBe(409);
        expect((failure as ApiError).message).toBe('a phrase named summary already exists');
    });
});

describe('api — DELETE /phrases/:key removes a custom phrase (AC2)', () => {
    it('addresses the phrase by its key on the bare route, and answers the receipt', async () => {
        respondWith({ deleted: 'world-bible' });

        expect(await api.deletePhrase('world-bible')).toEqual({ deleted: 'world-bible' });
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/phrases/world-bible`, method: 'DELETE' });
    });

    it('escapes a key the way every other path leg in this client does', async () => {
        respondWith({ deleted: 'world bible' });

        await api.deletePhrase('world bible');

        // A key is a path segment, and a space in it is `%20`, never a raw space in the request target.
        expect(lastFetch().url).toBe(`${API_ROOT}/phrases/world%20bible`);
    });

    it('raises the preset refusal verbatim, so the Author learns the row is not deletable', async () => {
        refuseWith(400, 'a preset phrase cannot be removed');

        const failure = await api.deletePhrase('summary').catch((error: unknown) => error);

        expect(failure).toBeInstanceOf(ApiError);
        expect((failure as ApiError).status).toBe(400);
        expect((failure as ApiError).message).toBe('a preset phrase cannot be removed');
    });
});

describe('api — none of the three catalog routes is under a Story (AC2, the scope pin)', () => {
    it('keeps the workspace catalog out of the per-Story phrase surface, path by path', async () => {
        respondWith([WORLD_BIBLE]);
        await api.getPhraseCatalog();
        const read = lastFetch().url;

        respondWith(WORLD_BIBLE);
        await api.createPhrase({ key: 'world-bible', title: 'World Bible' });
        const add = lastFetch().url;

        respondWith({ deleted: 'world-bible' });
        await api.deletePhrase('world-bible');
        const remove = lastFetch().url;

        respondWith({ phrase_id: 'ph_1', phrase_key: 'summary', groups: [] });
        await api.getPhrase('story_1');
        const perStory = lastFetch().url;

        expect([read, add, remove]).toEqual([
            `${API_ROOT}/phrases`,
            `${API_ROOT}/phrases`,
            `${API_ROOT}/phrases/world-bible`
        ]);
        // The near-miss, spelled so the three above cannot drift into it: the per-Story phrase read is a DIFFERENT
        // route with a DIFFERENT answer, and it stays the only one that carries a story id.
        expect(perStory).toBe(`${API_ROOT}/stories/story_1/phrases`);
    });
});
