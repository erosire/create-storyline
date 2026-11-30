// T4 / PER-PIECE LIFECYCLE (2026-11-30) — the four scoped routes, pinned as PATHS on the wire.
//
// The dashboard may stop the whole workspace, but it may resume only one piece at a time. These four POSTs are that
// contract: two address a phrase INSTANCE by row id, two address a knowledge SHELF by category. No whole-Story
// `/resume` verb exists any more, so `api` must not expose one.
//
// Invalid ids and kinds are the ROUTE's refusals (the fixed backend contract), which is why the client is tested to
// send them verbatim instead of pre-validating: a client-side kind check would be a second authority over the wire.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { API_ROOT, ApiError, api } from './api';
import type { WorkspaceKnowledgeCategory } from '../types';

/** The fetch call api.ts actually made: [url, init]. */
function lastFetch(): { url: string; method: string; body?: string } {
    const calls = (fetch as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock.calls;
    const [url, init] = calls[calls.length - 1] as [string, RequestInit];

    return { url, method: init.method ?? 'GET', body: typeof init.body === 'string' ? init.body : undefined };
}

/** A 204 answer, the bodyless shape all four verbs are pinned against. */
function noContent(): void {
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: true, status: 204, statusText: 'No Content', json: async () => undefined }))
    );
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('api — the scoped phrase lifecycle routes (T4)', () => {
    it('posts Stop and Resume to the phrase ROW id, with no body and no whole-Story resume', async () => {
        noContent();

        await api.stopPhrase('story_1', 'ph_summary_2');
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story_1/phrases/ph_summary_2/stop`,
            method: 'POST',
            body: undefined
        });

        await api.resumePhrase('story_1', 'ph_summary_2');
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story_1/phrases/ph_summary_2/resume`,
            method: 'POST',
            body: undefined
        });

        // T4 — THE AGGREGATE VERB IS GONE. The workspace has a Stop; it has no Resume.
        expect('resume' in api).toBe(false);
    });

    it('encodes the row id like every other uuid leg', async () => {
        noContent();

        await api.stopPhrase('story 1', 'ph/summary 2');

        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story%201/phrases/ph%2Fsummary%202/stop`,
            method: 'POST',
            body: undefined
        });
    });
});

describe('api — the scoped knowledge lifecycle routes (T4)', () => {
    it('posts Stop and Resume to the shelf category', async () => {
        noContent();

        await api.stopKnowledge('story_1', 'locations');
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story_1/knowledge/locations/stop`,
            method: 'POST',
            body: undefined
        });

        await api.resumeKnowledge('story_1', 'locations');
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story_1/knowledge/locations/resume`,
            method: 'POST',
            body: undefined
        });
    });

    it('sends an unknown kind verbatim and surfaces the route’s own refusal (invalid kinds are backend errors)', async () => {
        // The client's type is the four-kind union, but the route is the authority. A caller that got here through
        // an untyped boundary must see the server's sentence, not a client-invented validation error.
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({
                ok: false,
                status: 400,
                statusText: 'Bad Request',
                json: async () => ({ error: 'unknown knowledge kind: spoilers' })
            }))
        );

        const failure = await api
            .stopKnowledge('story_1', 'spoilers' as WorkspaceKnowledgeCategory)
            .catch((error: unknown) => error);

        expect(failure).toBeInstanceOf(ApiError);
        expect((failure as ApiError).status).toBe(400);
        expect((failure as ApiError).message).toBe('unknown knowledge kind: spoilers');
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story_1/knowledge/spoilers/stop`,
            method: 'POST',
            body: undefined
        });
    });
});
