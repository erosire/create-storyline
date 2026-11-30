// WORKSPACE LABEL (2026-11-30) — the two legs this wave added to the pinned client surface, asserted as WIRE.
//
// `api.test.ts` owns the general contract (paths, verbs, error text); this file pins the three request shapes the
// workspace-label wave put on the wire, because each one is a promise the server half is being built against:
//
//   · `POST /stories` with a NAME and nothing else — `CreateStoryInput.idea` is optional, and the desk omits the key
//     rather than sending `idea: ''`, because "no brief yet" and "an empty brief" are different facts.
//   · `POST /stories/:id/phrases/:key/start` with an OPTIONAL `label` riding the Seed arm the press chose. A blank
//     box sends NO key: the route's unlabeled state is an omitted field, and `label: ''` would claim the desk named
//     a row the Author left unnamed.
//   · `PATCH /stories/:id/phrases/:phraseId/label` — the ROW id in the address (never the kind: two `summary` rows
//     carry two names), one field in the body, and `''` is the Author CLEARING the name.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_ROOT, ApiError, api } from './api';
import { PHRASE_INSTANCE_ROWS } from './testing/product-values';

/** The fetch call api.ts actually made: [url, method, body]. */
function lastFetch(): { url: string; method: string; body?: string } {
    const calls = (fetch as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock.calls;
    const [url, init] = calls[calls.length - 1] as [string, RequestInit];

    return { url, method: init.method ?? 'GET', body: typeof init.body === 'string' ? init.body : undefined };
}

const okWith = (payload: unknown) =>
    vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK', json: async () => payload }));

afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('api — a workspace is created from a name (T4 R1)', () => {
    it('sends the title alone, with NO `idea` key, to POST /stories', async () => {
        vi.stubGlobal('fetch', okWith({ id: 'story_1', title: 'The Second Death' }));

        await api.createStory({ title: 'The Second Death' });

        // EXACT bytes. An `idea` key holding `''` would be the desk recording an empty brief the Author never wrote.
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories`,
            method: 'POST',
            body: JSON.stringify({ title: 'The Second Death' })
        });
        expect(lastFetch()?.body).not.toContain('idea');
    });

    it('sends the Seed only when the Author wrote one, and the two bodies stay distinguishable', async () => {
        vi.stubGlobal('fetch', okWith({ id: 'story_1', title: 'The Second Death' }));

        await api.createStory({ title: 'The Second Death', idea: 'a cartographer maps the sea that ate her fleet' });

        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories`,
            method: 'POST',
            body: '{"title":"The Second Death","idea":"a cartographer maps the sea that ate her fleet"}'
        });
    });
});

describe('api — a started row carries its own name (T4 R3)', () => {
    it('rides the label on the pasted-Seed arm, trimmed, in the press order the Author chose', async () => {
        vi.stubGlobal('fetch', okWith({ phrase: { id: 'ph_summary_9' }, phase_opened: false, phase_open_reason: '' }));

        await api.startPhrase('story_1', 'summary', {
            source: 'custom',
            text: 'the bell stays under the water',
            label: '  Summary the ninth  '
        });

        // The arm FIRST, then the name: the label is a field of the same request, not a second request the desk
        // hopes the server joins up.
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story_1/phrases/summary/start`,
            method: 'POST',
            body: '{"source":"custom","text":"the bell stays under the water","label":"Summary the ninth"}'
        });
    });

    it('sends NO `label` key when the box is blank — the route’s unlabeled state is an omitted field', async () => {
        vi.stubGlobal('fetch', okWith({ phrase: { id: 'ph_summary_9' }, phase_opened: false, phase_open_reason: '' }));

        await api.startPhrase('story_1', 'summary', { source: 'custom', text: 'the bell stays under the water', label: '   ' });

        expect(lastFetch()?.body).toBe('{"source":"custom","text":"the bell stays under the water"}');
    });

    it('rides the label on the picked-parent arm too, which is how “Plotlines 3 out of Summary 2” gets its name', async () => {
        vi.stubGlobal('fetch', okWith({ phrase: { id: 'ph_plotlines_3' }, phase_opened: false, phase_open_reason: '' }));

        await api.startPhrase('story_1', 'plotlines', {
            source: 'phrase',
            from_phrase_id: 'ph_summary_2',
            label: 'Plotlines 3'
        });

        expect(lastFetch()?.body).toBe('{"source":"phrase","from_phrase_id":"ph_summary_2","label":"Plotlines 3"}');
    });

    it('sends the compiled press with no key at all when no name and no arm were chosen', async () => {
        vi.stubGlobal('fetch', okWith({ phrase: { id: 'ph_narrative_1' }, phase_opened: false, phase_open_reason: '' }));

        await api.startPhrase('story_1', 'narrative');

        // The empty body is the route's DEFAULT press (a derived kind's Seed is composed server-side), and the desk
        // adds nothing to it — not even a label it did not ask for.
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story_1/phrases/narrative/start`,
            method: 'POST',
            body: '{}'
        });
    });
});

describe('api — the name of ONE instance row (T4 R3)', () => {
    const row = PHRASE_INSTANCE_ROWS[0];

    it('addresses the label route by the ROW ID, and answers the row it wrote', async () => {
        const renamed = { ...row, label: 'Summary the first' };
        vi.stubGlobal('fetch', okWith(renamed));

        const result = await api.patchPhraseLabel('story_1', 'ph_summary_1', { label: 'Summary the first' });

        // `ph_summary_1`, not `summary`: a leg addressed by KIND would label whichever row the kind resolved to,
        // which is the D-71 defect class — the rail lit on one row while the write landed on another.
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story_1/phrases/ph_summary_1/label`,
            method: 'PATCH',
            body: '{"label":"Summary the first"}'
        });
        // The store commits THIS row (`state.ts:renamePhrase`), so the shape it answers with is the rail's next frame.
        expect(result).toEqual(renamed);
    });

    it('clears a name with an EMPTY label, which is the route’s other answer rather than a refusal', async () => {
        vi.stubGlobal('fetch', okWith({ ...row, label: row.key }));

        await api.patchPhraseLabel('story_1', 'ph_summary_1', { label: '' });

        // `''` travels as `''`. The client does NOT drop an empty label the way `startPhrase` drops a blank one:
        // here blank is the instruction, and an omitted key would be no instruction at all.
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story_1/phrases/ph_summary_1/label`,
            method: 'PATCH',
            body: '{"label":""}'
        });
    });

    it('escapes a row id in the address, the way every uuid leg here does', async () => {
        vi.stubGlobal('fetch', okWith(row));

        await api.patchPhraseLabel('s 1', 'ph/summary 1', { label: 'x' });

        expect(lastFetch()?.url).toBe(`${API_ROOT}/stories/s%201/phrases/ph%2Fsummary%201/label`);
    });

    it("refuses a row the book does not hold with the server's own 404 (L-13)", async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({
                ok: false,
                status: 404,
                statusText: 'Not Found',
                json: async () => ({ error: 'no phrase instance ph_gone_1 in this story' })
            }))
        );

        const failure = await api.patchPhraseLabel('story_1', 'ph_gone_1', { label: 'a name' }).catch((error: unknown) => error);

        expect(failure).toBeInstanceOf(ApiError);
        expect((failure as ApiError).status).toBe(404);
        expect((failure as ApiError).message).toBe('no phrase instance ph_gone_1 in this story');
    });
});
