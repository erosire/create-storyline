// SEED-ONE-PRESS (2026-11-30 / R2, R3) — THE BINDING KEEPS THE TWO START VERBS APART.
//
// `shell-binding.ts` hands the desk the store's verbs, and the Seed leaf's submit is a NEW name (`submitPhraseSeed`)
// beside the rail's `startPhrase` for exactly one reason: the composed press (`PATCH {idea}` → Start,
// `state.ts:submitPhraseSeed`) may be reached only from the Seed leaf. The rail's press mints Summary 2, 3, … and an
// implicit premise write there would reset a book from a row the Author added (R3). So the binding layer owns two
// rules no component test can see:
//
//   1. THE SEED SUBMIT REACHES THE COMPOSED VERB. It is pinned at the WIRE rather than by spying on the store: the
//      press on a name-only book answers TWO route calls in the order the engine needs (`patchStory` before
//      `startPhrase`), and the desk is then told to land on the phrase that opened;
//   2. THE RAIL'S PRESS STILL ANSWERS ONE. Same frame, same body — the verb named `startPhrase` writes no premise,
//      and the bare call keeps its pre-existing Phrase ② default instead of drifting onto the new verb.
//
// Both verbs resolve their arguments through ONE helper (`shell-binding.ts:phraseStartCall`), so the pinned wire
// shape `(storyId, key, {source,text})` and the pane-local `(key, {source…})` shape reach the same route. A REFUSED
// press still gets no landing: `store.submitPhraseSeed` answers `null` through `mutate`, and a desk that jumped to a
// phrase the route never started is the R5 mis-slot class wearing a new coat.
import { describe, expect, it, vi } from 'vitest';

import { shellActions } from './shell-binding';
import {
    ApiError,
    type ApiClient,
    type PhraseInstanceRow,
    type PhraseStartInput,
    type PhraseStartResult,
    type StoryPatch
} from './api';
import { fakeHarness, phraseDetailView, storyRow, storyView } from './testing/shell-fakes';
import { PHRASE_INSTANCE_ROWS } from './testing/product-values';
import { fixturePhraseVersions } from './testing/story-fixtures';

const SEED = 'a lighthouse keeper answers a ship that sank forty years ago';

/** The Seed leaf's press: the Author's own words, no upstream instance. */
const CUSTOM: PhraseStartInput = { source: 'custom', text: SEED };

/** The call list of one mocked client method, as plain argument tuples. */
function callsOf(client: ApiClient, method: keyof ApiClient): unknown[][] {
    return (client[method] as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

/** The start receipt the route answers with, on the shape `routes.ts` sends for a custom Summary start. */
function startAnswer(storyId: string, key: string): PhraseStartResult {
    return {
        story_id: storyId,
        phrase_id: 'ph_summary_1',
        key,
        source: 'custom',
        seed_chars: SEED.length,
        seed_head: SEED,
        instance: 1,
        parent_phrase_id: null,
        seed_from_vector_hash: null,
        started: true,
        phase_opened: true,
        phase_open_reason: '',
        // The receipt carries the phrase's own read in the `PhraseDetailView` shape (`api.ts:PhraseStartResult.view`),
        // which is the shape the store files by the read's own `key` (`state.ts:surfaceOfLockView`).
        view: phraseDetailView(storyId)
    };
}

/**
 * A desk on the NAME-ONLY workspace: a blank premise, no chapters, no started Summary row — with the landing hook
 * recorded and both phrase verbs stubbed so the wire calls are the assertion.
 *
 * `getStoryPhraseInstances` answers `[]` on purpose: the shell default carries a STARTED Summary, which is the very
 * frame the guard refuses, so leaving the default in would pin a book that never PATCHes.
 */
async function bound(options: { failPatch?: boolean; failStart?: boolean } = {}) {
    const opened: Array<[string, unknown]> = [];
    /** ONE log for both legs: the requirement under test is an ORDER, and an order lives in a single list. */
    const order: string[] = [];

    const overrides: Partial<ApiClient> = {
        getStory: vi.fn(async (storyId: string) => storyView(storyRow(storyId, { phase: 'summary' }), { idea: '' })),
        getStoryPhraseInstances: vi.fn(async (): Promise<PhraseInstanceRow[]> => []),
        // SEED PICKER (2026-12-01) — the picker's read, answered with a text that is distinguishable from every other
        // field: a binding that returned the Seed instead of `compiled_text` would fail on the value below.
        getPhraseDetail: vi.fn(async (_storyId: string, key: string, options?: { phraseId?: string }) =>
            phraseDetailView('story_1', {
                key,
                compiled_text: `compiled text of ${options?.phraseId ?? 'no row'}`,
                seed: 'the seed, which is NOT what a child copies'
            })
        ),
        patchStory: vi.fn(async (storyId: string, body: StoryPatch) => {
            order.push('patch');
            if (options.failPatch) {
                throw new ApiError(500, 'the desk refused the premise');
            }

            return storyRow(storyId);
        }),
        startPhrase: vi.fn(async (storyId: string, key: string): Promise<PhraseStartResult> => {
            order.push('start');
            if (options.failStart) {
                throw new ApiError(409, 'this phrase has no Seed to start on');
            }

            return startAnswer(storyId, key);
        }),
        // B4 — the per-instance pair and the version read. Each answers the shape the route answers, so the binding's
        // argument resolution is what these cases read, not a store path.
        signOffPhrase: vi.fn(async (_storyId: string, phraseId: string): Promise<PhraseInstanceRow> => ({
            ...PHRASE_INSTANCE_ROWS[1]!,
            id: phraseId,
            signed_off: true,
            signed_off_at: '2026-11-09T10:00:00.000Z',
            signed_off_by: 'author'
        })),
        deletePhraseInstance: vi.fn(async (_storyId: string, phraseId: string) => ({ deleted: phraseId })),
        getPhraseVersions: vi.fn(async (_storyId: string, phraseId: string) => fixturePhraseVersions(phraseId))
    };

    const { client, store } = fakeHarness([storyRow('story_1', { phase: 'summary' })], [], overrides);

    await store.openStory('story_1');

    return {
        client,
        order,
        opened,
        actions: shellActions(store, 'story_1', {
            onPhraseOpened: (phrase, receipt) => opened.push([phrase, receipt])
        })
    };
}

describe('shell-binding — the Seed leaf submits to the composed verb (R2)', () => {
    it('sends the pinned (storyId, key, body) press as PATCH {idea} then the custom Start, and opens the Summary', async () => {
        const { client, order, opened, actions } = await bound();

        await actions.submitPhraseSeed?.('story_1', 'summary', CUSTOM);

        // THE ORDER, AT THE WIRE: the premise is written and awaited before the phrase copies its Seed, and the
        // binding is what proves the Seed pane reached THAT verb rather than the rail's `startPhrase`.
        expect(order).toEqual(['patch', 'start']);
        expect(callsOf(client, 'patchStory')).toEqual([['story_1', { idea: SEED }]]);
        expect(callsOf(client, 'startPhrase')).toEqual([['story_1', 'summary', CUSTOM]]);
        // R4's landing rule is unchanged by the extra leg: a press that STARTED a phrase opened it, whichever route
        // wrote the premise on the way there.
        expect(opened).toEqual([['summary', undefined]]);
    });

    it('resolves the pane-local (key, body) shape to the same two calls', async () => {
        const { client, order, opened, actions } = await bound();

        // The pane's own shape: the Story is the shell's scope (D-29), and the phrase is the argument. A binding that
        // read a leading string as a Story id would PATCH `/stories/summary` and Start a book that does not exist.
        await actions.submitPhraseSeed?.('summary', CUSTOM);

        expect(order).toEqual(['patch', 'start']);
        expect(callsOf(client, 'patchStory')).toEqual([['story_1', { idea: SEED }]]);
        expect(callsOf(client, 'startPhrase')).toEqual([['story_1', 'summary', CUSTOM]]);
        expect(opened).toEqual([['summary', undefined]]);
    });

    it('writes no premise for the rail’s press, on the same name-only frame (R3)', async () => {
        const { client, order, opened, actions } = await bound();

        // THE SEPARATION, PINNED: the rail's additional-instance press is the same frame and the same body, and the
        // verb named `startPhrase` must answer exactly one route call. One shared resolver, two different verbs —
        // a binding that merged them would write the workspace's premise behind every Summary the Author adds.
        await actions.startPhrase?.('story_1', 'summary', CUSTOM);

        expect(order).toEqual(['start']);
        expect(callsOf(client, 'patchStory')).toEqual([]);
        expect(callsOf(client, 'startPhrase')).toEqual([['story_1', 'summary', CUSTOM]]);
        expect(opened).toEqual([['summary', undefined]]);
    });

    it('keeps a call that names no phrase on Phrase ②, where there is no premise to write', async () => {
        const { client, order, opened, actions } = await bound();

        // The pre-existing default, untouched by the new verb: a bare press is the old handoff card, and guessing the
        // Summary from the shell's scope would PATCH a premise for a phrase the caller never named.
        await actions.submitPhraseSeed?.();

        expect(order).toEqual(['start']);
        expect(callsOf(client, 'patchStory')).toEqual([]);
        expect(callsOf(client, 'startPhrase')).toEqual([['story_1', 'plotlines', undefined]]);
        expect(opened).toEqual([['plotlines', undefined]]);
    });

    it('gives no landing to a press the route refused, and keeps the refusal the shell’s line', async () => {
        const { client, order, opened, actions } = await bound({ failStart: true });

        const receipt = await actions.submitPhraseSeed?.('story_1', 'summary', CUSTOM);

        // The premise leg still ran (it is the store's ordering, not the binding's), and the Start's refusal answers
        // `null` through `mutate` — so the desk stays exactly where the Author pressed, with the text still in the box.
        expect(receipt).toBeNull();
        expect(order).toEqual(['patch', 'start']);
        expect(callsOf(client, 'startPhrase')).toEqual([['story_1', 'summary', CUSTOM]]);
        expect(opened).toEqual([]);
    });

    it('sends no Start at all when the premise write is refused, and fires no landing', async () => {
        const { client, order, opened, actions } = await bound({ failPatch: true });

        const receipt = await actions.submitPhraseSeed?.('story_1', 'summary', CUSTOM);

        expect(receipt).toBeNull();
        expect(order).toEqual(['patch']);
        expect(callsOf(client, 'startPhrase')).toEqual([]);
        expect(opened).toEqual([]);
    });
});

// ---------------------------------------------------------------------------
// B4 (2026-12-02) — THE PER-INSTANCE BINDS: sign off, hard delete, and the clean-version read.
//
// Each verb takes the pinned `(storyId, phraseId)` shape from the panes and the local `(phraseId)` shape from a
// host-bound control. The binding's ONE job is to resolve both onto the store's `(storyId, phraseId)` call and to
// refuse a phrase-less call by NAME — `POST …/undefined/signoff` is the 404 the desk must never dial.
// ---------------------------------------------------------------------------
describe('shell-binding — the per-instance sign-off, delete and clean-version read (B4)', () => {
    it('resolves both sign-off shapes onto the same row-addressed route call', async () => {
        const { client, actions } = await bound();

        const row = await actions.signOffPhrase?.('story_1', 'ph_plotlines_1');

        expect(callsOf(client, 'signOffPhrase')).toEqual([['story_1', 'ph_plotlines_1']]);
        expect(row?.id).toBe('ph_plotlines_1');
        expect(row?.signed_off).toBe(true);

        // The local shape: the shell's Story is the scope (D-29), so ONE argument is the row, not a Story id.
        const again = await actions.signOffPhrase?.('ph_plotlines_2');

        expect(again?.id).toBe('ph_plotlines_2');
        expect(callsOf(client, 'signOffPhrase')).toEqual([
            ['story_1', 'ph_plotlines_1'],
            ['story_1', 'ph_plotlines_2']
        ]);
    });

    it('resolves both delete shapes, and never sends a bare id as a Story address', async () => {
        const { client, actions } = await bound();

        expect(await actions.deletePhraseInstance?.('story_1', 'ph_plotlines_1')).toEqual({
            deleted: 'ph_plotlines_1'
        });
        expect(await actions.deletePhraseInstance?.('ph_plotlines_2')).toEqual({ deleted: 'ph_plotlines_2' });
        expect(callsOf(client, 'deletePhraseInstance')).toEqual([
            ['story_1', 'ph_plotlines_1'],
            ['story_1', 'ph_plotlines_2']
        ]);
    });

    it('names the missing row on a sign-off or delete rather than dialling /undefined', async () => {
        const { client, actions } = await bound();

        await expect(actions.signOffPhrase?.()).rejects.toThrow(
            'signOffPhrase was called without the phrase row the route needs'
        );
        await expect(actions.deletePhraseInstance?.()).rejects.toThrow(
            'deletePhraseInstance was called without the phrase row the route needs'
        );
        expect(callsOf(client, 'signOffPhrase')).toEqual([]);
        expect(callsOf(client, 'deletePhraseInstance')).toEqual([]);
    });

    it('reads the versions of the named ROW in both shapes, and opens nothing', async () => {
        const { client, opened, actions } = await bound();

        expect(await actions.loadPhraseVersions?.('story_1', 'ph_summary_1')).toEqual(
            fixturePhraseVersions('ph_summary_1')
        );
        expect(await actions.loadPhraseVersions?.('ph_summary_2')).toEqual(fixturePhraseVersions('ph_summary_2'));
        expect(callsOf(client, 'getPhraseVersions')).toEqual([
            ['story_1', 'ph_summary_1'],
            ['story_1', 'ph_summary_2']
        ]);
        // A read is not a press: no landing, no instance.
        expect(opened).toEqual([]);
        expect(callsOf(client, 'startPhrase')).toEqual([]);
    });

    it('refuses a versions call that names no row', async () => {
        const { client, actions } = await bound();

        await expect(actions.loadPhraseVersions?.()).rejects.toThrow(
            'loadPhraseVersions was called without the phrase row the route needs'
        );
        expect(callsOf(client, 'getPhraseVersions')).toEqual([]);
    });
});

// ---------------------------------------------------------------------------
// SEED PICKER (2026-12-01) — THE PICKER'S READ IN THE SHELL: three pinned strings, the store's own read, no landing.
//
// The Seed pane's select sends `(storyId, phraseKey, phraseId)` and the binding's one job is to reach
// `store.loadPhraseSeedText` with those three values, in that order. The read starts nothing, writes nothing and
// caches nothing, so there is no `onPhraseOpened` here — only the route call and the string it answered with.
// ---------------------------------------------------------------------------
describe('shell-binding — the Seed picker’s read (SEED PICKER)', () => {
    it('reads the exact row the pane picked, and answers the compiled text rather than the Seed', async () => {
        const { client, opened, actions } = await bound();

        const text = await actions.loadPhraseSeedText?.('story_1', 'plotlines', 'ph_plotlines_2');

        // THE ADDRESS, at the wire: story, kind and ROW (`?phrase=` travels in the options object). A binding that
        // dropped the third argument would answer the KIND's default row, and the field would hold a sibling's text.
        expect(callsOf(client, 'getPhraseDetail')).toEqual([['story_1', 'plotlines', { phraseId: 'ph_plotlines_2' }]]);
        // THE VALUE: `compiled_text` — not `seed`, which the fixture deliberately makes different.
        expect(text).toBe('compiled text of ph_plotlines_2');
        // A read opens no phrase and starts nothing (R4's landing rule is about presses, not reads).
        expect(opened).toEqual([]);
        expect(callsOf(client, 'startPhrase')).toEqual([]);
    });

    it('reads the shell’s Story when the leading id is not a Story the shell knows', async () => {
        const { client, actions } = await bound();

        // The pinned shape's first argument is a Story id, and `scopeOf` keeps a call whose id the shell cannot match
        // inside the shell's own scope: the route is never addressed with `/stories/plotlines`-shaped garbage.
        await actions.loadPhraseSeedText?.('plotlines', 'plotlines', 'ph_plotlines_1');

        expect(callsOf(client, 'getPhraseDetail')).toEqual([['story_1', 'plotlines', { phraseId: 'ph_plotlines_1' }]]);
    });

    it('refuses a call that names no row, rather than reading the kind’s default instance', async () => {
        const { client, actions } = await bound();

        // L-13's named refusal, on the read's own channel (a rejection the pane prints beside its select). Sending
        // `?phrase=undefined` would let the route answer the kind's default row — the mis-slot this verb exists to
        // avoid — so the binding never dials.
        await expect(
            actions.loadPhraseSeedText?.('story_1', 'plotlines', undefined as unknown as string)
        ).rejects.toThrow('loadPhraseSeedText was called without the phrase row the route needs');
        expect(callsOf(client, 'getPhraseDetail')).toEqual([]);
    });
});
