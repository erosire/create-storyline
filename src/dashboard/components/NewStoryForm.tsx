// §10.2 U-12 — the central create, and (T7 / C1, 2026-11-30) the desk's NAME-ONLY workspace create.
//
// WHY IT SITS ON THE HOME VIEW. U-12 requires the Dashboard to work with zero harnesses running, and the first thing
// that is true of a brand-new workspace is that nothing runs on it yet. So the entry point to the whole product is
// the one act that cannot fail for a reason the Author cannot act on: naming a book.
//
// NAME-ONLY, IN THE ORIGINAL AGREED DESIGN. The desk has two create surfaces, and they now make the same promise with
// the same body — `POST /stories` with exactly `{ title }`:
//   · `NewWorkspaceDialog.tsx` — the left rail's two-second ask, opened from the Workspaces list;
//   · this form — the HomeDesk "Create New Workspace" tab, the screen an Author who has nowhere to go lands on.
// The Seed is not part of the create. It belongs to a PHRASE (U-25), so it arrives on that phrase's own Seed pane
// (`PhraseSeedPane`), beside the source picker and the Editor's proofread — the surfaces every phrase uses, started or
// not. Everything this form used to carry around the Seed is elsewhere on the desk and unchanged:
//   · the proofread (`POST /phrases/:key/seed/cleanup`) stays on the phrase's Seed pane and in
//     `PlotlinesHandoff.tsx`, through `api.ts:requestSeedCleanupDraft` and `state.ts:requestSeedCleanupDraft`;
//   · the chapter-count declaration stays a wire field (`api.ts:CreateStoryInput.chapter_count`), and a create that
//     names one still records it — this form simply no longer asks, because the count binds a phase the workspace has
//     not entered yet;
//   · a create that names `idea` or `start_phrase` still works (`routes.ts` treats an omitted `start_phrase` as the
//     ordinary create), and the engine still mints no placeholder for a create that names neither.
// Removing a CONTROL is not removing an API: the engine's legacy idea/chapter creates are untouched, and the
// directive bar still opens a workspace from a plain sentence (`DirectiveBar.tsx`).
//
// WHY THE GATE IS THE NAME AND NOTHING ELSE. A blank name is the one fact `POST /stories` cannot work around, so it
// is the only thing that shuts the press; the trimmed value is what travels, and whitespace-only is blank.
import { useState } from 'react';
import { useDashboardStore } from '../state';

export function NewStoryForm() {
    const store = useDashboardStore();
    const [title, setTitle] = useState('');
    const [busy, setBusy] = useState(false);
    // THE TRIMMED VALUE IS THE CREATE. The Author's keystrokes stay in the box verbatim, so a trailing space cannot
    // reach the wire as part of a title, and a box of only spaces is the same answer as an empty one.
    const trimmed = title.trim();
    const canCreate = trimmed.length > 0 && !busy;

    const submit = async () => {
        if (!canCreate) {
            return;
        }

        setBusy(true);
        // ONE KEY IN THE BODY, byte-for-byte the dialog's: no `idea`, no `chapter_count`, no `start_phrase`. The
        // workspace exists first, and every later decision is made on the surface that owns it.
        const row = await store.createStory({ title: trimmed });

        setBusy(false);
        // Only cleared when the write landed — a refused create keeps the Author's draft, and the server's sentence
        // is already on the shell's error line (`state.ts:mutate`, L-13).
        if (row) {
            setTitle('');
        }
    };

    return (
        <form
            className="new-story"
            data-testid="new-story-form"
            onSubmit={(event) => {
                event.preventDefault();
                void submit();
            }}
        >
            {/* THE SAME SENTENCE THE DIALOG PRINTS (C1): one rule, one wording, so neither create surface can tell the
                Author that the other one asks for more than a name. */}
            <h2 className="panel__title">Create a Workspace</h2>
            <p className="panel__hint">
                a name is all a workspace needs to exist — its Seed arrives on each phrase’s own pane.
            </p>

            <label className="field">
                <span className="field__label">Name</span>
                <input
                    className="field__input"
                    name="title"
                    data-testid="field-title"
                    value={title}
                    autoComplete="off"
                    placeholder="the mentor's second death"
                    onChange={(event) => setTitle(event.target.value)}
                />
            </label>

            <button
                type="submit"
                className="button button--primary"
                data-testid="field-create"
                disabled={!canCreate}
                // U-16 — a shut control says WHICH fact shuts it. There is exactly one now, and the live tooltip says
                // what the press does NOT do, so an Author looking for the Seed box the form used to hold is told
                // where it went instead of guessing.
                title={
                    busy
                        ? 'The create is on its way.'
                        : canCreate
                          ? 'Creates the workspace with this name. No phrase starts on this press, and no Seed is asked for — a phrase starts on the Seed you give it, on that phrase’s own pane.'
                          : 'A workspace needs a name.'
                }
            >
                {/* The label names the one act this press performs — the verb the dialog's list-side twin uses too. */}
                {'Create the Workspace'}
            </button>
        </form>
    );
}

export default NewStoryForm;
