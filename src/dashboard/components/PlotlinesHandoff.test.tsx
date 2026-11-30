// T-W4 (2026-11-30) — the Summary's Plotlines control is ONE BUTTON.
//
// What this suite pins:
//   · the surface renders a single `Start Plotlines` button — no custom Seed field, no proofread control, no
//     other-phrase picker, and no receipt card;
//   · the press sends exactly `(storyId, 'plotlines', { source: 'compiled' })`, so the new phrase's Seed is the
//     compiled Summary and nothing else;
//   · a shut button states the wire's or the shell's own reason, and a forced click sends nothing;
//   · the button survives a started Plotlines phrase, because the route creates a NEW phrase per press (S2).
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { PlotlinesHandoff } from './PlotlinesHandoff';
import { fixtureActions, fixturePhrase, fixtureView } from '../testing/story-fixtures';
import type { StoryViewData } from './story-contract';

/** The grouped book, with the compiled flag the button reads set by the caller. */
function handoffView(compiled: boolean, started = false): StoryViewData {
    const view = fixtureView({ phrase: fixturePhrase() });

    return {
        ...view,
        phrase_started: { summary: true, plotlines: started },
        summary_compiled: compiled
    };
}

describe('PlotlinesHandoff — one button starts a new Plotlines phrase from the compiled Summary', () => {
    it('renders the one button and sends the compiled Summary as the Seed', () => {
        const { actions, calls } = fixtureActions();
        const { container } = render(<PlotlinesHandoff view={handoffView(true)} actions={actions} />);

        const button = screen.getByTestId('plotlines-handoff-start');

        expect(button.textContent).toBe('Start Plotlines');
        expect(button.hasAttribute('disabled')).toBe(false);
        expect(button.getAttribute('title')).toBe(
            'Create a new Plotlines phrase from the compiled Summary as its Seed.'
        );

        // THE SURFACE IS ONLY THE BUTTON AND ITS REFUSAL SLOT. The custom field, the proofread ask, the
        // other-phrase picker and the old receipt are gone.
        expect(container.querySelector('[data-testid="plotlines-handoff-custom"]')).toBeNull();
        expect(container.querySelector('[data-testid="plotlines-handoff-cleanup"]')).toBeNull();
        expect(container.querySelector('[data-testid="plotlines-handoff-alternatives"]')).toBeNull();
        expect(container.querySelector('[data-testid="plotlines-handoff-started"]')).toBeNull();
        expect(screen.queryByRole('textbox')).toBeNull();
        expect(container.querySelector('[data-testid="plotlines-handoff-refusal"]')).toBeNull();

        fireEvent.click(button);

        // THE BODY, EXACTLY: the compiled arm names no custom text and no other phrase.
        expect(calls.startPhrase).toEqual([['s1', 'plotlines', { source: 'compiled' }]]);
    });

    it('stays available when a Plotlines phrase already exists, because each press creates a new instance', () => {
        const { actions, calls } = fixtureActions();
        render(<PlotlinesHandoff view={handoffView(true, true)} actions={actions} />);

        const button = screen.getByTestId('plotlines-handoff-start');

        expect(button.textContent).toBe('Start Plotlines');
        expect(button.hasAttribute('disabled')).toBe(false);

        fireEvent.click(button);

        expect(calls.startPhrase).toEqual([['s1', 'plotlines', { source: 'compiled' }]]);
    });

    it('refuses while the Summary is not compiled, and says where the wait is', () => {
        const { actions, calls } = fixtureActions();
        render(<PlotlinesHandoff view={handoffView(false)} actions={actions} />);

        const button = screen.getByTestId('plotlines-handoff-start');

        expect(button.textContent).toBe('Start Plotlines');
        expect(button.hasAttribute('disabled')).toBe(true);
        expect(button.getAttribute('title')).toBe(
            'There is no compiled Summary to start from yet — the Overview (or the reviewed Summary) is the text the phrase copies, so the gate is above this control (R5).'
        );
        expect(screen.getByTestId('plotlines-handoff-refusal').textContent).toBe(button.getAttribute('title'));

        // A forced click on a shut control sends nothing.
        fireEvent.click(button);

        expect(calls.startPhrase).toBeUndefined();
    });

    it('states the missing verb when the shell has no start action', () => {
        render(<PlotlinesHandoff view={handoffView(true)} />);

        const button = screen.getByTestId('plotlines-handoff-start');

        expect(button.hasAttribute('disabled')).toBe(true);
        expect(button.getAttribute('title')).toBe('The phrase start route is not available in this shell.');
        expect(screen.getByTestId('plotlines-handoff-refusal').textContent).toBe(
            'The phrase start route is not available in this shell.'
        );
    });
});
