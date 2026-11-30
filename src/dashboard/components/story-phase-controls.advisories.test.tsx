// D-6 (2026-11-29) — WHOSE CREW LINES THE ACCEPT PRINTS.
//
// `POST /stories/:id/lock` answers `lock_receipt.signoff_advisories` (`routes.ts:1329 signoffAdvisories`, printed
// at `:4311`): the two gates that STOPPED refusing the accept — L-7a's undecided Ideas tray and U-16's phase Goal —
// kept as sentences instead of thrown as 409s. The desk has its own list of the same kind, `story-contract.lockCheck`'s
// `reasons`, and the two lists DEMONSTRABLY DISAGREE: `lockCheck` counts the group blockers the accept no longer
// refuses on, counts a draft still in the round, and says nothing at all about the Goal in the route's words. Two
// panels printing two different accounts of one bar is the drift this package names a contradiction, so the rule is
// one of precedence, and these four cases are the four states that decide it.
//
// WHY THE DISAGREEING CASE IS THE ONE TO READ: a receipt that answers `[]` is the route saying "I looked, and the
// bar the Author is signing into is clear" while the desk's own gate still holds three reasons. The route wins — and
// the panel renders NOTHING, because a "nothing to warn you about" paragraph is a claim about an absence, not a
// warning. The reverse (preferring the local list because it is always present) is how a desk keeps lecturing an
// Author about a bar the server has already called clear.
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';

import { PhaseControls } from './story-phase-controls';
import { lockCheck } from './story-contract';
import { fixtureActions, fixtureView } from '../testing/story-fixtures';
import type { PhaseLockReceipt } from '../api';

/**
 * Phase ①, unsigned, with the CREW's bar not met: the Goal answers failing criteria and the round still has a
 * draft in it. The desk's own gate therefore has reasons on every frame in this file — the precondition the
 * precedence rule needs, because with an empty local list there would be nothing to disagree about.
 */
function phaseOneHeld() {
    const base = fixtureView();

    return { ...base, story: { ...base.story, phase: 'summary' as const, summary_locked: false } };
}

/**
 * THE ROUTE'S OWN SENTENCE, copied VERBATIM from `routes.ts:signoffAdvisories` — and it is ONE line, which is the
 * shape the field has now. IDEAS (2026-11-29): this fixture used to hold two lines, the first being the route's
 * tray sentence ("the Ideas tray still holds 1 undecided idea — the accept signs the instance anyway…"). C4 took
 * the tray out of the advisory entirely (`routes.ts:4180`, `engine.ts:3887` dropping `undecidedIdeas`), and the
 * route's own comment now reads "ONE possible line, and it is absent when the Goal passes". The Goal line is what
 * a current build answers.
 */
const ROUTE_ADVISORIES = [
    'the summary Goal did not pass — 4/7 · failing: C-8, C-11; the accept signs the instance anyway (U-16 is the crew’s completion gate, not the Author’s signature)'
];

/**
 * A phase-① receipt, with the advisories the route would have written beside it. `deleted_ideas` stays 1 because
 * the sign-off really does close the phase's rows (D-36) — the count is on the wire, and only the SURFACE word
 * left the desk (`story-contract.ts:acceptAccounting` prints it as closed internal proposals).
 */
function summaryReceipt(signoff_advisories: string[] | undefined): PhaseLockReceipt {
    return {
        phase: 'summary',
        deleted_ideas: 1,
        next_phase: 'plotlines',
        phrase_started: true,
        ...(signoff_advisories === undefined ? {} : { signoff_advisories })
    };
}

function renderHeld(receipt: PhaseLockReceipt | undefined) {
    const view = { ...phaseOneHeld(), phaseLockReceipt: receipt };
    const gate = lockCheck(view);
    const { container } = render(<PhaseControls view={view} actions={fixtureActions().actions} lock={gate} />);

    return { gate, container };
}

/** The advice block's lines, in the order the panel prints them. */
function adviceLines(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll('.sv-lock-reasons li')).map((line) => line.textContent ?? '');
}

describe('story-phase-controls — the receipt owns the accept advisory, and the desk speaks only for itself (D-6)', () => {
    it('prints the route’s own lines when its receipt carries them, and not one of the desk’s', () => {
        const { gate, container } = renderHeld(summaryReceipt(ROUTE_ADVISORIES));

        // The desk's gate DOES have reasons here (2 of them), so this is a real precedence call and not a frame
        // where both lists would answer the same thing.
        expect(gate.canLock).toBe(false);
        expect(gate.reasons.length).toBeGreaterThan(0);

        const block = container.querySelector('[data-testid="lock-advice"]') as HTMLElement;

        expect(block.getAttribute('data-source')).toBe('route');
        // VERBATIM, in the route's order: the sentences are the Author's next action, so the desk neither
        // re-conjugates them nor merges them into its own list.
        expect(adviceLines(container)).toEqual(ROUTE_ADVISORIES);
        // None of the desk's reasons survive alongside them — one bar, one account.
        expect(adviceLines(container).some((line) => gate.reasons.includes(line))).toBe(false);
        expect(container.querySelector('[data-testid="lock-advice-notice"]')?.textContent).toBe(
            `Before you accept, the route's own lines: ${ROUTE_ADVISORIES.join(' · ')}`
        );
        // The override line stays, because the block is still advice and not a wait: the button is live.
        expect(container.querySelector('[data-testid="lock-advice-override"]')?.textContent).toBe(
            'You can accept anyway — these requirements gate the crew’s auto-approval, not you.'
        );
        expect((container.querySelector('.sv-lock-button') as HTMLButtonElement).disabled).toBe(false);
    });

    it('renders NO advice on a receipt that answers an empty list, even while the desk still has reasons', () => {
        // THE DISAGREEING CASE. `[]` is an answer, not an absence: the route looked at U-16's Goal — the only
        // advisory it reads now — and found nothing outstanding. `lockCheck` still counts its own blockers on this
        // same frame (the Goal line and the round's draft) — which is exactly why the precedence has to be explicit
        // rather than "whichever list is non-empty".
        const { gate, container } = renderHeld(summaryReceipt([]));

        expect(gate.canLock).toBe(false);
        expect(gate.reasons.length).toBeGreaterThan(0);
        expect(container.querySelector('[data-testid="lock-advice"]')).toBeNull();
        expect(adviceLines(container)).toEqual([]);
        // And not a substitute paragraph either: the pane's silence IS the route's verdict.
        expect(container.querySelector('[data-testid="lock-advice-notice"]')).toBeNull();
        expect((container.querySelector('.sv-lock-button') as HTMLButtonElement).disabled).toBe(false);
    });

    it('prints a pre-C4 receipt’s Ideas line verbatim, because route text is the Author’s next action', () => {
        // TOLERANCE, NOT SURVIVAL. A build from before 2026-11-29 answered the tray sentence beside the Goal's, and
        // a receipt restored from one still arrives. The desk does not filter lines it does not recognise — L-13:
        // the Author reads exactly what the server said — so the retired sentence can still appear here ON THE
        // ROUTE'S TERMS. What is gone is the desk RECOMPUTING it: the local gate no longer produces any Ideas line
        // at all (`story-contract.lockCheck`), so a tray clause on this screen is now always a quote.
        const legacy = [
            'the Ideas tray still holds 1 undecided idea — the accept signs the instance anyway, and the tray goes with it (L-7a)',
            ROUTE_ADVISORIES[0]
        ];
        const { container } = renderHeld(summaryReceipt(legacy));

        expect(adviceLines(container)).toEqual(legacy);
        expect(container.querySelector('[data-testid="lock-advice"]')?.getAttribute('data-source')).toBe('route');
        // And none of it came from the desk: the local list on this frame is the Goal line and the round's draft.
        expect(adviceLines(container).filter((line) => line.includes('undecided idea'))).toHaveLength(1);
    });

    it('falls back to the desk’s own crew lines when no receipt has been pressed yet', () => {
        const { gate, container } = renderHeld(undefined);

        // "Nothing to warn you about" would be an invention on a book nobody has locked yet: with no receipt the
        // desk's list is the only account that exists, and it prints under its own attribution.
        const block = container.querySelector('[data-testid="lock-advice"]') as HTMLElement;

        expect(block.getAttribute('data-source')).toBe('local');
        expect(adviceLines(container)).toEqual(gate.reasons);
    });

    it("does not let another phase's receipt answer this phase's accept", () => {
        // A phase-② lock receipt carrying route lines, sitting on a phase-① frame: `lock_receipt.phase` is the
        // gate (`story-phase-controls.tsx`'s own rule, the one T4 pinned for the receipt NOTICE), because a plotlines
        // accept's advisories describe the bar the Plotlines sign-off was taken into — not the Summary's.
        const receipt: PhaseLockReceipt = {
            ...summaryReceipt(ROUTE_ADVISORIES),
            phase: 'plotlines',
            next_phase: 'chapters'
        };
        const { gate, container } = renderHeld(receipt);

        const block = container.querySelector('[data-testid="lock-advice"]') as HTMLElement;

        expect(block.getAttribute('data-source')).toBe('local');
        expect(adviceLines(container)).toEqual(gate.reasons);
        expect(adviceLines(container).some((line) => ROUTE_ADVISORIES.includes(line))).toBe(false);
    });
});
