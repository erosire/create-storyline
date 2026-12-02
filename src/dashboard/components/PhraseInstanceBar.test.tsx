// B4 (2026-12-02) — the pane's per-instance action bar: its own state word, Sign off and Delete, each ask-once.
//
// THIS IS THE ONLY SURFACE THAT CARRIES BOTH VERBS (the rail is a navigator and renders neither); this suite pins the
// pane's copy against the ROW the cursor is on:
//   · the state word is the row's own (`signed off` / `stopped` / `open`), never `story.phase` or a kind-level flag;
//   · Sign off is omitted for an already-signed row, and its confirm sends the EXACT row id;
//   · Delete stays available on a signed-off row (the text is history, not a lock), and its confirm sends the id;
//   · nothing is sent before the confirming click, and an absent verb renders no control (U-16).
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { PhraseInstanceBar } from './PhraseInstanceBar';
import { fixtureActions, fixturePhraseInstances } from '../testing/story-fixtures';
import type { PhraseInstanceRow } from '../api';

const [summaryOne] = fixturePhraseInstances();

function row(overrides: Partial<PhraseInstanceRow> = {}): PhraseInstanceRow {
    return { ...summaryOne!, ...overrides };
}

describe('PhraseInstanceBar — one instance’s own sign-off and delete (B4)', () => {
    it('prints the row’s own state and sends the exact row id after the confirm', () => {
        const { actions, calls } = fixtureActions();

        render(<PhraseInstanceBar storyId="s1" row={row({ signed_off: false })} actions={actions} />);

        expect(screen.getByTestId('phrase-instance-status').textContent).toBe('open');
        const button = screen.getByTestId('phrase-instance-signoff');

        // ASK ONCE: the first press only swaps the control for the sentence + confirm pair.
        fireEvent.click(button);
        expect(calls.signOffPhrase).toBeUndefined();
        expect(screen.getByTestId('phrase-instance-signoff-confirm').textContent).toContain(
            'Sign off Summary 1? Only this phrase instance is signed off'
        );

        fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

        expect(calls.signOffPhrase).toEqual([['s1', 'ph_summary_1']]);
    });

    it('omits Sign off on a signed-off row, prints `signed off`, and still allows Delete', () => {
        const { actions, calls } = fixtureActions();

        render(<PhraseInstanceBar storyId="s1" row={row({ signed_off: true })} actions={actions} />);

        expect(screen.getByTestId('phrase-instance-status').textContent).toBe('signed off');
        expect(screen.queryByTestId('phrase-instance-signoff')).toBeNull();

        fireEvent.click(screen.getByTestId('phrase-instance-delete'));
        expect(calls.deletePhraseInstance).toBeUndefined();
        expect(screen.getByTestId('phrase-instance-delete-confirm').textContent).toContain(
            'This removes only this phrase instance; its siblings are untouched, and there is no undo.'
        );

        fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

        expect(calls.deletePhraseInstance).toEqual([['s1', 'ph_summary_1']]);
    });

    it('names a stopped row as stopped, and renders no press without the verbs', () => {
        const { actions } = fixtureActions();
        const { unmount } = render(
            <PhraseInstanceBar storyId="s1" row={row({ signed_off: false, stopped: true })} actions={actions} />
        );

        expect(screen.getByTestId('phrase-instance-status').textContent).toBe('stopped');
        unmount();

        render(<PhraseInstanceBar storyId="s1" row={row()} actions={{}} />);

        expect(screen.queryByTestId('phrase-instance-signoff')).toBeNull();
        expect(screen.queryByTestId('phrase-instance-delete')).toBeNull();
    });
});
