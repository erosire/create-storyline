// The pinned client surface (the half of the wave T7 builds the server against). These
// assert the WIRE, not the render: the paths, the verbs, the error text, and the stream
// contract — the four things that silently break the dashboard when the two halves meet.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_ROOT, ApiError, api } from './api';
import { storyRow } from './testing/shell-fakes';

/** The fetch call api.ts actually made: [url, init]. */
function lastFetch(): { url: string; method: string; body?: string } {
    const calls = (fetch as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock.calls;
    const [url, init] = calls[calls.length - 1] as [string, RequestInit];
    return { url, method: init.method ?? 'GET', body: typeof init.body === 'string' ? init.body : undefined };
}

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('api — the pinned REST surface', () => {
    it('reads a Story row list from /v1/storyline/stories and returns it untouched', async () => {
        const rows = [storyRow('story_1'), storyRow('story_2')];
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK', json: async () => rows }))
        );

        const result = await api.listStories();
        expect(result).toEqual(rows);
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/stories`, method: 'GET' });
    });

    it('reads one agent’s retained threads from /agents/:kind/threads (U-8)', async () => {
        const list = { kind: 'writer', threads: [] };
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK', json: async () => list }))
        );

        expect(await api.listAgentThreads('writer')).toEqual(list);
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/agents/writer/threads`, method: 'GET' });
    });

    it('reads the provider model catalog from /agents/models (U-8)', async () => {
        const catalog = { base_url: 'http://localhost:8800/providers/private/v1', models: ['local/basalt'] };
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK', json: async () => catalog }))
        );

        expect(await api.listAgentModels()).toEqual(catalog);
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/agents/models`, method: 'GET' });
    });

    it('reads the loop’s fan-out ceiling from /loop — the one global setting the rail edits (S-5)', async () => {
        const settings = { global_max_concurrent: 8, live_runs: 6 };
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK', json: async () => settings }))
        );

        expect(await api.getLoopSettings()).toEqual(settings);
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/loop`, method: 'GET' });
    });

    it('moves the ceiling with PATCH /loop and the field the route requires (S-5)', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({
                ok: true,
                status: 200,
                statusText: 'OK',
                json: async () => ({ global_max_concurrent: 12, live_runs: 0 })
            }))
        );

        expect(await api.setGlobalMaxConcurrent(12)).toEqual({ global_max_concurrent: 12, live_runs: 0 });
        // The wire is the field name the route validates; a renamed body would 400 on its own sentence.
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/loop`,
            method: 'PATCH',
            body: JSON.stringify({ global_max_concurrent: 12 })
        });
    });

    it('deletes a Story with DELETE and answers the id the server removed (P1)', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({
                ok: true,
                status: 200,
                statusText: 'OK',
                json: async () => ({ deleted: 'story_1' })
            }))
        );

        expect(await api.deleteStory('story_1')).toEqual({ deleted: 'story_1' });
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/stories/story_1`, method: 'DELETE' });
    });

    it("refuses a sign-off aimed at the wrong phase with the server's own sentence, not a generic failure (L-33 / L-13)", async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({
                ok: false,
                status: 409,
                statusText: 'Conflict',
                // THE REFUSAL THIS BUILD STILL ANSWERS. The case used to be a 409 over an undecided Ideas tray
                // ("the Ideas tray still holds 3 proposed Ideas · lock empties it (D-36)"), and that refusal is
                // gone twice over: `server/loop/engine.ts:lockPhase/acceptPhase` dropped the tray gate, and
                // `routes.ts:4180` stopped reading the tray for the advisory that replaced it. What still 409s a
                // lock is L-33's rank rule, quoted from `engine.ts:3860`. The rule this test pins — the client
                // throws the SERVER's text, not a generic failure — is unchanged.
                json: async () => ({
                    error:
                        'cannot lock summary: the Story is in phase chapters (L-33: a phase is locked by the work that reaches it)'
                })
            }))
        );

        const failure = await api.lockPhase('story_1').catch((error: unknown) => error);
        expect(failure).toBeInstanceOf(ApiError);
        expect((failure as ApiError).message).toBe(
            'cannot lock summary: the Story is in phase chapters (L-33: a phase is locked by the work that reaches it)'
        );
        expect((failure as ApiError).status).toBe(409);
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/stories/story_1/lock`, method: 'POST' });
    });

    it("sends the Author's prose edit to the section route with its content (D-7 / T-2)", async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK', json: async () => storyRow('story_1') }))
        );

        await api.editSection('story_1', 'chapter_4', 'section_2', 'the sea remembers her name');
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story_1/chapters/chapter_4/sections/section_2`,
            method: 'POST',
            body: '{"content":"the sea remembers her name"}'
        });
    });
});

describe('api — the event stream', () => {
    it('listens to story/runs/queue on /stream and hands the story id to the refetch handler', () => {
        const seen: Array<[string, string | undefined]> = [];
        const handlers = new Map<string, (event: { data: string }) => void>();
        let closed = false;
        let streamUrl = '';

        class FakeSource {
            constructor(url: string) {
                streamUrl = url;
            }
            addEventListener(kind: string, listener: (event: { data: string }) => void) {
                handlers.set(kind, listener);
            }
            close() {
                closed = true;
            }
            onerror: (() => void) | null = null;
        }
        vi.stubGlobal('EventSource', FakeSource);

        const unsubscribe = api.subscribeEvents((kind, storyId) => seen.push([kind, storyId]));

        expect(streamUrl).toBe(`${API_ROOT}/stream`);
        expect([...handlers.keys()].sort()).toEqual(['queue', 'runs', 'story']);

        handlers.get('story')?.({ data: 'story_7' });
        // `runs` and `queue` aggregate across Stories, so the server may omit the id.
        handlers.get('queue')?.({ data: '' });

        expect(seen).toEqual([
            ['story', 'story_7'],
            ['queue', undefined]
        ]);

        unsubscribe();
        expect(closed).toBe(true);
    });

    it('degrades to a 5s poll when EventSource cannot be opened at all (U-2 stays honest)', () => {
        vi.useFakeTimers();
        vi.stubGlobal('EventSource', undefined);

        const seen: string[] = [];
        const unsubscribe = api.subscribeEvents((kind) => seen.push(kind));

        vi.advanceTimersByTime(5000);
        // One poll announces all three topics — the same refetch an event would have caused.
        expect(seen).toEqual(['story', 'runs', 'queue']);

        unsubscribe();
        vi.advanceTimersByTime(20000);
        expect(seen).toHaveLength(3);
    });
});
