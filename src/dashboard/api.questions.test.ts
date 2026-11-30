// T12 — the structured-question REST mirror.
//
// These pin the client END of the contract the server worker implements: the queue kind union now carries
// `question`, and the answer method is one POST to the question row's own path with the caller's answered halves
// (no `refs`, no `sendDirective` shape). The response is the `AnswerQuestionReceipt` verbatim.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_ROOT, ApiError, QUEUE_ITEM_KINDS, api, type AnswerQuestionReceipt } from './api';
import { answerQuestionReceipt } from './testing/shell-fakes';

/** The fetch call api.ts actually made: [url, init]. */
function lastFetch(): { url: string; method: string; body?: string } {
    const calls = (fetch as unknown as { mock: { calls: Array<[string, RequestInit]> } }).mock.calls;
    const [url, init] = calls[calls.length - 1] as [string, RequestInit];
    return { url, method: init.method ?? 'GET', body: typeof init.body === 'string' ? init.body : undefined };
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('api — the structured-question mirror (T12)', () => {
    it('keeps the three operational queue kinds and appends question', () => {
        // THE MIRROR IS WIDER BY ONE MEMBER, in the same order the server contract grows it. The three existing
        // kinds are unchanged; a consumer that branches on them cannot see a different list after this wave.
        expect([...QUEUE_ITEM_KINDS]).toEqual(['finding', 'escalation', 'tool_gap', 'question']);
    });

    it('answers one question at its row path with both answered halves and returns the receipt verbatim', async () => {
        const receipt: AnswerQuestionReceipt = answerQuestionReceipt('question_7', {
            answer: {
                option_id: 'option_name_salt',
                custom: 'and let the cartographer refuse to say it',
                answered_by: 'author'
            }
        });
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK', json: async () => receipt }))
        );

        const result = await api.answerQuestion('story_1', 'question_7', {
            option_id: 'option_name_salt',
            custom: 'and let the cartographer refuse to say it'
        });

        expect(result).toEqual(receipt);
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story_1/questions/question_7/answer`,
            method: 'POST',
            body: JSON.stringify({
                option_id: 'option_name_salt',
                custom: 'and let the cartographer refuse to say it'
            })
        });
    });

    it('sends option-only and custom-only bodies with the absent half omitted, not blank', async () => {
        const receipt = answerQuestionReceipt('question_7');
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK', json: async () => receipt }))
        );

        await api.answerQuestion('story_1', 'question_7', { option_id: 'option_keep_nameless' });
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story_1/questions/question_7/answer`,
            method: 'POST',
            body: JSON.stringify({ option_id: 'option_keep_nameless' })
        });

        await api.answerQuestion('story_1', 'question_7', { custom: 'the sea has no name' });
        expect(lastFetch()).toEqual({
            url: `${API_ROOT}/stories/story_1/questions/question_7/answer`,
            method: 'POST',
            body: JSON.stringify({ custom: 'the sea has no name' })
        });
    });

    it('throws the server’s own sentence on a refused answer (L-13)', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => ({
                ok: false,
                status: 409,
                statusText: 'Conflict',
                json: async () => ({ error: 'the question is already answered' })
            }))
        );

        const failure = await api
            .answerQuestion('story_1', 'question_7', { option_id: 'option_name_salt' })
            .catch((error: unknown) => error);

        expect(failure).toBeInstanceOf(ApiError);
        expect((failure as ApiError).message).toBe('the question is already answered');
        expect((failure as ApiError).status).toBe(409);
    });
});
