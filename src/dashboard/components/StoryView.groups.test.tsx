// R6 / U1-U3 + U6 — the content column's routing between the TWO Summary surfaces.
//
// `StoryView.test.tsx` pins the phrase redesign's routing for a sampling book. This file pins the other
// half: which surface a GROUP-managed book gets, and what the group selection does to the rest of the
// column. The distinction is the acceptance criterion — a grouped book must not be shown the sampler's
// round (its numbers were never produced), and a sampling book must not be shown five groups it does not
// have. Neither pane carries a branch for the other; `StoryView` chooses, on `story.summary_mode`.
//
// T13 adds the second block: the Accept control on a grouped book. `story-contract` and `story-nav` pin the
// gate and the rail's agreement; this file pins the two halves only a render can prove — the button is
// actually live over the findings and tasks the accept clears, and the confirmation tells the Author what the
// click does with them (and with Phrase 2) before it is confirmed.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { StoryView } from './StoryView';
import { lockCheck } from './story-contract';
import { fixtureActions, fixtureIdeas, fixturePhrase, fixturePhraseInstances, fixtureView } from '../testing/story-fixtures';
import { groupedPhraseView, reviewedPhraseView } from '../testing/shell-fakes';
import { NOW } from '../testing/story-fixtures';
import type { PhraseView } from '../api';
import type { StoryViewData } from './story-contract';
// U-25 — the Seed row's ref, imported rather than spelled, so the test pins the SAME token the rail emits.
import { phraseSeedRef } from './story-nav';

/**
 * A grouped book in phase ①, Goal passing, no open stage of the round: the frame the phase gate is asked in
 * to render, so a test can tell "the gate is gone" from "the gate had no reason to be there".
 */
function groupedView(phrase: PhraseView = fixturePhrase()) {
    const view = fixtureView({ phrase });

    return {
        ...view,
        story: {
            ...view.story,
            phase: 'summary' as const,
            summary_locked: false,
            status: 'ready' as const,
            pending_kind: 'none' as const,
            status_reason: undefined
        },
        goal: { ...view.goal, failing: [], phase_progress: '4/4' },
        ideas: []
    };
}

/** The same book before the phrase read lands: the Story row says `groups`, the rows have not arrived. */
function pendingGroupedView() {
    const view = groupedView();

    return { ...view, phrase: undefined };
}

/** A sampling book in phase ① — the surface this workspace shipped, which the redesign leaves alone. */
function samplingView() {
    const view = fixtureView();

    return {
        ...view,
        story: {
            ...view.story,
            phase: 'summary' as const,
            summary_locked: false,
            status: 'ready' as const,
            pending_kind: 'none' as const,
            status_reason: undefined
        }
    };
}

function renderView(props: Partial<Parameters<typeof StoryView>[0]> = {}, view: StoryViewData = groupedView()) {
    const harness = fixtureActions();

    return {
        ...harness,
        ...render(<StoryView view={view} actions={harness.actions} now={NOW} {...props} />)
    };
}

describe('StoryView — a group-managed book gets the grouped Overview, not the round (U1, U3)', () => {
    it('renders the Overview pane and none of the sampler’s ledger', () => {
        const { container } = renderView();

        expect(screen.getByTestId('summary-overview')).toBeTruthy();
        expect(container.querySelectorAll('.sv-group-row')).toHaveLength(5);
        // The sampling surface is absent in both shapes it takes: the revision ledger and the dials.
        expect(container.querySelector('.sv-summary-revisions')).toBeNull();
        expect(container.querySelector('.sv-summary-dials')).toBeNull();
        // WORKSPACE (2026-11-29) — the number-input sweep used to be a whole-page claim, and the Summary pane now
        // legitimately holds one: the auto-approve threshold inside that phrase's own Requirements pane (the Goals
        // folder moved into the phrases). Scoped to the Summary surface, the claim is exactly what it was: the
        // sampler's dials are not on screen.
        expect(container.querySelectorAll('.sv-summary input[type="number"]')).toHaveLength(0);
        expect(container.querySelector('[data-testid="requirements-pane"]')).toBeTruthy();
        // …and the verb the sampler needed is gone from the gate under it (U3).
        expect(screen.queryByRole('button', { name: 'Request another revision round' })).toBeNull();
    });

    it("hands the Overview the action object, so the Author's choose is a live verb (D-68)", () => {
        // The pane's Choose button is enabled only when `actions.chooseReviewedSummary` exists — so this is
        // the one place that can tell "the shell bound the verb" from "the pane rendered a dead button".
        // `reviewedPhraseView(…, 'ready')`, not the mid-review fixture: the fixture's reviewed block is
        // `pending`, and a pending book offers no Choose at all (D-67).
        const { calls, container } = renderView({}, groupedView(reviewedPhraseView('s1', 'ready')));
        const submit = container.querySelector('[data-testid="reviewed-choose-submit"]') as HTMLButtonElement;

        expect(submit.disabled).toBe(false);

        // Clicking arms the confirmation step first; only the confirm reaches the verb (D-68).
        fireEvent.click(submit);
        fireEvent.click(screen.getByTestId('reviewed-choose-confirm'));

        expect(calls.chooseReviewedSummary).toEqual([['s1']]);
    });

    it('leaves the choose bound to nothing when the shell hands down no actions, and the pane says so', () => {
        const { container } = render(
            <StoryView view={groupedView(reviewedPhraseView('s1', 'ready'))} actions={undefined} now={NOW} />
        );
        const submit = container.querySelector('[data-testid="reviewed-choose-submit"]') as HTMLButtonElement;

        expect(submit.disabled).toBe(true);
        expect(submit.getAttribute('title')).toBe('The reviewed-Summary choose route is not available in this shell.');
    });

    it('keeps the phase gate on the Overview only, and only once (U5)', () => {
        const view = groupedView();
        const { container } = renderView({}, view);

        expect(container.querySelectorAll('.sv-phase-controls')).toHaveLength(1);
        // The gate is the Author's sign-off, so its control is on screen where the Overview is. Its reasons are
        // the crew's bar and live on `lockCheck`; the control itself prints no requirement list.
        expect(container.querySelector('.sv-lock-block')).toBeTruthy();
        expect(lockCheck(view).reasons).toContain(
            '1 Summary group still unwritten (Ending) — an unwritten group is not part of the Overview yet (R1)'
        );
        expect(lockCheck(view).reasons).toContain(
            'the Writer is rewriting Theme right now — the text on screen is about to move (R4)'
        );
        expect(container.textContent).not.toContain('still in this round');
    });

    it('shows its own loading line while the phrase read is in flight, with no groups invented (U6)', () => {
        const { container } = renderView({}, pendingGroupedView());

        expect(screen.getByTestId('summary-overview-pending')).toBeTruthy();
        expect(container.querySelector('.sv-group-rows')).toBeNull();
        expect(container.querySelector('.sv-summary-revisions')).toBeNull();
    });

    it('leaves a sampling book on the round, with its verbs intact (U1)', () => {
        const { container } = renderView({}, samplingView());

        expect(screen.queryByTestId('summary-overview')).toBeNull();
        expect(container.querySelector('.sv-summary-revisions')).toBeTruthy();
        // The one verb the sampler's round still needs is still there for the book that runs the sampler.
        expect(screen.getByRole('button', { name: 'Request another revision round' })).toBeTruthy();
        expect(container.textContent).not.toContain('Summary group still unwritten');
    });

    it('prints the sampler’s round number for a sampling book, and never for a grouped one (U3)', () => {
        const sampling = {
            ...samplingView(),
            sampling: { round: 3, active_round: 4, history: [] }
        };
        const { container: samplingPane } = renderView({}, sampling);

        expect(samplingPane.querySelector('.sv-story-sampling')?.textContent).toBe('Sampling round 3');

        const grouped = { ...groupedView(), sampling: { round: 3, active_round: 4, history: [] } };
        const { container: groupedPane } = renderView({}, grouped);

        // The loop writes five groups; a round number over its Overview would be a number the engine
        // never produced.
        expect(groupedPane.querySelector('.sv-story-sampling')).toBeNull();
    });
});

// ---------------------------------------------------------------------------
// T13 / R2 — THE ACCEPT'S BAR, on the surface the Author presses.
//
// `story-contract.groups.test.ts` pins the rule and `story-nav.groups.test.ts` pins the rail's agreement; this
// block pins the two things only a render can prove: the control is actually enabled over the leftovers the
// accept clears, and the sentence under it names them BEFORE the click. The reported state was a greyed button
// with two bullets about findings and tasks that the accept itself voids and closes.
//
// U1 (2026-11-29) TOOK THE REMAINING WAITS OFF THE BUTTON TOO. Every case below now pins `disabled:false`: the
// crew's requirements (an unwritten group, a Writer mid-pass, an undecided Idea, the Goal) are what the sweep and
// the rail's tick wait on, and the Author's sign-off is the Author's act. The strings did not change — a click
// made without reading them is the defect, not the reading.
// ---------------------------------------------------------------------------
describe('StoryView — the Accept control is live on every Summary, and states the crew’s waits under it (T13, R2, U1)', () => {
    /** One finding row, in the shape the phrase read sends it. */
    const openFinding = (
        id: string,
        cost: 'critical' | 'major' | 'minor' = 'critical',
        state: 'unconfirmed' | 'confirmed' | 'approved' | 'disputed' | 'fixed' | 'discarded' = 'confirmed'
    ) => ({
        id,
        title: 'the Ending contradicts the promise it opens on',
        cost,
        kind: 'issue' as const,
        state,
        seen_count: 1,
        group_refs: ['grp-tone'],
        unscoped: false,
        targeted: ['grp-tone'],
        resolved: [],
        missing: ['grp-tone'],
        resolved_all: false
    });

    /** One queue row. `wontfix` is settled work, and the copy must not promise to close it twice. */
    const openTask = (id: string, state: 'open' | 'claimed' | 'blocked' | 'done' | 'wontfix' = 'open') => ({
        id,
        title: 'close out the tone the premise implies',
        state,
        owner_role: 'writer',
        attempts: 0,
        finding_ref: null
    });

    /** A reviewed state, with the leftovers the accept clears written over the read's own rows. */
    function reviewedWith(
        state: 'pending' | 'ready' | 'chosen' | 'stale' | 'writer_busy',
        findings: ReturnType<typeof openFinding>[] = [],
        tasks: ReturnType<typeof openTask>[] = []
    ) {
        const view = groupedView(reviewedPhraseView('s1', state));

        return { ...view, phrase: { ...view.phrase!, findings, tasks } };
    }

    /** The gate's confirm sentence, spelled once so a reword names the case. The sentence is read on the button's
     *  `title` and again inside the confirmation — never printed as a paragraph under the control. */
    const CLEAN_STATEMENT =
        'Accepting the final Summary makes it read-only for every agent (P5, L-30), closes this phase\u2019s internal proposals in the same commit (D-36)' +
        ', and signs off this phrase only — Plotlines starts when you press its own Start, from the compiled Summary or a Seed of your own (D-72).';

    it('is live over open findings and open tasks, and says what the click does with them (AC1, AC6)', async () => {
        const view = reviewedWith(
            'ready',
            [openFinding('f-crit'), openFinding('f-major', 'major')],
            [openTask('t-open'), openTask('t-claimed', 'claimed'), openTask('t-wontfix', 'wontfix')]
        );
        const harness = fixtureActions();

        const { container } = render(
            <StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />
        );

        const lock = container.querySelector('.sv-lock-button') as HTMLButtonElement;

        expect(lock.disabled).toBe(false);
        // Nothing blocks, so no reason list is rendered at all.
        expect(document.querySelector('.sv-lock-reasons')).toBeNull();
        // AC6 — the leftovers are counted in the gate's own sentence, from the rows it already read: two blocking
        // findings, and TWO tasks (the `wontfix` row is settled, so it is not offered as work the accept still
        // closes). The sentence is the button's `title` and the confirmation's text, not body copy.
        expect(lock.getAttribute('title')).toBe(
            'Accepting the final Summary makes it read-only for every agent (P5, L-30), closes this phase\u2019s internal proposals in the same commit (D-36)' +
                ', voids 2 open findings on the Summary phrase, closes 2 open tasks in the queue as wontfix,' +
                ' and signs off this phrase only — Plotlines starts when you press its own Start, from the compiled Summary or a Seed of your own (D-72).'
        );
        expect(document.querySelector('.sv-lock-statement')).toBeNull();
        // The label is the promise the sentence spells out, and it is still the grouped book's verb.
        expect(lock.textContent).toBe('Accept final Summary');

        // And the press is the one verb the desk bound: the lock route, no argument, phase from the record
        // (§6.3a) — behind the ask-once confirm (L-32), which prints the SAME sentence it just showed.
        fireEvent.click(lock);

        expect((container.querySelector('.sv-confirm-text') as HTMLElement).textContent).toBe(
            lock.getAttribute('title')
        );
        expect(harness.calls.lockPhase).toBeUndefined();

        fireEvent.click(container.querySelector('.sv-confirm-yes') as HTMLButtonElement);

        expect(harness.calls.lockPhase).toEqual([['s1']]);
    });

    it('names what the click closes and what it leaves, so the line cannot overstate (U-16)', () => {
        // THE MISMATCH, on the surface the Author reads. The accept's commit sweeps `open` + `claimed` and
        // reports that number as `lock_receipt.wontfixed_tasks`; `blocked` is the crew's question to the
        // Author, so the sweep skips it. The line used to count the whole queue and promise to close all of it,
        // so a book with a blocked row read "closes 3 open tasks" over a receipt saying 2. `done` and
        // `wontfix` are settled and belong to neither clause. THE GATE IS UNTOUCHED: none of these rows is a
        // blocker (D-78), which is what `lock.disabled` pins here on a book carrying all five states.
        const view = reviewedWith(
            'ready',
            [openFinding('f-issue')],
            [
                openTask('t-open'),
                openTask('t-claimed', 'claimed'),
                openTask('t-blocked', 'blocked'),
                openTask('t-done', 'done'),
                openTask('t-wontfix', 'wontfix')
            ]
        );
        const harness = fixtureActions();

        const { container } = render(
            <StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />
        );

        const lock = container.querySelector('.sv-lock-button') as HTMLButtonElement;

        expect(lock.disabled).toBe(false);
        expect(container.querySelector('.sv-lock-reasons')).toBeNull();
        // Every clause, spelled once: 2 swept, 1 left, and the two settled rows named by neither.
        expect(lock.getAttribute('title')).toBe(
            'Accepting the final Summary makes it read-only for every agent (P5, L-30), closes this phase\u2019s internal proposals in the same commit (D-36)' +
                ', voids 1 open finding on the Summary phrase, closes 2 open tasks in the queue as wontfix,' +
                ' leaves 1 blocked task for you, and signs off this phrase only — Plotlines starts when you press its own Start, from the compiled Summary or a Seed of your own (D-72).'
        );
        // THE OVERSTATEMENT IS GONE by construction: the queue is 3 open rows wide and the read carries 5, and
        // the "closes" clause may not borrow either number.
        expect(lock.getAttribute('title')).not.toContain('closes 3 open tasks');
        expect(lock.getAttribute('title')).not.toContain('closes 5 open tasks');
        // The confirm repeats the SAME line, so the number cannot drift between the desk and the ask.
        fireEvent.click(lock);

        expect((container.querySelector('.sv-confirm-text') as HTMLElement).textContent).toBe(
            lock.getAttribute('title')
        );

        fireEvent.click(container.querySelector('.sv-confirm-yes') as HTMLButtonElement);

        expect(harness.calls.lockPhase).toEqual([['s1']]);
    });

    it('counts the `disputed` row the accept discards, which the review band never counted (D-78, D-33c)', () => {
        // THE DEFECT, on the surface the Author reads. The clause under the control used to carry the Overview's
        // REVIEW band (`OPEN_PHRASE_FINDING_STATES` — `unconfirmed`/`confirmed`/`approved`, the wire's
        // `review.open_findings`), while the act it describes is `phrase/locks.ts:voidFindingsOnLock` over
        // `VOIDABLE_FINDING_STATES`, which discards `disputed` as well: D-33c reads a dispute as a live claim
        // about text that has just stopped being writable. Verified live — a book the desk booked as 3 while
        // `lock_receipt.voided_findings` answered 4. `fixed` and `discarded` are terminal in §4.10 and belong to
        // neither number, and the cost bar is a third number again (the `minor` note below is voided, not blocking).
        const view = reviewedWith('ready', [
            openFinding('f-unconf', 'major', 'unconfirmed'),
            openFinding('f-conf'),
            openFinding('f-appr', 'minor', 'approved'),
            openFinding('f-disp', 'major', 'disputed'),
            openFinding('f-fixed', 'critical', 'fixed'),
            openFinding('f-disc', 'critical', 'discarded')
        ]);

        render(<StoryView view={view} actions={fixtureActions().actions} now={NOW} selection={{ panel: 'summary' }} />);

        const lock = document.querySelector('.sv-lock-button') as HTMLButtonElement;
        const statement = lock.getAttribute('title') ?? '';

        // None of these rows is a wait (D-78 / L-36) — a `disputed` row least of all, since the rail files it as
        // archived (U5) — so the control is live and the count is the sentence's.
        expect(lock.disabled).toBe(false);
        expect(statement).toBe(
            'Accepting the final Summary makes it read-only for every agent (P5, L-30), closes this phase\u2019s internal proposals in the same commit (D-36)' +
                ', voids 4 open findings on the Summary phrase, and signs off this phrase only — Plotlines starts when you press its own Start, from the compiled Summary or a Seed of your own (D-72).'
        );
        // THE NUMBER THE OLD COPY PRINTED (the three-state band), and the every-row-in-the-read number it never
        // could: the clause books what the click discards, which is neither.
        expect(statement).not.toContain('voids 3 open findings');
        expect(statement).not.toContain('voids 6 open findings');
    });

    it('is live on the Summary the Author chose, and on the one reviewed past it (D-68)', () => {
        for (const state of ['chosen', 'stale'] as const) {
            const { container } = render(
                <StoryView view={reviewedWith(state)} actions={fixtureActions().actions} now={NOW} />
            );
            const lock = container.querySelector('.sv-lock-button') as HTMLButtonElement;

            expect(lock.disabled, state).toBe(false);
            expect(container.querySelector('.sv-lock-reasons'), state).toBeNull();
            // No leftovers on these books, so the sentence states only the acts that really happen.
            expect(lock.getAttribute('title'), state).toBe(CLEAN_STATEMENT);
        }
    });

    it('is live when there is no clean Summary to accept (AC3, U1)', () => {
        // The screenshot's shape, inverted: the control is LIVE, but the gate still carries the selection's own gap —
        // not the open finding the read also carries, and not the queue. U1 (2026-11-29): "no clean Summary yet"
        // is what the crew's selection cannot yet produce; it was never a limit on the Author's act, and the
        // route takes the sign-off over it.
        const view = reviewedWith('pending', [openFinding('f-issue', 'major')], [openTask('t-open')]);

        render(<StoryView view={view} actions={fixtureActions().actions} now={NOW} selection={{ panel: 'summary' }} />);

        const lock = screen.getByRole('button', { name: 'Accept final Summary' }) as HTMLButtonElement;

        expect(lock.disabled).toBe(false);
        expect(lockCheck(view).reasons).toEqual([
            'no clean Summary to accept yet — Promise: has open issues; Theme: nothing written yet; Tone: awaiting a clean pass'
        ]);
        expect(document.querySelector('.sv-lock-reasons')).toBeNull();
        expect(document.querySelector('[data-testid="lock-advice"]')).toBeNull();
        // The finding the read carries is still counted in the sentence.
        expect(lock.getAttribute('title')).toContain(
            'voids 1 open finding on the Summary phrase, closes 1 open task in the queue as wontfix'
        );
    });

    it('stays live while a Writer holds a group (R4, U1)', () => {
        // The requirement R2 could not relax FOR THE CREW: a Writer installing text after the accept writes over
        // a read-only Summary (P5). U1 (2026-11-29) moves that consequence off the button: the Author who clicks
        // and confirms is taking it knowingly, which is what the two-step confirm is for.
        const view = reviewedWith('writer_busy');
        const { container } = render(
            <StoryView view={view} actions={fixtureActions().actions} now={NOW} />
        );
        const lock = container.querySelector('.sv-lock-button') as HTMLButtonElement;

        expect(lock.disabled).toBe(false);
        expect(lockCheck(view).reasons).toEqual([
            'the Writer is rewriting Ending right now — the text on screen is about to move (R4)'
        ]);
        expect(container.querySelector('.sv-lock-reasons')).toBeNull();
    });

    it('prints no warning for an undecided internal proposal over a complete selection, and stays live (IDEAS, 2026-11-29)', () => {
        // IDEAS (2026-11-29) — THIS CASE WAS RENDERED PROOF OF THE TRAY LINE. It used to assert the block under the
        // Accept read exactly "1 Idea still in the tray — each must be selected, discarded, or deferred first
        // (L-7a)", on the strength of `routes.ts:POST /stories/:id/lock` refusing over an undecided Idea. The route
        // stopped refusing (C4: `loop/status.ts`'s arms, `engine.ts:lockPhase`'s refusal, and `routes.ts:4180` no
        // longer reads the tray for the ADVISORY either), so the honest frame is the one where the proposal is on
        // the view and the block is not on the screen at all: a warning about a decision nobody is asked to make is
        // the same dead end the tray panel, the rail mark and the queue row were.
        const clean = reviewedWith('ready');
        const [proposal] = fixtureIdeas().filter((idea) => idea.state === 'proposed');
        const withProposal: StoryViewData = {
            ...clean,
            ideas: [{ ...proposal, id: 'i-here', phase: 'summary' as const }]
        };

        const { container } = render(<StoryView view={withProposal} actions={fixtureActions().actions} now={NOW} />);
        const lock = container.querySelector('.sv-lock-button') as HTMLButtonElement;

        expect(lock.disabled).toBe(false);
        expect(container.querySelectorAll('.sv-lock-reasons li')).toHaveLength(0);
        expect(container.querySelector('.sv-lock-reasons')).toBeNull();
        // THE SCREEN SAID IT ALL, both ways: the same book without the row renders the identical control block, so
        // the internal proposal contributes no clause that could later be filtered out of view.
        const without = render(<StoryView view={clean} actions={fixtureActions().actions} now={NOW} />);

        expect(without.container.querySelector('.sv-phase-controls')?.textContent).toBe(
            container.querySelector('.sv-phase-controls')?.textContent
        );
    });
});

describe('StoryView — the rail’s group ref opens that group and closes the Overview (U2)', () => {
    it('renders one group pane, addressed by the ref’s uuid', () => {
        const { container } = renderView({ selection: { panel: 'summary', ref: 'summary-group:grp-promise' } });

        expect(screen.getByTestId('group-pane-promise')).toBeTruthy();
        expect(screen.getByTestId('group-title').textContent).toBe('Promise');
        expect(screen.queryByTestId('summary-overview')).toBeNull();
        // The gate belongs to the Summary as a whole, so a group's pane does not carry it.
        expect(container.querySelector('.sv-phase-controls')).toBeNull();
        // WORKSPACE (2026-11-30) — and neither does it carry the phrase's Requirements: the bar answers for the
        // Summary, not for the one group (Premise, Promise, Theme, …) the Author opened.
        expect(container.querySelector('[data-testid="requirements-pane"]')).toBeNull();
        // …and no other phrase or folder crept in with it.
        expect(container.querySelector('.sv-ideas')).toBeNull();
        expect(container.querySelector('.sv-chapters')).toBeNull();
        expect(container.querySelector('.sv-summary-revisions')).toBeNull();
    });

    it('follows the uuid across a refetch that delivers the rows in another order (U2)', () => {
        const reversed = groupedView({ ...fixturePhrase(), groups: [...fixturePhrase().groups].reverse() });
        const { rerender, ...first } = renderView(
            { selection: { panel: 'summary', ref: 'summary-group:grp-tone' } },
            reversed
        );

        expect(screen.getByTestId('group-pane-tone')).toBeTruthy();
        expect(screen.getByTestId('group-title').textContent).toBe('Tone');

        // A second read of the same rows, and the pane has not moved.
        rerender(
            <StoryView
                view={groupedView({ ...fixturePhrase(), groups: [...fixturePhrase().groups].reverse() })}
                actions={first.actions}
                now={NOW}
                selection={{ panel: 'summary', ref: 'summary-group:grp-tone' }}
            />
        );
        expect(screen.getByTestId('group-title').textContent).toBe('Tone');
    });

    it('falls back to the Overview when the ref names a group this book does not have (U6)', () => {
        // The selection is what the rail was holding; the read says the group is gone (a re-import, or the
        // book switched back to `sampling`). The Author lands on the Overview, not on an empty pane.
        const { container } = renderView({ selection: { panel: 'summary', ref: 'summary-group:grp-retired' } });

        expect(screen.getByTestId('summary-overview')).toBeTruthy();
        expect(screen.queryByTestId('group-pane-stale')).toBeNull();
        expect(container.querySelector('.sv-group-row')).toBeTruthy();
    });

    it('falls back on a story switch, in the same frame the new book arrives (U6)', () => {
        const first = groupedView();
        const { rerender, ...harness } = renderView(
            { selection: { panel: 'summary', ref: 'summary-group:grp-tone' } },
            first
        );

        expect(screen.getByTestId('group-pane-tone')).toBeTruthy();

        // The new book's groups carry different ids — as two real books' always do.
        const otherBook: PhraseView = {
            ...groupedPhraseView('s2'),
            groups: groupedPhraseView('s2').groups.map((group) => ({ ...group, id: `${group.key}-of-s2` }))
        };

        rerender(
            <StoryView
                view={groupedView(otherBook)}
                actions={harness.actions}
                now={NOW}
                selection={{ panel: 'summary', ref: 'summary-group:grp-tone' }}
            />
        );

        expect(screen.getByTestId('summary-overview')).toBeTruthy();
        expect(screen.queryByTestId('group-pane-tone')).toBeNull();
    });

    it('holds the selection while the rows have not arrived, and shows one honest loading line (U6)', () => {
        // Before the read lands the dashboard cannot tell a deleted group from an unseen one, so the rail
        // keeps its selection (`story-nav.ts:selectionExists`) and the column resolves the ref to nothing.
        // The Overview's loading line is the single sentence that is true in both readings; the group pane's
        // own pending state is the same sentence for a pane handed an unresolved read directly.
        const { container } = renderView(
            { selection: { panel: 'summary', ref: 'summary-group:grp-promise' } },
            pendingGroupedView()
        );

        expect(screen.getByTestId('summary-overview-pending')).toBeTruthy();
        expect(container.querySelector('.sv-group-rows')).toBeNull();
        expect(screen.queryByTestId('group-pane-promise')).toBeNull();
        expect(screen.queryByTestId('group-pane-stale')).toBeNull();
    });

    it('sends the same selection object a rail click would, so the two cannot drift (U2)', () => {
        const onSelect = vi.fn();

        renderView({ onSelect });

        const themeRow = document.querySelector('[data-testid="summary-group-theme"] button') as HTMLButtonElement;
        themeRow.click();

        expect(onSelect).toHaveBeenLastCalledWith({ panel: 'summary', ref: 'summary-group:grp-theme' });
    });
});

describe('StoryView — the folders still route as they did (U1), and the Seed routes as a phrase child (U-25)', () => {
    it('routes the workspace destination to its own pane, with no Summary surface beside it', () => {
        // WORKSPACE (2026-11-29) — this case used to click the `ideas` folder; the Ideas, Continuity and Digest
        // folders are gone with the folder rail (the queue is where an Idea gets decided, and the digest and the
        // ledger had no workspace-scoped meaning). The one destination the rail still carries beside the three
        // phrases is the workspace's own Settings, and the routing promise is unchanged: one pane per selection,
        // and none of the Summary surface next to it.
        const { container } = renderView({ selection: { panel: 'settings' } });

        expect(container.querySelector('.sv-settings')).toBeTruthy();
        expect(screen.queryByTestId('summary-overview')).toBeNull();
        expect(container.querySelector('.sv-summary-revisions')).toBeNull();
    });

    it('routes the Seed to its own pane, grouped book or not (U-25, R2)', () => {
        // U-25 — the Seed is a Phrase ① child: `{panel:'summary', ref: phraseSeedRef()}`. The routing promise is the
        // one this file has always pinned: opening the Seed leaves NO Summary surface in the column — not the
        // compiled Overview, not a group pane, not a group row — because the Author is reading the phrase's input.
        const { container } = renderView({ selection: { panel: 'summary', ref: phraseSeedRef() } });

        // R2 (2026-12-02) — the pane is the Seed leaf; `.sv-seed-pane` (the origin sheet's own class) is no longer
        // rendered on the unstarted form, so the routing pin addresses the leaf itself.
        expect(screen.getByTestId('phrase-seed-pane')).toBeTruthy();
        expect(container.querySelector('.sv-seed-pane')).toBeNull();
        expect(screen.queryByTestId('summary-overview')).toBeNull();
        expect(screen.queryByTestId('group-pane-promise')).toBeNull();
        expect(container.querySelector('.sv-group-row')).toBeNull();

        // The same route on a book that is NOT group-managed: a sampling Story's Seed row opens the same pane, and
        // the sampler's round goes with the Summary surface.
        const classic = renderView({ selection: { panel: 'summary', ref: phraseSeedRef() } }, samplingView());

        expect(classic.container.querySelector('[data-testid="phrase-seed-pane"]')).toBeTruthy();
        expect(classic.container.querySelector('.sv-seed-pane')).toBeNull();
        expect(classic.container.querySelector('.sv-summary')).toBeNull();
    });
});

// T11 (2026-11-30) — THE OVERVIEW'S HEADING, PROVEN ON THE MOUNTED SURFACE.
//
// The pane-level pin (`SummaryOverviewPane.test.tsx`) cannot see the wiring: what was wrong was that
// `StoryView.tsx:428` mounted a pane whose heading was a hardcoded `Summary`, so the rail row above read the
// focused instance and the pane under it read the kind's catalog title. This block presses the same fact from the
// shell's side, on the frame the rail actually hands down — the phrase instances plus the focus — and it is the
// counterpart of the T10 block at `StoryView.test.tsx:162` for the sampling round.
describe('StoryView — the grouped Overview titles itself after the phrase rule, not after the catalog (T11)', () => {
    /** The grouped book, framed with the rail's instance rows and one focused row. */
    function framed(activePhraseId: string | null) {
        return { ...groupedView(), phraseInstances: fixturePhraseInstances(), activePhraseId };
    }

    /** The Overview's own heading — scoped to the pane, so the handoff card's title is never the match. */
    const overviewTitle = (container: HTMLElement) =>
        container.querySelector('[data-testid="summary-overview"] .sv-pane-title')?.textContent;

    it('titles the Overview after the instance the frame focuses', () => {
        const { container } = renderView({ selection: { panel: 'summary' } }, framed('ph_summary_2'));

        expect(overviewTitle(container)).toBe('Summary 2');
    });

    it('titles the Overview after the phrase ID with no focused row, never `Summary`', () => {
        const { container } = renderView({ selection: { panel: 'summary' } }, framed(null));

        expect(overviewTitle(container)).toBe('summary');
    });

    it('follows the focused ROW across two Summaries of one kind', () => {
        const first = renderView({ selection: { panel: 'summary' } }, framed('ph_summary_1'));

        expect(overviewTitle(first.container)).toBe('Summary 1');

        const second = renderView({ selection: { panel: 'summary' } }, framed('ph_summary_2'));

        expect(overviewTitle(second.container)).toBe('Summary 2');
    });
});
