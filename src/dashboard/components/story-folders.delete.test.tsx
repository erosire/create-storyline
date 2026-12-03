// R1 (2026-12-02) — DELETE MOVED INTO SETTINGS, and only a COMPLETELY stopped workspace may be deleted.
//
// The request's rule is one sentence: "Workspaces must be completely Stopped before Delete is possible."
// The pane therefore gates the press on BOTH facts the row exposes:
//
//   1. `story.status === 'stopped'` — the whole-book cord has been pulled. `author_stop` is deliberately NOT
//      consulted: a workspace stopped before that flag existed is still stopped, while a `ready` row carrying
//      `author_stop: true` is not "completely stopped" (it was re-armed by something else).
//   2. no live run (`isLiveRun` — spawning / working / reporting). A stopped workspace can still have a run
//      finishing; the pane says how many are left instead of offering the destructive press.
//
// The button is still ask-once, but the ask is a modal (`ConfirmDialog`): the first click opens the dialog, and
// nothing is sent until its Delete press. A test that clicked once and saw `calls.deleteStory` would pin the exact
// accident this move exists to prevent.
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SettingsPane } from './story-folders';
import { fixtureActions, fixtureRuns, fixtureView } from '../testing/story-fixtures';
import type { StoryViewData } from './story-contract';
import type { StoryStatus } from '../../types';

/** The fixed half of the Settings note; the enabled state appends the "completely stopped" sentence. */
const DELETE_NOTE =
    'Deleting a workspace removes every record, its knowledge directory, its sessions and its threads — this cannot be undone.';
const STOPPED_NOTE = `${DELETE_NOTE} The workspace is completely stopped: no run is still live.`;

/**
 * The Settings pane on one Story row. `runs` defaults to `[]` — the landed answer for "nothing is running" —
 * and `fixtureRuns()` carries exactly one live writer (`r-5`, `state:'working'`) beside one torn-down editor, so
 * the "still finishing" case counts 1 without inventing a run shape.
 */
function desk(
    options: { status?: StoryStatus; runs?: ReturnType<typeof fixtureRuns>; unwired?: boolean } = {}
) {
    const { actions, calls } = fixtureActions();
    const base = fixtureView();
    const view: StoryViewData = {
        ...base,
        story: { ...base.story, status: options.status ?? 'stopped' },
        runs: options.runs ?? []
    };

    return {
        calls,
        view,
        element: (
            <SettingsPane
                view={view}
                actions={options.unwired ? { ...actions, deleteStory: undefined } : actions}
            />
        )
    };
}

describe('SettingsPane — deleting a workspace (R1)', () => {
    it('disables Delete on a ready workspace and tells the Author to Stop it first (R1.4)', () => {
        render(desk({ status: 'ready' }).element);

        const section = screen.getByTestId('setting-delete-workspace');
        const button = screen.getByRole('button', { name: 'Delete workspace' }) as HTMLButtonElement;

        // The section is named in its own words, so the destructive press cannot be mistaken for a Setting.
        expect(section.querySelector('.sv-setting-name')?.textContent).toBe('Delete workspace');
        // `ready` + zero live runs is still not stopped: the status is the first half of the rule.
        expect(button.disabled).toBe(true);
        expect(button.getAttribute('title')).toBe(
            'Stop the workspace first — use the Stop button beside its name in the Workspaces list.'
        );
        // The note stays the plain consequence sentence: nothing is "fully stopped" to claim here.
        expect(screen.getByTestId('delete-workspace-note').textContent).toBe(DELETE_NOTE);
    });

    it('enables Delete on a stopped workspace, opens a modal, and only sends on the modal confirm (R1.4)', () => {
        const harness = desk();

        render(harness.element);

        const button = screen.getByRole('button', { name: 'Delete workspace' }) as HTMLButtonElement;

        expect(button.disabled).toBe(false);
        // Live = enabled: the hover states the consequence before the first click.
        expect(button.getAttribute('title')).toBe('Delete "Neon Cathedral"? This cannot be undone.');
        expect(screen.getByTestId('delete-workspace-note').textContent).toBe(STOPPED_NOTE);
        // Rendering is not a write, and there is no dialog until the trigger is pressed.
        expect(harness.calls.deleteStory).toBeUndefined();
        expect(screen.queryByRole('dialog')).toBeNull();

        fireEvent.click(button);

        // One question, asked over the desk: the first click sends nothing.
        expect(harness.calls.deleteStory).toBeUndefined();
        expect(screen.getByRole('dialog').getAttribute('aria-modal')).toBe('true');
        expect(screen.getByTestId('delete-workspace-message').textContent).toBe(
            'Delete "Neon Cathedral"? This cannot be undone.'
        );
        // The safe press has the keyboard, so Enter does not delete by accident.
        expect(document.activeElement).toBe(screen.getByTestId('delete-workspace-cancel'));

        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

        // The exact argument the store's delete receives: THIS workspace, after the dialog closes.
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(harness.calls.deleteStory).toEqual([['s1']]);
    });

    it('closes the modal on Cancel without deleting', () => {
        const harness = desk();

        render(harness.element);

        fireEvent.click(screen.getByRole('button', { name: 'Delete workspace' }));
        fireEvent.click(screen.getByTestId('delete-workspace-cancel'));

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(harness.calls.deleteStory).toBeUndefined();
    });

    it('keeps Delete shut while a stopped workspace still has a live run, and names the wait (R1.4)', () => {
        const harness = desk({ runs: fixtureRuns() });

        render(harness.element);

        const button = screen.getByRole('button', { name: 'Delete workspace' }) as HTMLButtonElement;

        // `fixtureRuns()` holds one live writer. The status is `stopped`, but the workspace is not COMPLETELY
        // stopped, which is the request's whole condition.
        expect(button.disabled).toBe(true);
        expect(button.getAttribute('title')).toBe(
            'Waiting for 1 live run(s) to finish — the workspace is not completely stopped yet.'
        );
        expect(harness.calls.deleteStory).toBeUndefined();
    });

    it('disables Delete with its own reason when the shell binds no delete verb (U-16 / R1.4)', () => {
        render(desk({ unwired: true }).element);

        const button = screen.getByRole('button', { name: 'Delete workspace' }) as HTMLButtonElement;

        // A stopped workspace with zero runs would otherwise be deletable, but a button whose verb is absent is
        // a dead control; the reason names the missing binding instead of pretending the workspace is not stopped.
        expect(button.disabled).toBe(true);
        expect(button.getAttribute('title')).toBe(
            'This shell cannot delete a workspace: the delete verb is not bound here.'
        );
    });
});
