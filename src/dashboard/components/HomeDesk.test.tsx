// U-10 / U-12 — the home desk is tabbed: requests first, then the create form.
// WORKSPACE (2026-11-29) — the structure is untouched and the noun moved: the second tab creates a WORKSPACE, and
// the form under it says so. The gate the upgrade added is not a tab — with no workspace open the rail, the
// Knowledge section and the phrase panes are not on screen at all, so this is the only act with somewhere to put
// its answer.
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { HomeDesk, type HomeTab } from './HomeDesk';
import { click, queueItem, renderShell } from '../testing/shell-fakes';

/** The shell owns the tab; this harness gives the standalone desk the same controlled prop. */
function Desk() {
    const [tab, setTab] = useState<HomeTab>('requests');
    return <HomeDesk tab={tab} onTab={setTab} />;
}

describe('HomeDesk — Requests and Create New Workspace (U-10 / U-12)', () => {
    it('opens on Requests, with the queue, and keeps the create form on its own tab', async () => {
        await renderShell(<Desk />, [], [queueItem('finding_1')]);

        expect(screen.getByTestId('author-queue')).toBeTruthy();
        expect(screen.queryByTestId('new-story-form')).toBeNull();
        expect(screen.getByRole('tab', { name: /Requests/ }).getAttribute('aria-selected')).toBe('true');

        // WORKSPACE (2026-11-29) — the tab and the form under it both say the new noun; the tab ORDER and the panel
        // ids are the ones U-10 pinned, so the queue keeps its address.
        await click(screen.getByRole('tab', { name: 'Create New Workspace' }));

        expect(screen.getByTestId('new-story-form')).toBeTruthy();
        expect(screen.getByText('Create a Workspace')).toBeTruthy();
        expect(screen.queryByTestId('author-queue')).toBeNull();
    });
});
