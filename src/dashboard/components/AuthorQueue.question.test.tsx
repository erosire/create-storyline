// T12 — the Author's structured question row.
//
// WHAT THIS SUITE PINS, and why it does not lean on the escalation suite's free-text path:
//   - the option list comes from `QueueQuestion.options` in wire order, and each radio VALUE is the literal
//     `QuestionOption.id` (never an array index and never the visible label);
//   - selecting a radio is not a submit; only Answer sends, and the body omits whichever half the Author did not
//     supply (option-only, custom-only, option+custom are three distinct bodies);
//   - an open question (`options: []`) can only be answered in prose, whitespace never travels, and `busy` locks
//     every control against a double submit;
//   - the choice and prose clear ONLY on a receipt, a refusal keeps both and surfaces the store's server sentence;
//   - an agent-target row says who it waits on and offers no Author form;
//   - the finding/escalation/tool-gap rows beside a question keep their own verbs, including `sendDirective`.
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { AuthorQueue } from './AuthorQueue';
import { ApiError, type ApiClient, type QueueItem, type QueueQuestion } from '../api';
import {
    answerQuestionReceipt,
    click,
    questionItem,
    queueItem,
    queueQuestion,
    renderShell,
    type
} from '../testing/shell-fakes';

/** The exact argument tuples every `answerQuestion` call produced. */
function answerCalls(client: ApiClient): unknown[][] {
    return (client.answerQuestion as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

/** The rendered question row (the only `.queue-item` in these single-question cases). */
function questionRow(): HTMLElement {
    return document.querySelector('li.queue-item') as HTMLElement;
}

/** The form's custom-response input, found by its real accessible name rather than by DOM position. */
function customInput(row: HTMLElement): HTMLInputElement {
    return within(row).getByLabelText('your own answer') as HTMLInputElement;
}

/** The row's submit control. */
function answerButton(row: HTMLElement): HTMLButtonElement {
    return within(row).getByRole('button', { name: 'Answer' }) as HTMLButtonElement;
}

/** A promise whose settlement the test owns — used to hold one answer request in flight. */
function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<T>((settle, fail) => {
        resolve = settle;
        reject = fail;
    });

    return { promise, resolve, reject };
}

describe('AuthorQueue — a structured question row (T12)', () => {
    it('renders prompt, context and the option list in wire order with literal ids and labels', async () => {
        await renderShell(<AuthorQueue />, [], [questionItem('question_1')]);

        const row = questionRow();

        expect(row.dataset.kind).toBe('question');
        expect(within(row).getByRole('heading', { level: 4 }).textContent).toBe('which name should the sea keep?');
        expect(within(row).getByText('two crews named it differently in the same chapter')).toBeTruthy();

        // T15 — the group is named by the ACTUAL PROMPT, with the context as its description, rather than only
        // by the generic legend furniture.
        const heading = within(row).getByRole('heading', { level: 4 });
        const context = within(row).getByText('two crews named it differently in the same chapter');
        const group = within(row).getByRole('group', { name: 'which name should the sea keep?' });
        const radios = within(group).getAllByRole('radio') as HTMLInputElement[];

        expect(group.getAttribute('aria-labelledby')).toBe(heading.id);
        expect(group.getAttribute('aria-describedby')).toBe(context.id);
        expect(heading.id).not.toBe('');
        expect(context.id).not.toBe('');

        // ORDER is the wire's order and VALUE is the option id — the literal the answer route validates.
        expect(radios.map((radio) => radio.value)).toEqual(['option_keep_nameless', 'option_name_salt']);
        expect(within(row).getByLabelText('keep it nameless')).toBe(radios[0]);
        expect(within(row).getByLabelText('name it the Salt Cartography')).toBe(radios[1]);
        // No option is preselected: selecting is the Author's act, and no default answer is invented.
        expect(radios.map((radio) => radio.checked)).toEqual([false, false]);

        // The custom box always exists and has a real accessible name, even while no option is chosen.
        expect(customInput(row).value).toBe('');
        expect(customInput(row).type).toBe('text');
        // The prose `Options:` echo is absent by construction: the structured list above is the only rendering.
        expect(within(row).queryByText(/options:/i)).toBeNull();
    });

    it('selecting a radio sends nothing; Answer commits exactly the option literal', async () => {
        const { client } = await renderShell(<AuthorQueue />, [], [questionItem('question_1')]);
        const row = questionRow();

        await click(within(row).getByLabelText('keep it nameless'));

        // A radio press is a choice, not a decision: the route has not been called and the Answer press is still
        // the only submit path.
        expect(answerCalls(client)).toEqual([]);
        expect((within(row).getByLabelText('keep it nameless') as HTMLInputElement).checked).toBe(true);
        expect(answerButton(row).disabled).toBe(false);

        await click(answerButton(row));

        expect(answerCalls(client)).toEqual([
            ['story_1', 'question_1', { option_id: 'option_keep_nameless' }]
        ]);
        // The question form never borrows the escalation's directive channel.
        expect(client.sendDirective).not.toHaveBeenCalled();
    });

    it('submits custom-only with the trimmed prose and no option_id key', async () => {
        const { client } = await renderShell(<AuthorQueue />, [], [questionItem('question_1')]);
        const row = questionRow();

        await type(customInput(row), '  name it after the fleet it swallowed  ');
        await click(answerButton(row));

        expect(answerCalls(client)).toEqual([
            ['story_1', 'question_1', { custom: 'name it after the fleet it swallowed' }]
        ]);
        expect(client.sendDirective).not.toHaveBeenCalled();
    });

    it('submits option+custom together, and an option with whitespace prose sends the option alone', async () => {
        const { client } = await renderShell(<AuthorQueue />, [], [questionItem('question_1')]);
        const row = questionRow();

        await click(within(row).getByLabelText('name it the Salt Cartography'));
        await type(customInput(row), 'the cartographer refuses to say it aloud');
        await click(answerButton(row));

        expect(answerCalls(client)).toEqual([
            [
                'story_1',
                'question_1',
                { option_id: 'option_name_salt', custom: 'the cartographer refuses to say it aloud' }
            ]
        ]);
        expect(client.sendDirective).not.toHaveBeenCalled();

        // A second round with a selected option and whitespace-only prose: the custom half is OMITTED, not sent blank.
        await click(within(row).getByLabelText('keep it nameless'));
        await type(customInput(row), '   ');
        await click(answerButton(row));

        expect(answerCalls(client)).toEqual([
            [
                'story_1',
                'question_1',
                { option_id: 'option_name_salt', custom: 'the cartographer refuses to say it aloud' }
            ],
            ['story_1', 'question_1', { option_id: 'option_keep_nameless' }]
        ]);
    });

    it('an open question has no radio group, requires custom prose, and never sends whitespace', async () => {
        const { client } = await renderShell(<AuthorQueue />, [], [
            questionItem('question_open', { question: queueQuestion({ options: [] }) })
        ]);
        const row = questionRow();

        expect(within(row).queryByRole('group')).toBeNull();
        expect(within(row).queryByRole('radio')).toBeNull();
        expect(answerButton(row).disabled).toBe(true);

        await type(customInput(row), '   ');
        expect(answerButton(row).disabled).toBe(true);
        await click(answerButton(row));
        expect(answerCalls(client)).toEqual([]);

        await type(customInput(row), 'the sea has no name');
        await click(answerButton(row));
        expect(answerCalls(client)).toEqual([['story_1', 'question_open', { custom: 'the sea has no name' }]]);
    });

    it('filters null, malformed and option-less question payloads instead of drawing a blank card or throwing', async () => {
        // T15 — the typed contract always has a prompt/target/options, but the queue is a runtime boundary. Each
        // of these used to pass the old `!== undefined` guard: null/{} drew an empty card, and the option-less
        // shapes either threw in `options.length` or rendered nothing honest.
        const broken: QueueItem[] = [
            { ...questionItem('question_null'), question: null as unknown as QueueQuestion },
            { ...questionItem('question_object'), question: {} as QueueQuestion },
            {
                ...questionItem('question_no_options'),
                question: { prompt: 'which one?', target: 'author' } as unknown as QueueQuestion
            },
            {
                ...questionItem('question_bad_options'),
                question: { prompt: 'which one?', target: 'author', options: {} } as unknown as QueueQuestion
            }
        ];

        await renderShell(<AuthorQueue />, [], broken);

        // Nothing renderable means the honest empty state: no half-card, no group, no form.
        expect(screen.getByTestId('author-queue').textContent).toBe('nothing needs you');
        expect(document.querySelectorAll('li.queue-item')).toHaveLength(0);
        expect(screen.queryByRole('group')).toBeNull();
    });

    it('renders a required-contract open question unchanged when options is an explicit empty array', async () => {
        // T15's guard must not treat the legitimate open-question marker (`options: []`) as malformed.
        await renderShell(<AuthorQueue />, [], [
            questionItem('question_open_contract', {
                question: queueQuestion({ prompt: 'name the sea', context: 'two crews disagree', options: [] })
            })
        ]);

        const row = questionRow();

        expect(within(row).getByRole('heading', { level: 4 }).textContent).toBe('name the sea');
        expect(within(row).queryByRole('group')).toBeNull();
        expect(within(row).getByLabelText('your own answer')).toBeTruthy();
    });

    it('locks every control while the answer is in flight and refuses a second submit', async () => {
        const pending = deferred<ReturnType<typeof answerQuestionReceipt>>();
        const answerQuestion = vi.fn(() => pending.promise);
        const { client } = await renderShell(<AuthorQueue />, [], [questionItem('question_1')], { answerQuestion });
        const row = questionRow();
        const custom = customInput(row);

        await type(custom, 'hold while the server decides');
        // The first press enters `busy` and leaves the route unresolved.
        await click(answerButton(row));

        expect(answerCalls(client)).toHaveLength(1);
        expect(answerButton(row).disabled).toBe(true);
        expect(custom.disabled).toBe(true);
        expect((within(row).getByLabelText('keep it nameless') as HTMLInputElement).disabled).toBe(true);
        expect((within(row).getByLabelText('name it the Salt Cartography') as HTMLInputElement).disabled).toBe(true);

        // The disabled button never reaches the handler, and a programmatic form submit hits `send`'s busy guard.
        await click(answerButton(row));
        await act(async () => {
            fireEvent.submit(row.querySelector('form') as HTMLFormElement);
            await Promise.resolve();
            await Promise.resolve();
        });
        expect(answerCalls(client)).toHaveLength(1);

        // Settling the request lets the success path clear and unlock the form exactly once.
        await act(async () => {
            pending.resolve(answerQuestionReceipt('question_1'));
            await pending.promise;
            await Promise.resolve();
            await Promise.resolve();
        });

        expect(answerButton(row).disabled).toBe(true); // prose was cleared, so there is nothing to send
        expect(custom.disabled).toBe(false);
        expect(custom.value).toBe('');
        expect((within(row).getByLabelText('keep it nameless') as HTMLInputElement).checked).toBe(false);
    });

    it('clears the radio and prose only after the answer receipt lands', async () => {
        const { client } = await renderShell(<AuthorQueue />, [], [questionItem('question_1')]);
        const row = questionRow();

        await click(within(row).getByLabelText('keep it nameless'));
        await type(customInput(row), 'and say who named it');
        await click(answerButton(row));

        expect(answerCalls(client)).toHaveLength(1);
        expect((within(row).getByLabelText('keep it nameless') as HTMLInputElement).checked).toBe(false);
        expect(customInput(row).value).toBe('');
    });

    it('keeps the choice and prose, and surfaces the server sentence, when the answer is refused', async () => {
        const sentence = 'the question is already answered';
        const { client, store } = await renderShell(<AuthorQueue />, [], [questionItem('question_1')], {
            answerQuestion: vi.fn(async () => {
                throw new ApiError(409, sentence);
            })
        });
        const row = questionRow();

        await click(within(row).getByLabelText('name it the Salt Cartography'));
        await type(customInput(row), 'the cartographer will not say it');
        await click(answerButton(row));

        expect(answerCalls(client)).toEqual([
            [
                'story_1',
                'question_1',
                { option_id: 'option_name_salt', custom: 'the cartographer will not say it' }
            ]
        ]);
        // L-13: the store keeps the server's own sentence on the existing error channel, and the form does not
        // invent a second one.
        expect(store.getSnapshot().error).toBe(sentence);
        // Retryable exactly as it was: the radio stays chosen and the prose stays in the box.
        expect((within(row).getByLabelText('name it the Salt Cartography') as HTMLInputElement).checked).toBe(true);
        expect(customInput(row).value).toBe('the cartographer will not say it');
        expect(answerButton(row).disabled).toBe(false);
    });

    it('keeps the choice and prose on an exception too, through the same existing error path', async () => {
        const { store } = await renderShell(<AuthorQueue />, [], [questionItem('question_1')], {
            answerQuestion: vi.fn(async () => {
                throw new Error('the connection dropped');
            })
        });
        const row = questionRow();

        await click(within(row).getByLabelText('keep it nameless'));
        await type(customInput(row), 'still here');
        await click(answerButton(row));

        expect(store.getSnapshot().error).toBe('the connection dropped');
        expect((within(row).getByLabelText('keep it nameless') as HTMLInputElement).checked).toBe(true);
        expect(customInput(row).value).toBe('still here');
    });

    it('names the target and offers no Author form on an agent-target row', async () => {
        await renderShell(<AuthorQueue />, [], [
            questionItem('question_agent', {
                question: queueQuestion({ target: 'writer', asker_role: 'editor', asker_role_name: 'the Editor' })
            })
        ]);
        const row = questionRow();

        // The prompt and context are still the server's words; only the answer surface is withheld.
        expect(within(row).getByRole('heading', { level: 4 }).textContent).toBe('which name should the sea keep?');
        expect(within(row).getByTestId('queue-question-waiting').textContent).toBe('waiting on writer');
        expect(within(row).queryByRole('group')).toBeNull();
        expect(within(row).queryByRole('radio')).toBeNull();
        expect(within(row).queryByLabelText('your own answer')).toBeNull();
        expect(within(row).queryByRole('button')).toBeNull();
    });

    it('sends custom prose with Enter from the custom field (the keyboard submit path)', async () => {
        const { client } = await renderShell(<AuthorQueue />, [], [questionItem('question_1')]);
        const row = questionRow();
        const custom = customInput(row);

        await type(custom, 'enter sends this');
        await act(async () => {
            fireEvent.keyDown(custom, { key: 'Enter' });
            await Promise.resolve();
            await Promise.resolve();
        });

        expect(answerCalls(client)).toEqual([['story_1', 'question_1', { custom: 'enter sends this' }]]);
    });

    it('keeps the operational queue rows and the escalation directive path untouched beside a question', async () => {
        const rows: QueueItem[] = [
            queueItem('finding_1'),
            questionItem('question_1', { story_id: 'story_2', story_title: 'Salt Cartography' }),
            queueItem('escalation_1', {
                kind: 'escalation',
                story_id: 'story_2',
                story_title: 'Salt Cartography',
                title: 'should the sea have a name at all?',
                detail: 'two crews took the contradiction in opposite directions',
                evidence: 'summary: "the sea is nameless" · ch6 ¶2 "the Salt Cartography"'
            }),
            queueItem('gap_1', {
                kind: 'tool_gap',
                story_id: 'story_2',
                story_title: 'Salt Cartography',
                title: 'compare two chapters side by side',
                detail: 'the brief asked for a parallel read of ch4 and ch9; no tool backs it',
                evidence: 'BRIEF: "read ch4 and ch9 against each other"'
            })
        ];
        const { client } = await renderShell(<AuthorQueue />, [], rows);

        expect(screen.getByTestId('queue-headline').textContent).toBe('2 stories need you');
        const itemRows = Array.from(document.querySelectorAll<HTMLElement>('li.queue-item'));

        expect(itemRows.map((row) => row.dataset.kind)).toEqual([
            'finding',
            'question',
            'escalation',
            'tool_gap'
        ]);
        // The finding keeps exactly its two decisions.
        expect(within(itemRows[0]).getAllByRole('button').map((button) => button.textContent)).toEqual([
            'Approve',
            'Discard'
        ]);
        // The question keeps its own form.
        expect(within(itemRows[1]).getByRole('button', { name: 'Answer' })).toBeTruthy();
        // The escalation keeps the free-text directive form, and the tool gap keeps its request wording.
        await type(within(itemRows[2]).getByTestId('queue-answer'), 'the sea is nameless');
        await click(within(itemRows[2]).getByTestId('queue-answer-send'));
        expect(client.sendDirective).toHaveBeenCalledWith('story_2', 'the sea is nameless', []);
        expect(itemRows[3].textContent).toContain('compare two chapters side by side');
        expect(answerCalls(client)).toEqual([]);
    });
});
