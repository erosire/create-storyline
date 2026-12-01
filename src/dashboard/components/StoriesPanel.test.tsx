// W9 acceptance — "three Stories in three phases and three statuses; the one awaiting the
// Author is on top, and it is visibly a different kind of wait from the stalled one".
//
// AUTHOR'S DESK (2026-12-02) — the row is navigation, Stop and the gear. Stop now sits on the title line, in
// the corner the `ready` badge used to occupy (R1.2); the status word `ready` is gone from the row (R1.1); and
// Delete left the row for the Settings pane (R1.3), where the completely-stopped rule gates it. These tests pin
// that compact contract, plus the Clear control that remains on an open pending row. T4 (2026-11-30): there is NO
// workspace-level Resume — the workspace can be stopped as a whole, but each phrase instance and knowledge shelf
// is resumed from its own outline row.
import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { StoriesPanel } from './StoriesPanel';
import { click, renderShell, storyRow, type } from '../testing/shell-fakes';

/** The five rows W9 names, deliberately handed to the panel in an unsorted order. */
function fixture() {
    const signoff = storyRow('story_1', {
        title: 'Hollow Sea',
        phase: 'summary',
        status: 'pending',
        pending_kind: 'phase_signoff',
        trend: 'improving',
        levels: { summary: '2/2', plotlines: 'n/a', chapters: 'n/a', whole: '2/2' },
        status_reason: 'phase ① passed its bar · the Goal is clear'
    });
    const stalled = storyRow('story_2', {
        title: 'Salt Cartography',
        phase: 'plotlines',
        status: 'pending',
        pending_kind: 'stalled',
        summary_locked: true,
        trend: 'flat',
        levels: { summary: '2/2', plotlines: '5/7', chapters: 'n/a', whole: '7/9' },
        status_reason: 'C-4 has failed on chapters 6–9 for 11 rounds · the crews keep moving the mentor scene'
    });
    const working = storyRow('story_3', {
        title: 'Second Death',
        phase: 'chapters',
        status: 'ready',
        summary_locked: true,
        plotlines_locked: true,
        active_runs: 3,
        progress: 'chapters 4–7 drafted · hole in act 2',
        trend: 'improving',
        levels: { summary: '2/2', plotlines: '6/6', chapters: '7/9', whole: '9/12' }
    });
    const drained = storyRow('story_4', {
        title: 'Quiet Orchard',
        phase: 'chapters',
        status: 'pending',
        pending_kind: 'drained',
        summary_locked: true,
        plotlines_locked: true,
        trend: 'flat',
        levels: { summary: '2/2', plotlines: '6/6', chapters: '9/9', whole: '9/9' },
        status_reason: 'no critical or major left · 12 minor and 4 taste awaiting you'
    });
    const closed = storyRow('story_5', {
        title: 'Ash Lantern',
        phase: 'chapters',
        status: 'completed',
        summary_locked: true,
        plotlines_locked: true,
        trend: 'flat',
        levels: { summary: '2/2', plotlines: '6/6', chapters: '9/9', whole: '9/9' }
    });
    return [stalled, working, signoff, closed, drained];
}

const rowIds = () =>
    Array.from(document.querySelectorAll('li.story-row')).map((node) => (node as HTMLElement).dataset.story);
const rowFor = (id: string) => document.querySelector<HTMLElement>(`li.story-row[data-story="${id}"]`) as HTMLElement;

describe('StoriesPanel — the STORIES region (U-1 / U-1b / U-1c)', () => {
    it('loads the panel in chunks and appends the next one (U-1)', async () => {
        const first = Array.from({ length: 50 }, (_, index) => storyRow(`story_${index}`));
        const second = [storyRow('story_50')];
        const listStories = vi.fn(async (options?: { offset?: number }) => (options?.offset === 50 ? second : first));

        await renderShell(<StoriesPanel />, [], [], { listStories });

        expect(rowIds().length).toBe(50);
        expect(listStories).toHaveBeenCalledWith({ limit: 50, offset: 0 });

        await click(screen.getByTestId('stories-load-more'));

        expect(rowIds().length).toBe(51);
        expect(listStories).toHaveBeenLastCalledWith({ limit: 50, offset: 50 });
        expect(screen.queryByTestId('stories-load-more')).toBeNull();
    });

    it('puts the Story awaiting the Author on top, then the stall, then ready, then done (U-1)', async () => {
        await renderShell(<StoriesPanel />, fixture());
        expect(rowIds()).toEqual(['story_1', 'story_4', 'story_2', 'story_3', 'story_5']);
    });

    it('names the Story and one attention mark; the detail lives inside the Story', async () => {
        await renderShell(<StoriesPanel />, fixture());

        expect(rowFor('story_1').querySelector('.story-row__title')?.textContent).toBe('Hollow Sea');
        expect(rowFor('story_1').querySelector('.story-row__attention')?.textContent).toBe('needs your signature');
        expect(rowFor('story_2').querySelector('.story-row__attention')?.textContent).toBe('stuck');
        expect(rowFor('story_4').querySelector('.story-row__attention')?.textContent).toBe('leftovers need you');
        // R1.1 (2026-12-02) — `ready` is no longer a word on the row: Stop now occupies that corner, and a closed
        // ready row has nothing to say there. The status stays on `data-status` for the stylesheet and the tests.
        expect(rowFor('story_3').querySelector('.badge')).toBeNull();
        expect(rowFor('story_3').textContent).not.toContain('ready');
        // The statuses that still carry a mark keep it: `completed` has no attention chip to stand in for it.
        expect(rowFor('story_5').querySelector('.badge--completed')?.textContent).toBe('completed');

        // The levels/trend/phase strip are no longer on the navigation row.
        expect(rowFor('story_2').querySelector('[data-level]')).toBeNull();
        expect(rowFor('story_2').querySelector('[data-trend]')).toBeNull();
        expect(rowFor('story_2').querySelector('.phase-strip')).toBeNull();
        expect(rowFor('story_2').textContent).not.toContain('C-4 has failed');
    });

    // IDEAS (2026-11-29) — THE ROW PAINTS NOTHING FOR AN IDEA HOLD. It used to read "needs your pick", then
    // "crew picking an Idea"; both named a panel that left the workspace with the Ideas folder, and the second
    // still said Ideas out loud while the server had stopped producing the value for any current book
    // (`server/loop/status.ts`'s C4 note, `shared/types.ts:66-71` keeping it for stored rows only). No mark is the
    // honest answer, and it is the answer the rest of the desk gives for the same hold: the rail draws no Idea mark
    // (`story-nav.ts:storyAttention`), the header counts the book under Working (`TopBar.tsx:countWaits`), and the
    // badge says crew activity (`story-contract.storyStatusLabel`).
    it('paints no author mark for a legacy Idea hold, and not the awaiting colour (IDEAS, W-DESK C6)', async () => {
        const held = storyRow('story_6', {
            title: 'Gull Ledger',
            phase: 'plotlines',
            status: 'pending',
            pending_kind: 'idea_selection',
            status_reason: 'The Critic proposed three directions; the Author has not chosen one (D-28).'
        });

        await renderShell(<StoriesPanel />, [held]);

        // NOTHING ON THE ROW ACCUSES THE READER: no attention mark at all, and the tone is the crew's, not the
        // "the Author owes this one" colour L-34 reserves for a real wait.
        expect(rowFor('story_6').querySelector('.story-row__attention')).toBeNull();
        expect(rowFor('story_6').dataset.tone).toBe('running');
        // THE RETIRED WORDS, pinned as absences on the whole row — including the word the mark used to carry.
        const rowText = rowFor('story_6').textContent ?? '';

        expect(rowText).not.toContain('your pick');
        expect(rowText).not.toContain('crew picking');
        expect(rowText).not.toMatch(/\bIdea/);
        // The server's own reason line still prints; the desk adds nothing to it.
        expect(rowText).toContain('Gull Ledger');
    });

    it('ranks a legacy Idea hold with the crew’s books, not at the top of the author waits (IDEAS, 2026-11-29)', async () => {
        // U-1's rule is that the Stories ONLY the Author can move sit at the top. A book held on
        // `idea_selection` is not one of them any more: the tray is gone, the loop settles the selection itself,
        // and the queue publishes no idea rows, so no author press exists to lead with. It ranks beside `ready`.
        const authorWait = storyRow('story_a', {
            title: 'Hollow Sea',
            status: 'pending',
            pending_kind: 'finding_approval'
        });
        const legacyHold = storyRow('story_b', {
            title: 'Gull Ledger',
            status: 'pending',
            pending_kind: 'idea_selection'
        });
        const crewWorking = storyRow('story_c', { title: 'Second Death', status: 'ready', active_runs: 2 });

        await renderShell(<StoriesPanel />, [legacyHold, authorWait, crewWorking]);

        expect(rowIds()).toEqual(['story_a', 'story_b', 'story_c']);
    });

    it('keeps awaiting, stalled and drained visibly different (U-1b / U-1c / L-34)', async () => {
        await renderShell(<StoriesPanel />, fixture());

        expect(rowFor('story_1').dataset.tone).toBe('awaiting');
        expect(rowFor('story_2').dataset.tone).toBe('stalled');
        expect(rowFor('story_4').dataset.tone).toBe('awaiting');
        expect(rowFor('story_4').getAttribute('data-pending-kind')).toBe('drained');

        expect(rowFor('story_1').querySelector('.story-row__attention')?.getAttribute('data-tone')).toBe('awaiting');
        expect(rowFor('story_2').querySelector('.story-row__attention')?.getAttribute('data-tone')).toBe('stalled');
        expect(rowFor('story_4').querySelector('.story-row__attention')?.getAttribute('data-tone')).toBe('finished');

        // The word "drained" is an internal name and must never reach the screen.
        expect(rowFor('story_4').textContent).not.toMatch(/drained/i);
    });

    it('moves Stop onto the open row’s title line, before the gear, and it pulls the cord (R1.2 / U-3 / P8)', async () => {
        const opened = vi.fn();
        const { client } = await renderShell(<StoriesPanel onOpenSettings={opened} />, fixture());

        // Closed rows are navigation only, even a ready row with live runs: no Stop, no controls row.
        expect(screen.queryByTestId('story-row-stop-story_3')).toBeNull();
        expect(rowFor('story_3').querySelector('[data-slot="controls"]')).toBeNull();

        const open = within(rowFor('story_3')).getByRole('button', { name: /Second Death/ });
        await click(open);

        const trail = rowFor('story_3').querySelector('.story-row__trail') as HTMLElement;
        const stop = within(trail).getByTestId('story-row-stop-story_3');
        const gear = within(trail).getByRole('button', { name: 'Settings' });

        // R1.2 — Stop is in the title line's trailing slot, immediately before the gear, and it is a sibling of
        // the open button, never a control nested inside it.
        expect(stop.className).toContain('button--stop');
        expect(stop.closest('.story-row__open')).toBeNull();
        expect(trail.firstElementChild).toBe(stop);
        expect(stop.nextElementSibling).toBe(gear);
        // R1.1 — the word `ready` never returns while the row is open: Stop took its place.
        expect(rowFor('story_3').textContent).not.toContain('ready');

        await click(stop);
        expect(client.stop).toHaveBeenCalledWith('story_3');
    });

    // R1b (2026-12-02) — STOP IS THE ONLY WAY INTO THE SETTINGS DELETE for a workspace that is not already
    // stopped. The old `ready || active_runs` predicate left an active `pending` or `completed` workspace with no
    // Stop at all, while Settings' Delete (and its note, "use the Stop button beside its name") waited forever.
    // These two rows are the fixture's own non-ready/non-stopped statuses: `story_1` is pending, `story_5` is
    // completed, and neither carries a live run.
    it('keeps Stop reachable on an active pending workspace, which is the way to the Settings Delete (R1b)', async () => {
        const { client } = await renderShell(<StoriesPanel />, fixture());

        await click(within(rowFor('story_1')).getByRole('button', { name: /Hollow Sea/ }));

        const stop = screen.getByTestId('story-row-stop-story_1');
        const trail = rowFor('story_1').querySelector('.story-row__trail') as HTMLElement;

        // Same title-line slot as the ready row: first in the trailing cluster, outside the open button.
        expect(trail.firstElementChild).toBe(stop);
        expect(stop.closest('.story-row__open')).toBeNull();

        await click(stop);
        expect(client.stop).toHaveBeenCalledWith('story_1');
    });

    it('keeps Stop reachable on an active completed workspace, which is the way to the Settings Delete (R1b)', async () => {
        const { client } = await renderShell(<StoriesPanel />, fixture());

        await click(within(rowFor('story_5')).getByRole('button', { name: /Ash Lantern/ }));

        const stop = screen.getByTestId('story-row-stop-story_5');
        const trail = rowFor('story_5').querySelector('.story-row__trail') as HTMLElement;

        expect(trail.firstElementChild).toBe(stop);
        expect(stop.closest('.story-row__open')).toBeNull();

        await click(stop);
        expect(client.stop).toHaveBeenCalledWith('story_5');
    });

    it('keeps Clear on the open pending row, in the controls row below the title (R1.3 / U-3)', async () => {
        const { client } = await renderShell(<StoriesPanel />, fixture());
        await click(within(rowFor('story_1')).getByRole('button', { name: /Hollow Sea/ }));

        const controls = rowFor('story_1').querySelector('[data-slot="controls"]') as HTMLElement;
        const clear = within(controls).getByRole('button', { name: 'Clear' });

        // R1.3 — Delete left this row; Clear is the only control the row still owns.
        expect(within(controls).queryByRole('button', { name: 'Delete' })).toBeNull();
        await click(clear);
        expect(client.clearPending).toHaveBeenCalledWith('story_1');
    });

    it('offers no workspace-level Resume, no Stop and no row Delete when the open Story is stopped (T4 / R1.3)', async () => {
        await renderShell(<StoriesPanel />, [
            storyRow('story_6', { title: 'Halted Sea', status: 'stopped' })
        ]);

        await click(within(rowFor('story_6')).getByRole('button', { name: /Halted Sea/ }));

        const row = rowFor('story_6');

        // T4 (2026-11-30) — THE AGGREGATE RESUME IS GONE. A stopped workspace has nothing to resume as a whole:
        // the Author resumes one phrase instance or one knowledge shelf from the outline. There is no controls
        // row left to hold anything either.
        expect(row.querySelector('[data-slot="controls"]')).toBeNull();
        expect(within(row).queryByRole('button', { name: 'Resume' })).toBeNull();
        expect(within(row).queryByRole('button', { name: 'Stop' })).toBeNull();
        expect(row.querySelector('.button--resume')).toBeNull();
        // R1.3 — DELETE LEFT THE ROW FOR SETTINGS. A stopped row is the one row Settings will allow it from,
        // which is exactly why the navigation list must not be able to fire it by accident.
        expect(within(row).queryByRole('button', { name: 'Delete' })).toBeNull();
        expect(row.querySelector('.button--delete')).toBeNull();
    });

    it('selecting a row opens the Story (U-4)', async () => {
        const { store } = await renderShell(<StoriesPanel />, fixture());
        const open = within(rowFor('story_2')).getByRole('button', { name: /Salt Cartography/ });
        await click(open);
        expect(store.getSnapshot().activeStoryId).toBe('story_2');
        expect(rowFor('story_2').dataset.active).toBe('true');
    });

    it('clicking the open Story again closes it and returns to the desk (U-4 / U-10)', async () => {
        const { store } = await renderShell(<StoriesPanel />, fixture());
        const open = within(rowFor('story_2')).getByRole('button', { name: /Salt Cartography/ });

        await click(open);
        expect(store.getSnapshot().activeStoryId).toBe('story_2');

        await click(open);
        expect(store.getSnapshot().activeStoryId).toBeNull();
        expect(rowFor('story_2').dataset.active).toBe('false');
    });
});

// WORKSPACE CREATE (2026-11-30) — the list of workspaces carries the press that grows it. The create used to be a tab
// on the home desk, three clicks from the list it fills, and the list itself had no way in. The press now sits in the
// heading row, immediately right of the word `Workspaces`, and it opens the name-only dialog (`NewWorkspaceDialog`)
// beside this rail. These two tests pin the POSITION and the WIRING; the dialog's own behaviour — the `{ title }`
// body, the refusal that keeps the draft, Escape and the backdrop — is `NewWorkspaceDialog.test.tsx`.
describe('StoriesPanel — the list carries its own create (T4 R1)', () => {
    it('puts the New workspace press in the heading row, beside the word it acts on', async () => {
        await renderShell(<StoriesPanel />, fixture());

        const panel = screen.getByTestId('stories-panel');
        const heading = panel.querySelector('.panel__title') as HTMLElement;
        const add = screen.getByTestId('stories-new-workspace');

        expect(heading.textContent).toBe('Workspaces');
        // One row, and the `+` is the thing right of the word: same parent, immediately after the heading.
        expect(add.parentElement).toBe(heading.parentElement);
        expect(heading.parentElement?.children[1] ?? null).toBe(add);
        expect(add.textContent).toBe('+ New workspace');
        // A symbol needs a name, and the name says what appears rather than leaving it to be discovered.
        expect(add.getAttribute('aria-label')).toBe('New workspace');
        expect(add.getAttribute('aria-haspopup')).toBe('dialog');
        expect(add.getAttribute('aria-expanded')).toBe('false');
        // The IDREF rides the mounted panel only — a pointer at an id that is not in the DOM is the dangling-IDREF
        // rule the rail's folded phrases already follow.
        expect(add.getAttribute('aria-controls')).toBeNull();
        expect(screen.queryByTestId('new-workspace-dialog')).toBeNull();
    });

    it('opens the name-only dialog from the press, and creates a workspace on a name alone', async () => {
        const { client } = await renderShell(<StoriesPanel />, fixture());

        await click(screen.getByTestId('stories-new-workspace'));

        const add = screen.getByTestId('stories-new-workspace');

        expect(add.getAttribute('aria-expanded')).toBe('true');
        expect(add.getAttribute('aria-controls')).toBe('new-workspace-dialog');
        expect(screen.getByRole('dialog')).toBeTruthy();

        await type(screen.getByTestId('new-workspace-name'), 'Hollow Sea II');
        await click(screen.getByTestId('new-workspace-create'));

        // ONE key in the body: the workspace exists first, and the Seed, the count and every phrase decision are
        // made later on the surface that owns them.
        expect((client.createStory as unknown as { mock: { calls: Array<[Record<string, unknown>]> } }).mock.calls.map(
            ([input]) => input
        )).toEqual([{ title: 'Hollow Sea II' }]);
        // A create that landed closes the ask: the panel is already showing the workspace it just made.
        expect(screen.queryByTestId('new-workspace-dialog')).toBeNull();
    });
});

// WORKSPACE SETTINGS (2026-11-30) — the Settings destination moved out of the rail's text rows and onto the
// workspace row itself: a gear in the corner the status badge shares, and the `stopped` word is gone from the row.
describe('StoriesPanel — the workspace row carries its Settings gear (WORKSPACE SETTINGS)', () => {
    it('draws the gear as a sibling of the row’s open button and presses through with the row’s id', async () => {
        const opened = vi.fn();

        await renderShell(<StoriesPanel onOpenSettings={opened} />, [
            storyRow('story_1', { title: 'Testing' })
        ]);

        const row = rowFor('story_1');
        const gear = within(row).getByRole('button', { name: 'Settings' });

        expect(gear.className).toContain('story-row__settings');
        // The open button is the row's navigation. A control nested inside it is not a control a browser fires on
        // its own, so the gear rides the row's trailing cluster in the second grid column — the corner the badge
        // occupies — as a sibling of the open button.
        expect(gear.closest('.story-row__open')).toBeNull();
        expect(gear.closest('.story-row__trail')).toBeTruthy();
        expect(gear.closest('li.story-row')).toBe(row);

        await click(gear);

        expect(opened).toHaveBeenCalledWith('story_1');
    });

    it('removes the `stopped` label, leaving the gear in its corner', async () => {
        await renderShell(<StoriesPanel onOpenSettings={() => undefined} />, [
            storyRow('story_1', { title: 'Testing', status: 'stopped' })
        ]);

        const row = rowFor('story_1');

        expect(row.querySelector('.badge--stopped')).toBeNull();
        expect(row.textContent).not.toContain('stopped');
        // The row still says the workspace is halted through its tone and `data-status`; only the WORD is gone.
        expect(row.dataset.status).toBe('stopped');
        expect(within(row).getByRole('button', { name: 'Settings' })).toBeTruthy();
    });
});
