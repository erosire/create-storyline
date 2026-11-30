// U-10 / U-10a / U-10b — the home screen: the desk, grouped by Story, one click per decision.
import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { AuthorQueue } from './AuthorQueue';
import { click, queueItem, renderShell, type } from '../testing/shell-fakes';
import { QUEUE_ITEM_KINDS, type QueueItem } from '../api';

function desk(): QueueItem[] {
    return [
        // As the Editor rewrote it (D-34a): the claim, the evidence line, the cost.
        queueItem('finding_1'),
        // IDEAS (2026-11-29) — NO IDEA ROW HERE ANY MORE, and no `idea` member on the union either. This desk used
        // to lead with a Critic's proposal and its Select / Discard / Defer trio; the server stopped publishing idea
        // rows with the same change that removed the tray (`server/api/projections.ts:queueItems`: "NO IDEA ITEMS
        // ANYWHERE IN THE QUEUE"), then took the kind off the contract (`server/api/contract.ts:QueueItemKind`) and
        // this mirror dropped it in lockstep (`api.ts:QUEUE_ITEM_KINDS`, pinned below). A payload from an older
        // server is pinned separately, below, as an omission.
        queueItem('escalation_1', {
            kind: 'escalation',
            story_id: 'story_2',
            story_title: 'Salt Cartography',
            title: 'should the sea have a name at all? the Summary says nameless, chapter 6 names it',
            detail: 'two crews took the contradiction in opposite directions; only the Author can settle it',
            evidence: 'summary: "the sea is nameless" · ch6 ¶2 "the Salt Cartography" '
        }),
        queueItem('gap_1', {
            kind: 'tool_gap',
            story_id: 'story_2',
            story_title: 'Salt Cartography',
            title: 'compare two chapters side by side',
            detail: 'the brief asked for a parallel read of ch4 and ch9; no tool returns both',
            evidence: 'BRIEF: "read ch4 and ch9 against each other"'
        })
    ];
}

const items = () => Array.from(document.querySelectorAll<HTMLElement>('li.queue-item'));

describe('the queue kind mirror (IDEAS, 2026-11-29 / S2 / T12)', () => {
    it('mirrors the server\u2019s `QueueItemKind` exactly — the three operational kinds plus `question`, and no `idea`', () => {
        // THE MIRROR IS THE CONTRACT. `packages/underload/storyline/src/server/api/contract.ts:QueueItemKind` and
        // the swagger enum (`storyline-server.swagger.yaml:QueueItemKind`) answer finding | escalation | tool_gap |
        // question, and `api.ts:QUEUE_ITEM_KINDS` is what this desk both types against and filters by
        // (`AuthorQueue.tsx:isServedQueueKind`). Pinned in order and exactly: T12 APPENDED `question`, so the three
        // operational kinds keep their order, and a member re-added here is a branch this screen has no producer,
        // renderer and panel for.
        expect([...QUEUE_ITEM_KINDS]).toEqual(['finding', 'escalation', 'tool_gap', 'question']);
    });
});

describe('AuthorQueue — the home screen (U-10 / U-10a / U-10b)', () => {
    it('groups the desk by Story and headlines how many Stories need the Author (U-10)', async () => {
        await renderShell(<AuthorQueue />, [], desk());

        expect(screen.getByTestId('queue-headline').textContent).toBe('2 stories need you');
        const groups = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="queue-group"]'));
        expect(groups.map((group) => group.dataset.story)).toEqual(['story_1', 'story_2']);
        // The finding and the escalation belong to story_1 and story_2; an Idea would have been story_1's second
        // row, and the kind is filtered out of the desk now (IDEAS, 2026-11-29).
        expect(groups[0]?.querySelectorAll('li.queue-item')).toHaveLength(1);
        expect(groups[1]?.querySelectorAll('li.queue-item')).toHaveLength(2);
    });

    it('renders a finding as the Editor wrote it — claim, evidence line, cost, and two buttons (U-10a / D-34)', async () => {
        await renderShell(<AuthorQueue />, [], desk());

        const findingEl = items()[0] as HTMLElement;
        const finding = within(findingEl);
        expect(finding.getByRole('heading', { level: 4 }).textContent).toBe(
            'the mentor dies twice, and the second death goes unnoticed'
        );
        expect(findingEl.querySelector('.queue-item__evidence-text')?.textContent).toBe(
            'ch3 ¶4 "he died on the beach" · ch9 ¶1 "the mentor corrected the map"'
        );
        expect(findingEl.querySelector('.cost-chip')?.textContent).toBe('major');
        expect(findingEl.querySelector('.cost-chip')?.getAttribute('data-cost')).toBe('major');
        // Exactly the two buttons U-10a names — nothing else competes with the decision.
        expect(finding.getAllByRole('button').map((button) => button.textContent)).toEqual(['Approve', 'Discard']);
    });

    // T3 — the row says WHAT it claims before it says what repairing it costs. `cost` has always been the price
    // of a repair; `finding_kind` is the claim type, and on this screen every row is a decision the Author makes
    // one at a time (U-10a), so an improvement must not read in the same voice as a defect. Three cases are
    // pinned: the explicit Issue, the explicit Proposal, and the legacy row that names no kind (which reads as
    // an Issue, never blank). The fourth row is an IDEA, and it is not on the desk at all: the chip rule still
    // says the claim type belongs to findings, and the kind itself is filtered out
    // (`AuthorQueue.tsx`, IDEAS 2026-11-29) — so this pin covers both facts in one render.
    it('labels a finding row with its claim type, before the cost, and labels the other flavours with none (T3)', async () => {
        await renderShell(
            <AuthorQueue />,
            [],
            [
                queueItem('finding_1'),
                queueItem('finding_2', {
                    finding_kind: 'proposal',
                    cost: 'minor',
                    title: 'link the twist in chapter 3 to the opening image'
                }),
                queueItem('finding_legacy', { finding_kind: undefined, cost: 'critical' }),
                // cast: an older server's payload — this build's union has no `idea` arm to name it
                queueItem('idea_1', { kind: 'idea' as QueueItem['kind'] })
            ]
        );

        expect(items().map((row) => row.querySelector('.kind-chip')?.textContent ?? null)).toEqual([
            'Issue',
            'Proposal',
            'Issue'
        ]);
        // The stylesheet hook carries the SAME decision as the word, so a surface can never colour a label its
        // own text says differently.
        expect(items().map((row) => row.querySelector('.kind-chip')?.getAttribute('data-kind') ?? null)).toEqual([
            'issue',
            'proposal',
            'issue'
        ]);

        // First in the meta line, ahead of the cost — the reader learns what kind of claim it is before its
        // price, which is the order the decision is actually made in.
        const meta = items()[1].querySelector('.queue-item__meta')!;

        expect(Array.from(meta.children).map((child) => child.className)).toEqual([
            'kind-chip kind-chip--proposal',
            'cost-chip',
            'queue-item__dial-note'
        ]);
    });

    it('approves one finding at a time, with the audit line, and offers no silent batch (U-10b / P11)', async () => {
        const { client } = await renderShell(<AuthorQueue />, [], desk());

        const finding = items()[0] as HTMLElement;
        await click(within(finding).getByRole('button', { name: 'Approve' }));
        expect(client.approveFinding).toHaveBeenCalledTimes(1);
        expect(client.approveFinding).toHaveBeenCalledWith(
            'story_1',
            'finding_1',
            'approved from the queue by the Author'
        );

        // U-10b: nothing on this screen approves "the rest" quietly.
        expect(screen.queryByRole('button', { name: /all|every|batch/i })).toBeNull();

        // A discard is its own decision, on its own row.
        await click(within(finding).getByRole('button', { name: 'Discard' }));
        expect(client.discardFinding).toHaveBeenCalledWith(
            'story_1',
            'finding_1',
            'discarded from the queue by the Author'
        );
    });

    it('escalates a question with its wording, and names a tool gap as a request (U-15 / P7 / T-12)', async () => {
        const { client } = await renderShell(<AuthorQueue />, [], desk());

        // IDEAS (2026-11-29) — the first row is the escalation, not an Idea: rows[1] used to be the proposal and
        // its three buttons, and those buttons no longer exist on this screen.
        const escalation = items()[1] as HTMLElement;

        expect(within(escalation).getByRole('heading', { level: 4 }).textContent).toContain(
            'should the sea have a name at all?'
        );

        // P7's answer is on the request itself: one line to the Editor, no detour into the Story.
        await type(within(escalation).getByTestId('queue-answer'), 'the sea is nameless — make ch6 agree');
        await click(within(escalation).getByTestId('queue-answer-send'));
        expect(client.sendDirective).toHaveBeenCalledWith('story_2', 'the sea is nameless — make ch6 agree', []);

        const gap = items()[2] as HTMLElement;
        expect(gap.textContent).toContain('compare two chapters side by side');
    });

    it('renders no row for an item whose kind is off the served union (IDEAS, 2026-11-29 / S2)', async () => {
        // THE KIND IS GONE FROM BOTH ENDS. `server/api/contract.ts:QueueItemKind` took `'idea'` out of the enum
        // when the queue lost its producer (`server/api/projections.ts:queueItems`: "NO IDEA ITEMS ANYWHERE IN THE
        // QUEUE"), and `api.ts:QUEUE_ITEM_KINDS` — this desk's mirror — dropped the member in lockstep. So the row
        // below is not a value this build's type can name: the cast is the fixture's way of putting an OLDER
        // server's payload on the wire, which is the only producer left. The row must not render AT ALL: a title
        // over no controls asks the Author for a decision the crew makes alone, and it inflates "N stories need
        // you" for a book that needs nothing.
        await renderShell(
            <AuthorQueue />,
            [],
            [
                queueItem('idea_legacy', {
                    kind: 'idea' as QueueItem['kind'],
                    story_id: 'story_9',
                    story_title: 'Salt Cartography',
                    title: 'the sea should have a name the cartographer refuses to say aloud',
                    detail: 'a Critic filed it from the Sargasso passage; the Editor verified the page',
                    evidence: 'verified · p.112 "she would not name it, for fear it would hear"'
                })
            ]
        );

        // THE WHOLE DESK IS THE ASSERTION: an unknown-kind-only queue is an empty desk, so the group, its count, the
        // headline and the buttons all go together.
        expect(screen.getByTestId('author-queue').textContent).toBe('nothing needs you');
        expect(items()).toHaveLength(0);
        expect(screen.queryByRole('button', { name: 'Select' })).toBeNull();
        expect(screen.queryByText('Salt Cartography')).toBeNull();

        // AND BESIDE A REAL ROW: the finding keeps its story's group alone, and the headline counts Stories, not
        // items — so the legacy row contributes nothing to either.
        const { container } = await renderShell(<AuthorQueue />, [], [
            queueItem('finding_1'),
            queueItem('idea_legacy', { kind: 'idea' as QueueItem['kind'] })
        ]);

        expect(screen.getByTestId('queue-headline').textContent).toBe('1 story need you');
        expect(items()).toHaveLength(1);
        expect(container.querySelectorAll('[data-testid="queue-group"]')).toHaveLength(1);
        // The one row left is the finding, with exactly its two decisions — and nothing anywhere on the desk is a
        // Select or a Defer.
        expect(within(items()[0] as HTMLElement).getAllByRole('button').map((button) => button.textContent)).toEqual([
            'Approve',
            'Discard'
        ]);
        expect(screen.queryByRole('button', { name: 'Select' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Defer' })).toBeNull();
    });

    it('says "nothing needs you" when the desk is empty (U-10)', async () => {
        await renderShell(<AuthorQueue />, [], []);
        expect(screen.getByTestId('author-queue').textContent).toBe('nothing needs you');
    });
});
