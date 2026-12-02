// SEED-ONE-PRESS (2026-11-30 / R2, R3) — THE STORE'S ONE SEED SUBMIT, AND THE ROUTE ORDER IT OWES THE BOOK.
//
// The Author's defect was a press that looked like it worked and started nothing. On a fresh, name-only workspace
// the Summary's Phase 1 reads `story.idea`, so a lone `POST …/phrases/summary/start` mints Summary 1 over an EMPTY
// premise and the Editor sits idle. Only the store can fix that, and only a store test can pin it, because the fix
// is an ORDER between two routes:
//
//   1. `PATCH /stories/:id {idea}` with the pressed text, AWAITED — the Start copies whatever the phrase can see
//      when it runs, so a PATCH fired alongside it would race the copy the engine keys everything against;
//   2. then `POST …/phrases/summary/start {source:'custom',text}`, whose receipt is the answer the pane keeps.
//
// EVERY OTHER PRESS KEEPS ITS SINGLE CALL (R3). The rail legitimately mints Summary 2, 3, … behind the first one,
// and an additional-instance press that carried an implicit premise write would reset a book's premise from a Seed
// box further down the desk. So the guard (`story-contract.isFirstSummarySeedPress`, pinned clause by clause in
// `components/story-contract.seed-press.test.ts`) is pinned from the other end here: the one press that PATCHes, and
// the books that must not.
//
// THE DOUBLE IS STATEFUL ON PURPOSE. `patchStory` writes the premise into the SAME view object `getStory` answers,
// which is the only way to pin the retry rule the request asked for: after a PATCH that landed and a Start that
// refused, the next press must be Start-only. A fake that ignored the body (the `shell-fakes` default) would let a
// second PATCH through on every retry and the test would still read green.
//
// THE REFUSAL CHANNEL IS `mutate`'S: a failed leg answers `null` and puts the server's own sentence on the shell's
// `error` line (L-13). `submitPhraseSeed` runs NO `mutate` of its own — each leg is already wrapped, and wrapping
// the pair would refetch a third time and stamp a second error over the sentence the refused leg just raised.
import { describe, expect, it, vi } from 'vitest';

import { ApiError, type ApiClient, type PhraseDetailView, type PhraseInstanceRow, type PhraseStartInput, type PhraseStartResult, type StoryPatch } from './api';
import { fakeHarness, phraseDetailView, storyRow, storyView } from './testing/shell-fakes';
import { PHRASE_INSTANCE_ROWS } from './testing/product-values';

const SEED = 'a lighthouse keeper answers a ship that sank forty years ago';

/** The press on the Seed leaf: the Author's own words, no upstream instance. */
const CUSTOM: PhraseStartInput = { source: 'custom', text: SEED };

/** The call list of one mocked client method, as plain argument tuples. */
function callsOf(client: ApiClient, method: keyof ApiClient): unknown[][] {
    return (client[method] as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

/** The store's chain settles one microtask at a time; a write's refresh needs both ticks. */
async function flush(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
}

/** The route's own start record (`api.ts:PhraseStartResult`), echoed from the arm that was pressed. */
function startResult(storyId: string, key: string, input?: PhraseStartInput): PhraseStartResult {
    const text = input?.text ?? '';

    return {
        story_id: storyId,
        phrase_id: 'ph_summary_1',
        key,
        // The route echoes the arm it resolved, not the arm that was asked for — the receipt the pane prints.
        source: input?.source === 'custom' ? 'custom' : 'compiled',
        seed_chars: text.length,
        seed_head: text,
        instance: 1,
        parent_phrase_id: null,
        seed_from_vector_hash: null,
        started: true,
        phase_opened: true,
        phase_open_reason: '',
        // The start receipt carries the phrase's own read in the `PhraseDetailView` shape (`api.ts:PhraseStartResult
        // .view`), and `state.ts:surfaceOfLockView` files it by that read's own `key` — the slotting R5 removed.
        view: phraseDetailView(storyId)
    };
}

/**
 * A desk on one book, built from the frame the request describes.
 *
 * `idea` is the premise the book arrives with (`''` = the name-only workspace the composed verb exists for),
 * `instances` is the rail's row list, and `phraseStarted` is the projection's answer — each one a clause of the
 * guard, so a test states which clause it is standing on rather than editing a fixture behind the assertion.
 */
function harness(
    options: {
        idea?: string;
        phraseStarted?: Record<string, boolean>;
        instances?: PhraseInstanceRow[];
        failPatch?: boolean;
        failStart?: boolean;
        /** SEED PICKER (2026-12-01) — the phrase-detail answer the picker's read receives. */
        detail?: PhraseDetailView;
        failDetail?: string;
    } = {}
) {
    const {
        idea = '',
        phraseStarted,
        instances = [],
        failPatch = false,
        failStart = false,
        detail,
        failDetail
    } = options;
    const row = storyRow('s1', { title: 'Salt and Signal' });
    // THE BOOK, held in one object the two verbs share: `patchStory` moves the premise and `getStory` answers it,
    // which is what makes a retry measurable at all.
    const view = storyView(row, { idea });

    if (phraseStarted !== undefined) {
        view.phrase_started = phraseStarted;
    }

    // ONE log for both legs. The requirement is an ORDER, and an order is only visible in a single list.
    const order: string[] = [];

    const built = fakeHarness([row], [], {
        getStory: vi.fn(async () => ({ ...view, story: { ...view.story } })),
        // The rail's rows: `[]` is the name-only workspace's honest answer, not a read that failed.
        getStoryPhraseInstances: vi.fn(async () => instances.map((instance) => ({ ...instance }))),
        // SEED PICKER (2026-12-01) — the picker's read. A rejection is the failure channel the pane prints beside its
        // select (the store caches nothing for this read, so there is no slot to poison).
        getPhraseDetail: vi.fn(async () => {
            if (failDetail !== undefined) throw new ApiError(404, failDetail);

            return detail ?? phraseDetailView('s1');
        }),
        patchStory: vi.fn(async (storyId: string, body: StoryPatch) => {
            order.push('patch');
            if (failPatch) {
                throw new ApiError(500, 'the desk refused the premise');
            }
            Object.assign(view.story, body);

            return storyRow(storyId);
        }),
        startPhrase: vi.fn(async (storyId: string, key: string, input?: PhraseStartInput) => {
            order.push('start');
            if (failStart) {
                throw new ApiError(409, 'this phrase has no Seed to start on');
            }

            return startResult(storyId, key, input);
        })
    });

    return { ...built, order, view };
}

/** Opens the book and lets the Story, the phrase reads and the instance list land. */
async function opened(store: ReturnType<typeof harness>['store']): Promise<void> {
    await store.openStory('s1');
    await flush();
}

describe('the store — one Seed press on a name-only book writes the premise before it starts (R2)', () => {
    it('presses the Summary Seed of a name-only workspace as PATCH {idea}, awaited, then the custom Start', async () => {
        const { client, order, store } = harness();

        await opened(store);

        const receipt = await store.submitPhraseSeed('s1', 'summary', CUSTOM);
        await flush();

        // THE ORDER, as one fact: the Start may not run while the premise is still unwritten, because the phrase
        // copies the Seed at the moment it starts.
        expect(order).toEqual(['patch', 'start']);
        expect(callsOf(client, 'patchStory')).toEqual([['s1', { idea: SEED }]]);
        expect(callsOf(client, 'startPhrase')).toEqual([['s1', 'summary', CUSTOM]]);
        // The route's receipt is the verb's answer — the pane keeps it and never invents its own "working" state.
        expect(receipt).toEqual(startResult('s1', 'summary', CUSTOM));
        // And the frame the desk renders is the one the PATCH wrote, re-read from the server (P1).
        expect(store.getSnapshot().storyViews.s1?.story.idea).toBe(SEED);
        expect(store.getSnapshot().error).toBeNull();
    });

    it('trims only the premise it writes, and hands the Start the pressed text untouched', async () => {
        const { client, store } = harness();

        await opened(store);

        await store.submitPhraseSeed('s1', 'summary', { source: 'custom', text: `  ${SEED}  ` });
        await flush();

        // `story.idea` is a row the workspace keeps, so the desk writes the trimmed sentence; the Start body is the
        // route's business and the route trims it (`api.ts:PhraseStartInput`), so the store invents nothing there.
        expect(callsOf(client, 'patchStory')).toEqual([['s1', { idea: SEED }]]);
        expect(callsOf(client, 'startPhrase')).toEqual([['s1', 'summary', { source: 'custom', text: `  ${SEED}  ` }]]);
    });

    it('sends NO Start when the premise write is refused, answers null, and keeps the server’s sentence', async () => {
        const { client, order, store } = harness({ failPatch: true });

        await opened(store);

        const receipt = await store.submitPhraseSeed('s1', 'summary', CUSTOM);
        await flush();

        // The await is the guard: a `null` from `mutate` stops the sequence, so the book never gets a Summary over a
        // premise that was not written, and the Author's text stays in the box (the pane keeps it on `null`).
        expect(receipt).toBeNull();
        expect(order).toEqual(['patch']);
        expect(callsOf(client, 'startPhrase')).toEqual([]);
        expect(store.getSnapshot().error).toBe('the desk refused the premise');
    });

    it('retries Start-only after a premise that landed and a Start that refused — no second PATCH', async () => {
        const { client, order, store } = harness({ failStart: true });

        await opened(store);

        const first = await store.submitPhraseSeed('s1', 'summary', CUSTOM);
        await flush();
        const second = await store.submitPhraseSeed('s1', 'summary', CUSTOM);
        await flush();

        // Both presses refuse, and the second one refuses WITHOUT rewriting the premise: the first press's PATCH
        // landed, so the guard is false on the retry. One PATCH for the whole flow is the request's no-double-write.
        expect(first).toBeNull();
        expect(second).toBeNull();
        expect(order).toEqual(['patch', 'start', 'start']);
        expect(callsOf(client, 'patchStory')).toEqual([['s1', { idea: SEED }]]);
        expect(callsOf(client, 'startPhrase')).toEqual([
            ['s1', 'summary', CUSTOM],
            ['s1', 'summary', CUSTOM]
        ]);
        // The premise is on the row, and the Start's refusal is the only sentence the shell prints.
        expect(store.getSnapshot().storyViews.s1?.story.idea).toBe(SEED);
        expect(store.getSnapshot().error).toBe('this phrase has no Seed to start on');
    });
});

describe('the store — every other Seed press keeps its single Start call (R3)', () => {
    it('mints no premise for a second Summary, because the rail’s additional instances are not the first press', async () => {
        // THE RAIL'S OWN SEMANTICS: `ph_summary_1` is started, so a press for Summary 2 is a Start-only press — the
        // copied Seed of a started instance is written once (D-72) and the premise belongs to the book, not to the row.
        const { client, order, store } = harness({ instances: PHRASE_INSTANCE_ROWS });

        await opened(store);

        await store.submitPhraseSeed('s1', 'summary', CUSTOM);
        await flush();

        expect(order).toEqual(['start']);
        expect(callsOf(client, 'patchStory')).toEqual([]);
    });

    it('mints no premise for a book whose projection says the Summary has started', async () => {
        // The other witness: an older rail with no rows in the frame, and the flag that answers for them.
        const { client, order, store } = harness({ phraseStarted: { summary: true, plotlines: false } });

        await opened(store);

        await store.submitPhraseSeed('s1', 'summary', CUSTOM);
        await flush();

        expect(order).toEqual(['start']);
        expect(callsOf(client, 'patchStory')).toEqual([]);
    });

    it('mints no premise on a book that already has one', async () => {
        // The Story created from the home line arrives with `idea` written. Overwriting it from a Seed box further
        // down the desk is the destructive reset the request refused, so this press is the plain Start it has always been.
        const { client, order, store } = harness({ idea: 'a cartographer maps the sea that ate her fleet' });

        await opened(store);

        await store.submitPhraseSeed('s1', 'summary', CUSTOM);
        await flush();

        expect(order).toEqual(['start']);
        expect(callsOf(client, 'patchStory')).toEqual([]);
    });

    it('leaves every other kind and every other arm on the plain Start', async () => {
        // A Plotlines or Narrative Seed is THAT phrase's text, and the compiled/picked arms seed from a row — none of
        // them is the workspace's premise, whatever the frame looks like.
        const plotlines = harness();
        await opened(plotlines.store);
        await plotlines.store.submitPhraseSeed('s1', 'plotlines', CUSTOM);
        await flush();

        expect(plotlines.order).toEqual(['start']);
        expect(callsOf(plotlines.client, 'patchStory')).toEqual([]);

        const compiled = harness();
        await opened(compiled.store);
        await compiled.store.submitPhraseSeed('s1', 'summary', { source: 'compiled' });
        await flush();

        expect(compiled.order).toEqual(['start']);
        expect(callsOf(compiled.client, 'patchStory')).toEqual([]);
        expect(callsOf(compiled.client, 'startPhrase')).toEqual([['s1', 'summary', { source: 'compiled' }]]);

        const picked = harness();
        await opened(picked.store);
        await picked.store.submitPhraseSeed('s1', 'summary', { source: 'phrase', from_phrase_id: 'ph_summary_1' });
        await flush();

        expect(picked.order).toEqual(['start']);
        expect(callsOf(picked.client, 'patchStory')).toEqual([]);
    });

    it('invents no premise write for a frame the store has not read', async () => {
        // An unopened book has no snapshot to judge the press against, and guessing "name-only" there would PATCH a
        // premise the desk cannot see. The press falls through to the plain Start, whose 409 the route owns.
        const { client, order, store } = harness();

        await opened(store);

        const receipt = await store.submitPhraseSeed('s9', 'summary', CUSTOM);
        await flush();

        expect(receipt).toEqual(startResult('s9', 'summary', CUSTOM));
        expect(order).toEqual(['start']);
        expect(callsOf(client, 'patchStory')).toEqual([]);
        expect(callsOf(client, 'startPhrase')).toEqual([['s9', 'summary', CUSTOM]]);
    });
});

// ---------------------------------------------------------------------------
// SEED PICKER (2026-12-01) — THE PICKER'S READ: one phrase row's authoritative text, and NOTHING cached.
//
// The Seed pane fills its field from the phrase the Author picks, and the requirement is that the text reviewed is
// the text a `source:'phrase'` Start would copy: that is `PhraseDetailView.compiled_text`, read at `?phrase=<row>`.
// The three rules pinned here are the store's whole part of it:
//
//   1. THE ROW IS THE ADDRESS. The read is `getPhraseDetail(storyId, key, {phraseId})` — never the kind's default
//      row, because two Plotlines instances answer two different texts;
//   2. THE ANSWER IS THE COPY TEXT. `compiled_text` is returned as it is; `seed` is the fallback for a build that
//      predates the field; `''` is the honest answer for a row with nothing to hand on;
//   3. NOTHING IS COMMITTED. `phraseDetails[storyId]` is the FOCUSED surface's cache (`refreshPhraseDetail`), and a
//      picker read that filed itself there would move the pane under the cursor (D-71's mis-slot class). A failure
//      travels as a rejection instead — the pane prints it beside the select.
// ---------------------------------------------------------------------------
describe('the store — the Seed picker’s read (SEED PICKER)', () => {
    it('reads the picked row and answers its compiled text, filing nothing into the focused cache', async () => {
        const compiled = '## Premise\nThe compiled Overview of Summary 1.';
        const { client, store } = harness({
            detail: phraseDetailView('s1', { compiled_text: compiled })
        });

        const text = await store.loadPhraseSeedText('s1', 'summary', 'ph_summary_1');

        expect(text).toBe(compiled);
        // THE ADDRESS: story, kind and ROW — the same three the pane's select sends.
        expect(callsOf(client, 'getPhraseDetail')).toEqual([['s1', 'summary', { phraseId: 'ph_summary_1' }]]);
        // THE NO-CACHE RULE, as a fact about the snapshot: the focused read's slots are exactly what they were.
        expect(store.getSnapshot().phraseDetails).toEqual({});
        expect(store.getSnapshot().phraseDetailErrors).toEqual({});
        expect(store.getSnapshot().error).toBeNull();
        // And no write verb was reached: a read is a read.
        expect(callsOf(client, 'startPhrase')).toEqual([]);
        expect(callsOf(client, 'patchStory')).toEqual([]);
    });

    it('falls back to `seed` when the build answers no compiled text, and to an empty string when it has neither', async () => {
        // The additive-field rule: an older server answers `seed` (the phrase's own copied text) and the pane would
        // rather review the closest authoritative text than nothing. `phraseDetailView`'s own seed is the fixture's.
        const withSeed = harness({ detail: { ...phraseDetailView('s1'), compiled_text: undefined } });

        await expect(withSeed.store.loadPhraseSeedText('s1', 'plotlines', 'ph_plotlines_1')).resolves.toBe(
            'A smuggler pays the tide to cross the salt road, and the road collects.'
        );

        const empty = harness({ detail: { ...phraseDetailView('s1'), compiled_text: undefined, seed: undefined } });

        await expect(empty.store.loadPhraseSeedText('s1', 'plotlines', 'ph_plotlines_3')).resolves.toBe('');
    });

    it('lets the read’s failure travel — no cached sentence, no blanked focused slot', async () => {
        const { store } = harness({ failDetail: 'that phrase is not readable' });

        // The read has no `mutate` wrapper and no error slot: the pane owns the sentence and keeps the field. A
        // rejection is the only answer that lets it do that without this store inventing an outcome.
        await expect(store.loadPhraseSeedText('s1', 'plotlines', 'ph_plotlines_2')).rejects.toThrow(
            'that phrase is not readable'
        );
        expect(store.getSnapshot().phraseDetails).toEqual({});
        expect(store.getSnapshot().phraseDetailErrors).toEqual({});
        expect(store.getSnapshot().error).toBeNull();
    });
});
