// B4 (2026-12-02) — ONE PHRASE INSTANCE'S OWN ACTIONS, beside the surface it belongs to.
//
// THIS IS THE ONLY PLACE SIGN OFF / DELETE LIVE. The rail is a navigator (it carries the row's state badge and its
// Stop/Resume), so an Author standing in a Summary's groups signs THIS phrase off from the pane they are reading,
// without finding the row again. One confirm primitive, one row id, one address.
//
// THE ROW UNDER THE CURSOR IS THE ONLY ADDRESS. `StoryView` resolves the focused selection's instance row and hands
// it over; nothing here reads `story.phase`, the kind-level `phrase_started` map, or a sibling row's state. An
// instance is signed off or it is not, and that boolean is on THIS row (`signed_off`).
import type { PhraseInstanceRow } from '../api';
import { phraseInstanceStatusWord, type StoryActions } from './story-contract';
import { ConfirmButton } from './story-phase-controls';

export interface PhraseInstanceBarProps {
    /** The Story whose row this is — every verb addresses it beside the phrase id. */
    storyId: string;
    /** The instance the selection resolves to, or the frame's focused row of the pane's kind. */
    row: PhraseInstanceRow;
    /** The pinned verbs; an absent pair renders no press (U-16: no control without a route behind it). */
    actions?: StoryActions;
}

export function PhraseInstanceBar({ storyId, row, actions = {} }: PhraseInstanceBarProps) {
    const status = phraseInstanceStatusWord(row);
    const name = (row.label ?? '').trim().length > 0 ? row.label : row.key;

    return (
        <div className="sv-phrase-instance-bar" data-testid="phrase-instance-bar" data-phrase-id={row.id}>
            {/* THE ROW'S OWN STATE, in the rail's three words. A signed-off row is still deletable, so the badge and
                the Delete press are not the same gate. */}
            <span
                className="sv-pane-badge"
                data-testid="phrase-instance-status"
                data-state={status}
                title={
                    status === 'signed off'
                        ? 'this instance is signed off; its compiled result is what a downstream phrase seeds from'
                        : status === 'stopped'
                          ? 'this instance is stopped: its crew hold is on, and its text still exists'
                          : 'this instance is open: its groups are still moving'
                }
            >
                {status}
            </span>
            {/* SIGN OFF — omitted for a row that is already signed off (idempotent on the server, but a second
                press would be a control claiming work left to do). Confirm names the row, because a Story can hold
                several instances of this kind. */}
            {row.signed_off !== true && actions.signOffPhrase !== undefined ? (
                <ConfirmButton
                    className="sv-btn"
                    label="Sign off"
                    testId="phrase-instance-signoff"
                    confirmTestId="phrase-instance-signoff-confirm"
                    confirmText={`Sign off ${name}? Only this phrase instance is signed off; no sibling and no phase pointer moves.`}
                    onConfirm={() => {
                        void actions.signOffPhrase?.(storyId, row.id);
                    }}
                />
            ) : null}
            {/* DELETE — hard, no undo, siblings untouched. Kept on a signed-off row: the text is history, and the
                Author may still discard the instance. */}
            {actions.deletePhraseInstance !== undefined ? (
                <ConfirmButton
                    className="sv-btn sv-btn--danger"
                    label="Delete"
                    testId="phrase-instance-delete"
                    confirmTestId="phrase-instance-delete-confirm"
                    confirmText={`Delete ${name}? This removes only this phrase instance; its siblings are untouched, and there is no undo.`}
                    onConfirm={() => {
                        void actions.deletePhraseInstance?.(storyId, row.id);
                    }}
                />
            ) : null}
        </div>
    );
}

export default PhraseInstanceBar;
