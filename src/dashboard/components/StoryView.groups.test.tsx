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
import { fixtureActions, fixturePhrase, fixturePhraseInstances, fixtureView } from '../testing/story-fixtures';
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

    it('prints no phase gate on the Overview, and keeps the crew’s waits on the contract (U5, B4)', () => {
        const view = groupedView();
        const { container } = renderView({}, view);

        // B4 — THE PHASE GATE IS GONE, on the grouped Overview and everywhere else. A phrase is signed off per
        // instance (`PhraseInstanceBar` / the rail row), so `story.phase` may not gate a control on this surface.
        expect(container.querySelectorAll('.sv-phase-controls')).toHaveLength(0);
        expect(container.querySelector('.sv-lock-block')).toBeNull();
        expect(container.querySelector('.sv-lock-button')).toBeNull();
        expect(screen.queryByRole('button', { name: 'Accept final Summary' })).toBeNull();
        // The crew's waits are still the CONTRACT's answer — they are what the rail tick and the loop read, even
        // though the Author's sign-off no longer prints them beside a button.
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

    it('leaves a sampling book on the round, and refuses it a phase gate too (U1, B4)', () => {
        const { container } = renderView({}, samplingView());

        // The book runs the sampler, so its round is still the surface…
        expect(screen.queryByTestId('summary-overview')).toBeNull();
        expect(container.querySelector('.sv-summary-revisions')).toBeTruthy();
        // …and the phase verbs that used to ride above it are gone with `PhaseControls` (B4): neither the accept
        // nor the revise press was ever the sampler's own route.
        expect(screen.queryByRole('button', { name: 'Request another revision round' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'Accept final Summary' })).toBeNull();
        expect(container.querySelector('.sv-phase-controls')).toBeNull();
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
// B4 (2026-12-02) — THE PHASE ACCEPT IS GONE, AND THE ROW'S OWN SIGN-OFF REPLACES IT.
//
// T13 used to pin the Accept control on the grouped Summary: its live state, the sentence under it and the counts
// it named. `PhaseControls` is retired — a phrase signs off per INSTANCE through `POST …/phrases/:phraseId/signoff`
// — so the render-level claim that remains is the absence of that control and the presence of the row's bar.
// ---------------------------------------------------------------------------
describe('StoryView — the phase Accept is gone; the grouped Summary signs off through its row (B4)', () => {
    it('renders no Accept control, and mounts the focused Summary row’s bar instead', () => {
        const view = { ...groupedView(), phraseInstances: fixturePhraseInstances() };
        const harness = fixtureActions();

        render(<StoryView view={view} actions={harness.actions} now={NOW} selection={{ panel: 'summary' }} />);

        // The control T13 was written around is not on screen, and neither is any part of its block.
        expect(screen.queryByRole('button', { name: 'Accept final Summary' })).toBeNull();
        expect(document.querySelector('.sv-phase-controls')).toBeNull();
        expect(document.querySelector('.sv-lock-button')).toBeNull();
        expect(document.querySelector('.sv-lock-block')).toBeNull();

        // THE ROW'S OWN BAR, addressed by the frame's focused Summary row (`ph_summary_1`, signed off in the
        // fixture). Sign off is omitted for the done row; Delete stays, because a signed-off instance is still
        // the Author's to discard.
        expect(screen.getByTestId('phrase-instance-bar').getAttribute('data-phrase-id')).toBe('ph_summary_1');
        expect(screen.getByTestId('phrase-instance-status').textContent).toBe('signed off');
        expect(screen.queryByTestId('phrase-instance-signoff')).toBeNull();

        fireEvent.click(screen.getByTestId('phrase-instance-delete'));
        expect(screen.getByTestId('phrase-instance-delete-confirm').textContent).toContain(
            'Delete Summary 1? This removes only this phrase instance'
        );
        fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

        expect(harness.calls.deletePhraseInstance).toEqual([['s1', 'ph_summary_1']]);
        expect(harness.calls.lockPhase).toBeUndefined();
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
