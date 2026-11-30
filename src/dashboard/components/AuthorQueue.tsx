// §10.2 U-10 / U-10a / U-10b — THE AUTHOR'S QUEUE, the home screen.
//
// WHY THIS SCREEN EXISTS (D-34): the approval gate is the one place the loop deliberately
// waits for a human, so the human's desk is the product's front page. Confirmed findings
// awaiting approval, escalations, and tool-gap requests, aggregated across every Story
// ("3 stories need you").
//
// IDEAS (2026-11-29, final correction) — AND IDEAS ARE NOT ONE OF THE KINDS IT SHOWS. This screen used to render an
// idea row with Select / Discard / Defer, which was the Ideas tray wearing a different hat: the row sent the Author
// to three buttons for a proposal the crew weighs by itself, on a book the loop no longer holds for an answer
// (`server/loop/status.ts`'s C4 note). The server stopped publishing idea rows the same day —
// `server/api/projections.ts:queueItems`: "NO IDEA ITEMS ANYWHERE IN THE QUEUE" — the branch lost its producer, and
// `'idea'` has since left the wire union this file mirrors (`api.ts:QUEUE_ITEM_KINDS`, `server/api/contract.ts`).
// So there is no idea branch here to remove: what stays is the rule that a row of a kind this build does not serve
// is never drawn (below, `isServedQueueKind`) — a title over no controls would ask the Author for a decision nobody
// owes, and it would inflate "N stories need you" for a book that needs nothing.
//
// U-10a — a finding reads as the EDITOR wrote it (D-34a's rewrite is final, no appeal), with
// the evidence line (D-15/T-11: no finding without a citable line) and the cost it deserves.
// The queue item carries the server's projection of exactly those three things; this
// component adds nothing to the wording.
//
// U-10b — approval is PROGRESSIVE. There is deliberately no "approve all" HERE: a batch button
// on the cross-Story desk would be the machine quietly starting Writers on the Author's behalf.
// The dial in the Story view (U-10a) is the one-click-per-CLASS control; this list is
// one-click-per-item. U-10b's third move — "approve a whole chapter's worth" — is on the chapter
// row in PlotlineChapters, where the Author is looking at exactly that chapter's findings.
//
// U4 (2026-11-29) — AND THIS LIST STAYS UNSCOPED ON PURPOSE: it is the Author's inbox across every Story
// (`QueueItem`, `api.ts:199`), not a phrase's row list, so `story-contract.findingsForPhraseInstance` never
// touches it — there is no instance in focus here to scope to.
//
// T12 (2026-11-30) — A STRUCTURED QUESTION IS ITS OWN ROW KIND. A `question` row carries `QueueQuestion` (prompt,
// optional context, target, and literal option ids/labels) and is answered in place by a native radio group plus a
// free-text box. There is deliberately NO prose parser here: the option literals submitted to the server are the
// wire's `QuestionOption.id` values, never positions in a list lifted out of `detail`. The row's form POSTs
// `answerQuestion` (one write, no `refs`, no `sendDirective`); an operational `escalation` keeps its free-text
// `EscalationAnswer` and its directive channel untouched.

import { useId, useState } from 'react';
import { useDashboard, useDashboardStore } from '../state';
import { findingKindLabel, findingKindToken } from './story-contract';
import {
    QUEUE_ITEM_KINDS,
    type AnswerQuestionInput,
    type QueueItem,
    type QueueQuestion,
    type QuestionOption
} from '../api';

/** One click, one decision. `why` is the audit line P11 demands on every write (T-5). */
const APPROVE_WHY = 'approved from the queue by the Author';
const DISCARD_WHY = 'discarded from the queue by the Author';
// IDEAS (2026-11-29) — `SELECT_NOTE` went with the idea row below: it was the audit line on a queue press that
// no longer exists (`POST /ideas/:id/select` is still a route, and `store.selectIdea` still speaks it for a host
// that wires the verb — `shell-binding.ts` — but this screen has no Select button to stamp).

/**
 * THE KINDS THIS BUILD SERVES, as a membership test rather than a `switch`. `api.ts:QUEUE_ITEM_KINDS` is the desk's
 * mirror of the server's `QueueItemKind` enum, and a row whose kind is not on it is a row from an older build: the
 * desk has no branch, no verb and no panel for it, so it is skipped rather than drawn. Widening the union server-side
 * is a data change in one place — a new kind joins `QUEUE_ITEM_KINDS` and renders as soon as this file gives it a
 * branch, and until then it is simply not shown.
 */
const SERVED_QUEUE_KINDS: readonly string[] = QUEUE_ITEM_KINDS;

const isServedQueueKind = (kind: string): boolean => SERVED_QUEUE_KINDS.includes(kind);

/**
 * T15 — WHAT COUNTS AS A RENDERABLE QUESTION PAYLOAD.
 *
 * The required contract always supplies an object with a prompt, a target and an `options` array
 * (possibly empty for an open question). The wire is still a runtime boundary, though: a null
 * payload, a malformed object, or a missing/non-array option list would otherwise reach the card as
 * a blank heading or make `options.length` throw. The guard is deliberately a FILTER — like the
 * unknown-kind rule above — because a row with no honest prompt, audience or option list has
 * nothing the Author can answer. Absent/non-array options are treated as "no structured ask", not
 * as an open question; the latter is the server's explicit `options: []`.
 *
 * Every field the row later reads is validated here for the same reason: `context` is only rendered
 * when it is a string, and `target` must be one the wire declares.
 */
const QUESTION_TARGETS: readonly string[] = ['author', 'writer', 'editor', 'critic', 'reader', 'researcher'];

function isQueueQuestion(value: unknown): value is QueueQuestion {
    if (typeof value !== 'object' || value === null) return false;

    const candidate = value as Partial<QueueQuestion>;

    return (
        typeof candidate.prompt === 'string' &&
        candidate.prompt.trim().length > 0 &&
        typeof candidate.target === 'string' &&
        QUESTION_TARGETS.includes(candidate.target) &&
        Array.isArray(candidate.options) &&
        (candidate.context === undefined || typeof candidate.context === 'string')
    );
}

/** One option is renderable only when both the server's id and its label are strings. */
function isQuestionOption(value: unknown): value is QuestionOption {
    if (typeof value !== 'object' || value === null) return false;

    const candidate = value as Partial<QuestionOption>;

    return typeof candidate.id === 'string' && candidate.id.length > 0 && typeof candidate.label === 'string';
}

/** Heading copy: U-10's "3 stories need you", with the singular handled honestly. */
export function queueHeadline(groupCount: number): string {
    if (groupCount === 0) {
        return 'nothing needs you';
    }
    return `${groupCount} ${groupCount === 1 ? 'story' : 'stories'} need you`;
}

/** U-10 grouping — one section per Story, in first-seen queue order (the server's triage). */
export function groupByStory(items: QueueItem[]): Array<{ storyId: string; storyTitle: string; items: QueueItem[] }> {
    const groups: Array<{ storyId: string; storyTitle: string; items: QueueItem[] }> = [];
    for (const item of items) {
        const existing = groups.find((group) => group.storyId === item.story_id);
        if (existing) {
            existing.items.push(item);
        } else {
            groups.push({ storyId: item.story_id, storyTitle: item.story_title, items: [item] });
        }
    }
    return groups;
}

/**
 * P7's answer surface: the crew's question is answerable where it was asked. The answer is a
 * directive to the Story's Editor, which is the one channel D-19 gives the Author — not a chat
 * reply. A refused write keeps the typed answer (L-13).
 */
function EscalationAnswer({ storyId }: { storyId: string }) {
    const store = useDashboardStore();
    const [answer, setAnswer] = useState('');
    const [busy, setBusy] = useState(false);

    const send = async () => {
        const text = answer.trim();
        if (!text || busy) {
            return;
        }

        setBusy(true);
        const result = await store.sendDirective(storyId, text);
        setBusy(false);
        if (result) {
            setAnswer('');
        }
    };

    return (
        <form
            className="queue-item__answer"
            onSubmit={(event) => {
                event.preventDefault();
                void send();
            }}
        >
            <input
                className="field__input"
                data-testid="queue-answer"
                name="answer"
                value={answer}
                placeholder="your answer — it goes to the Editor"
                autoComplete="off"
                onChange={(event) => setAnswer(event.target.value)}
            />
            <button
                type="submit"
                className="button button--primary"
                data-testid="queue-answer-send"
                disabled={busy || answer.trim().length === 0}
            >
                Answer
            </button>
        </form>
    );
}

/**
 * T12 — the Author's answer surface for ONE structured question.
 *
 * WHY A NATIVE RADIO GROUP AND NOT BUTTONS THAT SUBMIT ON CLICK: selecting an option is a choice, not a decision.
 * The Author may combine it with prose, replace it with prose, or change their mind, and only the explicit
 * Answer press sends the one request. `fieldset`/`legend` give the options a group name and a keyboard model the
 * browser already implements; the radio VALUE is `QuestionOption.id`, the literal the server validates, so
 * reordering the list can never change what an answer means.
 *
 * The custom box is always present, including on a closed question, because an option list is an aid rather than
 * a cage. A whitespace-only custom answer is never sent; an open question (`options: []`) has no radio group and
 * therefore requires prose. `busy` disables every control and guards re-entry, and the choice + prose are cleared
 * ONLY after the store answers a receipt — a refusal keeps both on screen while `state.ts:error` prints the
 * server's own sentence.
 */
function QuestionAnswerForm({
    storyId,
    questionId,
    options,
    promptId,
    contextId
}: {
    storyId: string;
    questionId: string;
    options: QueueQuestion['options'];
    /** T15 — the row's actual prompt/context, so the fieldset names the question it answers. */
    promptId: string;
    contextId?: string;
}) {
    const store = useDashboardStore();
    // One id per rendered card: radio names must not collide when the desk shows several open questions, and the
    // custom field's label needs a DOM id that is unique without depending on server data.
    const radioGroup = useId();
    const customId = useId();
    const [optionId, setOptionId] = useState<string | null>(null);
    const [custom, setCustom] = useState('');
    const [busy, setBusy] = useState(false);
    // T15 — belt and braces: the row guard already rejects a non-array option list, but the form must never crash
    // if a caller mounts it directly with a mixed payload. A malformed option is dropped; the prose box remains.
    const choices = (Array.isArray(options) ? options : []).filter(isQuestionOption);

    /** The exact body this press would send, or `null` when the Author has offered neither an option nor prose. */
    const answerBody = (): AnswerQuestionInput | null => {
        const text = custom.trim();
        if (optionId === null && text.length === 0) {
            return null;
        }

        // Keys are OMITTED rather than sent empty: the route treats a present-but-blank value differently from an
        // absent one, and this form never invented either half.
        const body: AnswerQuestionInput = {};
        if (optionId !== null) body.option_id = optionId;
        if (text.length > 0) body.custom = text;
        return body;
    };

    const send = async () => {
        if (busy) return;
        const body = answerBody();
        if (body === null) return;

        setBusy(true);
        const receipt = await store.answerQuestion(storyId, questionId, body);
        setBusy(false);
        // `null` is the store's refusal (it has already published the server's sentence); only a receipt proves the
        // answer landed and the Author's input may be cleared.
        if (receipt) {
            setOptionId(null);
            setCustom('');
        }
    };

    const canAnswer = optionId !== null || custom.trim().length > 0;

    return (
        <form
            className="queue-item__question-answer"
            onSubmit={(event) => {
                event.preventDefault();
                void send();
            }}
        >
            {choices.length > 0 ? (
                <fieldset
                    className="queue-item__options"
                    disabled={busy}
                    // T15 — the group is named by the QUESTION, not by the generic furniture word. A screen
                    // reader reaching the radios hears the prompt it is answering; the context (when the server
                    // sent one) is the description. The visible legend stays as the UI's group caption, but
                    // `aria-labelledby` wins the accessible name so the actual ask is what is announced.
                    aria-labelledby={promptId}
                    aria-describedby={contextId}
                >
                    <legend className="queue-item__options-legend">the choices it offered</legend>
                    {choices.map((option) => (
                        <label key={option.id} className="queue-item__option">
                            <input
                                type="radio"
                                name={`question-answer-${radioGroup}`}
                                value={option.id}
                                checked={optionId === option.id}
                                disabled={busy}
                                onChange={() => setOptionId(option.id)}
                            />
                            <span>{option.label}</span>
                        </label>
                    ))}
                </fieldset>
            ) : null}

            <div className="queue-item__answer">
                <label className="sr-only" htmlFor={customId}>
                    your own answer
                </label>
                <input
                    id={customId}
                    className="field__input"
                    data-testid="queue-question-custom"
                    name="custom"
                    value={custom}
                    placeholder={choices.length > 0 ? 'or answer in your own words' : 'your answer'}
                    autoComplete="off"
                    disabled={busy}
                    onChange={(event) => setCustom(event.target.value)}
                    // Enter is the keyboard path the form otherwise gets from the browser's implicit submission;
                    // handling it explicitly makes the same guard (`send`, `busy`, at-least-one-half) cover it and
                    // keeps a composing IME candidate from sending half a word. `preventDefault` stops the native
                    // submit from firing a second time.
                    onKeyDown={(event) => {
                        if (event.nativeEvent.isComposing || event.key !== 'Enter') {
                            return;
                        }
                        event.preventDefault();
                        void send();
                    }}
                />
                <button
                    type="submit"
                    className="button button--primary"
                    data-testid="queue-question-answer"
                    disabled={busy || !canAnswer}
                >
                    Answer
                </button>
            </div>
        </form>
    );
}

/**
 * T12 — a question row's answer surface, split from the form because the target check must not conditionally
 * mount hooks. The global queue carries open Author-target questions only; an agent-target row that arrives
 * defensively is still rendered (its prompt and context are the server's words) but names the target it waits on
 * and offers NO Author form, so the desk never answers a question it does not own.
 */
function QuestionAnswer({
    storyId,
    questionId,
    question,
    promptId,
    contextId
}: {
    storyId: string;
    questionId: string;
    question: QueueQuestion;
    promptId: string;
    contextId?: string;
}) {
    if (question.target !== 'author') {
        return (
            <p className="queue-item__waiting" data-testid="queue-question-waiting">
                waiting on {question.target}
            </p>
        );
    }

    return (
        <QuestionAnswerForm
            storyId={storyId}
            questionId={questionId}
            options={question.options}
            promptId={promptId}
            contextId={contextId}
        />
    );
}

/**
 * T15 — the prompt/context and the answer surface are ONE card, so the ids that associate the radio
 * group with its question are created in the same component that renders both. `useId` cannot be
 * called inside the queue's `.map`, and deriving ids from server strings would make an id with
 * whitespace invalid; this component owns that pairing instead.
 */
function QuestionCard({
    storyId,
    questionId,
    question
}: {
    storyId: string;
    questionId: string;
    question: QueueQuestion;
}) {
    const promptId = useId();
    const contextId = useId();
    // The guard only admits string contexts; an empty one is the server saying nothing, so no
    // `aria-describedby` is emitted and no empty paragraph is drawn.
    const context = typeof question.context === 'string' && question.context.length > 0 ? question.context : undefined;

    return (
        <>
            <h4 id={promptId} className="queue-item__question">
                {question.prompt}
            </h4>
            {context === undefined ? null : (
                <p id={contextId} className="queue-item__detail">
                    {context}
                </p>
            )}
            <QuestionAnswer
                storyId={storyId}
                questionId={questionId}
                question={question}
                promptId={promptId}
                contextId={context === undefined ? undefined : contextId}
            />
        </>
    );
}

export function AuthorQueue() {
    const store = useDashboardStore();
    const { queue, queueHasMore, queueStoryFilter } = useDashboard();
    // A ROW OF A KIND THIS BUILD DOES NOT SERVE IS NEVER RENDERED, and the omission is a FILTER, not a branch
    // (`isServedQueueKind`, above). The server's queue is derived from findings, escalations, tool gaps and
    // structured questions and can answer none other (`server/api/projections.ts:queueItems`), so the only way an
    // unknown kind reaches this screen is an older build's payload. Dropping it rather than drawing a bare card
    // matters twice: the group's count and `queueHeadline`'s "N stories need you" stay honest (a book whose only row
    // the desk cannot act on does not need the Author), and no half-row appears with a title and no verb.
    //
    // T12 — the same rule now covers a `question` row whose structured payload is absent: a question with no
    // `QueueQuestion` has no prompt, no target and no options, so there is nothing honest to draw. A question row
    // whose payload TARGETS an agent stays in this list (it has a prompt and a real waiting sentence), which is
    // the defensive render `QuestionAnswer` exists for.
    //
    // T15 — AND "ABSENT" IS A RUNTIME QUESTION, NOT JUST A TYPED `undefined`. A null payload, a malformed object,
    // or a missing/non-array `options` used to pass a bare `!== undefined` check and then render a blank card or
    // throw in `options.length`. The guard validates the fields the card actually reads, so those rows are
    // dropped like any other unserved row; the required contract (prompt, target, options array) is unchanged.
    const answerable = queue.filter(
        (item) => isServedQueueKind(item.kind) && (item.kind !== 'question' || isQueueQuestion(item.question))
    );
    const visible = queueStoryFilter
        ? answerable.filter((item) => item.story_id === queueStoryFilter)
        : answerable;
    const groups = groupByStory(visible);

    if (groups.length === 0) {
        // U-10's empty state, in plain words. Not "all clear" — the loop always finds
        // something eventually (L-25b), so an empty desk is a moment, not a status.
        return (
            <div className="queue" data-testid="author-queue">
                <p className="queue__empty">nothing needs you</p>
            </div>
        );
    }

    return (
        <div className="queue" data-testid="author-queue">
            <div className="queue__head">
                <h2 className="queue__headline" data-testid="queue-headline">
                    {queueHeadline(groups.length)}
                </h2>
                <p className="queue__hint">
                    one click, one decision — approving is what starts a Writer (D-34), and the loop keeps finding more
                    underneath you (L-25b).
                </p>
                {queueStoryFilter ? (
                    <button type="button" className="button button--ghost" onClick={() => store.setQueueFilter(null)}>
                        every story
                    </button>
                ) : null}
            </div>

            {groups.map((group) => (
                <section
                    key={group.storyId}
                    className="queue-group"
                    data-story={group.storyId}
                    data-testid="queue-group"
                >
                    <h3 className="queue-group__title">
                        <button
                            type="button"
                            className="queue-group__link"
                            onClick={() => void store.openStory(group.storyId)}
                        >
                            {group.storyTitle}
                        </button>
                        <span className="queue-group__count">{group.items.length}</span>
                    </h3>

                    <ul className="queue-list">
                        {group.items.map((item) => (
                            <li
                                key={`${item.kind}:${item.id}`}
                                className="queue-item"
                                data-kind={item.kind}
                                data-cost={item.cost ?? ''}
                            >
                                {item.kind === 'finding' ? (
                                    <>
                                        {/* U-10a: claim · evidence · cost · two buttons. */}
                                        <h4 className="queue-item__claim">{item.title}</h4>
                                        {item.detail ? <p className="queue-item__detail">{item.detail}</p> : null}
                                        <p className="queue-item__evidence">
                                            <span className="queue-item__evidence-label">evidence</span>
                                            <span className="queue-item__evidence-text">{item.evidence}</span>
                                        </p>
                                        <p className="queue-item__meta">
                                            {/* T3 — the claim type, next to the cost it deserves. The queue is the
                                                Author's front page and every row on it is waiting for a decision,
                                                so this is the surface where the distinction pays: an Issue is a
                                                repair the book needs, a Proposal is a change worth a Writer pass,
                                                and the dial auto-approves the two at different costs. The field
                                                arrives on the finding rows only (`api.ts:QueueItem.finding_kind`);
                                                absence means Issue, the same reading as everywhere else. */}
                                            <span
                                                className={`kind-chip kind-chip--${findingKindToken(item.finding_kind)}`}
                                                data-kind={findingKindToken(item.finding_kind)}
                                                data-testid={`finding-${item.id}-kind`}
                                            >
                                                {findingKindLabel(item.finding_kind)}
                                            </span>{' '}
                                            <span className="cost-chip" data-cost={item.cost ?? ''}>
                                                {item.cost ?? 'unpriced'}
                                            </span>
                                            {item.cost ? (
                                                <span className="queue-item__dial-note">
                                                    the dial on this Story decides whether you see the next one
                                                </span>
                                            ) : null}
                                        </p>
                                        {/* U1 (2026-11-29) — the queue needed NO change to honour the doctrine, and
                                            that is a fact about the wire, not an omission: the queue's finding rows
                                            are the server's `loop/records.ts:findingsAwaitingAuthor` set — `confirmed`
                                            rows the Story's dial does not already cover — so every finding on this
                                            screen is PENDING by construction and the pair below is unconditional.
                                            A row the crew accepted on the Author's behalf (`approved_by:'auto'`,
                                            D-35) has left that set and is answered on the phrase's own list, where
                                            it prints `story-contract.CREW_ACCEPTED_NOTICE` and no control. */}
                                        <span className="queue-item__actions">
                                            <button
                                                type="button"
                                                className="button button--approve"
                                                onClick={() =>
                                                    void store.approveFinding(item.story_id, item.id, APPROVE_WHY)
                                                }
                                            >
                                                Approve
                                            </button>
                                            <button
                                                type="button"
                                                className="button button--discard"
                                                onClick={() =>
                                                    void store.discardFinding(item.story_id, item.id, DISCARD_WHY)
                                                }
                                            >
                                                Discard
                                            </button>
                                        </span>
                                    </>
                                ) : null}

                                {item.kind === 'escalation' ? (
                                    <>
                                        {/* P7: the loop parks a QUESTION here, it does not go quiet. */}
                                        <h4 className="queue-item__question">{item.title}</h4>
                                        {item.detail ? <p className="queue-item__detail">{item.detail}</p> : null}
                                        {item.evidence ? (
                                            <p className="queue-item__evidence">
                                                <span className="queue-item__evidence-label">what it saw</span>
                                                <span className="queue-item__evidence-text">{item.evidence}</span>
                                            </p>
                                        ) : null}
                                        <EscalationAnswer storyId={item.story_id} />
                                        <span className="queue-item__actions">
                                            <button
                                                type="button"
                                                className="button button--ghost"
                                                onClick={() => void store.openStory(item.story_id)}
                                            >
                                                open the story
                                            </button>
                                        </span>
                                    </>
                                ) : null}

                                {item.kind === 'question' && item.question ? (
                                    // T12 — the structured ask, rendered from the wire's own prompt/context.
                                    // There is no duplicate prose `Options:` line: the option list below IS the
                                    // structured payload, and `detail` is not parsed for it. T15 moved the card
                                    // into `QuestionCard` so the prompt/context ids and the form are one unit.
                                    <QuestionCard
                                        storyId={item.story_id}
                                        questionId={item.id}
                                        question={item.question}
                                    />
                                ) : null}

                                {item.kind === 'tool_gap' ? (
                                    <>
                                        {/* T-6c / T-12: a brief asked for an action no tool backs,
                                            so it asked rather than improvising (the named hole).
                                            The report itself can be long; the request tab shows the
                                            ask, not the whole transcript. */}
                                        <h4 className="queue-item__question">a crew needs a capability</h4>
                                        <p className="queue-item__detail queue-item__detail--clamp" title={item.title}>
                                            {item.title}
                                        </p>
                                        <span className="queue-item__actions">
                                            <button
                                                type="button"
                                                className="button button--move"
                                                onClick={() => void store.openStory(item.story_id)}
                                            >
                                                open the template
                                            </button>
                                        </span>
                                    </>
                                ) : null}
                            </li>
                        ))}
                    </ul>
                </section>
            ))}

            {queueHasMore ? (
                <button
                    type="button"
                    className="button button--ghost queue__more"
                    data-testid="queue-load-more"
                    onClick={() => void store.loadMoreQueue()}
                >
                    Load more requests
                </button>
            ) : null}
        </div>
    );
}

export default AuthorQueue;
