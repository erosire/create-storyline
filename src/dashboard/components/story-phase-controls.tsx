// U-16 / L-32 — the two biggest controls on the Story view, plus the confirmation primitive
// they share.
//
// Lock states in one line what becomes read-only. U1 (2026-11-29) CHANGED WHAT THE GATE DRIVES: the Author's
// sign-off is NEVER disabled — the Author may accept at any time, over any requirement — and `lockCheck`'s
// reasons print under the button as the crew's advice (`signOffAdvisory`, `story-contract.ts`). The only state
// that still shuts this control is a shell that binds no verb, because a click into `undefined` is a dead
// button rather than an act. The gate still answers the question the RAIL asks ("is the crew done here?",
// `story-nav.ts:summaryReadyForReview`), which is why `lockCheck` stays exactly as it was and only its
// consumer changed.
//
// WHY EVERY STRING ON THIS CONTROL COMES FROM `lockCheck` AND NONE IS WRITTEN HERE: the Summary's accept is
// the one lock that ALSO runs out of this commit — it voids the phase's open findings, closes its open tasks
// as wontfix and opens Phrase 2 from the compiled Summary (T12's server leg, D-72) — so the enabled state has
// to promise those acts and the advice block has to name only the crew's real waits (R2: open findings and
// an open queue are NOT waits any more, and U1 removed the last one the button kept). `story-contract.lockCheck`
// is the single source of both halves, and the rail's ready tick reads the same call, so a warning the Author
// can read can never contradict a tick that promises the crew is done.
//
// Backtrack states in one line what gets DELETED and asks once. L-32 forbids offering it as
// "revert to an earlier draft", so the confirm line is generated from the live record counts
// (`backtrackStatement` in `story-contract`), never from a static string.
import { useState } from 'react';
import {
    PHASE_LABELS,
    PHASE_ORDER,
    backtrackStatement,
    isGroupSummary,
    // T6 (2026-11-28) — the LANE question the phase-② lock's name depends on (`lockLabel` below): the arrow to
    // Phrase ③ is only true on the chapter-entry lane, and that is a wire answer, not a guess.
    isPlotlinesGroups,
    lockCheck,
    // T4 — the accept's own account of what the click did, printed under the control that made it.
    phaseLockReceiptNotice,
    phasesAfter,
    // U1 (2026-11-29) — the ADVISORY reading of the gate. This control never disables on the crew's reasons;
    // it reads them here as the warning block under the button (`signOffAdvisory`'s doc states the doctrine).
    signOffAdvisory
} from './story-contract';
// D-6 — the ROUTE's advisory list, read off the receipt rather than re-derived: `api.ts:18-20` forbids the desk
// from inventing a server verdict, and this is the only place that can read the one the lock route sent.
import { signoffAdvisoriesOf } from '../api';
import type { BacktrackTarget, LockCheck, StoryActions, StoryViewData } from './story-contract';
import type { Story, StoryPhase } from '../../types';

/**
 * The ask-once button: the first click swaps the control for the destructive sentence plus a
 * confirm pair, and nothing is sent until the second click. An inline confirm rather than
 * `window.confirm` because the sentence has to be readable, styled, and assertable (L-32).
 */
export function ConfirmButton({
    className,
    label,
    confirmText,
    onConfirm,
    disabled,
    disabledReason
}: {
    className: string;
    label: string;
    confirmText: string;
    onConfirm?: () => void;
    disabled?: boolean;
    disabledReason?: string;
}) {
    const [asking, setAsking] = useState(false);

    if (asking) {
        return (
            <span className={`${className}-confirm`}>
                {/* L-32: the confirmation names exactly what will be deleted. */}
                <span className="sv-confirm-text">{confirmText}</span>
                <button
                    type="button"
                    className="sv-confirm-yes"
                    onClick={() => {
                        setAsking(false);
                        onConfirm?.();
                    }}
                >
                    Confirm
                </button>
                <button type="button" className="sv-confirm-no" onClick={() => setAsking(false)}>
                    Cancel
                </button>
            </span>
        );
    }

    return (
        <button
            type="button"
            className={className}
            // A control whose endpoint has not landed is disabled too, and `disabledReason` says so.
            disabled={disabled || !onConfirm}
            // U-16: a disabled control must state why.
            title={disabled ? disabledReason : confirmText}
            onClick={() => setAsking(true)}
        >
            {label}
        </button>
    );
}

/** §4.1 / L-25a — which lock signed which phase (phase ③'s lock IS `completed`). */
function phaseLocksFor(story: Story): Record<StoryPhase, boolean> {
    return { summary: story.summary_locked, plotlines: story.plotlines_locked, chapters: story.status === 'completed' };
}

/**
 * The phases a Backtrack can retarget: only a phase the Author has actually signed, and only one
 * strictly earlier than where the Story now stands (L-31 — backtrack is the single way a lock
 * opens, and there is no going "back" to a phase that is still open).
 *
 * The predicate narrows to `BacktrackTarget` (T8's route accepts ①/② only): ③ is where the Story
 * already is, and the filter above already excludes it — TS cannot see that through `filter`, so
 * the narrowing is stated rather than cast at the call site.
 */
export function backtrackTargets(story: Story): BacktrackTarget[] {
    const locked = phaseLocksFor(story);
    const currentIndex = PHASE_ORDER.indexOf(story.phase);
    return PHASE_ORDER.filter(
        (phase): phase is BacktrackTarget =>
            phase !== 'chapters' && locked[phase] && PHASE_ORDER.indexOf(phase) < currentIndex
    );
}

/**
 * T6 (2026-11-28) — the lock button's NAME, in one place, because the control now has three destinations and
 * two of them depend on which lane the book is on.
 *
 *   · phase ① — `Accept final Summary → Plotlines`, the fused accept T4 pinned. Unchanged, and unconditional:
 *     every book in phase ① has a Phrase ② to open, whatever its receipt later says about the handoff.
 *     D-9 (2026-11-29) changed one word of it: the arrow used to point at `Phrase 2`, and the Author's sentence for
 *     that target is a KIND — "Summary 1, Summary 2, and from those you sample out Plotline 1, Plotline 2" — not a
 *     rung of a three-step ladder the desk invented. The label names the kind and lets the rail print the ordinal,
 *     which is the row's projected `label`; a control that numbered the target would be a second authority over
 *     the one string the Author reads (D-72).
 *   · phase ② — `Accept final Plotlines → Narrative` on the CHAPTER-ENTRY lane, where the accept copies those
 *     contracts into the Narrative phrase in the same act (T3's pin #4). On the classic lane the arrow is
 *     dropped, because that book gets no Narrative row at all — the server has no contract text to copy, and a
 *     button that promised a phrase the route will not create is the exact over-promise T4 removed from phase ①.
 *     `isPlotlinesGroups` is a wire answer (`mode`, else the Setting), so this is a reading, not a prediction.
 *   · phase ③ — the plain lock sentence. Its sign-off IS `status:'completed'` (L-25a); there is no fourth
 *     phrase for an arrow to point at.
 */
function lockLabel(view: StoryViewData, gate: LockCheck): string {
    if (gate.phase === 'summary') return 'Accept final Summary → Plotlines';
    if (gate.phase === 'plotlines' && isPlotlinesGroups(view)) return 'Accept final Plotlines → Narrative';

    return `Lock phase ${PHASE_LABELS[gate.phase]}`;
}

export interface PhaseControlsProps {
    view: StoryViewData;
    actions: StoryActions;
    /** Optional so the gate is derived once by StoryView and passed down; recomputed if absent. */
    lock?: LockCheck;
    /**
     * When a pane is looking at an earlier phrase, the lock does not belong there: only the
     * backtrack that reopens it does. The phrase the Story is currently in keeps the full pair.
     */
    showLock?: boolean;
    /**
     * T6 (2026-11-28) — WHICH PHRASE HAND-OFF this instance reports, and therefore whose accept's receipt it may
     * print. Defaults to the phase the Story stands in, which is what every pre-T6 caller meant.
     *
     * WHY IT NEEDS NAMING AT ALL. The receipt is one record per Story — the LAST lock the Author answered — and the
     * accept that opened nothing has to be reported UNDER THE CONTROL THAT WAS PRESSED (T4's rule). Phase ② is the
     * awkward frame: pressing `Accept final Plotlines → Narrative` moves the loop's pointer to phase 3, so by the
     * frame the notice is for, `story.phase` is `chapters` and this control is no longer showing a lock at all. A
     * notice gated on the current phase would then have nowhere to print, and the Author would be back to an accept
     * that appears to do nothing. `StoryView` names the phase whose accept each pane offers, and the receipt's own
     * `phase` decides which pane is allowed to speak for it.
     */
    acceptPhase?: StoryPhase;
}

export function PhaseControls({ view, actions, lock, showLock = true, acceptPhase }: PhaseControlsProps) {
    const gate = lock ?? lockCheck(view);
    const { story } = view;
    const targets = backtrackTargets(story);
    // THE ACCEPT'S VERB, resolved once so the control and its `title` cannot disagree about which half is
    // missing: phase ③'s sign-off IS completion (L-25a), and its endpoint is the one that discards the
    // leftovers with a count on them (L-25b); every other phase's accept locks the CURRENT phase, so the phase
    // is not an argument — `gate.phase` IS `story.phase` here, because `lockCheck` reads it off the record
    // (§6.3a). `undefined` is the one state that still shuts this button, and the line under it says so.
    const signOff =
        gate.phase === 'chapters' && actions.acceptCompletion
            ? () => void actions.acceptCompletion?.(story.id)
            : actions.lockPhase
              ? () => void actions.lockPhase?.(story.id)
              : undefined;
    // T6 (2026-11-28) — WHICH accept this instance speaks for. The default is the phase the Story stands in, which
    // is exactly what every pre-T6 caller meant; `StoryView` names `plotlines` for the Plotlines pane so that pane
    // can still report its own accept after the lock moved the pointer to phase 3 (see `acceptPhase` above).
    const reportedPhase = acceptPhase ?? gate.phase;
    // T4 — the receipt line, and it is `''` more often than not: no receipt on the frame, a receipt from a phase
    // lock that is not the accept, or a Phrase ② that is now open (the landing or the handoff card is the report
    // then). Computing it here rather than in the JSX keeps the one rule in `phaseLockReceiptNotice` the only
    // place that decides what the accept's outcome SAYS.
    const receipt = view.phaseLockReceipt;
    // T6 — THE RECEIPT'S OWN PHASE GATE, one condition with the rule T4 pinned ("a receipt from another phase's lock
    // is not this pane's business"). Before T6 the discriminator was implicit: the notice printed INSIDE the lock
    // block, and that block only renders in the phase the Story stands in — which was sound while a receipt could
    // only ever come from the phase the Author was standing in. Phase ② breaks the coincidence: its accept answers
    // AFTER the pointer has moved to `chapters`, so the block that would have held the line is gone. The receipt's
    // own `phase` is therefore read explicitly here, and the notice moves out of the lock block (below) so it can
    // still print on the frame the accept made.
    const receiptNotice =
        receipt === null || receipt === undefined || receipt.phase !== reportedPhase
            ? ''
            : phaseLockReceiptNotice(receipt, view);
    // D-6 (2026-11-29) — WHOSE ADVISORY THIS CONTROL PRINTS. `lock_receipt.signoff_advisories` is the accept route's
    // own answer about the state the Author is signing into (L-7a's tray, U-16's Goal — the two gates that stopped
    // refusing), and it is the ONLY list this panel may call the route's: `api.ts:18-20` forbids the desk from
    // re-deriving a server verdict, and the local `lockCheck` reasons demonstrably disagree with it — `lockCheck`
    // counts the group blockers the accept no longer refuses on and says nothing about the tray. So the receipt
    // speaks when it exists, gated on its own `phase` by the same rule `receiptNotice` above uses (a receipt from
    // another phase's lock is not this pane's business). When it does not — no press yet, or a build without the
    // key — the desk's own crew lines stay on screen, because "nothing to warn you about" would be an invention on
    // a book whose crew bar is not clear. `signOffAdvisory` states the three-answer rule; the `data-source` mark
    // below is what lets a test pin which one spoke.
    const advisory = signOffAdvisory(
        gate,
        receipt !== null && receipt !== undefined && receipt.phase === reportedPhase
            ? signoffAdvisoriesOf(receipt)
            : undefined
    );

    return (
        <div className="sv-phase-controls">
            {showLock ? (
                <div className="sv-lock-block">
                    <ConfirmButton
                        className="sv-lock-button"
                        // The verb's destination is part of the control's name: phase ①'s lock IS the accept of
                        // the final Summary, and the accept is the act that opens Phrase 2 (D-78 as fused on
                        // 2026-11-28) — which is why the arrow is a promise the statement line then spells out
                        // (`story-contract.summaryAcceptStatement`), not decoration.
                        //
                        // WHY THE ARROW IS UNCONDITIONAL, AND WHY THAT IS NOT A LIE ON THE EDGE BOOKS (T4). The
                        // label used to be the one place this control could be read as over-promising, because the
                        // statement line under it dropped the "starts Phrase 2" clause on any book that was not
                        // group-managed. The two sentences disagreed with each other and the button won the
                        // argument the Author actually has — "what happens when I press this". With the accept
                        // and the start fused, the arrow holds for every book mode that has a Phrase ② to open,
                        // so the label and the line say the same thing for every book in phase ①. The residue is
                        // the books whose receipt still answers `phrase_started: false` (nothing compiled to
                        // copy, an already-started phrase, a legacy lane): a BEFORE-click promise cannot name an
                        // outcome it cannot know, and neither can a label. What that book gets instead is the
                        // receipt line under this block, printed the moment the click answers it — which is the
                        // half that used to be missing entirely.
                        //
                        // PHASE ② NOW CARRIES THE SAME ARROW, AND THE SAME LANE EXCEPTION (T6, 2026-11-28). Pressing
                        // this control in the Plotlines phase accepts the final chapter contracts, and the accept
                        // opens PHRASE ③ in the same act — the Narrative phrase's Seed is that sign-off's own package:
                        // the accepted Summary this lock freezes PLUS exactly those contracts (T3's pin #4, T10). One book is the exception, and it is a WIRE answer rather than a guess: on
                        // the classic lane (`!isPlotlinesGroups`) the server gives the Story no Narrative row at all,
                        // because phase 3 there is the §4.6 chapter pipeline and there is no contract text to copy.
                        // The arrow is therefore dropped on that lane, and the statement line under the button drops
                        // its Narrative clause for the same reason (`story-contract.lockCheck`), so label and
                        // sentence still agree in every frame — the T4 rule, applied to the phase that gained a
                        // second destination. Phase ③'s lock signs the chapters and completes the book: it opens no
                        // phrase (there is no fourth one, L-25a), so it keeps the plain lock sentence.
                        label={lockLabel(view, gate)}
                        confirmText={gate.statement}
                        // U1 (2026-11-29): the Author is never gated. The control is shut ONLY when this shell
                        // binds no verb — a press that calls nothing is worse than a button that says why — and
                        // the crew's requirements are the warning block below, not a grey rectangle. The
                        // two-step confirm (arm, read the sentence, confirm) is the safety mechanism that
                        // replaced the disable, and `lockCheck`'s reasons still gate the CREW's auto-approval.
                        disabled={signOff === undefined}
                        disabledReason="The sign-off route is not available in this shell."
                        // Phase ③'s sign-off is completion (L-25a), and the completion endpoint is the
                        // one that discards the leftovers with a count on them (L-25b). §6.3a: the route locks
                        // the CURRENT phase, so the phase is not an argument — `signOff` resolved which endpoint
                        // the press answers, from the record's own phase.
                        onConfirm={signOff}
                    />
                    {/* One line stating what becomes read-only, clickable or not (U-16). */}
                    <p className="sv-lock-statement">{gate.statement}</p>
                    {/* U1 (2026-11-29) — THE CREW'S REQUIREMENTS, AS ADVICE. Same lines, same order, same words
                        the disabled control used to print; only their status changed. They stay on screen even
                        though the button is live, because this click installs a phase whose requirements the crew
                        has not met, and the Author is entitled to read that BEFORE arming the confirm rather than
                        after the sweep starts around the new artifact. The override line is the one the doctrine
                        has to say out loud: without it a requirement list under a live button still reads as a
                        wait somebody else will lift. */}
                    {advisory.notice === '' ? null : (
                        <div className="sv-lock-advice" data-testid="lock-advice" data-source={advisory.source}>
                            <p className="sv-lock-advice-notice" data-testid="lock-advice-notice">
                                {advisory.notice}
                            </p>
                            <ul className="sv-lock-reasons">
                                {advisory.reasons.map((reason) => (
                                    <li key={reason}>{reason}</li>
                                ))}
                            </ul>
                            <p className="sv-lock-advice-override" data-testid="lock-advice-override">
                                {advisory.override}
                            </p>
                        </div>
                    )}
                    {/* T4 — THE ACCEPT'S RECEIPT, printed where the accept was pressed.
                        `view.phaseLockReceipt` is the route's own `lock_receipt` from this Story's last lock
                        (`state.ts:phaseLockReceipts`), and `phaseLockReceiptNotice` answers `''` — no element —
                        unless the receipt is the accept's AND the phrase it opened is still shut. So this block
                        renders on exactly one state: a Summary the Author HAS accepted, over a Phrase ② the
                        accept did NOT open. It is the desk's answer to "the accept seems to do nothing": the
                        lock landed, the route said why the handoff did not finish, and the counts of what the
                        click DID sweep (voided findings, closed tasks, deleted tray rows) are on the same line,
                        in the receipt's own numbers rather than the confirm line's estimates.
                        It is NOT an error strip: the request succeeded, and L-13's rule about a route's sentence
                        applies to a route's REASON — this prints `phrase_start_reason` verbatim. */}
                    {/* T6 (2026-11-28) — THE ACCEPT'S RECEIPT MOVED OUT OF THIS BLOCK, to the sibling below. It sat
                        here while the lock block was the only frame that could produce a receipt, and that was true
                        for phase ①: the accept lands, the Story stays in phase ①'s pane, and the line printed under
                        the button that made it. Phase ② is different — its accept MOVES the loop's pointer to phase
                        3, so the frame it answers on renders this control with `showLock:false` and this block is
                        gone. A notice that stayed here would then be silently dropped on exactly the books T4 added
                        it for, which is the "the accept appears to do nothing" defect rather than a new one. The
                        text and the test id are unchanged. */}
                    {/* Phase ①'s round verb. R6: a group-managed Story has no round to request — its Summary is
                        five groups the loop refines on its own, and the Author's verb is a direction to the
                        Editor (the directive bar) or one group's own revise. The gate above it stays. */}
                    {gate.phase === 'summary' && !story.summary_locked && !isGroupSummary(view) ? (
                        <button
                            type="button"
                            className="sv-summary-revise-button"
                            disabled={!actions.requestSummaryRevision}
                            title={
                                actions.requestSummaryRevision
                                    ? 'Queue another round of three fresh Summary drafts from the selected revision. Nothing is deleted.'
                                    : 'The request-revision route is not available in this shell.'
                            }
                            onClick={() => void actions.requestSummaryRevision?.(story.id)}
                        >
                            Request another revision round
                        </button>
                    ) : null}
                </div>
            ) : null}

            {/* T4 — THE ACCEPT'S OWN ACCOUNT, printed under the control that made it, and T6 moved it here so it
                survives the lock block going away. Three states decide it, all of them in `phaseLockReceiptNotice`:
                no receipt on the frame, a receipt whose OWN `phase` is not the accept this instance reports, or the
                next phrase being open already (then the surface under the Author's eyes is the report). It is NOT an
                error strip: the request succeeded, and L-13's rule about a route's sentence applies to a route's
                REASON — this prints `phrase_start_reason` verbatim, with the sweep counts riding the same line so the
                Author sees what the click DID do beside the half that did not happen.

                WHY IT IS NOT INSIDE THE BLOCK ABOVE (T6). Phase ②'s accept moves the loop's pointer to phase 3, so on
                the frame the receipt describes this control renders with `showLock:false` — the gate that used to hold
                the line no longer renders. The receipt's own `phase` (see `reportedPhase` above) is what says which
                pane may speak for it, so the notice keeps printing under the Plotlines accept after the handoff, and
                keeps its silence under every other pane's. */}
            {receiptNotice === '' ? null : (
                <p className="sv-lock-receipt" data-testid="phase-lock-receipt">
                    {receiptNotice}
                </p>
            )}

            <div className="sv-backtrack-block">
                {targets.length === 0 ? (
                    <p className="sv-backtrack-none">
                        Nothing is locked yet, so there is nothing to backtrack to (L-31).
                    </p>
                ) : null}
                {targets.map((phase) => (
                    <ConfirmButton
                        key={phase}
                        className="sv-backtrack-button"
                        label={`Backtrack to ${PHASE_LABELS[phase]}`}
                        confirmText={backtrackStatement(story, phase, view)}
                        disabled={!actions.backtrack}
                        disabledReason="The backtrack endpoint has not landed yet."
                        onConfirm={() => void actions.backtrack?.(story.id, phase)}
                    />
                ))}
                {targets.length > 0 ? (
                    <p className="sv-backtrack-hint">
                        Backtrack is not undo. Each target reopens its phase from the locked artifact above it and
                        deletes everything later phases produced —{' '}
                        {targets
                            .map(
                                (phase) =>
                                    `${PHASE_LABELS[phase]}: ${phasesAfter(phase).length} later phase${phasesAfter(phase).length === 1 ? '' : 's'}`
                            )
                            .join(' · ')}{' '}
                        (D-25, L-32).
                    </p>
                ) : null}
            </div>
        </div>
    );
}
