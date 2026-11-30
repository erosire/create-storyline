// WORKSPACE CREATE — the left rail's name-only dialog (2026-11-30).
//
// WHY THIS DIALOG EXISTS, AND WHY IT ASKS FOR ONE WORD. A workspace used to need a name AND a Seed: the create gate
// refused a blank Seed because phase ①'s crews expand it (D-4). That made the first act on the desk the hardest one —
// the Author had to write the book's brief before they were allowed to have a book at all. The engine now accepts a
// create with no `idea` at all (`api.ts:CreateStoryInput.idea` is optional and `POST /stories` mints no placeholder),
// so the desk asks for the name and nothing else: `POST /stories` with a body of exactly `{ title }`. The Seed still
// belongs to a PHRASE (U-25), and it arrives on that phrase's own Seed pane, where the Author chooses its source with
// the picker and the proofread — the same surfaces every later phrase uses.
//
// WHY IT IS A DIALOG, AND WHY THE DIALOG IS ON THE LEFT. The press that grows a workspace sits in the Workspaces
// panel — the rail that LISTS them — so the thing it opens belongs beside that rail, not in the middle of the content
// area over a book the Author is already reading. It is the desk's second modal (the first is `TopBar`'s crew status,
// `.crew-dialog*`), and it follows the same rules that dialog does: `role="dialog"` + `aria-modal`, the heading is the
// accessible name (`aria-labelledby`, never a bare `aria-label` on a dialog that has a visible title), Escape closes,
// the backdrop closes, and Close/Cancel are one word each.
//
// IT CLOSES ONLY ON SUCCESS. `state.ts:createStory` makes the new workspace THE active one the moment the row lands,
// so a dialog that stayed open after a create would be a rail asking for a name it already has. A refused create
// therefore keeps the dialog open with the Author's draft in the box — the server's sentence is the reason, and it
// rides the shell's error line (`state.ts:mutate`), which this component prints under the field while a press in THIS
// dialog has failed. Closing on failure would throw away the name they just typed and hide the sentence.
//
// A CANCELLED DIALOG DROPS ITS DRAFT. The HomeDesk create tab keeps its draft across a failure because it is the
// screen the Author is parked on; this one is a two-second ask opened from a list, and a name left behind a closed
// dialog is a name the Author cannot see, about to be sent by a press they did not mean.
import { useEffect, useRef, useState } from 'react';
import { useDashboard, useDashboardStore } from '../state';

export interface NewWorkspaceDialogProps {
    /** Whether the dialog is on screen. Closed means NOT mounted — a hidden form is a form a Submit key can still find. */
    open: boolean;
    /** Dismissal, from Close, Cancel, Escape or the backdrop. The create itself calls it too, on success. */
    onClose: () => void;
}

export function NewWorkspaceDialog({ open, onClose }: NewWorkspaceDialogProps) {
    const store = useDashboardStore();
    // The shell's one error line: on a refused create it holds the server's sentence VERBATIM (L-13 — the desk never
    // rewrites a refusal into its own words), which is why this dialog borrows it instead of inventing a message.
    const { error } = useDashboard();
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);
    // THE FAILURE IS THIS DIALOG'S. The flag, not the line itself, decides whether the sentence shows: `error` outlives
    // any single request, so printing it unconditionally would blame an older failure for a create that has not been
    // pressed yet. It is cleared by the next press.
    const [refused, setRefused] = useState(false);
    // The box takes the keyboard the moment the dialog opens — an Author who pressed a button to get here should be
    // typing, not clicking a second time to put the caret in the field.
    const input = useRef<HTMLInputElement>(null);

    // Escape closes. `TopBar.tsx:153-158` states the rule for this desk's dialogs: a panel this small should not trap
    // the Author. The listener is bound only while the dialog is mounted, and torn down with it.
    useEffect(() => {
        if (!open) return undefined;

        const onKeyDown = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
            }
        };

        window.addEventListener('keydown', onKeyDown);

        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, onClose]);

    // Every opening is a fresh ask: the draft, the busy flag and the refusal line are all retired, and the field is
    // focused. Both live in one effect because both are the thing that happens WHEN the dialog opens.
    useEffect(() => {
        if (!open) return;

        setName('');
        setBusy(false);
        setRefused(false);
        input.current?.focus();
    }, [open]);

    const trimmed = name.trim();

    const submit = async (): Promise<void> => {
        // A blank name is the only thing that can stop this press, and the button is disabled for it too — the guard
        // is here because Enter in the field submits the form without ever touching the button.
        if (trimmed.length === 0 || busy) return;

        setBusy(true);
        setRefused(false);
        // ONE KEY IN THE BODY. No `idea`, no `chapter_count`, no `start_phrase`: the workspace exists first, and every
        // later decision is made on the surface that owns it (`routes.ts` answers a title-only create with a real row,
        // and the engine opens the workspace on the phrase its catalog mints).
        const row = await store.createStory({ title: trimmed });

        setBusy(false);

        if (row === null) {
            setRefused(true);

            return;
        }

        setName('');
        onClose();
    };

    if (!open) return null;

    return (
        // The backdrop carries the dismissal (a click outside the panel is the same act as Cancel) and the LEFT
        // alignment: the panel sits at the rail's edge, beside the Workspaces list it belongs to (`styles/app.css`
        // `.workspace-dialog__backdrop`), not centred over the content area the Author just left.
        <div
            className="workspace-dialog__backdrop"
            data-testid="new-workspace-backdrop"
            onClick={onClose}
        >
            <div
                className="workspace-dialog"
                id="new-workspace-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="new-workspace-title"
                data-testid="new-workspace-dialog"
                // The panel's own click must not reach the backdrop handler — clicking INSIDE the dialog is not a
                // dismissal, and this one would close the form the Author is typing in.
                onClick={(event) => event.stopPropagation()}
            >
                <header className="workspace-dialog__head">
                    <h2 className="workspace-dialog__title" id="new-workspace-title">
                        New workspace
                    </h2>
                    <button
                        type="button"
                        className="button button--ghost"
                        data-testid="new-workspace-close"
                        onClick={onClose}
                    >
                        Close
                    </button>
                </header>
                {/* THE ONE HINT THAT MATTERS HERE: it answers the question the old form made the Author guess — whether
                    the box they are not seeing (the Seed) is still owed. It is not, and the words say where it moved. */}
                <p className="panel__hint">a name is all a workspace needs to exist — its Seed arrives on each phrase's own pane.</p>
                <form
                    className="workspace-dialog__form"
                    data-testid="new-workspace-form"
                    onSubmit={(event) => {
                        event.preventDefault();
                        void submit();
                    }}
                >
                    <label className="field">
                        <span className="field__label">Name</span>
                        <input
                            ref={input}
                            className="field__input"
                            name="title"
                            data-testid="new-workspace-name"
                            value={name}
                            autoComplete="off"
                            placeholder="the mentor's second death"
                            onChange={(event) => setName(event.target.value)}
                        />
                    </label>
                    {refused ? (
                        <p className="field__hint field__hint--warn" data-testid="new-workspace-error">
                            {error ?? 'the workspace was not created.'}
                        </p>
                    ) : null}
                    <div className="workspace-dialog__actions">
                        <button
                            type="submit"
                            className="button"
                            data-testid="new-workspace-create"
                            disabled={trimmed.length === 0 || busy}
                        >
                            Create
                        </button>
                        <button
                            type="button"
                            className="button button--ghost"
                            data-testid="new-workspace-cancel"
                            onClick={onClose}
                        >
                            Cancel
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default NewWorkspaceDialog;
