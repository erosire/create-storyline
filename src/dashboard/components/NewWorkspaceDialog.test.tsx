// WORKSPACE CREATE (2026-11-30) — a workspace needs a NAME, and the dialog that asks for one sits beside the list it
// grows.
//
// The defect this file refuses: a blank `Create` button until the Author has written the book's brief. The engine
// accepts a create with no `idea` (`api.ts:CreateStoryInput.idea` is optional), so the desk asks for one word and
// sends a body of exactly `{ title }` — the pin below asserts the ABSENT key, not an empty string, because `idea: ''`
// would claim the Author wrote an empty brief, which is a different fact from "no brief yet". The Seed is a phrase's
// own object (U-25) and arrives on that phrase's Seed pane.
//
// The dialog is mounted from `StoriesPanel`'s `+ New workspace` press, so the panel belongs beside the Workspaces rail
// rather than centred over the book the Author was reading — `styles/app.css` `.workspace-dialog__backdrop` carries
// that as `place-items: center start`, and the last test pins the rule, because "opens on the left" is a claim about
// CSS and nothing else in a jsdom render can say it.
//
// The remaining pins are the dialog contract this desk already ships for its other modal (`TopBar`'s crew status):
// the heading is the accessible name, Escape closes, the backdrop closes, a click INSIDE does not, and a cancelled
// ask drops its draft while a REFUSED one keeps both the draft and the server's sentence.
import { readFileSync } from 'node:fs';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';

import { NewWorkspaceDialog } from './NewWorkspaceDialog';
import { ApiError } from '../api';
import { click, renderShell, storyRow, type } from '../testing/shell-fakes';
import type { ApiClient } from '../api';

/** The bodies `POST /stories` actually received, as literal objects. */
function createCalls(client: ApiClient): Array<Record<string, unknown>> {
    return (client.createStory as unknown as { mock: { calls: Array<[Record<string, unknown>]> } }).mock.calls.map(
        ([input]) => input
    );
}

/**
 * Mounts the dialog INSIDE the shell (it reads the store for the create and the store's one error line for the
 * refusal) with a parent that owns `open` — the same arrangement `StoriesPanel` runs, and the only way a test can
 * press Close and then observe the dialog leaving, or re-open it.
 */
async function mount(options: { open?: boolean; createStory?: ApiClient['createStory'] } = {}) {
    const closes: number[] = [];

    function Parent() {
        // `open` is React state in the real panel (`StoriesPanel.tsx`), so the test's parent holds it the same way:
        // the dialog's own success dismissal, Cancel, Close and Escape all land HERE, and the reopen pin needs a
        // real open→closed→open transition rather than a re-render.
        const [open, setOpen] = useState(options.open ?? true);

        return (
            <>
                <button type="button" data-testid="test-open-dialog" onClick={() => setOpen(true)}>
                    open
                </button>
                <NewWorkspaceDialog
                    open={open}
                    onClose={() => {
                        closes.push(closes.length + 1);
                        setOpen(false);
                    }}
                />
            </>
        );
    }

    const shell = await renderShell(<Parent />, [storyRow('s1')], [], {
        ...(options.createStory === undefined ? {} : { createStory: options.createStory })
    });

    return { ...shell, closes };
}

describe('NewWorkspaceDialog — a name is the whole ask (T4 R1)', () => {
    it('mounts nothing while it is closed, so a Submit key cannot find a hidden form', async () => {
        await mount({ open: false });

        expect(screen.queryByTestId('new-workspace-dialog')).toBeNull();
        expect(screen.queryByTestId('new-workspace-name')).toBeNull();
    });

    it('names the dialog by its own heading, and hands the keyboard to the field', async () => {
        await mount();

        const dialog = screen.getByRole('dialog');

        // `aria-labelledby`, never a bare `aria-label`: the visible title IS the accessible name.
        expect(dialog.getAttribute('aria-modal')).toBe('true');
        expect(dialog.getAttribute('aria-labelledby')).toBe('new-workspace-title');
        expect(dialog.textContent).toContain('New workspace');
        // An Author who pressed a button to get here should be typing, not clicking a second time.
        expect(screen.getByTestId('new-workspace-name')).toBe(document.activeElement);
        // The line that answers the question the old form made the Author guess: the Seed is not owed here.
        expect(screen.getByText("a name is all a workspace needs to exist — its Seed arrives on each phrase's own pane.")).toBeTruthy();
    });

    it('keeps Create shut while the name is blank, and Enter in the field sends nothing', async () => {
        const { client } = await mount();

        const create = screen.getByTestId('new-workspace-create') as HTMLButtonElement;

        expect(create.disabled).toBe(true);

        // Enter is a real submit path — it never touches the button — so the guard lives in the submit as well.
        await fireEvent.keyDown(screen.getByTestId('new-workspace-name'), { key: 'Enter' });

        expect(createCalls(client)).toEqual([]);

        await type(screen.getByTestId('new-workspace-name'), 'The Second Death');

        expect((screen.getByTestId('new-workspace-create') as HTMLButtonElement).disabled).toBe(false);
    });

    it('creates the workspace on a NAME, and the body carries no other key', async () => {
        const { client, closes, store } = await mount();

        await type(screen.getByTestId('new-workspace-name'), '  The Second Death  ');
        await click(screen.getByTestId('new-workspace-create'));

        // ONE key, trimmed. No `idea`, no `chapter_count`, no `start_phrase`: the workspace exists first, and every
        // later decision is made on the surface that owns it.
        expect(createCalls(client)).toEqual([{ title: 'The Second Death' }]);
        // The create makes the new workspace THE active one (`state.ts:createStory`), so a dialog left open would be
        // a rail asking for a name the desk already has — and the ask really is gone, not hidden.
        expect(store.getSnapshot().activeStoryId).toBe('story_new');
        expect(closes).toHaveLength(1);
        expect(screen.queryByTestId('new-workspace-dialog')).toBeNull();
    });

    it('keeps a refused create open, with the Author’s name in the box and the server’s sentence under it', async () => {
        const { client, closes } = await mount({
            createStory: vi.fn(async (): Promise<never> => {
                throw new ApiError(409, 'a workspace named The Second Death already exists');
            })
        });

        await type(screen.getByTestId('new-workspace-name'), 'The Second Death');
        await click(screen.getByTestId('new-workspace-create'));

        expect(createCalls(client)).toEqual([{ title: 'The Second Death' }]);
        expect(closes).toHaveLength(0);
        // THE SERVER'S WORDS, verbatim (L-13): the desk does not rewrite a refusal into its own sentence, and it
        // does not throw away the name the Author has to correct.
        expect(screen.getByTestId('new-workspace-error').textContent).toBe(
            'a workspace named The Second Death already exists'
        );
        expect(screen.getByTestId('new-workspace-name')).toHaveProperty('value', 'The Second Death');
    });

    it('closes on Escape, on the backdrop, on Close and on Cancel — and creates on none of them', async () => {
        const { client, closes } = await mount();

        // The parent re-arms the dialog between dismissals (`test-open-dialog`), so each dismissal is observed from
        // the same starting frame: a typed name, nothing submitted.
        const reopen = async (): Promise<void> => {
            await click(screen.getByTestId('test-open-dialog'));
            await type(screen.getByTestId('new-workspace-name'), 'a name nobody submits');
        };

        // A click INSIDE the panel is not a dismissal — the panel's own handler stops the backdrop behind it, or
        // every click on the form the Author is typing in would close it.
        await fireEvent.click(screen.getByTestId('new-workspace-dialog'));

        expect(closes).toHaveLength(0);

        await click(screen.getByTestId('new-workspace-cancel'));

        expect(createCalls(client)).toEqual([]);
        expect(closes).toHaveLength(1);
        expect(screen.queryByTestId('new-workspace-dialog')).toBeNull();

        // The backdrop is the same act as Cancel: a click outside the panel is leaving the ask.
        await reopen();
        await click(screen.getByTestId('new-workspace-backdrop'));

        expect(closes).toHaveLength(2);

        await reopen();
        await fireEvent.keyDown(window, { key: 'Escape' });

        expect(closes).toHaveLength(3);

        await reopen();
        await click(screen.getByTestId('new-workspace-close'));

        expect(closes).toHaveLength(4);
        expect(createCalls(client)).toEqual([]);
    });

    it('opens every time on a fresh ask, so an abandoned name cannot be sent by a later press', async () => {
        const { closes } = await mount();

        await type(screen.getByTestId('new-workspace-name'), 'the one I did not want');
        await click(screen.getByTestId('new-workspace-cancel'));

        expect(closes).toHaveLength(1);

        // A name left behind a closed dialog is a name the Author cannot see, about to be sent by a press they did
        // not mean. Re-opening asks for the word again, with the shut button and no stale refusal line.
        await click(screen.getByTestId('test-open-dialog'));

        expect(screen.getByTestId('new-workspace-name')).toHaveProperty('value', '');
        expect(screen.queryByTestId('new-workspace-error')).toBeNull();
        expect((screen.getByTestId('new-workspace-create') as HTMLButtonElement).disabled).toBe(true);
    });

    it('places the panel at the rail’s edge, beside the list it grows (T4 R1)', () => {
        const css = readFileSync(`${import.meta.dirname}/../styles/app.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        const match = css.match(/\.workspace-dialog__backdrop\s*\{([^}]*)\}/);
        const rule = (match?.[1] ?? '').replace(/\s+/g, ' ').trim();

        // `center start` is the whole requirement: vertically centred, parked at the viewport's LEFT edge. A dialog
        // that reads `center` alone would sit over the content column the Author just left.
        expect(rule).toContain('place-items: center start;');
        expect(rule).toContain('position: fixed;');
        expect(rule).toContain('inset: 0;');
    });
});
