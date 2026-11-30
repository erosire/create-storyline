// F2 (2026-11-30) — the prose pane's paused state must agree with the server's Author-edit predicate.
//
// The server accepts an Author section write while `story.status === 'stopped' || story.author_stop`. Starting a
// phrase from a paused Story can set `status` back to `ready` while the Author's stop remains in force. Reading only
// `status` made StoryView tell the Author the Story was running and render the textarea read-only, even though the
// route would accept the edit — a UI lock over an open server gate.
//
// These tests mount the real StoryView on the `chapters` pane (where PlotlineChapters/ProseEditor live) and read the
// prose surface the Author sees. They are not a redesign of Pause & edit: the no-aggregate-Resume guidance stays
// exactly as T4 left it.
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';

import { StoryView } from './StoryView';
import { NOW, fixtureActions, fixtureView } from '../testing/story-fixtures';
import type { StoryViewData } from './story-contract';

/** The fixture frame with the Story lifecycle fields a phrase start can move. */
function frame(story: Partial<StoryViewData['story']>): StoryViewData {
    const base = fixtureView();

    return { ...base, story: { ...base.story, ...story } };
}

/** Mount the chapters pane, where every fixture chapter carries a ProseEditor. */
function mount(view: StoryViewData) {
    const harness = fixtureActions();

    const rendered = render(
        <StoryView
            view={view}
            actions={harness.actions}
            now={NOW}
            selection={{ panel: 'chapters' }}
        />
    );

    return { ...rendered, ...harness };
}

/** Every prose section textarea in the chapters pane. */
function sectionFields(container: HTMLElement): HTMLTextAreaElement[] {
    return Array.from(container.querySelectorAll<HTMLTextAreaElement>('textarea.sv-section-text'));
}

describe('StoryView — the paused predicate matches the server’s Author-edit gate (F2)', () => {
    it('keeps the prose editable when a phrase start leaves status ready but author_stop true', () => {
        const { container } = mount(frame({ status: 'ready', author_stop: true, pending_kind: 'none' }));

        const prose = container.querySelector('.sv-prose') as HTMLElement;
        const fields = sectionFields(container);

        // The effective server predicate is still paused, so the pane says "paused by you" rather than "running".
        expect(prose.classList.contains('sv-prose-paused')).toBe(true);
        expect(prose.classList.contains('sv-prose-running')).toBe(false);
        expect(container.querySelector('.sv-prose-banner')?.textContent).toContain('paused by you');
        expect(container.querySelector('.sv-prose-locked')).toBeNull();
        // The edit route accepts the write, so every section is editable and the scoped-resume guidance is present.
        expect(fields).toHaveLength(5);
        expect(fields.every((field) => field.readOnly === false)).toBe(true);
        expect(screen.getAllByTestId('sv-prose-resume-guidance')).toHaveLength(4);
        expect(screen.queryByRole('button', { name: /^Resume/ })).toBeNull();
    });

    it('keeps a normal ready Story running and read-only', () => {
        const { container } = mount(frame({ status: 'ready', author_stop: false, pending_kind: 'none' }));

        const prose = container.querySelector('.sv-prose') as HTMLElement;
        const fields = sectionFields(container);

        expect(prose.classList.contains('sv-prose-running')).toBe(true);
        expect(prose.classList.contains('sv-prose-paused')).toBe(false);
        expect(container.querySelector('.sv-prose-banner')).toBeNull();
        expect(container.querySelector('.sv-prose-locked')).toBeTruthy();
        expect(fields).toHaveLength(5);
        expect(fields.every((field) => field.readOnly === true)).toBe(true);
        expect(screen.queryAllByTestId('sv-prose-resume-guidance')).toHaveLength(0);
    });

    it('keeps a globally stopped Story paused even when author_stop was never flagged', () => {
        const { container } = mount(frame({ status: 'stopped', author_stop: false, pending_kind: 'none' }));

        const fields = sectionFields(container);

        expect(container.querySelector('.sv-prose')?.classList.contains('sv-prose-paused')).toBe(true);
        expect(fields).toHaveLength(5);
        expect(fields.every((field) => field.readOnly === false)).toBe(true);
        expect(screen.getAllByTestId('sv-prose-resume-guidance')).toHaveLength(4);
    });
});
