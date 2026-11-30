// T12 — the store's structured-question answer, where the desk's refresh memory is pinned.
//
// The form calls `store.answerQuestion`; this suite proves the store's half of the contract:
//   - the exact `(storyId, questionId, AnswerQuestionInput)` reaches the client;
//   - `mutate`'s fan-out re-reads the queue, the Story view and the runs, so the settled question leaves the desk
//     and the loop's next state lands in the same frame the Author answered in;
//   - a refusal returns `null`, keeps the server's sentence in the existing `error` slot, and performs NO success
//     fan-out (so a refused answer cannot look as if the queue moved).
import { describe, expect, it, vi } from 'vitest';

import { ApiError, type ApiClient, type AnswerQuestionReceipt } from './api';
import { answerQuestionReceipt, fakeHarness, questionItem, storyRow } from './testing/shell-fakes';

/** The recorded calls of one fake client method, as plain argument lists. */
function callsOf(client: ApiClient, method: keyof ApiClient): unknown[][] {
    return (client[method] as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

describe('the store — answerQuestion (T12)', () => {
    it('POSTs the answer through the client, then re-reads the queue, Story and runs', async () => {
        const receipt: AnswerQuestionReceipt = answerQuestionReceipt('question_1', {
            answer: {
                option_id: null,
                custom: 'the sea has no name',
                answered_by: 'author',
                answered_at: '2026-11-09T10:05:00.000Z'
            }
        });
        const answerQuestion = vi.fn(async () => receipt);
        const { client, store } = fakeHarness([storyRow('story_1')], [questionItem('question_1')], {
            answerQuestion
        });

        await store.reload();
        // The initial read is one queue call; the answer's `mutate` must add exactly one more.
        expect(callsOf(client, 'getQueue')).toEqual([[{ limit: 50, offset: 0 }]]);

        const result = await store.answerQuestion('story_1', 'question_1', { custom: 'the sea has no name' });

        expect(result).toEqual(receipt);
        expect(answerQuestion).toHaveBeenCalledTimes(1);
        expect(answerQuestion).toHaveBeenCalledWith('story_1', 'question_1', { custom: 'the sea has no name' });
        // `mutate`'s choreography: the queue settles, the Story frame and the runs land too.
        expect(callsOf(client, 'getQueue')).toEqual([
            [{ limit: 50, offset: 0 }],
            [{ limit: 50, offset: 0 }]
        ]);
        expect(callsOf(client, 'getStory')).toEqual([['story_1']]);
        expect(callsOf(client, 'listRuns')).toHaveLength(2);
        // The form's write never borrows the operational escalation's directive route.
        expect(callsOf(client, 'sendDirective')).toEqual([]);
        expect(store.getSnapshot().error).toBeNull();
    });

    it('returns null on a refusal and keeps the server sentence without a success fan-out', async () => {
        const sentence = 'option option_name_salt is stale for this question';
        const answerQuestion = vi.fn(async () => {
            throw new ApiError(409, sentence);
        });
        const { client, store } = fakeHarness([storyRow('story_1')], [questionItem('question_1')], {
            answerQuestion
        });

        await store.reload();

        expect(await store.answerQuestion('story_1', 'question_1', { option_id: 'option_name_salt' })).toBeNull();
        expect(answerQuestion).toHaveBeenCalledWith('story_1', 'question_1', { option_id: 'option_name_salt' });
        expect(store.getSnapshot().error).toBe(sentence);
        // `mutate` catches before its refetch, so a refused answer does not report the queue as moved.
        expect(callsOf(client, 'getQueue')).toHaveLength(1);
        expect(callsOf(client, 'getStory')).toEqual([]);
    });

    it('treats a thrown non-ApiError through the same error sentence path', async () => {
        const answerQuestion = vi.fn(async () => {
            throw new Error('the connection dropped');
        });
        const { store } = fakeHarness([storyRow('story_1')], [questionItem('question_1')], { answerQuestion });

        await store.reload();
        expect(await store.answerQuestion('story_1', 'question_1', { custom: 'still here' })).toBeNull();
        expect(store.getSnapshot().error).toBe('the connection dropped');
    });
});
