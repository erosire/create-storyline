// U-10 / U-12 — the home desk is the queue, with no create tab.
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { HomeDesk } from './HomeDesk';
import { queueItem, renderShell } from '../testing/shell-fakes';

describe('HomeDesk — the Requests queue (U-10 / U-12)', () => {
    it('opens on Requests with the queue, and has no Create New Workspace tab', async () => {
        await renderShell(<HomeDesk />, [], [queueItem('finding_1')]);

        expect(screen.getByTestId('author-queue')).toBeTruthy();
        expect(screen.getByRole('tab', { name: /Requests/ }).getAttribute('aria-selected')).toBe('true');
        expect(screen.queryByRole('tab', { name: 'Create New Workspace' })).toBeNull();
        expect(screen.queryByTestId('new-story-form')).toBeNull();
        expect(screen.queryByTestId('home-create')).toBeNull();
    });
});
