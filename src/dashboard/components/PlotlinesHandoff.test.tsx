// B4 (2026-12-02) — the Summary's Plotlines control is a DOOR to the source/clean-version start surface, not a start.
//
// What this suite pins:
//   · no start verb is called here — the retired `{source:'compiled'}` press is gone, because every start must let the
//     Author choose a source phrase and a specific clean compiled version;
//   · the press navigates (`onOpenSeed`), and the sentence names the rail's `+` as the other way in;
//   · a host that renders the card without navigation gets a SHUT control that says why (U-16), never a dead click.
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { PlotlinesHandoff } from './PlotlinesHandoff';
import { fixtureActions, fixturePhrase, fixtureView } from '../testing/story-fixtures';
import type { StoryViewData } from './story-contract';

/** The grouped book the card sits on; the compiled flag no longer gates it (the start surface owns that read). */
function handoffView(): StoryViewData {
    return fixtureView({ phrase: fixturePhrase() });
}

describe('PlotlinesHandoff — a door to the Plotlines Seed/start surface (B4)', () => {
    it('opens the Seed pane on a press and never fires a start', () => {
        const { actions, calls } = fixtureActions();
        let opened = 0;
        render(
            <PlotlinesHandoff
                view={handoffView()}
                onOpenSeed={() => {
                    opened += 1;
                }}
            />
        );

        const button = screen.getByTestId('plotlines-handoff-start');

        expect(button.textContent).toBe('New Plotlines instance — choose its Seed');
        expect(button.hasAttribute('disabled')).toBe(false);
        expect(button.getAttribute('title')).toBe(
            'Open Plotlines’s Seed pane: choose any started phrase and one of its clean compiled versions for the new instance’s Seed.'
        );

        fireEvent.click(button);

        expect(opened).toBe(1);
        // NO START SURFACE BYPASS: this card cannot send a body, because the version choice happens in the pane.
        expect(calls.startPhrase).toBeUndefined();
        expect(calls.submitPhraseSeed).toBeUndefined();
        // The way in through the rail is stated, not implied.
        expect(screen.getByTestId('plotlines-handoff-note').textContent).toContain(
            'The + beside Plotlines in the Phrases rail opens the same choice'
        );
        void actions;
    });

    it('is shut with its reason when the pane was rendered without navigation', () => {
        render(<PlotlinesHandoff view={handoffView()} />);

        const button = screen.getByTestId('plotlines-handoff-start');

        expect(button.hasAttribute('disabled')).toBe(true);
        expect(button.getAttribute('title')).toBe(
            'This pane was rendered without the rail’s navigation, so there is no Seed pane to open.'
        );
    });
});
