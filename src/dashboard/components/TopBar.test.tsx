// U-3 (the cord is always reachable) + U-11 (progress reads as story, never as an idle spinner) +
// L-34's split of the waits. The header is ONE WORD ("Idle" / "Working" / "Awaiting you" /
// "Stuck"); the click opens the dialog with the to-do list and the kill switch.
import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { TopBar } from './TopBar';
import { ApiError } from '../api';
import { click, renderShell, storyRow } from '../testing/shell-fakes';

function rows() {
    return [
        storyRow('story_1', { title: 'Hollow Sea', status: 'pending', pending_kind: 'phase_signoff' }),
        storyRow('story_2', {
            title: 'Salt Cartography',
            status: 'pending',
            pending_kind: 'stalled',
            active_runs: 1,
            status_reason: 'C-4 has failed on chapters 6–9 for 11 rounds'
        }),
        storyRow('story_3', {
            title: 'Second Death',
            status: 'ready',
            active_runs: 2,
            progress: 'chapters 4–7 drafted · hole in act 2'
        }),
        storyRow('story_4', { title: 'Quiet Orchard', status: 'pending', pending_kind: 'drained' }),
        storyRow('story_5', { title: 'Ash Lantern', status: 'completed' })
    ];
}

describe('TopBar — one word, and the dialog behind it (U-3 / U-11)', () => {
    it('reads the sweep as ONE word: a stall outranks a wait, a wait outranks activity (U-11 / L-34)', async () => {
        const { container } = await renderShell(<TopBar />, rows());

        const status = screen.getByTestId('crew-status');
        expect(status.tagName).toBe('BUTTON');
        expect(status.textContent).toBe('Stuck');
        expect(status.getAttribute('data-state')).toBe('stuck');
        // Nothing else competes for the eye: no counters, no health prose, no visible cord.
        expect(screen.queryByTestId('crew-counts')).toBeNull();
        expect(screen.queryByTestId('health-line')).toBeNull();
        expect(screen.queryByTestId('global-stop')).toBeNull();
        expect(container.querySelectorAll("[class*='spinner'], [role='progressbar'], [role='status']")).toHaveLength(0);
    });

    it('says Awaiting you, Working or Idle when nothing is stuck', async () => {
        const awaiting = await renderShell(<TopBar />, [
            storyRow('story_1', { status: 'pending', pending_kind: 'phase_signoff' }),
            storyRow('story_2', { status: 'ready', active_runs: 1 })
        ]);
        expect(screen.getByTestId('crew-status').textContent).toBe('Awaiting you');
        awaiting.unmount();

        const working = await renderShell(<TopBar />, [storyRow('story_1', { status: 'ready', active_runs: 1 })]);
        expect(screen.getByTestId('crew-status').textContent).toBe('Working');
        working.unmount();

        await renderShell(<TopBar />, []);
        expect(screen.getByTestId('crew-status').textContent).toBe('Idle');
    });

    // W-DESK C6 (2026-11-29) — AN IDEA SELECTION IS CREW WORK, NOT A WAIT ON THE AUTHOR. This book used to put
    // "Awaiting you" in the strip and "pick an Idea from the tray — plotlines" in the to-do list, and the to-do was
    // the dead end: pressing it opened the workspace on the phrase the crew stands in, and no pane under that phrase
    // lists an Idea (the tray left with the Ideas folder). L-34's three states are a stall, a wait, and activity —
    // and a selection the loop settles by itself is the third.
    //
    // IDEAS (2026-11-29, second leg) — AND THE GROUP'S LINE NAMES NO IDEA EITHER. The fallback used to read "the
    // crew is picking an Idea"; with the queue's idea rows gone too
    // (`server/api/projections.ts:queueItems`, "NO IDEA ITEMS ANYWHERE IN THE QUEUE"), there is no surface left to
    // send anybody to, so the activity line is the generic one and the word Idea appears nowhere on this surface.
    it('treats an Idea selection as crew work, with no verb for the Author to chase (W-DESK C6)', async () => {
        const held = storyRow('story_7', {
            title: 'Gull Ledger',
            phase: 'plotlines',
            status: 'pending',
            pending_kind: 'idea_selection',
            progress: 'round 3 of the Summary is running'
        });

        await renderShell(<TopBar />, [held]);

        // THE ONE WORD. Nothing is owed, so the strip reports the crew rather than a debt.
        expect(screen.getByTestId('crew-status').textContent).toBe('Working');
        expect(screen.getByTestId('crew-status').getAttribute('data-state')).toBe('working');

        await click(screen.getByTestId('crew-status'));

        const dialog = screen.getByRole('dialog');

        expect(within(dialog).getByTestId('crew-counts').textContent).toBe('0 awaiting you0 stuck1 working0 done');

        // THE ROW IS STILL THERE — the dialog answers "is anything moving?" — but it rides the activity group with
        // the crew's own line, and carries none of the retired author verbs.
        expect(
            Array.from(dialog.querySelectorAll('[data-testid^="crew-todo-"]')).map((node) =>
                node.getAttribute('data-testid')
            )
        ).toEqual(['crew-todo-story_7']);

        const todo = within(dialog).getByTestId('crew-todo-story_7');

        expect(todo.getAttribute('data-tone')).toBe('working');
        expect(todo.textContent).toContain('round 3 of the Summary is running');
        // THE TO-DO REGION, not the whole dialog: no Idea, no tray, and no author verb. (The dialog's health prose
        // is about the sweep and legitimately says it will "pick up anything you set ready", so the absence is
        // pinned where the Author's next action is written.)
        expect(todo.textContent).not.toMatch(/idea|tray|pick/i);
        expect(
            Array.from(dialog.querySelectorAll('[data-testid^="crew-todo-"]'))
                .map((node) => node.textContent)
                .join(' ')
        ).not.toMatch(/idea|tray|pick an/i);
    });

    it('gives a legacy Idea hold the generic activity line when the row carries no progress (IDEAS, 2026-11-29)', async () => {
        // THE FALLBACK IS THE COPY UNDER TEST. `progress` is the server's own line and usually says everything;
        // an empty one falls back to the desk's sentence, and that sentence used to name an Idea.
        const held = storyRow('story_8', {
            title: 'Gull Ledger',
            phase: 'plotlines',
            status: 'pending',
            pending_kind: 'idea_selection',
            progress: ''
        });

        await renderShell(<TopBar />, [held]);
        await click(screen.getByTestId('crew-status'));

        const todo = within(screen.getByRole('dialog')).getByTestId('crew-todo-story_8');

        expect(todo.textContent).toBe('Gull Ledgerthe crew is working');
        expect(todo.getAttribute('data-tone')).toBe('working');
    });

    it('opens the dialog with the to-do list, the counts and the health prose (U-11)', async () => {
        await renderShell(<TopBar />, rows());

        await click(screen.getByTestId('crew-status'));

        const dialog = screen.getByRole('dialog');
        expect(dialog.getAttribute('aria-modal')).toBe('true');

        // L-22's specific stuck thing beats the activity line: the Author reads it once.
        const health = within(dialog).getByTestId('health-line');
        expect(health.textContent).toContain('C-4 has failed on chapters 6–9 for 11 rounds');
        expect(health.textContent).not.toMatch(/loop running|working…|loading/i);

        // 2 by-design waits (sign-off, drained) · 1 stuck · 1 working · 1 done.
        expect(within(dialog).getByTestId('crew-counts').textContent).toBe('2 awaiting you1 stuck1 working1 done');

        // Every Story that needs the Author is named, stuck first.
        const todos = Array.from(dialog.querySelectorAll('[data-testid^="crew-todo-"]')).map((node) =>
            node.getAttribute('data-testid')
        );
        expect(todos).toEqual(['crew-todo-story_2', 'crew-todo-story_1', 'crew-todo-story_4', 'crew-todo-story_3']);
        expect(within(dialog).getByTestId('crew-todo-story_2').textContent).toContain(
            'C-4 has failed on chapters 6–9 for 11 rounds'
        );
        // B4-C1 — A SIGN-OFF IS PER INSTANCE. The to-do names the phrase detail pane where the row's own control
        // lives (the rail carries no sign-off), and it never tells the Author to "sign off the phase" with no global
        // accept on the desk (the legacy phase label that used to dead-end here).
        const signoff = within(dialog).getByTestId('crew-todo-story_1');

        expect(signoff.textContent).toBe('Hollow Seaa phrase instance is ready for sign-off in its pane');
        expect(signoff.textContent).not.toContain('sign off the phase');
        expect(signoff.textContent).not.toContain('summary');
    });

    it('puts the cord in the dialog and pulls it on every Story that could still be moving (U-3 / P8)', async () => {
        const { client, container } = await renderShell(<TopBar />, rows());

        await click(screen.getByTestId('crew-status'));
        const dialog = screen.getByRole('dialog');
        const stop = within(dialog).getByTestId('global-stop');

        expect(stop.tagName).toBe('BUTTON');
        expect(stop.textContent).toBe('Stop everything');
        // The size contract: exactly one control carries a size, and the stylesheet makes `xl`
        // ~2x the height of the rest — the cord is the biggest control in the shell (U-3).
        expect(stop.getAttribute('data-size')).toBe('xl');
        expect(container.querySelectorAll('[data-size]')).toHaveLength(1);
        expect(stop.className).toBe('stop-all');

        await click(stop);
        // `ready` and the Story with a live run get stopped; `completed` and an already
        // stopped Story are skipped, because P8's cord has nothing to halt there.
        expect(client.stop).toHaveBeenCalledTimes(2);
        expect((client.stop as unknown as { mock: { calls: string[][] } }).mock.calls.map((call) => call[0])).toEqual([
            'story_2',
            'story_3'
        ]);
        // Pulling the cord closes the panel it was pulled from.
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('makes each to-do row the way to do it: the click opens that Story', async () => {
        const { client } = await renderShell(<TopBar />, rows());

        await click(screen.getByTestId('crew-status'));
        await click(screen.getByTestId('crew-todo-story_1'));

        expect(client.getStory).toHaveBeenCalledWith('story_1');
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('closes the dialog without acting when the Author dismisses it', async () => {
        await renderShell(<TopBar />, rows());

        await click(screen.getByTestId('crew-status'));
        await click(screen.getByTestId('crew-dialog-close'));

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.getByTestId('crew-status').getAttribute('aria-expanded')).toBe('false');
    });

    // T15 — the shell's one asynchronous refusal line is a live status, not painted prose. `role="alert"` makes
    // the server's sentence announced when it lands; the existing dismiss verb still removes it.
    it('announces the refusal line as an alert and dismisses it through the existing verb', async () => {
        const { store } = await renderShell(<TopBar />, rows(), [], {
            listStories: vi.fn(async () => {
                throw new ApiError(503, 'the workspace list refused');
            })
        });

        const alert = screen.getByRole('alert');

        expect(alert.getAttribute('data-testid')).toBe('error-line');
        expect(alert.textContent).toContain('the workspace list refused');

        await click(within(alert).getByRole('button', { name: 'dismiss' }));

        expect(store.getSnapshot().error).toBeNull();
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('prints the release date and time under the wordmark, not a version', async () => {
        const { container } = await renderShell(<TopBar />, []);

        expect(container.querySelector<HTMLElement>('.topbar__version')?.textContent).toMatch(
            /^\d{2}\.\d{2}\.\d{6}$/
        );
    });
});
