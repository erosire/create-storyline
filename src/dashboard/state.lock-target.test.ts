// D-5 (2026-11-29) — WHICH INSTANCE THE ACCEPT SIGNS, decided in the STORE.
//
// `POST /stories/:id/lock` reads `body.phrase_id` (`routes.ts:1356 PhraseLockBody`) and signs THAT row —
// `engine.acceptPhase(story.id, phase, instance?.id)`. On a book with one Summary the question never came up; on a
// book with two, the row the accept signs IS the Author's decision ("sign off Summary 2"), and an absent body signs
// the kind's earliest unsigned row instead. So the desk sends the rail's focus — with one filter that is the whole
// safety of the feature:
//
// THE FOCUS IS FILTERED BY PHASE, NOT JUST READ. The route takes the addressed row's OWN kind as its claim on a
// phase (`phraseEntersPhase(instance.key)`). A rail lit on a Plotlines row, pressing the Summary frame's Accept,
// would otherwise sign phase ② and leave phase ① standing — the accept landing on a different artifact than the one
// under the Author's cursor. The pair the store may send is therefore `(focused row, that row's catalog
// `enters_phase` === the phase this accept signs)`, both halves read off the wire: the row from the instance list,
// `enters_phase` from `GET /phrases`.
import { describe, expect, it, vi } from 'vitest';

import type { ApiClient, PhaseLockResult } from './api';
import { fakeHarness, storyRow } from './testing/shell-fakes';
import { fixturePhraseInstances } from './testing/story-fixtures';

/** The call list of one mocked client method, as plain argument tuples. */
function callsOf(client: ApiClient, method: keyof ApiClient): unknown[][] {
    return (client[method] as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

/** The store's chain settles one microtask at a time; a write's refresh needs both ticks. */
async function flush(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
}

/** The lock route's body: the Story row, plus the receipt the accept always answers on the summary leg. */
function lockBody(storyId: string, phraseId?: string): PhaseLockResult {
    return {
        ...storyRow(storyId, { phase: 'plotlines', status: 'ready', pending_kind: 'none' }),
        // `routes.ts:4302` echoes the addressed row in the receipt (`phrase_id`), and `:4311` answers the two
        // advisories the accept no longer refuses on. Both are the desk's reads, so the fake answers them.
        lock_receipt: {
            phase: 'summary',
            deleted_ideas: 1,
            next_phase: 'plotlines',
            phrase_started: true,
            ...(phraseId === undefined ? {} : { phrase_id: phraseId }),
            signoff_advisories: []
        }
    };
}

/** A branched book — two Summaries, each with a Plotlines child — in phase ①, plus the lock spy. */
function harness() {
    const lockPhase = vi.fn(
        async (storyId: string, options?: { phraseId?: string }): Promise<PhaseLockResult> =>
            lockBody(storyId, options?.phraseId)
    );
    const { client, store } = fakeHarness([storyRow('s1')], [], {
        getStoryPhraseInstances: vi.fn(async () => fixturePhraseInstances().map((row) => ({ ...row }))),
        lockPhase
    });

    return { client, store, lockPhase };
}

describe('the store — the Accept press addresses ONE phrase instance (D-5)', () => {
    it('signs the focused Summary row when that kind is the phase this accept signs', async () => {
        const { client, store } = harness();

        // THE CATALOG HAS TO BE ON THE FRAME. `lockPhaseTarget` reads `enters_phase` off `GET /phrases`, and the
        // store only answers it after a reload — an absent catalog means "the desk cannot say which phase this
        // kind enters", which is a body-less press, not a guess.
        await store.reload();
        await store.openStory('s1');
        await flush();
        await store.setActivePhrase('s1', 'ph_summary_2');
        await flush();

        await store.lockPhase('s1');

        // THE BODY THE FEATURE EXISTS FOR. `ph_summary_2` is the rail's lit row, its catalog row's `enters_phase`
        // is `summary`, and the Story is in phase `summary` — so the accept the Author pressed signs Summary 2 and
        // not the kind's default row.
        expect(callsOf(client, 'lockPhase')).toEqual([['s1', { phraseId: 'ph_summary_2' }]]);
    });

    it("sends no body when the focus names a kind that does not enter this phase, rather than signing the other phase's row", async () => {
        const { client, store } = harness();

        // THE CATALOG HAS TO BE ON THE FRAME. `lockPhaseTarget` reads `enters_phase` off `GET /phrases`, and the
        // store only answers it after a reload — an absent catalog means "the desk cannot say which phase this
        // kind enters", which is a body-less press, not a guess.
        await store.reload();
        await store.openStory('s1');
        await flush();
        // The rail is lit on a PLOTLINES row while the book's work is the Summary. `plotlines`' catalog row enters
        // phase `plotlines`, so this press may not claim that row: the route would sign phase ② and leave ① open.
        await store.setActivePhrase('s1', 'ph_plotlines_1');
        await flush();

        await store.lockPhase('s1');

        // The pre-S2 request, byte for byte — the same call a book with one Summary makes.
        expect(callsOf(client, 'lockPhase')).toEqual([['s1']]);
    });

    it('sends no body when nothing is focused, which is every book that has one instance per kind', async () => {
        const { client, store } = harness();

        // THE CATALOG HAS TO BE ON THE FRAME. `lockPhaseTarget` reads `enters_phase` off `GET /phrases`, and the
        // store only answers it after a reload — an absent catalog means "the desk cannot say which phase this
        // kind enters", which is a body-less press, not a guess.
        await store.reload();
        await store.openStory('s1');
        await flush();

        await store.lockPhase('s1');

        expect(store.getSnapshot().activePhraseIds.s1).toBeUndefined();
        expect(callsOf(client, 'lockPhase')).toEqual([['s1']]);
        // The receipt still lands, so the accept's own account of the click survives the absent focus.
        expect(store.getSnapshot().phaseLockReceipts.s1?.phase).toBe('summary');
    });

    it("files the receipt's `phrase_id`, so the panel can say which row the press signed", async () => {
        const { store } = harness();

        // THE CATALOG HAS TO BE ON THE FRAME. `lockPhaseTarget` reads `enters_phase` off `GET /phrases`, and the
        // store only answers it after a reload — an absent catalog means "the desk cannot say which phase this
        // kind enters", which is a body-less press, not a guess.
        await store.reload();
        await store.openStory('s1');
        await flush();
        await store.setActivePhrase('s1', 'ph_summary_2');
        await flush();
        await store.lockPhase('s1');

        // `routes.ts:4302` echoes the addressed row in the receipt, and the desk keeps it: the sentence under the
        // Accept button that names the instance has to come from the route's answer, not from a re-read guess.
        expect(store.getSnapshot().phaseLockReceipts.s1?.phrase_id).toBe('ph_summary_2');
        // The advisories ride the same object (D-6), and an empty list from the route is an answer, not an absence.
        expect(store.getSnapshot().phaseLockReceipts.s1?.signoff_advisories).toEqual([]);
    });
});
