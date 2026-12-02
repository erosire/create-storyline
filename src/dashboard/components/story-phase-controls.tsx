// B4 (2026-12-02) — the confirm primitive the per-instance controls share.
//
// WHAT THIS FILE USED TO HOLD, AND WHY IT DOES NOT. It was `PhaseControls`: one phase-gated Accept/Lock button whose
// label and destination were chosen from `story.phase`, plus a `lock_check` gate and a phase-② receipt line. B4
// retires that model: phrases are independent instances, each one is signed off by ITS OWN `POST …/signoff`, and a
// control may not be gated on the legacy phase pointer. The phase accept (`/lock`) still exists on the server as a
// legacy route, but no new control calls it.
//
// WHAT SURVIVES IS THE SAFETY MECHANISM. Every destructive or final press in this desk is ask-once: the first click
// swaps the control for the sentence plus a confirm pair, and nothing is sent until the second click. Keeping the
// primitive in this file (rather than beside any one pane) is what lets every destructive control — the phrase
// detail pane's Sign off / Delete today — behave identically: the Author learns one confirmation shape, not four.
import { useState } from 'react';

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
    disabledReason,
    testId,
    confirmTestId
}: {
    className: string;
    label: string;
    confirmText: string;
    onConfirm?: () => void;
    disabled?: boolean;
    disabledReason?: string;
    /** B4 — a stable handle on the trigger; a rail row's controls are addressed by row test ids. */
    testId?: string;
    /** B4 — the same handle on the confirming pair, so a test can pin the second click. */
    confirmTestId?: string;
}) {
    const [asking, setAsking] = useState(false);

    if (asking) {
        return (
            <span className={`${className}-confirm`} data-testid={confirmTestId}>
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
            data-testid={testId}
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

export default ConfirmButton;
