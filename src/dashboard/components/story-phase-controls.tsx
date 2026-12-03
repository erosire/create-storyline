// B4 (2026-12-02) — the confirm primitive the per-instance controls share.
//
// WHAT THIS FILE USED TO HOLD, AND WHY IT DOES NOT. It was `PhaseControls`: one phase-gated Accept/Lock button whose
// label and destination were chosen from `story.phase`, plus a `lock_check` gate and a phase-② receipt line. B4
// retires that model: phrases are independent instances, each one is signed off by ITS OWN `POST …/signoff`, and a
// control may not be gated on the legacy phase pointer. The phase accept (`/lock`) still exists on the server as a
// legacy route, but no new control calls it.
//
// WHAT SURVIVES IS THE SAFETY MECHANISM. Every destructive or final press in this desk is ask-once: the first click
// asks for confirmation and nothing is sent until the second click. Keeping the primitive in this file (rather than
// beside any one pane) is what lets every destructive control behave identically: the Author learns one confirmation
// shape, not four.
//
// TWO SHAPES, ONE RULE. `ConfirmButton` asks inline (a control that only the pane it sits in can explain), while
// `ConfirmDialog` asks over the desk in the modal shape `NewWorkspaceDialog` and the finding dialog already use. The
// Settings pane's Delete workspace uses the dialog so the destructive sentence is not permanently printed in the pane.
import { useEffect, useRef, useState } from 'react';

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

/**
 * A one-question modal: a title, a short sentence, and Cancel / confirm.
 *
 * WHY IT EXISTS. Some destructive presses (the workspace's Delete) should not print their whole consequence sentence
 * in the pane: the pane holds the settings, and the ask belongs over the desk while it is open. The dialog follows
 * the desk's modal shape (`role="dialog"` + `aria-modal`, the heading is the accessible name, the backdrop and Escape
 * close it), and it traps nothing: the Author may leave with Escape, the backdrop or Cancel.
 */
export function ConfirmDialog({
    open,
    title,
    message,
    confirmLabel = 'Delete',
    onConfirm,
    onClose,
    testId
}: {
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm?: () => void;
    onClose: () => void;
    /** Prefix for the dialog's stable test ids (`<testId>-dialog`, `-backdrop`, `-message`, `-confirm`, `-cancel`). */
    testId: string;
}) {
    const cancel = useRef<HTMLButtonElement>(null);
    const titleId = `${testId}-title`;
    const messageId = `${testId}-message`;

    // Escape closes, and the safe control takes the keyboard on open. The listener is bound only while the dialog is
    // on screen and is torn down with it.
    useEffect(() => {
        if (!open) return undefined;

        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };

        window.addEventListener('keydown', onKeyDown);
        cancel.current?.focus();

        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, onClose]);

    if (!open) return null;

    return (
        <div
            className="sv-confirm-dialog__backdrop"
            data-testid={`${testId}-backdrop`}
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div
                className="sv-confirm-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={messageId}
                data-testid={`${testId}-dialog`}
                onClick={(event) => event.stopPropagation()}
            >
                <h2 className="sv-confirm-dialog__title" id={titleId}>
                    {title}
                </h2>
                <p className="sv-confirm-dialog__message" id={messageId} data-testid={`${testId}-message`}>
                    {message}
                </p>
                <div className="sv-confirm-dialog__actions">
                    <button
                        ref={cancel}
                        type="button"
                        className="button button--ghost"
                        data-testid={`${testId}-cancel`}
                        onClick={onClose}
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        className="button button--delete"
                        data-testid={`${testId}-confirm`}
                        disabled={!onConfirm}
                        onClick={() => {
                            onClose();
                            onConfirm?.();
                        }}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default ConfirmButton;
