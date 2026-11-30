// T6 (2026-11-28) — the phase-② accept's NAME, its sentence, and the receipt that reports what the click did.
//
// WHY THE CONTROL GETS ITS OWN SUITE for Phrase ③: the accept is the verb that performs the handoff, and it is the
// only place the desk says in advance what the press does. T4 pinned the phase-① half of that rule (the arrow on the
// button and the sentence under it may not contradict each other, and the receipt prints the route's own reason when
// the handoff did not complete). T6 gives phase ② the same three parts — label, statement, receipt — and one new
// problem the phase-① case never had: THE ACCEPT MOVES THE POINTER. By the frame the phase-② receipt describes,
// `story.phase` is already `chapters` and the lock block that used to hold the notice has stopped rendering, so the
// notice is gated on the RECEIPT'S OWN PHRASE and rendered outside the lock block. A control that silently swallowed
// its own receipt is the "the accept appears to do nothing" defect T4 was written against.
//
// THE PINS:
//   · `Accept final Plotlines` on the CHAPTER-ENTRY lane, plain `Lock phase Plotlines` on the classic
//     lane (T3's pin #4) — an arrow to a phrase the route will not create is the over-promise T4 removed from ①;
//   · phase ③'s sign-off is `status:'completed'` (L-25a): plain lock sentence, no arrow, and NO receipt anywhere;
//   · a receipt prints under the control whose accept it reports, and under that one only;
//   · U1 (2026-11-29) — the accept is ENABLED over every reason `lockCheck` answers, and those reasons print under
//     it as an advice block whose override line says the requirements belong to the crew. The control disables
//     only when the shell binds no verb.
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { PhaseControls } from './story-phase-controls';
import { lockCheck } from './story-contract';
import type { StoryActions, StoryViewData } from './story-contract';
import { fixtureActions, fixtureView } from '../testing/story-fixtures';
import { narrativeDetailView, phraseDetailView } from '../testing/shell-fakes';
import type { PhaseLockReceipt } from '../api';
import type { Story, StoryPhase } from '../../types';

/** A frame with the gate's two standing blockers cleared, so the label and the sentence are what is under test. */
function frame(overrides: Partial<Story> = {}, extra: Partial<StoryViewData> = {}): StoryViewData {
    const base = fixtureView();

    return {
        ...base,
        ...extra,
        story: { ...base.story, ...overrides },
        goal: { ...base.goal, failing: [], phase_progress: '4/4' },
        ideas: []
    };
}

/** Phase ①, unsigned: the fused accept T4 pinned, kept here as the control's unchanged baseline. */
function phaseOne(extra: Partial<StoryViewData> = {}) {
    return frame({ phase: 'summary', summary_locked: false }, extra);
}

/** Phase ②, unsigned, on the chapter-entry lane (the Setting says `groups`). */
function phaseTwoGrouped(extra: Partial<StoryViewData> = {}) {
    return frame({ phase: 'plotlines', plotlines_locked: false, plotlines_mode: 'groups' }, extra);
}

/** Phase ②, unsigned, on the classic lane — the lane with no Narrative phrase to open. */
function phaseTwoClassic(extra: Partial<StoryViewData> = {}) {
    return frame({ phase: 'plotlines', plotlines_locked: false }, extra);
}

/** THE FRAME THE PHASE-② RECEIPT IS ABOUT: the accept landed, so the pointer is in phase 3 and the lock is gone. */
function afterPlotlinesAccept(extra: Partial<StoryViewData> = {}) {
    return frame(
        { phase: 'chapters', plotlines_locked: true, plotlines_mode: 'groups', status: 'ready' },
        {
            phrase_started: { plotlines: true, narrative: false },
            phaseLockReceipt: {
                phase: 'plotlines',
                deleted_ideas: 2,
                next_phase: 'chapters',
                phrase_started: false,
                phrase_start_reason: 'the Narrative phrase row already exists'
            },
            ...extra
        }
    );
}

function renderControls(
    view: StoryViewData,
    options: { showLock?: boolean; acceptPhase?: StoryPhase; actions?: StoryActions } = {}
) {
    // The pinned verb bag by default. The U1 case at the bottom of this file passes a shell that binds NO
    // sign-off verb, because that is the only state that still shuts the accept now the crew's requirements
    // stopped disabling it.
    const actions = options.actions ?? fixtureActions().actions;

    const rendered = render(
        <PhaseControls
            view={view}
            actions={actions}
            lock={lockCheck(view)}
            {...(options.showLock === undefined ? {} : { showLock: options.showLock })}
            {...(options.acceptPhase === undefined ? {} : { acceptPhase: options.acceptPhase })}
        />
    );

    return {
        ...rendered,
        statement: () => rendered.container.querySelector('.sv-lock-statement')?.textContent ?? null
    };
}

/** The lock button's accessible name — the label the Author reads before deciding. */
function lockLabelOf(rendered: { container: HTMLElement }): string | undefined {
    return rendered.container.querySelector('.sv-lock-button')?.textContent ?? undefined;
}

describe('story-phase-controls — the accept names the phrase it opens, on the lane that has one', () => {
    it("keeps phase ①'s fused arrow unconditional (the T4 baseline)", () => {
        const rendered = renderControls(phaseOne());

        expect(lockLabelOf(rendered)).toBe('Accept final Summary');
        expect(rendered.statement()).toContain('and signs off this phrase only — Plotlines starts when you press its own Start, from the compiled Summary or a Seed of your own (D-72).');
    });

    it('names Narrative on the chapter-entry lane, in the same breath as the acts the lock performs', () => {
        const rendered = renderControls(phaseTwoGrouped());

        expect(lockLabelOf(rendered)).toBe('Accept final Plotlines');
        // THE LABEL AND THE SENTENCE AGREE (T4's rule, one phase over): the arrow is the act, and the line spells the
        // act out — including the beat order and the guardrails the prose has to hold.
        expect(rendered.statement()).toBe(
            'Accepting the final plotlines makes every chapter entry propose-only for agents (D-6, L-7), freezes the contract every chapter is measured against (P4), closes this phase’s internal proposals in the same commit (D-36), and signs off this phrase only — Narrative starts when you press its own Start, from the Seed this sign-off composes (the accepted Summary it froze plus every chapter contract: one prose chapter per contract, expanded beat for beat in order and held to its guardrails exactly, each verified by the Critic against that whole Seed) or from a Seed of your own (L-25a / D-72).'
        );
        // A landed Phrase ② read answers the lane question ahead of the Setting, and the control follows it.
        const readSaysGroups = renderControls(phaseTwoClassic(), { acceptPhase: 'plotlines' });

        expect(lockLabelOf(renderControls({ ...phaseTwoClassic(), phraseDetail: phraseDetailView('s1') }))).toBe(
            'Accept final Plotlines'
        );
        expect(readSaysGroups.statement()).toContain('classic lane');
    });

    it("drops the arrow on the classic lane, where the route creates no Narrative row (T3's pin #4)", () => {
        const rendered = renderControls(phaseTwoClassic());

        expect(lockLabelOf(rendered)).toBe('Lock phase Plotlines');
        expect(rendered.statement()).toBe(
            'Accepting the final plotlines makes every plotline propose-only for agents (D-6, L-7), freezes the contract every chapter is measured against (P4), and closes this phase’s internal proposals (D-36). This Story signs its Plotlines on the classic lane, so phase 3 stays the classic chapters pipeline and there is no Narrative phrase for this sign-off to hand over (L-25a).'
        );
        // A `mode:'classic'` read says the same thing: the two witnesses agree, and neither counts rows.
        expect(
            lockLabelOf(
                renderControls({ ...phaseTwoGrouped(), phraseDetail: phraseDetailView('s1', { mode: 'classic' }) })
            )
        ).toBe('Lock phase Plotlines');
    });

    it('keeps the plain lock sentence for phase ③, whose lock IS completion (L-25a)', () => {
        const rendered = renderControls(frame({ phase: 'chapters', plotlines_locked: true, summary_locked: true }));

        expect(lockLabelOf(rendered)).toBe('Lock phase Chapters');
        expect(lockLabelOf(rendered)).not.toContain('→');
        // No Narrative wording on this control either: there is no fourth phrase for an arrow to point at, and the
        // completion surfaces already carry the counts (L-25b).
        expect(rendered.statement()).toBe(
            'Accepting completion locks the chapters exactly as the Summary and plotlines were locked (L-25a), and everything still open is closed with a count on it (L-25b).'
        );
    });
});

describe('story-phase-controls — the receipt prints under the accept it reports, and the phase-② one survives the pointer moving', () => {
    it("prints the phase-② accept's account on the frame the accept made, with the route's reason verbatim", () => {
        // `StoryView` names the phase whose accept this pane offers, because `story.phase` has already moved.
        const rendered = renderControls(afterPlotlinesAccept(), { showLock: false, acceptPhase: 'plotlines' });

        // THE LOCK BLOCK IS GONE on this frame (`showLock:false`), and the receipt still prints — the whole reason the
        // notice sits outside the block.
        expect(rendered.container.querySelector('.sv-lock-block')).toBeNull();
        expect(rendered.container.querySelectorAll('[data-testid="phase-lock-receipt"]')).toHaveLength(1);
        expect(screen.getByTestId('phase-lock-receipt').textContent).toBe(
            'The accept landed: the plotlines are signed off, and Narrative did not open — the Narrative phrase row already exists. ' +
                'It closed 2 internal proposals. “Open Narrative from the Summary and contracts” on the Narrative pane is the verb that finishes the handoff (L-25a / D-72).'
        );
        expect(screen.getByTestId('phase-lock-receipt').getAttribute('class')).toBe('sv-lock-receipt');
    });

    it('names the classic lane when the verb it would otherwise offer is one this book never had', () => {
        const classic = frame(
            { phase: 'chapters', plotlines_locked: true, status: 'ready' },
            {
                phrase_started: { plotlines: true, narrative: false },
                phaseLockReceipt: {
                    phase: 'plotlines',
                    deleted_ideas: 0,
                    next_phase: 'chapters',
                    phrase_started: false,
                    phrase_start_reason: 'this Story has no chapter contracts to open Narrative from'
                }
            }
        );

        renderControls(classic, { showLock: false, acceptPhase: 'plotlines' });

        expect(screen.getByTestId('phase-lock-receipt').textContent).toBe(
            'The accept landed: the plotlines are signed off, and Narrative did not open — this Story has no chapter contracts to open Narrative from. ' +
                'It voided no findings, closed no tasks and swept no internal proposals. This Story signs its Plotlines on the classic lane, so phase 3 stays the classic chapters pipeline and no Narrative start is owed (L-25a).'
        );
    });

    it('stays silent once Narrative is open, because the prose pane under the Author is the report', () => {
        const rendered = renderControls(
            afterPlotlinesAccept({ phrase_started: { plotlines: true, narrative: true } }),
            {
                showLock: false,
                acceptPhase: 'plotlines'
            }
        );

        expect(rendered.container.querySelector('[data-testid="phase-lock-receipt"]')).toBeNull();
        // A landed prose read is the other proof of the same fact, and it answers without a projection frame.
        const readLanded = renderControls(afterPlotlinesAccept({ narrativeDetail: narrativeDetailView('s1') }), {
            showLock: false,
            acceptPhase: 'plotlines'
        });

        expect(readLanded.container.querySelector('[data-testid="phase-lock-receipt"]')).toBeNull();
    });

    it('reports only ITS OWN accept — every other receipt belongs to another pane', () => {
        // THE PHASE-③ PANE, same frame: it did not press the plotlines accept, so it says nothing. Without this gate
        // the notice would print on whichever pane happened to be open, which is the two-accounts-of-one-act defect.
        const phaseThree = renderControls(afterPlotlinesAccept(), { showLock: false });

        expect(phaseThree.container.querySelector('[data-testid="phase-lock-receipt"]')).toBeNull();

        // A SUMMARY receipt on the phase-② pane: the leg decides, not the pane, and this leg belongs to Phase ①'s
        // control. `lockOpensPhrase`'s test pins the landing half of the same rule.
        const summaryOnPlotlinePane = renderControls(
            frame({ phase: 'plotlines', plotlines_locked: true, plotlines_mode: 'groups' }, {
                phaseLockReceipt: {
                    phase: 'summary',
                    deleted_ideas: 1,
                    voided_findings: 2,
                    wontfixed_tasks: 0,
                    next_phase: 'plotlines',
                    phrase_started: false,
                    phrase_start_reason: 'the Summary was already signed'
                }
            } as Partial<StoryViewData>),
            { acceptPhase: 'plotlines' }
        );

        expect(summaryOnPlotlinePane.container.querySelector('[data-testid="phase-lock-receipt"]')).toBeNull();

        // Phase ③'s receipt is the third case: its lock IS completion, so there is no next phrase to account for.
        const chaptersReceipt: PhaseLockReceipt = {
            phase: 'chapters',
            deleted_ideas: 0,
            next_phase: null,
            phrase_started: false,
            phrase_start_reason: ''
        };
        const phaseThreeReceipt = renderControls(
            frame(
                { phase: 'chapters', plotlines_locked: true, status: 'ready' },
                { phaseLockReceipt: chaptersReceipt }
            ),
            { showLock: false, acceptPhase: 'chapters' }
        );

        expect(phaseThreeReceipt.container.querySelector('[data-testid="phase-lock-receipt"]')).toBeNull();

        // NO RECEIPT ON THE FRAME AT ALL: the desk invents no account of a lock the Author never pressed.
        const noReceipt = renderControls(phaseTwoGrouped());

        expect(noReceipt.container.querySelector('[data-testid="phase-lock-receipt"]')).toBeNull();
    });

    it('keeps the phase-① receipt where T4 pinned it, under the Summary accept, with the handoff card named', () => {
        const view = phaseOne({
            phrase_started: { summary: true, plotlines: false },
            summary_compiled: true,
            phaseLockReceipt: {
                phase: 'summary',
                deleted_ideas: 2,
                voided_findings: 3,
                wontfixed_tasks: 1,
                next_phase: 'plotlines',
                phrase_started: false,
                phrase_start_reason: 'this Story has no compiled Summary to start the plotlines Phrase from (R5, D-76)'
            }
        } as Partial<StoryViewData>);
        const rendered = renderControls(view);

        // THE NOTICE NOW RIDES OUTSIDE the lock block, and the id and the sentence are byte-identical to what T4
        // pinned — a moved node is not a changed contract.
        expect(rendered.container.querySelector('.sv-lock-block')).not.toBeNull();
        expect(screen.getByTestId('phase-lock-receipt').textContent).toBe(
            'The accept landed: the Summary is signed off, and the Plotlines phrase did not open — this Story has no compiled Summary to start the plotlines Phrase from (R5, D-76). ' +
                'It voided 3 open findings, closed 1 open task as wontfix and closed 2 internal proposals. ' +
                '“Start Plotlines from the compiled Summary” on the handoff card is the verb that finishes the handoff (D-72).'
        );
        // THE PANE DOES NOT OFFER THE PHRASE-② LEG on this frame either: the Story stands in phase ①, so the default
        // `acceptPhase` is the current phase.
        expect(lockLabelOf(rendered)).toBe('Accept final Summary');
    });
});

// U1 (2026-11-29) — THE SIGN-OFF IS NEVER HELD. The gate's reasons became advice, and the only state that still
// disables the control is a shell that binds no verb. These cases pin both halves, and the safety mechanism that
// replaced the disable (arm, then confirm): a live button over an unmet bar is only honest if the press cannot
// commit without the Author reading the sentence first.
describe('story-phase-controls — the accept is live over every crew requirement, which prints as advice (U1)', () => {
    /**
     * Phase ①, unsigned, with the crew's bar NOT met: the Goal answers two failing criteria and the round still
     * has a draft in it. Every one of those lines used to grey the button; each is a requirement the CREW waits on
     * (D-33, D-34, D-35's dial, §16.6), and none of them is a wait the Author has to keep.
     *
     * IDEAS (2026-11-29) — AND THE TRAY LINE IS GONE FROM THIS FRAME. The fixture's phase-① Idea
     * (`i-phase1`, `proposed`) still rides the view, and used to add "1 Idea still in the tray — each must be
     * selected, discarded, or deferred first (L-7a)" between these two reasons. The server stopped reading the
     * tray for the offer (`loop/status.ts`'s C4 note), so the block is the Goal and the round, and the Idea
     * changes neither — which is what the `canLock` pin below now proves.
     */
    function phaseOneHeld() {
        const base = fixtureView();

        return { ...base, story: { ...base.story, phase: 'summary' as const, summary_locked: false } };
    }

    /** The two lines above, verbatim — the SAME strings `lockCheck` answers, so the rail's tick and this block
     *  cannot drift apart, and the Author reads the crew's own reasons rather than a paraphrase of them. */
    const CREW_REASONS = [
        'the Goal has not passed: C-8, C-11 still failing (4/7 · failing: C-8, C-11)',
        '1 Summary revision still in this round — the engine selects the winner once every draft has its screening reviews (§16.6)'
    ];

    it('stays ENABLED while `lockCheck.reasons` is non-empty, and prints them under the button as advice', () => {
        const view = phaseOneHeld();
        const gate = lockCheck(view);

        // The crew's bar is genuinely unmet on this frame — the block would be vacuous if it were not.
        expect(gate.canLock).toBe(false);
        expect(gate.reasons).toEqual(CREW_REASONS);

        const rendered = renderControls(view);
        const lock = rendered.container.querySelector('.sv-lock-button') as HTMLButtonElement;

        // THE PIN THAT MATTERS: not disabled, over three outstanding reasons.
        expect(lock.disabled).toBe(false);
        expect(lock.textContent).toBe('Accept final Summary');
        // A live button still states the click's own sentence in its `title` — the `Not yet: …` reason line is
        // gone with the disable it explained.
        expect(lock.getAttribute('title')).toBe(rendered.statement());
        // The reasons are still there, and still the gate's own words — a click made blind is worse than a wait.
        expect(
            Array.from(rendered.container.querySelectorAll('.sv-lock-reasons li')).map((line) => line.textContent)
        ).toEqual(CREW_REASONS);
        expect(rendered.container.querySelector('[data-testid="lock-advice-notice"]')?.textContent).toBe(
            `Before you accept: ${CREW_REASONS.join(' · ')}`
        );
        // …and the line that says WHICH requirements they are, so the block is not read as a wait someone else
        // will lift. Without it the list still looks like a refusal that forgot to disable the button.
        expect(rendered.container.querySelector('[data-testid="lock-advice-override"]')?.textContent).toBe(
            'You can accept anyway — these requirements gate the crew’s auto-approval, not you.'
        );
    });

    it('commits the accept the Author was told to wait for — the two-step confirm is the safety, not a grey button', () => {
        const view = phaseOneHeld();

        const harness = fixtureActions();
        const { container } = render(<PhaseControls view={view} actions={harness.actions} lock={lockCheck(view)} />);
        const lock = container.querySelector('.sv-lock-button') as HTMLButtonElement;

        // The first press ARMS: the sentence about what the click deletes and installs comes up first (L-32).
        fireEvent.click(lock);

        expect((container.querySelector('.sv-confirm-text') as HTMLElement).textContent).toBe(
            (document.querySelector('.sv-lock-statement') as HTMLElement).textContent
        );
        expect(harness.calls.lockPhase).toBeUndefined();

        // The second press is the act, and it lands over every outstanding requirement.
        fireEvent.click(container.querySelector('.sv-confirm-yes') as HTMLButtonElement);

        expect(harness.calls.lockPhase).toEqual([['s1']]);
    });

    it('prints no advice block at all when the crew has nothing outstanding (no invented warning)', () => {
        const rendered = renderControls(phaseTwoGrouped());

        // Phase ② with the Goal passing and the tray empty is the frame whose gate is genuinely EMPTY — the
        // Summary's round clauses do not apply to it. A "nothing to warn you about" paragraph would be a
        // sentence about an absence, so the block renders none of itself.
        expect(lockCheck(phaseTwoGrouped()).canLock).toBe(true);
        expect(rendered.container.querySelector('.sv-lock-reasons')).toBeNull();
        expect(rendered.container.querySelector('[data-testid="lock-advice"]')).toBeNull();
    });

    it('disables ONLY when the shell binds no sign-off verb, and says so on the control', () => {
        // The frame's reasons are still outstanding — proof that the grey rectangle now names a shell fault,
        // never a crew requirement.
        const rendered = renderControls(phaseOneHeld(), { actions: {} });
        const lock = rendered.container.querySelector('.sv-lock-button') as HTMLButtonElement;

        expect(lock.disabled).toBe(true);
        expect(lock.getAttribute('title')).toBe('The sign-off route is not available in this shell.');
    });
});
