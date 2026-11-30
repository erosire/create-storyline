// W9 acceptance — "three Stories in three phases and three statuses; the one awaiting the
// Author is on top, and it is visibly a different kind of wait from the stalled one".
//
// THE ROW IS NOW ONE DECISION: it names the Story and says whether it needs the Author. Levels,
// the phase strip, the trend and the full status_reason live on the Story's own panes, whose rail
// highlights the artifact (`StoryOutline`). These tests pin that compact contract and the
// Stop/Delete controls being available on the open row. T4 (2026-11-30): there is NO workspace-level
// Resume — the workspace can be stopped as a whole, but each phrase instance and knowledge shelf is
// resumed from its own outline row.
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
        expect(rowFor('story_3').querySelector('.badge')?.textContent).toBe('ready');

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

    it('shows the open Story’s controls only on the open row, and Stop pulls its cord (U-3 / P8)', async () => {
        const { client } = await renderShell(<StoriesPanel />, fixture());

        expect(rowFor('story_3').querySelector('[data-slot="controls"]')).toBeNull();

        const open = within(rowFor('story_3')).getByRole('button', { name: /Second Death/ });
        await click(open);

        const controls = rowFor('story_3').querySelector('[data-slot="controls"]') as HTMLElement;
        await click(within(controls).getByRole('button', { name: 'Stop' }));
        expect(client.stop).toHaveBeenCalledWith('story_3');
    });

    it('offers NO workspace-level Resume when the open Story is stopped, while Delete stays available (T4)', async () => {
        await renderShell(<StoriesPanel />, [
            storyRow('story_6', { title: 'Halted Sea', status: 'stopped' })
        ]);

        const open = within(rowFor('story_6')).getByRole('button', { name: /Halted Sea/ });
        await click(open);

        const controls = rowFor('story_6').querySelector('[data-slot="controls"]') as HTMLElement;

        // T4 (2026-11-30) — THE AGGREGATE RESUME IS GONE. A stopped workspace has nothing to resume as a whole:
        // the Author resumes one phrase instance or one knowledge shelf from the outline. The row still offers the
        // destructive workspace verb, and no Stop, because the book is already halted.
        expect(within(controls).queryByRole('button', { name: 'Resume' })).toBeNull();
        expect(within(controls).queryByRole('button', { name: 'Stop' })).toBeNull();
        expect(controls.querySelector('.button--resume')).toBeNull();
        expect(within(controls).getByRole('button', { name: 'Delete' })).toBeTruthy();
    });

    it('deletes a Story and everything it owns only after the confirming click (P1)', async () => {
        const { client } = await renderShell(<StoriesPanel />, fixture());
        const open = within(rowFor('story_5')).getByRole('button', { name: /Ash Lantern/ });
        await click(open);

        const row = rowFor('story_5');
        await click(within(row).getByRole('button', { name: 'Delete' }));
        expect(client.deleteStory).not.toHaveBeenCalled();
        expect(within(row).getByText(/Delete "Ash Lantern" and everything it owns/)).toBeTruthy();

        await click(within(row).getByRole('button', { name: 'Confirm' }));
        expect(client.deleteStory).toHaveBeenCalledWith('story_5');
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
        // its own, so the gear is a SIBLING in the row's second grid column — the corner the badge occupies.
        expect(gear.closest('.story-row__open')).toBeNull();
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
