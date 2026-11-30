// T11 (2026-11-30) — the CLASSIC §4.3 Plotlines pane's heading is the PHRASE RULE, not a word this pane owns.
//
// WHY THIS FILE EXISTS AT ALL. `PlotlinesPane` is mounted for a book whose dial never moved (`StoryView.tsx:581`), and
// its heading was the literal `Plotlines` — the kind's catalog title — while the rail row above it reads the focused
// instance's label or, with no focused row, the phrase key (`plotlines`). The helper was fixed in T10 and this surface
// bypassed it, so only a pane-level pin catches the regression, exactly like `SummaryPane.test.tsx`'s T10 block.
//
// WHAT IS PINNED, all as exact strings: a focused Plotlines row's projected label verbatim; the PHRASE ID with no
// focused row; the PHRASE ID when the focused row is another kind's (the kind guard); and two Plotlines rows of one
// kind keeping their own names, because the lookup is by ROW ID. The pane's body is asserted in the same case so a
// heading-only render could not pass the file. The mounted half of the same seam is `StoryView.plotlines.test.tsx`.
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';

import { PlotlinesPane } from './PlotlinesPane';
import { fixturePhraseInstances, fixtureView } from '../testing/story-fixtures';
import type { PhraseInstanceRow } from '../api';

/** The classic book — the §4.3 records, no phrase read — framed with instance rows and a focus. */
function framedView(rows: PhraseInstanceRow[] | null, activePhraseId: string | null) {
    return fixtureView({ phraseInstances: rows, activePhraseId });
}

/**
 * EVERY pane heading in the frame, in DOM order. The scope is the pane's own `section.sv-plotlines`, so a card's
 * `plot-card-title` (an artifact heading, not a phrase heading) cannot be mistaken for the pane's word.
 */
function headings(container: HTMLElement): string[] {
    return Array.from(container.querySelectorAll<HTMLElement>('section.sv-plotlines .sv-pane-title')).map(
        (node) => node.textContent ?? ''
    );
}

describe('PlotlinesPane — the heading names the phrase the one rule allows (T11)', () => {
    it('falls back to the phrase ID with no focused row, and never to the catalog title', () => {
        const rows = fixturePhraseInstances();
        const { container } = render(<PlotlinesPane view={framedView(rows, null)} />);

        // One heading, and it is the phrase ID: the word the rail row above the pane prints. `Plotlines` was the
        // literal this pane hardcoded, and it is the second name the rule retires.
        expect(headings(container)).toEqual(['plotlines']);
        // The records themselves still render, so the heading claim is about a live pane, not an empty one.
        expect(container.querySelectorAll('.plot-card')).toHaveLength(2);

        // An empty focus is the same state, spelled the way a cleared `?phrase=` can spell it.
        expect(headings(render(<PlotlinesPane view={framedView(rows, '')} />).container)).toEqual(['plotlines']);
        // A rail that has not answered yet is the same answer: no rows, no instance word.
        expect(headings(render(<PlotlinesPane view={framedView(null, 'ph_plotlines_1')} />).container)).toEqual([
            'plotlines'
        ]);
    });

    it('titles the pane after the focused instance, printing its label verbatim', () => {
        const rows = fixturePhraseInstances();

        expect(headings(render(<PlotlinesPane view={framedView(rows, 'ph_plotlines_3')} />).container)).toEqual([
            'Plotlines 3'
        ]);

        // A label the Author renamed is the heading, trimmed — the projection owns the word, the pane echoes it.
        const renamed = rows.map((row) => (row.id === 'ph_plotlines_2' ? { ...row, label: '  the salt road  ' } : row));

        expect(headings(render(<PlotlinesPane view={framedView(renamed, 'ph_plotlines_2')} />).container)).toEqual([
            'the salt road'
        ]);

        // And a row the Author never named states the phrase it is a copy of, not an ordinal the desk composed.
        const unnamed = rows.map((row) => (row.id === 'ph_plotlines_1' ? { ...row, label: '' } : row));

        expect(headings(render(<PlotlinesPane view={framedView(unnamed, 'ph_plotlines_1')} />).container)).toEqual([
            'plotlines'
        ]);
    });

    it('keeps two Plotlines instances of one kind on their own names, because the lookup is by row ID', () => {
        const rows = fixturePhraseInstances();

        expect(headings(render(<PlotlinesPane view={framedView(rows, 'ph_plotlines_1')} />).container)).toEqual([
            'Plotlines 1'
        ]);
        expect(headings(render(<PlotlinesPane view={framedView(rows, 'ph_plotlines_2')} />).container)).toEqual([
            'Plotlines 2'
        ]);
    });

    it('refuses to borrow a Summary row’s focus, so the pane cannot print another phrase’s name', () => {
        const rows = fixturePhraseInstances();

        // `activePhraseId` is ONE row per Story across all kinds (`story-contract.ts:1810-1820`), so the Summary
        // focus is not this pane's row: the heading is the PHRASE ID, never `Summary 1` and never `Plotlines`.
        for (const rowId of ['ph_summary_1', 'ph_summary_2']) {
            expect(headings(render(<PlotlinesPane view={framedView(rows, rowId)} />).container)).toEqual(['plotlines']);
        }
    });
});
