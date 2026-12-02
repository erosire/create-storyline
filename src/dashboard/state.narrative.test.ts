// T6 (2026-01-... — 2026-11-28) — PHRASE ③ in the STORE: WHEN the desk asks for the chapter-prose read, and WHICH
// cache slot every verb's answer lands in.
//
// A component test cannot answer either question, and both are where the failure modes live:
//
//   1. a Narrative read for every book on the desk would pay for a surface nobody is looking at, and a book nobody
//      has opened Narrative on has no rows to fetch at all — so the store asks only when the phrase ROW exists
//      (`story.phrase_started.narrative`) or the read is already cached. This phrase has NO Story dial, so a
//      `narrative_mode` leg in the gate would be a Setting the server never ships;
//   2. the prose read must never share a slot with the Summary's or Phrase ②'s. The revise/lock/unlock routes answer
//      with the read of the phrase the ROW lives on (`routes.ts:phraseVerbView`), so a prose revise that committed
//      its `view` into `phrases` would paint three chapters over the Summary's five sections — R5's mis-slot
//      arriving again the moment the desk grew a third phrase. The store therefore files by the ANSWER'S OWN `key`,
//      whose absence is the Summary's signature.
//
// THE FAKE TRACKS THE SERVER STATE, the way `state.group-surface.test.ts`'s does: `lockPhraseGroup` adds the row to
// the book's lock set and every later read reports it, and the prose revise writes the chapter's text into the rows
// the next read carries. Without that, `mutate`'s re-read would blank what the store just committed and the test
// would be asserting a fake's amnesia rather than the store's slot decision. Every assertion reads the client mock's
// calls and the exact snapshot slot, never a component's ink.
import { describe, expect, it, vi } from 'vitest';

import {
    ApiError,
    type ApiClient,
    type PhraseGroupLockResult,
    type PhraseGroupReviseInput,
    type PhraseGroupReviseResult,
    type PhraseStartResult,
    type StreamKind
} from './api';
import {
    fakeHarness,
    groupedPhraseView,
    narrativeDetailView,
    phraseDetailView,
    storyRow,
    storyView
} from './testing/shell-fakes';
import type { PhraseDetailView, PhraseView } from './api';

/**
 * Two books on the CHAPTER-ENTRY lane, with the projection's `phrase_started` row set per case — the gate this
 * phrase fetches behind — and fakes that answer BY KEY and BY ROW the way the routes do.
 *
 * `started` is the ONLY Narrative witness the desk has before the read lands, so it is the flag the harness owns;
 * `plotlines_mode:'groups'` is set so a case about the prose gate is not also fighting a classic flag (and so the
 * Phrase ② cache is warm, which is what makes "the other slot is untouched" a real assertion).
 */
function harness(
    options: {
        started?: boolean;
        getPhraseDetail?: (storyId: string, key: string) => Promise<PhraseDetailView>;
        startPhrase?: ApiClient['startPhrase'];
    } = {}
) {
    const rows = [storyRow('s1'), storyRow('s2')];
    // THE BOOK'S SERVER STATE: which rows the lock routes hold, and the prose the revise routes installed. Both are
    // read back by every later `getPhraseDetail`, so a re-read agrees with the frame the store committed.
    const lockIds = new Set<string>();
    const prose = new Map<string, string>();

    const lockOf = (id: string) =>
        lockIds.has(id)
            ? { locked: true, locked_revision: 2, locked_by: 'author' as const, locked_at: '2026-11-09T10:00:00.000Z' }
            : {};

    /** The prose rows as the server now holds them — the fixture's chapter set with the writes this session made. */
    const narrativeRows = (storyId: string) =>
        narrativeDetailView(storyId).groups.map((row) => {
            const text = prose.get(row.id);

            return {
                ...row,
                ...lockOf(row.id),
                ...(text === undefined
                    ? {}
                    : {
                          content: text,
                          previous_content: row.content,
                          revision: row.revision + 1,
                          updated_by: 'author' as const
                      })
            };
        });

    const getStory = vi.fn(async (storyId: string) => ({
        ...storyView(rows.find((row) => row.id === storyId) ?? storyRow(storyId)),
        phrase_started: {
            summary: true,
            plotlines: true,
            ...(options.started === undefined ? {} : { narrative: options.started })
        },
        plotlines_mode: 'groups' as const,
        summary_compiled: true
    }));

    // THE READ, BY KEY: `narrative` answers the chapter prose, every other key keeps Phrase ②'s chapter contracts.
    // A fake that ignored the key would put the desk's third cache out of reach and let a slotting test read
    // `narrativeDetails` as if it were `phraseDetails`.
    const getPhraseDetail = vi.fn(
        options.getPhraseDetail ??
            (async (storyId: string, key: string): Promise<PhraseDetailView> =>
                key === 'narrative'
                    ? narrativeDetailView(storyId, { groups: narrativeRows(storyId) })
                    : phraseDetailView(storyId))
    );

    // THE GROUP REVISE, BY ROW: a prose row answers with the Narrative read and a Summary section with the keyless
    // `PhraseView` (`routes.ts:phraseVerbView`), and the prose write is recorded so the re-read carries it.
    const revisePhraseGroup = vi.fn(
        async (storyId: string, groupId: string, input: PhraseGroupReviseInput): Promise<PhraseGroupReviseResult> => {
            const isProse = groupId.startsWith('entry-narrative_');

            if (isProse && input.content !== undefined) prose.set(groupId, input.content);

            return {
                story_id: storyId,
                phrase_id: isProse ? 'phrase_narrative_1' : 'phrase_summary_1',
                revision: 3,
                installed: [{ group_id: groupId, group_key: 'premise', revision_id: `rev-${groupId}-3`, number: 3 }],
                archived: [{ group_id: groupId, group_key: 'premise', revision_id: `rev-${groupId}-2`, number: 2 }],
                mirror: { summary_id: 'sum_1', fields: ['premise'], written: true },
                view: (isProse
                    ? narrativeDetailView(storyId, { groups: narrativeRows(storyId) })
                    : groupedPhraseView(storyId)) as unknown as PhraseView
            };
        }
    );

    // THE LOCK VERBS, TRACKING: the route answers with the row's phrase's read, lock fields moved for a lock and
    // absent again for an unlock, and every later read agrees.
    const lockPhraseGroup = vi.fn(async (storyId: string, groupId: string): Promise<PhraseGroupLockResult> => {
        lockIds.add(groupId);

        return {
            story_id: storyId,
            phrase_id: 'phrase_narrative_1',
            group_id: groupId,
            locked: true,
            locked_revision: 2,
            locked_by: 'author',
            locked_at: '2026-11-09T10:00:00.000Z',
            view: narrativeDetailView(storyId, { groups: narrativeRows(storyId) }) as unknown as PhraseView
        };
    });
    const unlockPhraseGroup = vi.fn(async (storyId: string, groupId: string): Promise<PhraseGroupLockResult> => {
        lockIds.delete(groupId);

        return {
            story_id: storyId,
            phrase_id: 'phrase_narrative_1',
            group_id: groupId,
            locked: false,
            locked_revision: null,
            locked_by: null,
            locked_at: null,
            view: narrativeDetailView(storyId, { groups: narrativeRows(storyId) }) as unknown as PhraseView
        };
    });

    // THE START, answering the phrase it started: the route's receipt carries THAT phrase's read, and the fake says
    // so rather than handing back Phrase ②'s contracts for every kind.
    const startPhrase =
        options.startPhrase ??
        vi.fn(
            async (storyId: string, key: string): Promise<PhraseStartResult> => ({
                story_id: storyId,
                phrase_id: `phrase_${key}_1`,
                key,
                source: 'compiled',
                seed_chars: 138,
                seed_head: 'Heading: The Salt Road\nBeats:\n- The crossing is attempted.',
                instance: 1,
                parent_phrase_id: null,
                seed_from_vector_hash: null,
                started: true,
                phase_opened: true,
                phase_open_reason: '',
                view: narrativeDetailView(storyId)
            })
        );

    const stream = { handler: undefined as ((kind: StreamKind, storyId?: string) => void) | undefined };

    const { client, store } = fakeHarness(rows, [], {
        getStory,
        getPhraseDetail,
        revisePhraseGroup,
        lockPhraseGroup,
        unlockPhraseGroup,
        startPhrase,
        // The Summary read keeps its own slot here too, so the three caches are tellable apart below: `phrases.s1`
        // has five sections, `phraseDetails.s1` three chapter contracts, `narrativeDetails.s1` three chapters of prose.
        getPhrase: vi.fn(async (storyId: string) => groupedPhraseView(storyId)),
        subscribeEvents: vi.fn((handler: (kind: StreamKind, storyId?: string) => void) => {
            stream.handler = handler;

            return () => {
                stream.handler = undefined;
            };
        })
    });

    return { client, store, stream };
}

/** The PROSE read's calls, as story ids — the count is the argument about wasted and needed flights. */
function proseCalls(client: ApiClient): string[] {
    return (client.getPhraseDetail as unknown as { mock: { calls: Array<[string, string]> } }).mock.calls
        .filter(([, key]) => key === 'narrative')
        .map(([storyId]) => storyId);
}

/**
 * A stream handler is synchronous and the refresh it starts is not, so a test that fires an event has to let the
 * store's chain settle before reading the snapshot (the same `flush` `state.plotlines.test.ts` uses).
 */
async function flush(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('state — the chapter-prose read is fetched on the phrase row, and never on a guess (T6)', () => {
    it('pays for nothing on a book nobody has opened Narrative on, and reads the prose the moment the row exists', async () => {
        const unstarted = harness({ started: false });

        await unstarted.store.openStory('s1');

        // The rail's ③ row still exists on this book — its pane is the Open card — so the absence of a read is a
        // decision about a surface the Story does not have, not an oversight.
        expect(proseCalls(unstarted.client)).toEqual([]);
        expect(unstarted.store.getSnapshot().narrativeDetails).toEqual({});
        expect(unstarted.store.getSnapshot().narrativeErrors).toEqual({});

        const started = harness({ started: true });

        await started.store.openStory('s1');

        expect(proseCalls(started.client)).toEqual(['s1']);

        const snapshot = started.store.getSnapshot();

        // THREE SLOTS, THREE SURFACES, one read each. The prose rows land in `narrativeDetails` and neither of the
        // other caches moves: the Summary keeps its five sections and Phrase ② keeps its three contracts.
        expect(snapshot.narrativeDetails.s1?.key).toBe('narrative');
        expect(snapshot.narrativeDetails.s1?.groups.map((row) => [row.id, row.key])).toEqual([
            ['entry-narrative_chapter_1', 'chapter_1'],
            ['entry-narrative_chapter_2', 'chapter_2'],
            ['entry-narrative_chapter_3', 'chapter_3']
        ]);
        expect(snapshot.phrases.s1?.groups.map((row) => row.key)).toEqual([
            'premise',
            'promise',
            'theme',
            'tone',
            'ending'
        ]);
        expect(snapshot.phraseDetails.s1?.groups.map((row) => row.id)).toEqual([
            'entry-chapter_1',
            'entry-chapter_2',
            'entry-chapter_3'
        ]);
    });

    it('caches the server’s own sentence in the Narrative slot only, and leaves the Story and the other reads standing', async () => {
        const { store } = harness({
            started: true,
            getPhraseDetail: async (storyId, key) => {
                if (key === 'narrative') throw new ApiError(503, 'the phrase read timed out');

                return phraseDetailView(storyId);
            }
        });

        await store.openStory('s1');

        const snapshot = store.getSnapshot();

        // L-13: the server's sentence, verbatim, in the slot that owns it.
        expect(snapshot.narrativeErrors.s1).toBe('the phrase read timed out');
        expect(snapshot.narrativeDetails.s1).toBeUndefined();
        // THE FAILURE BELONGS TO ONE ROUTE: the Story payload, the Summary read, Phrase ②'s read and the other two
        // error slots are all untouched — a prose failure must not render as a failed Summary or a failed contract.
        expect(snapshot.storyViews.s1?.story.id).toBe('s1');
        expect(snapshot.phrases.s1?.groups).toHaveLength(5);
        expect(snapshot.phraseDetails.s1?.groups).toHaveLength(3);
        expect(snapshot.phraseErrors).toEqual({});
        expect(snapshot.phraseDetailErrors).toEqual({});
    });

    it('re-reads the prose with a mutation and with the stream, only while the row exists and only for the Story it touched', async () => {
        const { client, store, stream } = harness({ started: true });

        await store.openStory('s1');

        expect(proseCalls(client)).toEqual(['s1']);

        // The prose rows move under the same writes the Summary's groups and the chapter contracts do (a Writer
        // install, a finding's scope, a lock), and an Author standing on a chapter's prose has to see it move in the
        // frame they clicked in.
        await store.selectIdea('s1', 'idea_1', 'the crossing is attempted, and the toll is refused');
        await flush();

        expect(proseCalls(client)).toEqual(['s1', 's1']);

        // A write against a Story whose prose surface was never opened pays for no read of its own.
        await store.selectIdea('s2', 'idea_1', 'the road collects');
        await flush();

        expect(proseCalls(client)).toEqual(['s1', 's1']);

        // THE STREAM, same gate: the desk re-reads the prose it is showing, and nothing else.
        store.start();
        stream.handler?.('story', 's1');
        await flush();

        expect(proseCalls(client)).toEqual(['s1', 's1', 's1']);
    });

    it('answers the same stream event with no flight at all when the phrase row does not exist', async () => {
        const { client, store, stream } = harness({ started: false });

        await store.openStory('s1');
        store.start();
        stream.handler?.('story', 's1');
        await flush();

        // The event is the same one the started book above answered; the phrase row is the only thing that differs.
        expect(proseCalls(client)).toEqual([]);
        expect(store.getSnapshot().narrativeErrors).toEqual({});
    });
});

describe('state — every group verb files its answer under the phrase the ROW belongs to (T6)', () => {
    it('files a prose revise under `narrative`, with the text the route installed, and leaves the other two slots alone', async () => {
        const { client, store } = harness({ started: true });

        await store.openStory('s1');

        const summaryBefore = store.getSnapshot().phrases.s1;
        const contractsBefore = store.getSnapshot().phraseDetails.s1;

        await store.revisePhraseGroup('s1', 'entry-narrative_chapter_2', { content: 'the ledger opened' });
        await flush();

        const snapshot = store.getSnapshot();

        // THE POINT OF THE SLOTTING: the prose read the route answered with is filed as Phrase ③'s, and the row
        // carries the text the Author sent. A store that committed by VERB would have painted three chapters over
        // the Summary's five sections here.
        expect(
            snapshot.narrativeDetails.s1?.groups.find((row) => row.id === 'entry-narrative_chapter_2')?.content
        ).toBe('the ledger opened');
        expect(snapshot.phrases.s1).toEqual(summaryBefore);
        expect(snapshot.phraseDetails.s1).toEqual(contractsBefore);
        // THE ADDRESS, not a boolean: the UUID the rail carries, and the body the pane built.
        expect(client.revisePhraseGroup).toHaveBeenCalledWith('s1', 'entry-narrative_chapter_2', {
            content: 'the ledger opened'
        });
        // A read that has just answered is not a read that failed.
        expect(snapshot.narrativeErrors).toEqual({});
    });
    it('files a Summary section’s revise in the Summary cache — the pre-T6 route, byte-identical', async () => {
        const { store } = harness({ started: true });

        await store.openStory('s1');

        const proseBefore = store.getSnapshot().narrativeDetails.s1;
        const contractsBefore = store.getSnapshot().phraseDetails.s1;

        await store.revisePhraseGroup('s1', 'grp-premise', { content: 'a premise the Author rewrote' });
        await flush();

        const snapshot = store.getSnapshot();

        // The keyless `PhraseView` is the Summary's signature, and it still lands in `phrases` — the five sections
        // and nothing else. The prose slot keeps the three chapters it had, byte-identical.
        expect(snapshot.phrases.s1?.groups.map((row) => row.id)).toEqual([
            'grp-premise',
            'grp-promise',
            'grp-theme',
            'grp-tone',
            'grp-ending'
        ]);
        expect(snapshot.narrativeDetails.s1).toEqual(proseBefore);
        expect(snapshot.phraseDetails.s1).toEqual(contractsBefore);
    });

    it('files a chapter lock, and its unlock, on the prose surface alone', async () => {
        const { client, store } = harness({ started: true });

        await store.openStory('s1');

        await store.lockPhraseGroup('s1', 'entry-narrative_chapter_1');
        await flush();

        const snapshot = store.getSnapshot();

        // THE LOCK MARKS THE PROSE ROW, and only that row: the Summary's sections and Phrase ②'s contracts are
        // separate caches with separate rows, and a chapter's lock signs none of them.
        expect(snapshot.narrativeDetails.s1?.groups.map((row) => row.locked === true)).toEqual([true, false, false]);
        expect(snapshot.narrativeDetails.s1?.groups[0].locked_by).toBe('author');
        expect(snapshot.narrativeDetails.s1?.groups[0].locked_revision).toBe(2);
        expect(snapshot.phrases.s1?.groups.some((row) => row.locked === true)).toBe(false);
        expect(snapshot.phraseDetails.s1?.groups.some((row) => row.locked === true)).toBe(false);

        await store.unlockPhraseGroup('s1', 'entry-narrative_chapter_1');
        await flush();

        // An unlock installs no `locked: false` key: the row goes back to the state it had before the lock, which is
        // what keeps every pre-lock frame a pane compares byte-for-byte.
        expect(store.getSnapshot().narrativeDetails.s1?.groups[0].locked).toBeUndefined();
        expect(client.lockPhraseGroup).toHaveBeenCalledWith('s1', 'entry-narrative_chapter_1');
        expect(client.unlockPhraseGroup).toHaveBeenCalledWith('s1', 'entry-narrative_chapter_1');
    });

    it('keeps a lock refusal in the row’s slot and the read standing, when the route answers 409', async () => {
        const rows = [storyRow('s1')];
        const { client, store } = fakeHarness(rows, [], {
            getStory: vi.fn(async (storyId: string) => ({
                ...storyView(storyRow(storyId)),
                phrase_started: { summary: true, plotlines: true, narrative: true },
                plotlines_mode: 'groups' as const
            })),
            getPhrase: vi.fn(async (storyId: string) => groupedPhraseView(storyId)),
            lockPhraseGroup: vi.fn(async () => {
                throw new ApiError(409, 'the Writer is replacing this text right now');
            })
        });

        await store.openStory('s1');

        const before = store.getSnapshot().narrativeDetails.s1;

        expect(before?.groups.map((row) => row.id)).toEqual([
            'entry-narrative_chapter_1',
            'entry-narrative_chapter_2',
            'entry-narrative_chapter_3'
        ]);

        // THE VERB ANSWERS `null`, so a pane never renders a refused lock as a success (R1).
        expect(await store.lockPhraseGroup('s1', 'entry-narrative_chapter_2')).toBeNull();
        await flush();

        const snapshot = store.getSnapshot();

        // R1: the refusal is cached PER ROW, with the verb named, so it prints beside the button that raised it —
        // and the read keeps the rows the server still reports (unlocked).
        expect(snapshot.groupLockErrors).toEqual({
            's1:entry-narrative_chapter_2':
                'Locking this group was refused: the Writer is replacing this text right now'
        });
        expect(snapshot.narrativeDetails.s1?.groups.map((row) => row.locked === true)).toEqual([false, false, false]);
        expect(snapshot.phrases.s1?.groups.map((row) => row.key)).toEqual([
            'premise',
            'promise',
            'theme',
            'tone',
            'ending'
        ]);
        expect(client.lockPhraseGroup).toHaveBeenCalledWith('s1', 'entry-narrative_chapter_2');
    });

    it('commits a Narrative start’s own read under `narrative`, and keeps a start refusal out of the read’s slot', async () => {
        const { client, store } = harness({ started: false });

        await store.openStory('s1');

        const result = await store.startPhrase('s1', 'narrative', { source: 'compiled' });

        // THE ROUTE CALL: the phrase key and the compiled arm only — the desk never invents a `text` body here.
        expect(client.startPhrase).toHaveBeenCalledWith('s1', 'narrative', { source: 'compiled' });
        expect((result as { key: string }).key).toBe('narrative');

        const snapshot = store.getSnapshot();

        // THE START'S RECEIPT FILLS THE THIRD CACHE, even though the gate was shut a frame earlier: the cache is the
        // only way the pane has rows on the first frame the surface exists on. `mutate`'s re-read then lands the same
        // read again (P1 — the durable store is the only memory), so what the frame holds is the route's read.
        expect(snapshot.narrativeDetails.s1?.key).toBe('narrative');
        expect(snapshot.narrativeDetails.s1?.phrase_id).toBe('phrase_narrative_1');
        // THE SEED IS THE SIGN-OFF'S WHOLE PACKAGE (T10), not the compiled Overview on its own and not the contracts
        // on their own: `server/phrase/narrative.ts:narrativeSeedOf` puts the accepted Summary the lock froze FIRST,
        // then every chapter's contract in chapter order, and the Start route copies that text whole (`routes.ts:568`
        // / `routes.ts:2295` feed it `acceptSeedOf(...).seed`). The compiled arm is still the only one.
        expect(snapshot.narrativeDetails.s1?.seed).toBe(
            '## Premise\nA flooded city keeps its memory in a sealed cathedral of data, and the archivist must choose between the record and the person she was.\n\n' +
                '## Ending\nShe seals the index with her own voice in it.\n\n' +
                'Heading: The Salt Road\nBeats:\n- The crossing is attempted.\n- The mentor’s price is paid.\n\n' +
                'Heading: The Tide Ledger\nBeats:\n- The ledger is opened.\n- The debt is named aloud.'
        );
        expect(snapshot.narrativeDetails.s1?.seed_source).toBe('compiled');
        expect(snapshot.narrativeDetails.s1?.brief).toBeNull();
        // Phrase ②'s chapter contracts are a DIFFERENT artifact and keep their own slot, keyed `plotlines`.
        expect(snapshot.phraseDetails.s1?.key).toBe('plotlines');
        expect(snapshot.phraseDetailErrors).toEqual({});
    });

    it('keeps a start refusal as the shell’s line, never a failed-read slot, on the new kind too', async () => {
        const { store } = harness({
            started: true,
            startPhrase: async () => {
                throw new ApiError(
                    409,
                    'this phrase has already started: its Seed is the text every entry was written against (D-72)'
                );
            }
        });

        await store.openStory('s1');

        const before = store.getSnapshot().narrativeDetails.s1;

        expect(await store.startPhrase('s1', 'narrative', { source: 'compiled' })).toBeNull();
        expect(store.getSnapshot().error).toBe(
            'this phrase has already started: its Seed is the text every entry was written against (D-72)'
        );
        // THE SLOT MEANS "THE READ FAILED". A 409 about the handoff would print a failed-read line over prose that
        // arrived fine, so the cache keeps the rows the desk already had.
        expect(store.getSnapshot().narrativeErrors).toEqual({});
        expect(store.getSnapshot().narrativeDetails.s1).toEqual(before);
    });

    it('keeps a stale prose refusal from greeting the next book that takes the Story id', async () => {
        const { store } = harness({
            started: true,
            getPhraseDetail: async (storyId, key) => {
                if (key === 'narrative') throw new ApiError(503, 'the phrase read timed out');

                return phraseDetailView(storyId);
            }
        });

        await store.openStory('s1');

        expect(store.getSnapshot().narrativeErrors.s1).toBe('the phrase read timed out');

        await store.deleteStory('s1');

        // T6: the prose read and its failure leave with the Story, on the same rule as every other per-Story cache —
        // a cached refusal must not outlive the thing it refused.
        const snapshot = store.getSnapshot();

        expect(snapshot.narrativeDetails.s1).toBeUndefined();
        expect(snapshot.narrativeErrors.s1).toBeUndefined();
        expect(snapshot.phraseDetails.s1).toBeUndefined();
        expect(snapshot.phraseDetailErrors.s1).toBeUndefined();
        expect(snapshot.phrases.s1).toBeUndefined();
    });
});
