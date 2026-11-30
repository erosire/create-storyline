// T4 / PER-PIECE LIFECYCLE (2026-11-30) — the rail owns the scoped Stop/Resume controls.
//
// THE RULE THE REQUEST STATES: a workspace can be stopped as a whole, but it cannot be resumed as a whole. Each
// started phrase instance and each knowledge shelf (Characters, Locations, Items) carries its own on/off hold, and the
// Author resumes/stops each piece separately. These tests pin the two controls the rail owns:
//
//   - phrase rows: the visible word is Stop or Resume driven by `PhraseInstanceRow.stopped`, and the press addresses
//     the ROW ID. Two Summary instances cannot be conflated, and clicking the lifecycle press does not fold or select
//     the row (the press is a SIBLING of the header button, never a nested button).
//   - knowledge shelves: the state is `StoryRow.stopped_knowledge`, one category-level boolean per shelf. Stopping
//     Locations leaves Characters and Items alone, and the press never opens the pane.
//
// The controls render only when the host wires the matching verb — the standing rail rule that no surface offers a
// press with no route behind it. `StoryOutline.labels.test.tsx` pins the same absence rule for the rename press.
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { StoryOutline } from './StoryOutline';
import { DEFAULT_STORY_SELECTION } from './story-nav';
import { railPhraseRow } from '../testing/rail-queries';
import { fixturePhrase, fixturePhraseInstances, fixtureView } from '../testing/story-fixtures';
import type { WorkspaceKnowledgeCategory } from '../../types';
import type { StoryViewData } from './story-contract';

/**
 * A branched book with the two Summary instances deliberately in OPPOSITE lifecycle states. `Summary 1` is stopped
 * (Resume), `Summary 2` is running (Stop) — the exact pair a kind-addressed control would conflate.
 */
function lifecycleView() {
    return fixtureView({
        phrase: fixturePhrase(),
        phraseInstances: fixturePhraseInstances().map((row) =>
            row.id === 'ph_summary_1' ? { ...row, stopped: true } : row
        ),
        activePhraseId: null
    });
}

/**
 * F1 (2026-11-30) — the rail handed ONLY a Story view (no list-row `stoppedKnowledge` prop), with the Story fields a
 * legacy payload may carry. `fixtureView()` already supplies the phrase/instance frame; the Story override is the
 * lifecycle state under test.
 */
function storyViewFor(story: Partial<StoryViewData['story']> = {}): StoryViewData {
    const base = fixtureView();

    return { ...base, story: { ...base.story, ...story } };
}

describe('StoryOutline — per-phrase-instance Stop/Resume (T4)', () => {
    it('draws Resume on the stopped instance and Stop on its running sibling, addressed by row id', () => {
        render(
            <StoryOutline
                view={lifecycleView()}
                selection={DEFAULT_STORY_SELECTION}
                onSelect={() => undefined}
                onStopPhrase={() => undefined}
                onResumePhrase={() => undefined}
            />
        );

        const stopped = screen.getByTestId('outline-phrase-lifecycle-ph_summary_1');
        const running = screen.getByTestId('outline-phrase-lifecycle-ph_summary_2');

        // The VISIBLE word is the state, not a run count or the workspace status.
        expect(stopped.textContent).toBe('Resume');
        expect(stopped.getAttribute('data-action')).toBe('resume');
        expect(running.textContent).toBe('Stop');
        expect(running.getAttribute('data-action')).toBe('stop');
        // The tooltip names the row the press acts on, so two same-kind rows are distinguishable to a reader.
        expect(stopped.getAttribute('title')).toBe(
            'resume Summary 1 — hand this phrase back to the sweep; every other hold stays stopped'
        );
        expect(running.getAttribute('title')).toBe(
            'stop Summary 2 — halt dispatch and kill in-flight runs for this phrase only'
        );
    });

    it('invokes the exact phrase row action without selecting or folding the row', () => {
        const stoppedCalls: string[] = [];
        const resumedCalls: string[] = [];
        const selections: unknown[] = [];

        const { container } = render(
            <StoryOutline
                view={lifecycleView()}
                selection={DEFAULT_STORY_SELECTION}
                onSelect={(next) => selections.push(next)}
                onStopPhrase={(phraseId) => stoppedCalls.push(phraseId)}
                onResumePhrase={(phraseId) => resumedCalls.push(phraseId)}
            />
        );

        const rail = screen.getByTestId('story-outline');
        const summaryOneHeader = railPhraseRow(rail, 'Summary 1');
        const summaryTwoHeader = railPhraseRow(rail, 'Summary 2');
        const summaryOnePhase = summaryOneHeader.closest('li.outline-phase') as HTMLElement;

        expect(summaryOneHeader.getAttribute('aria-expanded')).toBe('true');

        fireEvent.click(screen.getByTestId('outline-phrase-lifecycle-ph_summary_2'));

        // The row ID is the address: the running Summary 2 is stopped, Summary 1 is untouched.
        expect(stoppedCalls).toEqual(['ph_summary_2']);
        expect(resumedCalls).toEqual([]);
        expect(selections).toEqual([]);
        // The lifecycle press is a sibling of the header, so the header's fold/navigation click did not run — and the
        // fold state itself is byte-identical (still expanded).
        expect(summaryOnePhase.querySelector('.outline-item--phrase')).toBe(summaryOneHeader);
        expect(summaryOneHeader.getAttribute('aria-expanded')).toBe('true');
        expect(summaryTwoHeader.getAttribute('aria-expanded')).toBe('true');

        fireEvent.click(screen.getByTestId('outline-phrase-lifecycle-ph_summary_1'));

        expect(resumedCalls).toEqual(['ph_summary_1']);
        expect(stoppedCalls).toEqual(['ph_summary_2']);
        expect(selections).toEqual([]);
        // `container` stays referenced so an accidental remount/duplicate rail would be observable in this test.
        expect(container.querySelectorAll('[data-testid^="outline-phrase-lifecycle-"]')).toHaveLength(5);
    });

    it('renders no phrase lifecycle press when the host wires no verb', () => {
        render(
            <StoryOutline
                view={lifecycleView()}
                selection={DEFAULT_STORY_SELECTION}
                onSelect={() => undefined}
            />
        );

        expect(document.querySelectorAll('[data-testid^="outline-phrase-lifecycle-"]')).toHaveLength(0);
    });
});

describe('StoryOutline — independent knowledge-shelf Stop/Resume (T4)', () => {
    it('reads each shelf from stopped_knowledge and presses the category, never an entry or the pane', () => {
        const stoppedCalls: WorkspaceKnowledgeCategory[] = [];
        const resumedCalls: WorkspaceKnowledgeCategory[] = [];
        const selections: unknown[] = [];

        render(
            <StoryOutline
                view={fixtureView()}
                selection={DEFAULT_STORY_SELECTION}
                onSelect={(next) => selections.push(next)}
                stoppedKnowledge={['locations', 'skills']}
                onStopKnowledge={(kind) => stoppedCalls.push(kind)}
                onResumeKnowledge={(kind) => resumedCalls.push(kind)}
            />
        );

        const characters = screen.getByTestId('outline-knowledge-lifecycle-characters');
        const locations = screen.getByTestId('outline-knowledge-lifecycle-locations');
        const items = screen.getByTestId('outline-knowledge-lifecycle-items');
        const skills = screen.getByTestId('outline-knowledge-lifecycle-skills');

        // ONE control per shelf, and each shelf's own hold decides its word. The held shelf offers Resume; the other
        // two offer Stop. Nothing here reads an individual knowledge row.
        expect(characters.textContent).toBe('Stop');
        expect(locations.textContent).toBe('Resume');
        expect(items.textContent).toBe('Stop');
        expect(skills.textContent).toBe('Resume');
        expect(characters.getAttribute('data-action')).toBe('stop');
        expect(locations.getAttribute('data-action')).toBe('resume');
        expect(items.getAttribute('data-action')).toBe('stop');
        expect(skills.getAttribute('data-action')).toBe('resume');

        // The press is a SIBLING of the shelf's navigation button — valid markup, and the pane does not open.
        const charactersNav = screen.getByTestId('outline-knowledge-characters');

        expect(charactersNav.contains(characters)).toBe(false);
        expect(characters.closest('button')).toBe(characters);

        fireEvent.click(locations);
        expect(resumedCalls).toEqual(['locations']);
        expect(stoppedCalls).toEqual([]);
        expect(selections).toEqual([]);

        fireEvent.click(characters);
        fireEvent.click(items);
        fireEvent.click(skills);

        expect(stoppedCalls).toEqual(['characters', 'items']);
        expect(resumedCalls).toEqual(['locations', 'skills']);
        expect(selections).toEqual([]);
    });

    it('treats an absent stopped_knowledge list as "no shelf is held" and draws Stop for each wired row', () => {
        render(
            <StoryOutline
                view={fixtureView()}
                selection={DEFAULT_STORY_SELECTION}
                onSelect={() => undefined}
                onStopKnowledge={() => undefined}
                onResumeKnowledge={() => undefined}
            />
        );

        expect(
            ['characters', 'locations', 'items', 'skills'].map(
                (kind) => screen.getByTestId(`outline-knowledge-lifecycle-${kind}`).textContent
            )
        ).toEqual(['Stop', 'Stop', 'Stop', 'Stop']);
    });

    it('treats a legacy globally stopped Story as holding every shelf when no list prop is supplied (F1)', () => {
        const resumedCalls: WorkspaceKnowledgeCategory[] = [];
        const stoppedCalls: WorkspaceKnowledgeCategory[] = [];
        const selections: unknown[] = [];

        // The legacy shape: `stopped_knowledge` is absent (the field postdates the row) and the rail is handed only
        // the Story view. Global Stop semantically holds ALL four shelves, so every row must offer Resume.
        render(
            <StoryOutline
                view={storyViewFor({ status: 'stopped', author_stop: false, stopped_knowledge: undefined })}
                selection={DEFAULT_STORY_SELECTION}
                onSelect={(next) => selections.push(next)}
                onStopKnowledge={(kind) => stoppedCalls.push(kind)}
                onResumeKnowledge={(kind) => resumedCalls.push(kind)}
            />
        );

        const buttons = ['characters', 'locations', 'items', 'skills'].map((kind) =>
            screen.getByTestId(`outline-knowledge-lifecycle-${kind}`)
        );

        expect(buttons.map((button) => button.textContent)).toEqual(['Resume', 'Resume', 'Resume', 'Resume']);
        expect(buttons.map((button) => button.getAttribute('data-action'))).toEqual([
            'resume',
            'resume',
            'resume',
            'resume'
        ]);

        for (const button of buttons) fireEvent.click(button as HTMLElement);

        // Each press names its OWN shelf: the legacy fallback does not collapse them into one aggregate resume.
        expect(resumedCalls).toEqual(['characters', 'locations', 'items', 'skills']);
        expect(stoppedCalls).toEqual([]);
        expect(selections).toEqual([]);
    });

    it('uses the same all-shelves gate for a ready Story whose Author stop is still in force (F1)', () => {
        render(
            <StoryOutline
                view={storyViewFor({ status: 'ready', author_stop: true })}
                selection={DEFAULT_STORY_SELECTION}
                onSelect={() => undefined}
                onStopKnowledge={() => undefined}
                onResumeKnowledge={() => undefined}
            />
        );

        // The phrase-start shape: `status` moved to ready while `author_stop` remains. The server's Author-edit pause
        // predicate still holds every shelf, so no shelf may claim it is running.
        expect(
            ['characters', 'locations', 'items', 'skills'].map(
                (kind) => screen.getByTestId(`outline-knowledge-lifecycle-${kind}`).textContent
            )
        ).toEqual(['Resume', 'Resume', 'Resume', 'Resume']);
    });

    it('uses the stored holds once the global gate is clear, so a scoped resume does not bleed (F1)', () => {
        render(
            <StoryOutline
                view={storyViewFor({
                    status: 'ready',
                    author_stop: false,
                    stopped_knowledge: ['locations']
                })}
                selection={DEFAULT_STORY_SELECTION}
                onSelect={() => undefined}
                onStopKnowledge={() => undefined}
                onResumeKnowledge={() => undefined}
            />
        );

        // The Story is ready again after one piece resumed; only the persisted/materialized hold (Locations) still
        // reads Resume. Characters and Items are active and offer Stop.
        expect(
            ['characters', 'locations', 'items', 'skills'].map(
                (kind) => screen.getByTestId(`outline-knowledge-lifecycle-${kind}`).textContent
            )
        ).toEqual(['Stop', 'Resume', 'Stop', 'Stop']);
    });

    it('trusts an explicit effective hold list even when the Story is globally stopped (F1)', () => {
        render(
            <StoryOutline
                view={storyViewFor({ status: 'stopped', author_stop: true })}
                selection={DEFAULT_STORY_SELECTION}
                onSelect={() => undefined}
                stoppedKnowledge={[]}
                onStopKnowledge={() => undefined}
                onResumeKnowledge={() => undefined}
            />
        );

        // The prop is the list-row projection, already resolved by the shell. When it is present, including an empty
        // list, the rail does not re-derive the global gate underneath it.
        expect(
            ['characters', 'locations', 'items', 'skills'].map(
                (kind) => screen.getByTestId(`outline-knowledge-lifecycle-${kind}`).textContent
            )
        ).toEqual(['Stop', 'Stop', 'Stop', 'Stop']);
    });

    it('renders no shelf lifecycle press when the host wires no verb', () => {
        render(
            <StoryOutline view={fixtureView()} selection={DEFAULT_STORY_SELECTION} onSelect={() => undefined} />
        );

        expect(document.querySelectorAll('[data-testid^="outline-knowledge-lifecycle-"]')).toHaveLength(0);
    });
});
