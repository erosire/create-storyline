// U-6 / G-1 / G-2 — the Requirements panel: the server's own progress strings, the failing evidence and
// `fix_hint`, the unreached levels WITHOUT pass/fail (L-14), and the Author's edits sent as ops.
//
// W-DESK (2026-11-29) — the panel is a PHRASE'S Requirements now (the second describe below): the Goal left the
// story-level Folders rail and the criteria a pane prints are the ones the phrase under the cursor owns — the
// Summary's are C-14/C-15, the Plotlines set is its own level, Narrative carries the chapter levels and the
// whole-Story close-out. The wire object, the route and the criterion ids are untouched.
import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { GoalPanel, phraseRequirementLevels, requirementsEvaluatedFor, requirementsPhaseOf } from './GoalPanel';
import { click, type } from '../testing/shell-fakes';
import { fixtureActions, fixtureGoal, fixtureChapters } from '../testing/story-fixtures';
import { fixtureVocabulary } from '../testing/product-values';

/** Renders the panel at phase ③ (the chapters + whole-Story levels are the reached ones). */
function renderGoal(props: Partial<Parameters<typeof GoalPanel>[0]> = {}): ReactElement {
    const goal = fixtureGoal();
    const vocabulary = fixtureVocabulary();
    return (
        <GoalPanel
            goal={goal.goal}
            phase="chapters"
            progress={goal.phase_progress}
            failing={goal.failing}
            chapterProgress={goal.chapter_progress}
            chapters={fixtureChapters()}
            levels={vocabulary.goal_levels}
            perChapter={vocabulary.per_chapter_criteria}
            criterionCheckers={vocabulary.criterion_checkers}
            {...props}
        />
    );
}

/** One criterion row, addressed by its id — the row is the unit the Author reads. */
function row(id: string): HTMLElement {
    const rows = Array.from(document.querySelectorAll<HTMLElement>('.sv-criterion'));
    const found = rows.find((element) => element.querySelector('.sv-criterion-id')?.textContent === id);
    if (!found) {
        throw new Error(`no goal row for ${id}`);
    }
    return found;
}

describe('GoalPanel — pass/fail, never a score (U-6, G-1, G-2)', () => {
    it('prints the server\u2019s progress string verbatim and marks failing rows by the server\u2019s own list', () => {
        render(renderGoal());

        // G-2: the number line is the server's sentence, printed as it arrives.
        expect((document.querySelector('.sv-goal-progress') as HTMLElement).textContent).toBe(
            '4/7 · failing: C-8, C-11'
        );
        expect(screen.getByText('4/7 · failing: C-8, C-11')).toBeTruthy();
        // P6: and it is labelled as pass/fail so the number is never read as a score.
        expect(screen.getByText('pass/fail criteria, not scores (P6)')).toBeTruthy();

        // G-2's other half: every failure names the evidence and the smallest change that fits.
        expect(row('C-8').className).toContain('sv-criterion-failing');
        expect(within(row('C-8')).getByText('✗')).toBeTruthy();
        expect(
            within(row('C-8')).getByText('evidence — ch. 2, ¶1 — the index answers, and she is unchanged by it.')
        ).toBeTruthy();
        expect(within(row('C-8')).getByText('fix — Change who speaks by the end of chapter 2 (C-8).')).toBeTruthy();
        expect(row('C-11').className).toContain('sv-criterion-failing');

        // A criterion the server did NOT name is passing — the panel never does arithmetic (G-2).
        expect(row('C-9').className).toContain('sv-criterion-passing');
        expect(within(row('C-9')).getByText('✓')).toBeTruthy();
        expect(row('C-9').querySelector('.sv-criterion-failure')).toBeNull();
        // G-3: `code` and `judge` are distinguishable, because they cost different things.
        expect(within(row('C-9')).getByText('judge')).toBeTruthy();
        // The hard/soft dial is visible (G-1).
        expect(within(row('C-9')).getByText('soft')).toBeTruthy();
        expect(within(row('C-8')).getByText('hard')).toBeTruthy();
    });

    it('prints no "not reached" group at all — each phrase owns its Requirements, so another phrase is not a level to reach (C1)', () => {
        render(renderGoal());

        // C1 removed the collapsed list, and the removal is a rule: the criteria it held are printed in the
        // panes that own them (`phraseRequirementLevels`), each with its own controls.
        expect(document.querySelector('.sv-goal-ahead')).toBeNull();
        expect(document.querySelectorAll('.sv-criterion-ahead').length).toBe(0);
        // The only `.sv-criterion` rows on the panel are the ones inside the levels it lists.
        expect(document.querySelectorAll('.sv-criterion').length).toBe(
            document.querySelectorAll('.sv-goal-level .sv-criterion').length
        );
    });

    it('shows a criterion the Author deleted as deleted, not as passing (G-1)', () => {
        const goal = fixtureGoal().goal;
        render(
            renderGoal({ goal: { ...goal, criteria: goal.criteria.filter((criterion) => criterion.id !== 'C-9') } })
        );

        expect(row('C-9').className).toContain('sv-criterion-missing');
        expect(within(row('C-9')).getByText('removed from these Requirements (G-1)')).toBeTruthy();
        expect(row('C-9').querySelector('.sv-criterion-state')).toBeNull();
    });

    it('sends every Goal edit as the op it actually is — never a rewritten list (G-1)', async () => {
        const { actions, calls } = fixtureActions();
        render(renderGoal({ onPatchGoal: (patch) => void actions.patchGoal?.('s1', patch) }));

        // C-8 is hard in the built-in roster, so "toggle" means make it soft (G-1's dial).
        await click(within(row('C-8')).getByRole('button', { name: 'toggle soft' }));
        expect(calls.patchGoal).toEqual([['s1', { criteria: [{ op: 'setHard', id: 'C-8', hard: false }] }]]);

        await click(within(row('C-11')).getByRole('button', { name: 'delete' }));
        expect(calls.patchGoal[1]).toEqual(['s1', { criteria: [{ op: 'remove', id: 'C-11' }] }]);

        // A threshold edit travels alone: it must not re-assert every criterion on the way past.
        await type(screen.getByLabelText(/Soft threshold/), '4');
        await click(screen.getByRole('button', { name: 'Set threshold' }));
        expect(calls.patchGoal[2]).toEqual(['s1', { criteria: [], threshold_soft: 4 }]);
    });

    it('requires the full §5.1 shape before adding a criterion, then sends it whole (G-1, G-2, P4)', async () => {
        const { actions, calls } = fixtureActions();
        render(renderGoal({ onPatchGoal: (patch) => void actions.patchGoal?.('s1', patch) }));

        const add = screen.getByRole('button', { name: 'Add criterion' });
        expect((add as HTMLButtonElement).disabled).toBe(true);

        await type(screen.getByPlaceholderText('id (e.g. C-16)'), 'C-16');
        await type(screen.getByPlaceholderText('label'), 'every chapter ends on a question');
        expect((add as HTMLButtonElement).disabled).toBe(false);

        await type(
            screen.getByPlaceholderText('the exact question a reviewer answers'),
            'Does each chapter end on an open question?'
        );
        await type(
            screen.getByPlaceholderText('fix_hint — the smallest change that satisfies it'),
            'Move the last paragraph of ch. 3 (C-16).'
        );
        await click(screen.getByLabelText('hard'));
        await click(add);

        // `question` and `fix_hint` ride along, because a criterion without them cannot be judged.
        expect(calls.patchGoal).toEqual([
            [
                's1',
                {
                    criteria: [
                        {
                            op: 'add',
                            criterion: {
                                id: 'C-16',
                                label: 'every chapter ends on a question',
                                question: 'Does each chapter end on an open question?',
                                checker: 'judge',
                                hard: true,
                                fix_hint: 'Move the last paragraph of ch. 3 (C-16).'
                            }
                        }
                    ]
                }
            ]
        ]);
        // The form resets, so the next criterion starts from nothing.
        expect((screen.getByPlaceholderText('id (e.g. C-16)') as HTMLInputElement).value).toBe('');
    });

    it('edits the per-chapter bar and prints the server\u2019s per-chapter progress (§14 item 2, G-1, P6)', async () => {
        const { actions, calls } = fixtureActions();
        render(
            renderGoal({
                onSetChapterBar: (chapterId, override) => void actions.setChapterBar?.('s1', chapterId, override)
            })
        );

        const rows = Array.from(document.querySelectorAll<HTMLElement>('.sv-goal-bar-row'));
        expect(rows.length).toBe(4);
        // G-2: the chapter line is the server's string; `last_score` is rendered, never re-scored.
        expect(within(rows[1]).getByText('Ch 2 — Ghost Index')).toBeTruthy();
        expect(within(rows[1]).getByText('2/5 criteria passed')).toBeTruthy();
        // An existing override is shown as the current value, and prefilled for editing.
        expect(within(rows[1]).getByText('current: drop C-12 · +1 soft')).toBeTruthy();
        expect((rows[1].querySelector('.sv-goal-bar-input') as HTMLInputElement).value).toBe('drop C-12 · +1 soft');

        await type(rows[1].querySelector('.sv-goal-bar-input') as HTMLInputElement, 'drop C-12 · +1 hard');
        await click(within(rows[1]).getByRole('button', { name: 'Set bar' }));
        expect(calls.setChapterBar).toEqual([['s1', 'c2', 'drop C-12 · +1 hard']]);

        // A chapter with no override says `n/a` rather than inventing a number.
        expect(within(rows[2]).getByText('n/a')).toBeTruthy();
    });

    it('disables every Goal control and names the missing endpoint when the API has not landed', () => {
        render(renderGoal());

        const buttons = Array.from(
            document.querySelectorAll<HTMLButtonElement>(
                '.sv-criterion-toggle, .sv-criterion-delete, .sv-goal-threshold-save, .sv-goal-add-save, .sv-goal-bar-save'
            )
        );
        // 6 criteria in the reached levels (C-7/8/9 + C-10/11/13) x toggle+delete, the threshold
        // save, the add save, and one bar save per chapter.
        expect(buttons.length).toBe(6 * 2 + 1 + 1 + 4);
        expect(buttons.every((button) => button.disabled)).toBe(true);
        expect(row('C-8').querySelector('.sv-criterion-toggle')!.getAttribute('title')).toBe(
            'Requirement edits land with the API'
        );
        expect((screen.getByLabelText(/Soft threshold/) as HTMLInputElement).disabled).toBe(true);
    });
});

describe('GoalPanel — the Requirements belong to the PHRASE they are mounted under (W-DESK, D6)', () => {
    /** Every criterion row id the panel printed IN ITS LEVEL LISTS, in the order the Author reads them. The
     *  "not reached" rows share the `.sv-criterion` class, so the scope is what separates the phrase's own bar
     *  from the levels it has not got to yet. */
    function printedCriteria(): string[] {
        return Array.from(document.querySelectorAll<HTMLElement>('.sv-goal-level .sv-criterion')).map(
            (element) => element.querySelector('.sv-criterion-id')?.textContent ?? ''
        );
    }

    it('names the level set each phrase owns, and leaves the phase to decide only for a kind it has no preset for', () => {
        // The requirement's own numbering: the Summary's are C-14/C-15, and the Plotlines set is its OWN level —
        // it no longer reads as "phase ②'s progress" borrowed from the phase pointer.
        expect(phraseRequirementLevels('summary', 'chapters')).toEqual(['summary']);
        expect(phraseRequirementLevels('plotlines', 'summary')).toEqual(['plotlines']);
        // Narrative and the chapter rows are the two surfaces of phase ③, and phase ③ carries the whole-Story
        // close-out level beside them. Note the first call: the PHRASE says chapters+whole while the PHASE says
        // summary — which is the whole point of passing `phraseKey` at all.
        expect(phraseRequirementLevels('narrative', 'summary')).toEqual(['chapters', 'whole']);
        expect(phraseRequirementLevels('chapters', 'summary')).toEqual(['chapters', 'whole']);
        // A custom lane the desk has no preset for takes the phase mapping rather than a guessed level: the desk
        // does not know which level its criteria belong to, and inventing one would hide the criteria that exist.
        expect(phraseRequirementLevels('themes', 'summary')).toEqual(['summary']);
        expect(phraseRequirementLevels('themes', 'plotlines')).toEqual(['plotlines']);
        expect(phraseRequirementLevels('themes', 'chapters')).toEqual(['chapters', 'whole']);
    });

    it('under Summary prints the Summary criteria (C-14/C-15) and no chapter criterion at all', () => {
        // Phase ③ is where the loop sits, and the panel is under Summary: the PHRASE decides. The old
        // phase-driven read would have printed the chapter levels here, i.e. every Summary's Requirements would
        // have been whatever the last Writer pass happened to reach.
        render(renderGoal({ phraseKey: 'summary' }));

        expect(printedCriteria()).toEqual(['C-14', 'C-15']);
        // C-15 is in the server's Summary roster and not on this Story's Goal — the missing row is the honest
        // answer, and it is the same row G-1 pins for a deleted criterion.
        expect(row('C-15').className).toContain('sv-criterion-missing');
        expect(document.querySelector('.sv-goal-level-title')?.textContent).toBe('Seed → Summary');
        // C1 — phase ③'s evaluation is NOT the Summary's, so the panel prints no verdict and no borrowed number
        // here; the chapter criteria the old "not reached" group held are simply absent, because Narrative owns them.
        expect(document.querySelectorAll('.sv-criterion-ahead').length).toBe(0);
        expect(screen.getByTestId('requirements-unjudged')).toBeTruthy();
    });

    it('under Plotlines prints the Plotlines set as its own level', () => {
        render(renderGoal({ phraseKey: 'plotlines' }));

        // The whole Plotlines roster, in the server's order — C-0 is the only one this Story still carries, so
        // the rest print as the deleted/missing rows rather than being silently dropped.
        expect(printedCriteria()).toEqual(['C-0', 'C-1', 'C-2', 'C-3', 'C-4', 'C-5', 'C-6']);
        expect(document.querySelector('.sv-goal-level-title')?.textContent).toBe('Summary → Plotlines');
        // The Summary's own criteria are NOT the Plotlines phrase's bar, even though C-14 is on the Goal.
        expect(printedCriteria()).not.toContain('C-14');
    });

    it('under Narrative prints the chapter levels and the whole-Story close-out', () => {
        render(renderGoal({ phraseKey: 'narrative', phase: 'summary' }));

        expect(printedCriteria()).toEqual(['C-7', 'C-8', 'C-9', 'C-10', 'C-11', 'C-13']);
        expect(
            Array.from(document.querySelectorAll<HTMLElement>('.sv-goal-level')).map(
                (element) => element.querySelector('.sv-goal-level-title')?.textContent
            )
        ).toEqual(['Plotlines → Chapters', 'Whole Story']);
    });

    it('with no phrase under it falls back to the phase, which is what a panel outside a phrase means', () => {
        // The `phraseKey` prop is optional on purpose: `StoryView` always passes one, and a bare mount keeps the
        // pre-upgrade behavior rather than printing an empty panel.
        render(renderGoal({ phase: 'summary' }));

        expect(printedCriteria()).toEqual(['C-14', 'C-15']);
    });

    it('is called Requirements, on the pane the phrase mounts', () => {
        const goal = fixtureGoal().goal;
        render(renderGoal({ phraseKey: 'summary' }));

        const pane = screen.getByRole('region', { name: 'Requirements' });

        expect(screen.getByTestId('requirements-pane')).toBe(pane);
        // The wire object is still the Story's `Goal` and the route is still `PATCH /stories/:id/goal`, so the
        // pane keeps quoting the Goal's own title — under the phrase's new word for it.
        expect(pane.querySelector('.sv-pane-title')?.textContent).toBe(`Requirements — ${goal.title}`);
        expect(screen.getByText('pass/fail criteria, not scores (P6)')).toBeTruthy();
    });
});

describe('GoalPanel — only the phrase the server is judging gets a verdict (W-DESK C1)', () => {
    /** Every state glyph the level lists printed — the thing C1 forbids on an inactive phrase. */
    function printedStates(): string[] {
        return Array.from(document.querySelectorAll('.sv-goal-level .sv-criterion-state')).map(
            (element) => element.textContent ?? ''
        );
    }

    it('maps each phrase to the phase whose evaluation is ITS OWN, and calls every other phrase unevaluated', () => {
        // The mapping, spelled out: the wire answers one phase, so a phrase matches only its own.
        expect(requirementsPhaseOf('summary')).toBe('summary');
        expect(requirementsPhaseOf('plotlines')).toBe('plotlines');
        expect(requirementsPhaseOf('narrative')).toBe('chapters');
        expect(requirementsPhaseOf('chapters')).toBe('chapters');
        // A kind the desk has no preset for has no phase of its own, and takes the phase's evaluation (the
        // same fallback `phraseRequirementLevels` uses for its LEVELS).
        expect(requirementsPhaseOf('world-bible')).toBeUndefined();

        // Match → judged; mismatch → not judged. These four lines are the defect and its fix.
        expect(requirementsEvaluatedFor('summary', 'summary')).toBe(true);
        expect(requirementsEvaluatedFor('summary', 'chapters')).toBe(false);
        expect(requirementsEvaluatedFor('narrative', 'plotlines')).toBe(false);
        expect(requirementsEvaluatedFor('plotlines', 'plotlines')).toBe(true);
        // No phrase at all (a bare mount) and a custom lane both keep the phase's verdict.
        expect(requirementsEvaluatedFor(undefined, 'summary')).toBe(true);
        expect(requirementsEvaluatedFor('world-bible', 'plotlines')).toBe(true);
    });

    it('under Summary on a phase ③ workspace prints no glyph, no borrowed number, and no chapter progress', () => {
        render(renderGoal({ phraseKey: 'summary' }));

        // THE FALSE GREEN THIS CLOSES: C-14 is on the Goal and is NOT in phase ③'s failing list, so the
        // pre-C1 read marked it `✓` — a bar the server never judged, presented as met.
        expect(printedStates()).toEqual([]);
        expect(row('C-14').className).toBe('sv-criterion sv-criterion-unjudged');
        expect(row('C-14').querySelector('.sv-criterion-state')).toBeNull();
        // The row is still the criterion it is: label, checker and the Author’s dial are untouched, and the
        // patch ops stay live (C1 changes the VERDICT, never the Author’s right to edit the bar).
        expect(row('C-14').textContent).toContain('the Summary delivers the Seed');
        expect(row('C-14').querySelector('.sv-criterion-toggle')).toBeTruthy();
        // And the number line is not phase ③’s, quoted here as the Summary’s.
        expect(screen.getByTestId('requirements-unjudged').textContent).toBe(
            'Not evaluated for this phrase — the server judges the criteria below while the workspace is on the summary phase.'
        );
        expect(screen.queryByTestId('requirements-progress')).toBeNull();
        // The per-chapter progress strings ride the same phrase-blind read, so they are `n/a` here too.
        expect(
            Array.from(document.querySelectorAll('.sv-goal-bar-progress')).map((element) => element.textContent)
        ).toEqual(['n/a', 'n/a', 'n/a', 'n/a']);
    });

    it('prints the server’s verdict and number for the phrase the workspace is standing on', () => {
        // The current-phase case must NOT regress into the neutral read: Narrative is phase ③, and phase ③ is
        // where the fixture’s Goal is judged, so every server answer belongs to this pane.
        render(renderGoal({ phraseKey: 'narrative', phase: 'chapters' }));

        expect(screen.getByTestId('requirements-progress').textContent).toBe('4/7 · failing: C-8, C-11');
        expect(screen.queryByTestId('requirements-unjudged')).toBeNull();
        expect(printedStates()).toEqual(['✓', '✗', '✓', '✓', '✗', '✓']);
        // G-2’s evidence and hint come back with the verdict, and only with it.
        expect(within(row('C-8')).getByText('fix — Change who speaks by the end of chapter 2 (C-8).')).toBeTruthy();
        expect(
            Array.from(document.querySelectorAll('.sv-goal-bar-progress')).map((element) => element.textContent)
        ).toEqual(['4/5 criteria passed', '2/5 criteria passed', 'n/a', '1/5 criteria passed']);
    });

    it('keeps every criterion edit live while the phrase is unevaluated (the Author owns the bar either way)', async () => {
        const { actions, calls } = fixtureActions();
        render(renderGoal({ phraseKey: 'summary', onPatchGoal: (patch) => void actions.patchGoal?.('s1', patch) }));

        // C-14 is hard in the built-in roster, so the dial reads "toggle soft" and the op takes it off.
        await click(within(row('C-14')).getByRole('button', { name: 'toggle soft' }));

        expect(calls.patchGoal).toEqual([['s1', { criteria: [{ op: 'setHard', id: 'C-14', hard: false }] }]]);
    });
});
