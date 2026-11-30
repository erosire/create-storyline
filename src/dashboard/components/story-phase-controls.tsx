// U-16 / L-32 — the phase sign-off control, plus the confirmation primitive it shares.
//
// THE BUTTON IS THE WHOLE CONTROL. The Author's sign-off is NEVER disabled — the Author may accept at any time,
// over any requirement — and the click's own sentence is the button's `title` and the confirmation's text. No
// requirement list is printed beside the button: the confirmation is where the Author reads what the press does.
// The only state that still shuts this control is a shell that binds no verb, because a click into `undefined`
// is a dead button rather than an act.
//
// There is NO backtrack control here: each Phrase is isolated, so a phase control offers only the sign-off of
// the phase it belongs to.
import { useState } from 'react';
import {
    PHASE_LABELS,
    isGroupSummary,
    // T6 (2026-11-28) — the LANE question the phase-② lock's name depends on (`lockLabel` below): the arrow to
    // Phrase ③ is only true on the chapter-entry lane, and that is a wire answer, not a guess.
    isPlotlinesGroups,
    lockCheck,
    // T4 — the accept's own account of what the click did, printed under the control that made it.
    phaseLockReceiptNotice
} from './story-contract';
import type { LockCheck, StoryActions, StoryViewData } from './story-contract';
import type { StoryPhase } from '../../types';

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

/**
 * T6 (2026-11-28) — the lock button's NAME, in one place, because the control now has three destinations and
 * two of them depend on which lane the book is on.
 *
 *   · phase ① — `Accept final Summary`, the sign-off. S2/R1 (2026-11-29) took the arrow off it: the accept and
 *     the Phrase-② start are no longer one fused verb, and an arrow naming the next phrase read as a promise to
 *     open it. The sentence under the control says what the click really does and where the Start is
 *     (`story-contract.summaryAcceptStatement`).
 *     D-9 (2026-11-29) changed one word of it: the arrow used to point at `Phrase 2`, and the Author's sentence for
 *     that target is a KIND — "Summary 1, Summary 2, and from those you sample out Plotline 1, Plotline 2" — not a
 *     rung of a three-step ladder the desk invented. The label names the act and lets the rail print the ordinal,
 *     which is the row's projected `label`; a control that numbered the target would be a second authority over
 *     the one string the Author reads (D-72).
 *   · phase ② — `Accept final Plotlines` on the CHAPTER-ENTRY lane, whose sign-off composes Narrative's Seed (T3's
 *     pin #4, T10) without starting the phrase. On the classic lane the accept takes its plain lock name, because
 *     that book gets no Narrative phrase at all — the server has no contract text to hand on — and `isPlotlinesGroups`
 *     is a wire answer (`mode`, else the Setting), so this is a reading, not a prediction.
 *   · phase ③ — the plain lock sentence. Its sign-off IS `status:'completed'` (L-25a); there is no fourth
 *     phrase for an arrow to point at.
 */
function lockLabel(view: StoryViewData, gate: LockCheck): string {
    if (gate.phase === 'summary') return 'Accept final Summary';
    if (gate.phase === 'plotlines' && isPlotlinesGroups(view)) return 'Accept final Plotlines';

    return `Lock phase ${PHASE_LABELS[gate.phase]}`;
}

export interface PhaseControlsProps {
    view: StoryViewData;
    actions: StoryActions;
    /** Optional so the gate is derived once by StoryView and passed down; recomputed if absent. */
    lock?: LockCheck;
    /**
     * False when this pane only reports a phase it already signed off, so there is no lock of its own to offer.
     */
    showLock?: boolean;
    /**
     * T6 (2026-11-28) — WHICH PHRASE HAND-OFF this instance reports, and therefore whose accept's receipt it may
     * print. Defaults to the phase the Story stands in, which is what every pre-T6 caller meant.
     *
     * WHY IT NEEDS NAMING AT ALL. The receipt is one record per Story — the LAST lock the Author answered — and the
     * accept that opened nothing has to be reported UNDER THE CONTROL THAT WAS PRESSED (T4's rule). Phase ② is the
     * awkward frame: pressing `Accept final Plotlines` moves the loop's pointer to phase 3, so by the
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
    // THE ACCEPT'S VERB, resolved once so the control and its `title` cannot disagree about which half is
    // missing: phase ③'s sign-off IS completion (L-25a), and its endpoint is the one that discards the
    // leftovers with a count on them (L-25b); every other phase's accept locks the CURRENT phase, so the phase
    // is not an argument — `gate.phase` IS `story.phase` here, because `lockCheck` reads it off the record
    // (§6.3a). `undefined` is the one state that still shuts this button, and the `title` says so.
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

    return (
        <div className="sv-phase-controls">
            {showLock ? (
                <div className="sv-lock-block">
                    <ConfirmButton
                        className="sv-lock-button"
                        // The verb's object is part of the control's name: phase ①'s lock IS the accept of the final
                        // Summary, and the accept is the sign-off — nothing more (S2/R1, 2026-11-29). The arrow that
                        // used to hang off this label ("→ Plotlines", "→ Narrative") promised the accept OPENS the
                        // next phrase, which was true while `POST /lock` and the start were one fused verb (D-78 as
                        // fused on 2026-11-28) and stopped being true when the workspace un-fused them: the accept
                        // writes no phrase row, and the phrase begins at the Author's own Start press, carrying the
                        // Seed that verb makes them choose. An arrow is a promise a BEFORE-click label cannot keep
                        // on any book, so it is gone, and the confirmation says where the Start is
                        // (`story-contract.summaryAcceptStatement`, and `PlotlinesHandoff` / `NarrativeOpenCard`).
                        //
                        // WHAT THE BOOK STILL LEARNS AFTER THE CLICK. The accept's receipt answers
                        // `phrase_started: false` with the route's own reason, and `phaseLockReceiptNotice` prints it
                        // under this block until the phrase is actually open — which is the ordinary path now, not an
                        // edge, and the half that used to be missing entirely when the desk said nothing at all.
                        //
                        // PHASE ②'S LABEL STILL SPLITS ON THE LANE, and it is a WIRE answer rather than a guess: on
                        // the classic lane (`!isPlotlinesGroups`) the server gives the Story no Narrative phrase at
                        // all, because phase 3 there is the §4.6 chapter pipeline and there is no contract text for a
                        // Seed to hand on. That book's accept is named `Lock phase Plotlines`, the grouped book's is
                        // `Accept final Plotlines`, and the confirm sentence drops its Narrative clause for the same
                        // reason (`story-contract.lockCheck`), so label and confirmation still agree in every frame —
                        // the T4 rule, applied to the phase that gained a second destination. Phase ③'s lock signs
                        // the chapters and completes the book: there is no fourth phrase, so it keeps the plain lock
                        // sentence (L-25a).
                        label={lockLabel(view, gate)}
                        confirmText={gate.statement}
                        // U1 (2026-11-29): the Author is never gated. The control is shut ONLY when this shell
                        // binds no verb — a press that calls nothing is worse than a button that says why. The
                        // two-step confirm (arm, read the sentence, confirm) is the safety mechanism, and
                        // `lockCheck`'s reasons still gate the CREW's auto-approval.
                        disabled={signOff === undefined}
                        disabledReason="The sign-off route is not available in this shell."
                        // Phase ③'s sign-off is completion (L-25a), and the completion endpoint is the
                        // one that discards the leftovers with a count on them (L-25b). §6.3a: the route locks
                        // the CURRENT phase, so the phase is not an argument — `signOff` resolved which endpoint
                        // the press answers, from the record's own phase.
                        onConfirm={signOff}
                    />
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
        </div>
    );
}
