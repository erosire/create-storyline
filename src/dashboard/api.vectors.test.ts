// D-76 / S3 — THE PHRASE VERBS, PINNED ON THE WIRE: the instance envelope, the `?phrase=` focus, the
// per-instance lock and choose bodies, the combination list, and the route's own sign-off advisories.
//
// WHY THESE PINS LIVE HERE RATHER THAN IN A STORE TEST: every defect this file closes was a disagreement
// between what the desk SENT and what the route READS, and both halves are bytes. `routes.ts:2521` answers a
// `PhraseView` OBJECT whose rows are the `instances` key — the desk's reader accepted only a bare array and a
// `{phrases:[…]}` wrapper, so `?phrase=` was never sent on a book that has more than one Summary; the lock
// route reads `phrase_id` in its body (`routes.ts:4302` echoes it back in the receipt) and an absent one signs
// the kind's DEFAULT row; the choose route reads `vector_hash` and `phrase_id` (`routes.ts:3669`), and an
// absent hash is the route's "the current complete selection" — which is exactly the case the pick-list exists
// to escape. A store-level test cannot tell those three apart, because at that level all of them look like a
// call that "went through".
//
// EVERY EXPECTED VALUE HERE IS COPIED FROM THE SERVER'S OWN SOURCE, not inferred: the sentences are
// `routes.ts`'s, the field names are `projections.ts`'s, and `signoffAdvisoriesOf`'s three answers are the
// three states the receipt can be in (key absent, key `[]`, key non-empty). `[]` and absent are DIFFERENT
// answers and the helper keeps them apart — collapsing them is how a panel starts claiming "nothing to warn
// you about" on a build that never answered.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    API_ROOT,
    api,
    signoffAdvisoriesOf,
    type PhaseLockReceipt,
    type PhraseInstanceRow,
    type PhraseVectorRow,
    type PhraseView
} from './api';

/** The fetch call api.ts actually made: [url, method, body]. */
function lastFetch(): { url: string; method: string; body?: string } {
    const calls = (fetch as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock.calls;
    const [url, init] = calls[calls.length - 1] as [string, RequestInit];

    return { url, method: init.method ?? 'GET', body: typeof init.body === 'string' ? init.body : undefined };
}

/** Answers one body and nothing else — every case here is one request. */
function stubFetch(body: unknown) {
    vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK', json: async () => body }))
    );
}

afterEach(() => {
    vi.unstubAllGlobals();
});

// Two Summary instances of ONE book, in the shape `projections.ts:phraseInstanceRows` emits: no `order`, no
// `started` (the server does not project them today), and the row's own `entries`/`revision`/`focused`.
const ROW_SUMMARY_1: PhraseInstanceRow = {
    id: 'phr_summary_1',
    key: 'summary',
    instance: 1,
    label: 'Summary 1',
    title: 'Summary Phrase',
    signed_off: true,
    entries: 5,
    revision: 3,
    updated_at: '2026-11-20T10:00:00.000Z',
    focused: true
};

const ROW_SUMMARY_2: PhraseInstanceRow = {
    id: 'phr_summary_2',
    key: 'summary',
    instance: 2,
    label: 'Summary 2',
    title: 'Summary Phrase',
    signed_off: false,
    entries: 0,
    revision: 0,
    updated_at: '2026-11-22T09:30:00.000Z',
    focused: false,
    // `projections.ts:1788` answers `seed_source` as `'custom' | 'compiled'` — the ARM the row's Seed came from.
    // A row copied from a parent's compiled result says `'compiled'`; there is no `'phrase'` value on the wire.
    seed_source: 'compiled',
    parent_phrase_id: 'phr_summary_1',
    seed_from_vector_hash: '9f2c1a7e4b6d8c0a1e3f5b7d9c2e4a6b8d0f2e4c6a8b0d2f4e6c8a0b2d4e6f80'
};

describe('api — the instance read takes the PhraseView envelope (D-2)', () => {
    it('reads the rows out of `instances`, the envelope the route actually answers', async () => {
        // `routes.ts:2521` → `phraseView(store, story, c.req.query('phrase'))`: an OBJECT, rows under
        // `instances`. This is the pin the whole feature stands on — the desk read a bare array, got `[]`,
        // and never learned the book had a second Summary.
        stubFetch({ story_id: 's1', mode: 'groups', instances: [ROW_SUMMARY_1, ROW_SUMMARY_2], vectors: [] });

        expect(await api.getStoryPhraseInstances('s1')).toEqual([ROW_SUMMARY_1, ROW_SUMMARY_2]);
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/stories/s1/phrases`, method: 'GET' });
    });

    it('prefers `instances` over the legacy wrappers when a body carries both', async () => {
        // ORDER OF CHECKS IS LOAD-BEARING. An older build wrapped the same rows in `{phrases:[…]}`; a body
        // that carries both keys is the new envelope, and reading the wrapper first would drop the extra
        // fields the tree needs (`focused`, `revision`).
        stubFetch({ instances: [ROW_SUMMARY_2], phrases: [ROW_SUMMARY_1] });

        expect(await api.getStoryPhraseInstances('s1')).toEqual([ROW_SUMMARY_2]);
    });

    it('still answers the bare array and the `{phrases:[…]}` wrapper, in that order of last resort', async () => {
        stubFetch([ROW_SUMMARY_1]);
        expect(await api.getStoryPhraseInstances('s1')).toEqual([ROW_SUMMARY_1]);

        stubFetch({ phrases: [ROW_SUMMARY_2] });
        expect(await api.getStoryPhraseInstances('s1')).toEqual([ROW_SUMMARY_2]);

        // No rows at all is an empty list, never an invented one and never a throw: a legacy book's echo has
        // no instance key, and the rail draws the catalog specs in that case.
        stubFetch({ story_id: 's1', mode: 'sampling' });
        expect(await api.getStoryPhraseInstances('s1')).toEqual([]);
    });
});

describe('api — `?phrase=` names the instance on every phrase read (D-4)', () => {
    it('puts the focus on the Plotlines and Narrative detail reads, and adds no segment when there is none', async () => {
        stubFetch({ story_id: 's1', key: 'plotlines', phrase_id: 'phr_plotlines_2', entries: [], vectors: [] });

        await api.getPhraseDetail('s1', 'plotlines', { phraseId: 'phr_plotlines_2' });
        expect(lastFetch().url).toBe(`${API_ROOT}/stories/s1/phrases/plotlines?phrase=phr_plotlines_2`);

        await api.getPhraseDetail('s1', 'narrative');
        expect(lastFetch().url).toBe(`${API_ROOT}/stories/s1/phrases/narrative`);

        // An explicit empty focus is no focus either: `?phrase=` for a row that no longer exists is a 404 on
        // every read, so the desk drops it rather than asking for it.
        await api.getPhraseDetail('s1', 'plotlines', { phraseId: '' });
        expect(lastFetch().url).toBe(`${API_ROOT}/stories/s1/phrases/plotlines`);
    });

    it('sends the focus on the group read, and NO parameter at all on the Story frame (DESK-U5)', async () => {
        // DESK-U5 (2026-11-29) — `GET /stories/:id` IGNORES a query: `routes.ts:2213-2221` reads only the path
        // param, the two routes that read `?phrase=` are the phrase GETs (`routes.ts:2273`, `:2368`), and swagger
        // `:419-422` declares no parameter on this path. So the frame carries none, and the WHOLE url is the pin —
        // any query segment, under any name, fails this exact-value assertion.
        stubFetch({ story: { id: 's1' } });
        await api.getStory('s1');
        expect(lastFetch().url).toBe(`${API_ROOT}/stories/s1`);

        // The group read is the route that DOES read the focus (`routes.ts:2273`), so it still rides there, and an
        // absent focus still adds no segment at all.
        stubFetch({ story_id: 's1', mode: 'groups', groups: [] });
        await api.getPhrase('s1', { phraseId: 'phr_summary_2' });
        expect(lastFetch().url).toBe(`${API_ROOT}/stories/s1/phrases?phrase=phr_summary_2`);

        await api.getPhrase('s1');
        expect(lastFetch().url).toBe(`${API_ROOT}/stories/s1/phrases`);
    });

    it("returns the combination list the read carries, in the server's own newest-first order", async () => {
        // `projections.ts:PhraseVectorRow`, field for field, and `vectors` is the LAST key of the projection.
        // The client re-sorts nothing: a second authority over the pick-list order is how a rail starts
        // disagreeing with the verb its button calls.
        const vectors: PhraseVectorRow[] = [
            {
                vector_hash: 'v-new',
                label: 'Premise v5 · Promise v2',
                created_at: '2026-11-22T09:00:00.000Z',
                scored: true,
                issues_open: false,
                chosen: false,
                selectable: true
            },
            {
                vector_hash: 'v-old',
                label: 'Premise v4 · Promise v2',
                created_at: '2026-11-21T08:00:00.000Z',
                scored: false,
                issues_open: true,
                chosen: true,
                selectable: false,
                unselectable_reason:
                    'Promise v2 was discarded, and a combination cannot be chosen past the group it stands on'
            }
        ];
        const body = { story_id: 's1', key: 'summary', phrase_id: 'phr_summary_2', vectors };

        stubFetch(body);

        const view: PhraseView = await api.getPhrase('s1', { phraseId: 'phr_summary_2' });

        expect(view.vectors).toEqual(vectors);
        expect((view.vectors ?? []).map((row) => row.vector_hash)).toEqual(['v-new', 'v-old']);
        // The refusal sentence is the SERVER's, and it rides only on the row that cannot be taken.
        expect((view.vectors ?? [])[1].unselectable_reason).toContain('was discarded');
        expect((view.vectors ?? [])[0].unselectable_reason).toBeUndefined();
    });
});

describe('api — the lock and the choose address ONE instance (D-5, D-6)', () => {
    it('sends `phrase_id` in the lock body only when the desk has a focus', async () => {
        stubFetch({ story: { id: 's1', phase: 'plotlines' } });

        await api.lockPhase('s1', { phraseId: 'phr_summary_2' });
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/s1/lock`,
            method: 'POST',
            body: JSON.stringify({ phrase_id: 'phr_summary_2' })
        });

        // NO FOCUS IS NO BODY, not `{}`: a body would say "I addressed something" on the frame the route
        // resolves to the kind's default row by itself, which is the pre-instance request byte for byte.
        await api.lockPhase('s1');
        expect(lastFetch()).toEqual({ url: `${API_ROOT}/stories/s1/lock`, method: 'POST', body: undefined });

        await api.lockPhase('s1', { phraseId: '' });
        expect(lastFetch().body).toBeUndefined();
    });

    it('sends the combination pick, and omits every key the Author did not fill', async () => {
        stubFetch({ view: { story_id: 's1', mode: 'groups' } });

        // The pick-list press: WHICH combination, onto WHICH instance. No note, so no attribution fragment.
        await api.choosePhraseReviewed('s1', { vector_hash: 'v-new', phrase_id: 'phr_summary_2' });
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/s1/phrases/reviewed/choose`,
            method: 'POST',
            body: JSON.stringify({ vector_hash: 'v-new', phrase_id: 'phr_summary_2' })
        });

        // The whole-Overview press the pane made before the pick-list existed: a note, and nothing else.
        await api.choosePhraseReviewed('s1', { note: 'the one with the sharper ending' });
        expect(JSON.parse(lastFetch().body ?? '{}')).toEqual({ note: 'the one with the sharper ending' });

        // An empty note is NOT sent: the route writes the note into the attribution line, so an empty string
        // would print an empty fragment beside the Author's name.
        await api.choosePhraseReviewed('s1', { note: '', vector_hash: '' });
        expect(JSON.parse(lastFetch().body ?? '{}')).toEqual({});

        // Absent input is today's body: `{}`, which the route reads as "the current complete selection".
        await api.choosePhraseReviewed('s1');
        expect(JSON.parse(lastFetch().body ?? '{}')).toEqual({});
    });

    it('carries no `vector_hash` on a start, because the route derives it from the parent read (D-8)', async () => {
        stubFetch({ phrase: { id: 'phr_plotlines_2', key: 'plotlines' }, story: { id: 's1' } });

        // `routes.ts:PhraseStartBody` declares `source` / `text` / `from_phrase_id` and nothing else; the hash
        // the row records is the one the PARENT READ composes. A client that sent one was writing a field the
        // route had never read.
        await api.startPhrase('s1', 'plotlines', { source: 'phrase', from_phrase_id: 'phr_summary_2' });
        expect(JSON.parse(lastFetch().body ?? '{}')).toEqual({ source: 'phrase', from_phrase_id: 'phr_summary_2' });

        // The default arm is an empty body, which the route resolves to `'compiled'`.
        await api.startPhrase('s1', 'plotlines');
        expect(lastFetch().body).toBe('{}');
    });
});

describe("signoffAdvisoriesOf — the receipt is the only account of the route's own verdict (D-6)", () => {
    it('keeps "the key is absent" and "the route answered no advisories" apart', () => {
        // A receipt with no `signoff_advisories` key is a build that does not answer it. `undefined` is what
        // tells the panel to keep the desk's own crew lines on screen; `[]` would be a verdict.
        expect(signoffAdvisoriesOf({} as unknown as PhaseLockReceipt)).toBeUndefined();
        expect(signoffAdvisoriesOf(undefined)).toBeUndefined();
        expect(signoffAdvisoriesOf(null)).toBeUndefined();

        // `[]` IS an answer — the route looked and found nothing — and the panel renders no advice block for it.
        expect(signoffAdvisoriesOf({ signoff_advisories: [] } as unknown as PhaseLockReceipt)).toEqual([]);

        // THE SENTENCE A CURRENT ROUTE ANSWERS — ONE line, copied VERBATIM from `routes.ts:signoffAdvisories`.
        // It is the Author's next action, so a client that re-derived or reordered it would be a second authority
        // over a server verdict. IDEAS (2026-11-29): this vector used to lead with the route's tray sentence, and
        // that sentence no longer exists — `routes.ts:4180` does not read the Ideas tray for the advisory, so the
        // Goal's line is the only one the field can carry.
        expect(
            signoffAdvisoriesOf({
                signoff_advisories: [
                    'the summary Goal did not pass — 4/7 · failing: C-8, C-11; the accept signs the instance anyway (U-16 is the crew’s completion gate, not the Author’s signature)'
                ]
            } as unknown as PhaseLockReceipt)
        ).toEqual([
            'the summary Goal did not pass — 4/7 · failing: C-8, C-11; the accept signs the instance anyway (U-16 is the crew’s completion gate, not the Author’s signature)'
        ]);

        // TOLERANCE FOR AN OLDER RECEIPT: a build from before the tray clause was removed answered two lines, in
        // the tray's order first. The reader still passes both through untouched, because the desk's rule is that
        // it never rewrites route text — the retirement of the Ideas surface changes what the ROUTE sends, not what
        // this helper is willing to read.
        expect(
            signoffAdvisoriesOf({
                signoff_advisories: ['the Ideas tray still holds 3 ideas (L-7a)', 'the Goal has 1 unmet criterion (U-16)']
            } as unknown as PhaseLockReceipt)
        ).toEqual(['the Ideas tray still holds 3 ideas (L-7a)', 'the Goal has 1 unmet criterion (U-16)']);

        // A non-array body is not an advisory list either; the helper answers absent rather than wrapping it.
        expect(
            signoffAdvisoriesOf({
                signoff_advisories: 'the summary Goal did not pass'
            } as unknown as PhaseLockReceipt)
        ).toBeUndefined();
    });
});
