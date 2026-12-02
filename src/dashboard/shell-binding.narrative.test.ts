// T6 (2026-11-28) — PHRASE ③ IN THE BINDING LAYER: the verb that opens the phrase, and the phase the lock's receipt
// hands to the landing hook.
//
// Two rules live here and neither is visible from a component test:
//
//   1. THE KEY TRAVELS. `startPhrase` used to resolve to Phrase ② whatever the caller named, which was true while
//      the plotlines handoff was the only on-demand start on the desk. Narrative is the second (its catalog row says
//      `starts_on_demand: true`), and the rail's ③ pane sends `(storyId, 'narrative', { source: 'compiled' })` — a
//      binding that hardcoded `'plotlines'` would open the wrong phrase on the same Story and land the Author on a
//      surface the server never started;
//   2. THE PHASE THE LOCK OPENS IS THE PHASE THE RECEIPT NAMES. `lockPhase` used to hand the landing hook
//      `'plotlines'` for every lock, which became the reported symptom the moment the plotlines accept existed: an
//      Author who pressed `Accept final Plotlines` got the lock, the phase step, and a desk that stayed
//      on Phrase ②. The mapping (`story-contract.lockOpensPhrase`) reads the RECEIPT's own `phase` first and falls
//      back to the phase read off the STORE BEFORE the click — in that order, because after `mutate`'s refetch
//      `story.phase` is the phase the lock MOVED TO, and a caller that read the Story row afterwards would map every
//      accept one phrase too far.
//
// A `chapters` receipt maps to NOTHING: phase ③'s lock IS `status:'completed'` (L-25a), there is no fourth phrase,
// so the desk keeps the pane the Author pressed. The candidate is only a CANDIDATE — `story-nav.phraseLandingSelection`
// (pinned in `story-nav.narrative.test.ts`) is what decides whether the desk moves, and it needs a Phrase-③ proof.
import { describe, expect, it, vi } from 'vitest';

import { shellActions } from './shell-binding';
import { ApiError, type ApiClient, type PhaseLockReceipt, type PhaseLockResult, type PhraseStartResult } from './api';
import { fakeHarness, narrativeDetailView, storyRow, storyView } from './testing/shell-fakes';
import type { StoryPhase } from '../types';

/**
 * The same bound Story `shell-binding.locks.test.ts` uses, with the landing hook recorded, and the Story row's
 * PHASE set per case — that row is what `lockPhase` reads as `phaseBefore`, before the verb has moved anything.
 *
 * `phaseAfterTheVerb` is the refetch regression: `mutate` re-reads the Story after every write, so on a real desk the
 * row the closure could have read LATE is already the phase the lock moved to. The fake answers the moved phase once
 * the lock has been dialed, which is the state the pre-click read exists to survive.
 */
async function bound(
    options: {
        phase?: StoryPhase;
        phaseAfterTheVerb?: StoryPhase;
        lockPhase?: (storyId: string) => Promise<PhaseLockResult>;
        startPhrase?: ApiClient['startPhrase'];
    } = {}
) {
    const opened: Array<[string, PhaseLockReceipt | undefined]> = [];
    const phase = options.phase ?? 'plotlines';
    let lockCalls = 0;

    // THE OVERRIDES, TYPED AS THE CLIENT THEY REPLACE. Built as one annotated object rather than spread inline: the
    // conditional spreads above (`{} | { lockPhase: … }`) widen the literal into a union that no longer checks
    // against `ApiClient`, so a stub whose return type slipped (an `undefined` leaking out of `options.lockPhase?.`)
    // would pass here and lie about the route it stands in for.
    const overrides: Partial<ApiClient> = {
        // The Story payload, in the phase the case says, and — for the regression — in the NEW phase from the lock
        // onwards. `storyView` reads the row, so the phase is written where the projection puts it.
        getStory: vi.fn(async (storyId: string) =>
            storyView(
                storyRow(storyId, {
                    phase: options.phaseAfterTheVerb !== undefined && lockCalls > 0 ? options.phaseAfterTheVerb : phase
                })
            )
        )
    };

    if (options.lockPhase !== undefined) {
        const verb = options.lockPhase;

        // The counter is the `phaseAfterTheVerb` regression's clock: the Story payload answers the NEW phase only
        // from the lock onwards, which is exactly what `mutate`'s refetch puts in the cache a moment later.
        overrides.lockPhase = vi.fn(async (storyId: string) => {
            lockCalls += 1;

            return verb(storyId);
        });
    }

    if (options.startPhrase !== undefined) {
        overrides.startPhrase = vi.fn(options.startPhrase);
    }

    const { client, store } = fakeHarness([storyRow('story_1', { phase })], [], overrides);

    await store.openStory('story_1');

    return {
        client,
        store,
        opened,
        actions: shellActions(store, 'story_1', {
            onPhraseOpened: (phrase, receipt) => opened.push([phrase, receipt])
        })
    };
}

/** The plotlines accept's receipt: the leg that opens Narrative, in both of the arms the route answers. */
function plotlinesReceipt(overrides: Partial<PhaseLockReceipt> = {}): PhaseLockReceipt {
    return {
        phase: 'plotlines',
        deleted_ideas: 2,
        next_phase: 'chapters',
        phrase_started: true,
        phrase_start_reason: '',
        ...overrides
    };
}

/** Phase ③'s own lock: completion, with no next phrase to name (L-25a). */
function chaptersReceipt(): PhaseLockReceipt {
    return { phase: 'chapters', deleted_ideas: 0, next_phase: null, phrase_started: false, phrase_start_reason: '' };
}

/** The Summary accept's receipt — the leg T4 pinned, kept here as the unchanged baseline. */
function summaryReceipt(): PhaseLockReceipt {
    return {
        phase: 'summary',
        deleted_ideas: 2,
        voided_findings: 3,
        wontfixed_tasks: 1,
        next_phase: 'plotlines',
        phrase_started: true,
        phrase_start_reason: ''
    };
}

/** A lock's wire answer: the refreshed stories row with the receipt the route recorded. */
function lockAnswer(storyId: string, receipt: PhaseLockReceipt | undefined): PhaseLockResult {
    return {
        ...storyRow(storyId, { status: 'ready', pending_kind: 'none' }),
        ...(receipt === undefined ? {} : { lock_receipt: receipt })
    };
}

describe('shell-binding — the accept names the phrase its receipt opened (T6)', () => {
    it('hands up `narrative` for a plotlines accept that started the phrase', async () => {
        const receipt = plotlinesReceipt();
        const { actions, opened } = await bound({
            phase: 'plotlines',
            lockPhase: async (storyId) => lockAnswer(storyId, receipt)
        });

        await actions.lockPhase();

        // The phrase the rail lands on is the receipt's OWN phase's next phrase, and the receipt rides along as the
        // proof. Before T6 this call handed up `plotlines`, which is the desk staying put after a press that moved
        // the pointer.
        expect(opened).toEqual([['narrative', receipt]]);
    });

    it('hands up the candidate even when the start leg refused, and lets the landing rule decide', async () => {
        // THE ARM THE ROUTE ANSWERS WHEN THE PHRASE ROW ALREADY EXISTS: the lock landed, the start did not. The
        // binding still names `narrative` — it reports WHICH accept was pressed, not whether the phrase opened — and
        // `phraseLandingSelection` is what refuses to move the desk without a Phrase-③ proof.
        const receipt = plotlinesReceipt({
            phrase_started: false,
            phrase_start_reason: 'the Narrative phrase row already exists'
        });
        const { actions, opened } = await bound({
            phase: 'plotlines',
            lockPhase: async (storyId) => lockAnswer(storyId, receipt)
        });

        await actions.lockPhase();

        expect(opened).toEqual([['narrative', receipt]]);
    });

    it('maps a chapters receipt to NO phrase: completion has no phrase after it (L-25a)', async () => {
        const { actions, opened } = await bound({
            phase: 'chapters',
            lockPhase: async (storyId) => lockAnswer(storyId, chaptersReceipt())
        });

        await actions.lockPhase();

        expect(opened).toEqual([]);
    });

    it('falls back to the phase read BEFORE the click when the body carries no receipt', async () => {
        // THE REFETCH REGRESSION, PINNED: the Story row answers `chapters` from the lock onwards — exactly what
        // `mutate`'s re-read puts in the cache a few microtasks later — and the candidate is still `narrative`,
        // because `lockPhase` read the row before dialing.
        const { actions, opened } = await bound({
            phase: 'plotlines',
            phaseAfterTheVerb: 'chapters',
            lockPhase: async (storyId) => lockAnswer(storyId, undefined)
        });

        await actions.lockPhase();

        expect(opened).toEqual([['narrative', undefined]]);
    });

    it('maps nothing for a phase-③ lock whose body carries no receipt, rather than inventing a destination', async () => {
        const { actions, opened } = await bound({
            phase: 'chapters',
            lockPhase: async (storyId) => lockAnswer(storyId, undefined)
        });

        await actions.lockPhase();

        expect(opened).toEqual([]);
    });

    it('keeps the Summary accept mapping byte-identical — phase ① still opens Phrase 2 (T4)', async () => {
        const receipt = summaryReceipt();
        const { actions, opened } = await bound({
            phase: 'summary',
            lockPhase: async (storyId) => lockAnswer(storyId, receipt)
        });

        await actions.lockPhase();

        expect(opened).toEqual([['plotlines', receipt]]);
    });

    it('fires no hook for a refused accept, whichever phrase would have opened', async () => {
        const { actions, opened } = await bound({
            phase: 'plotlines',
            lockPhase: async () => {
                // The refusal this route still answers (L-33's rank, `engine.ts:3877`); the tray refusal this
                // fixture threw is gone from the server (IDEAS, 2026-11-29).
                throw new ApiError(
                    409,
                    'cannot lock the plotlines while the Summary is unlocked (L-33: phase plotlines may not be entered)'
                );
            }
        });

        expect(await actions.lockPhase()).toBeNull();
        expect(opened).toEqual([]);
    });
});

describe('shell-binding — the Narrative start carries ITS key, in both call shapes (T6)', () => {
    /** The prose read the Start route answers with, on the shape `routes.ts` sends. */
    function startAnswer(storyId: string, key: string): PhraseStartResult {
        return {
            story_id: storyId,
            phrase_id: `phrase_${key}_1`,
            key,
            source: 'compiled',
            // T10 — the Start receipt's Seed is the COMPOSED text, so its head starts with the accepted Summary the
            // sign-off froze and its length counts that block as well (`narrativeSeedOf`); 377 is the fixture's truth.
            seed_chars: 377,
            seed_head: '## Premise\nA flooded city keeps its memory in a sealed cathedral of data',
            instance: 1,
            parent_phrase_id: null,
            seed_from_vector_hash: null,
            started: true,
            phase_opened: true,
            phase_open_reason: '',
            view: narrativeDetailView(storyId)
        };
    }

    it('sends the pinned (storyId, key, body) pair to the store, and hands up the phrase it opened', async () => {
        const { client, actions, opened } = await bound({
            startPhrase: async (storyId, key) => startAnswer(storyId, key)
        });

        await actions.startPhrase?.('story_1', 'narrative', { source: 'compiled' });

        // THE KEY SURVIVES THE BINDING: the route that ran is the one the pane named, and the desk is told to land on
        // the phrase that opened rather than on Phrase ②.
        expect(client.startPhrase).toHaveBeenCalledWith('story_1', 'narrative', { source: 'compiled' });
        expect(opened).toEqual([['narrative', undefined]]);
    });

    it('resolves the pane-local (key, body) shape to the same route call', async () => {
        const { client, actions, opened } = await bound({
            startPhrase: async (storyId, key) => startAnswer(storyId, key)
        });

        // The Open card's own shape: the shell's Story is the scope, and the phrase is the argument. A binding that
        // read a leading string as a Story id would send `'narrative'` as the Story and 404.
        await actions.startPhrase?.('narrative', { source: 'compiled' });

        expect(client.startPhrase).toHaveBeenCalledWith('story_1', 'narrative', { source: 'compiled' });
        expect(opened).toEqual([['narrative', undefined]]);
    });

    it('keeps Phrase ② the default for a call that names no phrase (T-W4)', async () => {
        const { client, actions, opened } = await bound({
            startPhrase: async (storyId, key) => startAnswer(storyId, key)
        });

        // THE BARE CALL: no Story, no phrase, no body. The key still resolves to Phrase ② — the pre-T6 handoff card
        // is that caller and it never names a phrase — and T6 did not change the default, only stop it swallowing a
        // key the caller DID name.
        await actions.startPhrase?.();

        expect(client.startPhrase).toHaveBeenCalledWith('story_1', 'plotlines', undefined);
        expect(opened).toEqual([['plotlines', undefined]]);
    });

    it('fires no hook, and no landing, for a start the route refused', async () => {
        const { actions, opened } = await bound({
            startPhrase: async () => {
                throw new ApiError(409, 'this phrase has already started: one Narrative phrase per Story (D-72)');
            }
        });

        expect(await actions.startPhrase?.('story_1', 'narrative', { source: 'compiled' })).toBeNull();
        expect(opened).toEqual([]);
    });
});
