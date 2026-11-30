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

import { useState } from 'react';
import { useDashboard, useDashboardStore } from '../state';
import { findingKindLabel, findingKindToken } from './story-contract';
import { QUEUE_ITEM_KINDS, type QueueItem } from '../api';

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

export function AuthorQueue() {
    const store = useDashboardStore();
    const { queue, queueHasMore, queueStoryFilter } = useDashboard();
    // A ROW OF A KIND THIS BUILD DOES NOT SERVE IS NEVER RENDERED, and the omission is a FILTER, not a branch
    // (`isServedQueueKind`, above). The server's queue is derived from findings, escalations and tool gaps and can
    // answer none other (`server/api/projections.ts:queueItems`), so the only way an unknown kind reaches this
    // screen is an older build's payload. Dropping it rather than drawing a bare card matters twice: the group's
    // count and `queueHeadline`'s "N stories need you" stay honest (a book whose only row the desk cannot act on
    // does not need the Author), and no half-row appears with a title and no verb.
    const answerable = queue.filter((item) => isServedQueueKind(item.kind));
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
