// U4 (2026-11-29) — THE TWO SURFACES THAT PRINT A FINDINGS LIST NOW PRINT ONE PHRASE INSTANCE'S ROWS.
//
// The rule underneath these renders is pinned in `story-contract.findings-instance.test.ts`; this suite is the
// other half of AC2/AC3/AC6: the numbers a real Author sees. Both components used to list every claim filed
// against a `phrase_key` / a chapter, which on a branched book (U2/S1: `Summary 1` AND `Summary 2`) means the
// pane under `Summary 2` was printing `Summary 1`'s defects and the chapter's batch button was approving rows
// the Author could not see the reason for.
//
// WHAT MAKES THESE TESTS DIFFERENT FROM A PLAIN RENDER TEST: both instances' rows are mounted from ONE fixture
// list (`testing/story-fixtures.ts:fixtureInstanceFindings()`) - seven claims, all against chapter `c1`, five of
// them naming an instance - so the ONLY difference between the three renders below is which instance the frame is
// standing on. A surface that forgets the scope renders 7 under both, and fails an exact count here rather than
// looking fine.
//
// THE UNATTRIBUTED ROW IS ASSERTED IN, NOT EXCLUDED (AC1's fallback): `f-legacy` names no instance and is
// therefore present under every focus, with its verdict buttons, because a claim the desk hides is a claim the
// Author can never answer. And the crew-accepted row (`f-sum2-auto`, `approved` + `approved_by:'auto'`, D-35) is
// asserted to stay FINAL inside a scoped list (AC6): no pair, only `CREW_ACCEPTED_NOTICE`.
import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

import { PhraseFindings } from './story-folders';
import { PlotlineChapters } from './PlotlineChapters';
import { CREW_ACCEPTED_NOTICE } from './story-contract';
import {
    fixtureActions,
    fixtureInstanceFindings,
    fixturePhraseInstances,
    fixtureView
} from '../testing/story-fixtures';
import type { StoryViewData } from './story-contract';

/**
 * The branched book: `Summary 1` and `Summary 2` are both live, and every claim below targets chapter `c1`.
 * `instanceId` is the rail's focus; `null` means the instance read has not landed at all, which is the state
 * AC1's fallback answers with the whole list.
 */
function framedView(instanceId: string | null): StoryViewData {
    if (instanceId === null) return fixtureView({ findings: fixtureInstanceFindings() });

    return fixtureView({
        findings: fixtureInstanceFindings(),
        phraseInstances: fixturePhraseInstances(),
        activePhraseId: instanceId
    });
}

/** Every findings row the panel prints, addressed by its id. The list is open-only until `Show all` is checked. */
function findingRows(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll('.find-row')).map((row) => {
        const testId = row.querySelector('[data-testid$="-kind"]')?.getAttribute('data-testid') ?? '';

        // The row's own kind chip is the only per-row marker the panel prints, so it is the id.
        return testId.replace(/^finding-/, '').replace(/-kind$/, '');
    });
}

/** The `Show all` toggle: off by default, and the one filter the pane has. */
function toggleShowAll(container: HTMLElement) {
    const toggle = container.querySelector('[data-testid="findings-show-all"]') as HTMLInputElement;

    fireEvent.click(toggle);

    return toggle;
}

/** The per-chapter batch button's label - the number the Author reads as "what this click approves" (U-10b). */
function batchButtons(): string[] {
    return Array.from(document.querySelectorAll('button'))
        .map((button) => button.textContent!.trim())
        .filter((text) => text.startsWith('Approve this chapter'))
        .sort();
}

describe('PhraseFindings — one pane, one phrase instance (U4, AC2/AC3/AC6)', () => {
    function mount(instanceId: string | null, withActions = true) {
        const { actions, calls } = fixtureActions();
        const rendered = render(
            <PhraseFindings view={framedView(instanceId)} phraseKey="summary" actions={withActions ? actions : {}} />
        );

        return { ...rendered, calls };
    }

    it('lists the focused instance’s claims and the unattributed one, not the sibling instance’s', () => {
        const { container } = mount('ph_summary_2');

        // 5 rows = Summary 2's four open claims + the row that names no instance, in the order the server sent
        // them. Summary 1's rows are absent from the list, which is the whole defect: `Summary 2`'s read still
        // carries them (the server scopes a `?phrase=` read's findings by KEY — `projections.ts:2602`), and the
        // desk makes the instance cut.
        expect(findingRows(container)).toEqual([
            'f-sum2-open',
            'f-sum2-confirmed',
            'f-sum2-auto',
            'f-sum2-second',
            'f-legacy'
        ]);
        // Open is the default filter, and the toggle starts off.
        expect((container.querySelector('[data-testid="findings-show-all"]') as HTMLInputElement).checked).toBe(false);
    });

    it("lists the other instance's open rows by default, and Show all adds its closed claim", () => {
        const { container } = mount('ph_summary_1');

        // DEFAULT — open only: Summary 1's open claim + the unattributed row. The fixed claim is history, so it
        // waits behind the one toggle.
        expect(findingRows(container)).toEqual(['f-sum1-confirmed', 'f-legacy']);

        toggleShowAll(container);

        // Show all — the same scoped list, now with its closed row in place and the state chip still readable.
        expect(findingRows(container)).toEqual(['f-sum1-confirmed', 'f-sum1-fixed', 'f-legacy']);
        expect(container.querySelector('[data-testid="finding-f-sum1-fixed-kind"]')).not.toBeNull();
        expect((container.querySelector('[data-testid="findings-show-all"]') as HTMLInputElement).checked).toBe(true);

        // …and checking it off returns to the open list, not to an empty pane.
        toggleShowAll(container);

        expect(findingRows(container)).toEqual(['f-sum1-confirmed', 'f-legacy']);
    });

    it('shows every open claim a frame with no instance row can see (AC1 fallback)', () => {
        // No rail rows landed, so the desk cannot say which instance this is; the pane answers with the whole
        // kind, which is exactly what it showed before U2 branched a book and before U4 scoped it.
        const { container } = mount(null);

        expect(findingRows(container)).toEqual([
            'f-sum1-confirmed',
            'f-sum2-open',
            'f-sum2-confirmed',
            'f-sum2-auto',
            'f-sum2-second',
            'f-legacy'
        ]);

        toggleShowAll(container);

        expect(findingRows(container)).toEqual([
            'f-sum1-confirmed',
            'f-sum1-fixed',
            'f-sum2-open',
            'f-sum2-confirmed',
            'f-sum2-auto',
            'f-sum2-second',
            'f-legacy'
        ]);
    });

    it('keeps the Author’s Approve/Discard verbs on the scoped list’s pending rows, with the same audit lines', () => {
        const { calls, getByTestId } = mount('ph_summary_2');

        fireEvent.click(getByTestId('finding-f-sum2-open-approve'));
        fireEvent.click(getByTestId('finding-f-sum2-confirmed-discard'));

        // AC3 — the pair still works inside a scoped list, and the route arguments are unchanged by the scope.
        expect(calls.approveFinding).toEqual([['s1', 'f-sum2-open', 'approved by the Author']]);
        expect(calls.discardFinding).toEqual([['s1', 'f-sum2-confirmed', 'discarded by the Author']]);
        // The unattributed row is answerable here too, and an `approved` row is not: only the two PENDING states
        // carry the pair (U1, `story-contract.isPendingFinding`), and the scope did not change that either.
        expect(document.querySelector('[data-testid="finding-f-legacy-approve"]')).not.toBeNull();
        expect(document.querySelector('[data-testid="finding-f-sum2-second-approve"]')).not.toBeNull();
        expect(document.querySelector('[data-testid="finding-f-sum2-auto-approve"]')).toBeNull();
    });

    it('keeps a crew-accepted row final inside a scoped list (AC6, D-35)', () => {
        const { getByTestId } = mount('ph_summary_2');

        expect(getByTestId('finding-f-sum2-auto-final').textContent).toBe(CREW_ACCEPTED_NOTICE);
        // An `approved` row the AUTHOR accepted is not final, so it prints no such sentence, and the sibling
        // instance's rows are not on this screen to print one either.
        expect(document.querySelector('[data-testid="finding-f-sum2-second-final"]')).toBeNull();
        expect(document.querySelector('[data-testid="finding-f-sum1-confirmed-final"]')).toBeNull();
    });

    it('renders no verdict control at all when the shell binds no verb', () => {
        const { container } = mount('ph_summary_2', false);

        expect(container.querySelectorAll('[data-testid^="finding-f-sum2-"][data-testid$="-approve"]').length).toBe(0);
        // The scope is a LIST rule, not a verb rule: the rows are still there without the buttons.
        expect(findingRows(container)).toHaveLength(5);
    });
});

describe('PlotlineChapters — the chapter rows and their batch count follow the focused instance (U4, AC2)', () => {
    function mount(props: { phraseId?: string | null } = {}) {
        const { actions } = fixtureActions();

        // THE PROP IS THE CONTRACT HERE. `StoryView` computes the instance off
        // `story-contract.focusedPhraseInstanceId(view, active.panel)` and threads it down (`StoryView.tsx:580` and
        // the classic lane at 619), so this render holds the VIEW still and moves only the prop — which is what
        // proves the pane scopes by the row the frame is standing on rather than by whatever the rail says.
        return render(
            <PlotlineChapters
                view={framedView('ph_summary_2')}
                actions={actions}
                paused={false}
                liveRuns={1}
                killedRuns={0}
                {...(props.phraseId === undefined ? {} : { phraseId: props.phraseId })}
            />
        );
    }

    it('counts only the focused instance’s confirmed rows on the batch button', () => {
        mount({ phraseId: 'ph_summary_2' });

        // 3 = `f-sum2-confirmed` + `f-sum2-second` + the unattributed `f-legacy` — the rows the Author is looking
        // at. `f-sum1-confirmed` also names chapter 1 and is also `confirmed`, and it is NOT in this number: the
        // click approves what is printed above the button, which is the promise D-78 corrected the wording for.
        expect(batchButtons()).toEqual(['Approve this chapter\u2019s findings \u2014 3']);
        expect(document.querySelector('[data-testid="chapter-finding-f-sum1-confirmed-approve"]')).toBeNull();
        expect(document.querySelector('[data-testid="chapter-finding-f-sum2-open-actions"]')).not.toBeNull();
    });

    it('counts the other instance’s two confirmed rows when the frame stands on that instance', () => {
        mount({ phraseId: 'ph_summary_1' });

        expect(batchButtons()).toEqual(['Approve this chapter\u2019s findings \u2014 2']);
        expect(document.querySelector('[data-testid="chapter-finding-f-sum2-second-approve"]')).toBeNull();
        expect(document.querySelector('[data-testid="chapter-finding-f-sum1-confirmed-approve"]')).not.toBeNull();
    });

    it('counts every instance’s rows when the frame cannot say which instance it is (AC1 fallback)', () => {
        mount();

        // The pre-U4 answer for the classic lane and for a book with no instance read: all four confirmed rows
        // that name this chapter, and the pane lists all four above the button.
        expect(batchButtons()).toEqual(['Approve this chapter\u2019s findings \u2014 4']);
        expect(document.querySelector('[data-testid="chapter-finding-f-sum1-confirmed-approve"]')).not.toBeNull();
        expect(document.querySelector('[data-testid="chapter-finding-f-sum2-second-approve"]')).not.toBeNull();
    });
});
