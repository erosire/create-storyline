// U-6 / G-1 / G-2 — the REQUIREMENTS panel: the criteria list with live pass/fail, the failing
// evidence, the `fix_hint`, and the Author's controls (toggle hard, delete, add, threshold,
// per-chapter bar override).
//
// WORKSPACE (2026-11-29) — THE PANEL IS CALLED REQUIREMENTS NOW, AND IT LIVES INSIDE A PHRASE. The upgrade moved
// the Goal off the story-level Folders rail and into the phrase it belongs to — "the Goals become the Phrase's
// Requirements: the Summary's are C-14/C-15, the Plotlines have their own set" — so this component is mounted under
// the phrase's own overview (`StoryView.tsx`; never under one of its section entries) and reads the criteria of
// THAT phrase's level, not of whichever phase the pointer happens to sit on. The exported name stays `GoalPanel`:
// the wire object is still `Goal`, the route is still `PATCH /stories/:id/goal`, and renaming the component would
// rename the verb, the props and eleven tests for a word that appears nowhere on the wire.
//
// G-2 is the rule that decides most of this file's shape: progress renders as the server's own
// string ("4/7 · failing: C-4, C-5"), **per phase**, with every failure naming its `fix_hint`,
// and a bare percentage is a build defect. So the panel never does arithmetic on the counts —
// it prints `goal.phase_progress` verbatim and only ever marks a criterion failing when the
// server named it failing.
//
// G-2's other half: a phase's criteria MUST NOT read as failing before that phase is reached
// (L-14 makes an unreached level `n/a`, not `0/n`). W-DESK C1 (2026-11-29) sharpens that rule into the phrase
// layout: the wire answers ONE phase (`story.phase`), so the panel shows pass/fail and progress ONLY under the
// phrase that phase belongs to, and prints a neutral "not evaluated" bar everywhere else — an unevaluated
// criterion must never read as a passed one. The old "levels not reached" list, which was L-14's first answer to
// the same problem, is gone: each phrase now owns its Requirements, so a level the Author has not reached is
// another phrase's pane, not a collapsed group at the foot of this one.
import { useState } from 'react';
import type { Chapter, Criterion, CriterionChecker, Goal, StoryPhase } from '../../types';
import type { GoalLevelView } from '../api';
import type { GoalFailingLine, GoalCriterionOp, GoalPatch } from './story-contract';

/** The goal levels a phrase owns. */
export type RequirementLevel = 'summary' | 'plotlines' | 'chapters' | 'whole';

/** Which levels belong to which phase (§5.2's levels table; ③ carries the whole-Story level too). */
function phaseLevels(phase: StoryPhase): RequirementLevel[] {
    if (phase === 'summary') {
        return ['summary'];
    }
    if (phase === 'plotlines') {
        return ['plotlines'];
    }
    return ['chapters', 'whole'];
}

/**
 * WORKSPACE (2026-11-29) — WHICH LEVELS THE PHRASE UNDER THE CURSOR OWNS, which is what decides the criteria this
 * panel prints. It used to be the phase pointer (`phaseLevels`), because the panel was one story-level folder
 * showing the Goal of whatever phase the loop had reached. The panel is a CHILD of a phrase now, so the phrase
 * decides:
 *   - `summary`  → the Summary's own criteria (C-14 / C-15 in the server's numbering);
 *   - `plotlines`→ the Plotlines set, which is its own level and no longer reads as "phase ②'s progress";
 *   - `narrative`/`chapters` (the two surfaces of phase ③) → the chapter levels AND the whole-Story level, because
 *     phase ③'s close-out is the level that decides whether the book is finished.
 *
 * A kind the desk has no preset for (a custom lane) takes the phase mapping, which is the honest answer: the desk
 * does not know which level its criteria belong to, and guessing one would hide the criteria that exist.
 */
export function phraseRequirementLevels(
    phraseKey: string,
    phase: StoryPhase
): RequirementLevel[] {
    if (phraseKey === 'summary') return ['summary'];
    if (phraseKey === 'plotlines') return ['plotlines'];
    if (phraseKey === 'narrative' || phraseKey === 'chapters') return ['chapters', 'whole'];

    return phaseLevels(phase);
}

/**
 * W-DESK C1 (2026-11-29) — WHICH PHASE THE SERVER JUDGES THIS PHRASE'S CRITERIA IN, or `undefined` when the
 * desk has no preset for the kind (a legacy custom row). The wire carries ONE evaluation — `goal.phase_progress`,
 * `goal.failing` and `goal.chapter_progress` all describe `story.phase` and nothing else (`api.ts:StoryGoalView`) —
 * so a phrase owns the answers only while the pointer sits on its phase:
 *   summary → `summary`, plotlines → `plotlines`, narrative/chapters (the two surfaces of phase ③) → `chapters`.
 */
export function requirementsPhaseOf(phraseKey: string): StoryPhase | undefined {
    if (phraseKey === 'summary') return 'summary';
    if (phraseKey === 'plotlines') return 'plotlines';
    if (phraseKey === 'narrative' || phraseKey === 'chapters') return 'chapters';

    return undefined;
}

/**
 * W-DESK C1 (2026-11-29) — ARE THESE REQUIREMENTS THE ONES THE SERVER HAS JUDGED?
 *
 * THE DEFECT THIS CLOSES: `StoryView` mounts one panel per phrase overview and hands every one of them the SAME
 * global `view.goal.failing` / `view.goal.phase_progress`, which are phrase-blind. On an inactive phrase that read
 * marked a criterion `✓` merely because it was absent from ANOTHER phase's failing list — an unevaluated bar
 * presented as a passed one — and printed another phase's progress number beside it.
 *
 * The rule is deliberately presentational, not a new endpoint: the server has no per-phrase goal read, so a phrase
 * whose phase is not the current one is shown as NOT YET EVALUATED (no glyph, no progress line), never as green.
 * A kind the desk has no preset for answers `true`, i.e. today's behavior: its levels come from the phase
 * (`phraseRequirementLevels`' fallback), so the phase's evaluation IS its evaluation.
 */
export function requirementsEvaluatedFor(phraseKey: string | undefined, phase: StoryPhase): boolean {
    if (phraseKey === undefined) return true;

    const owner = requirementsPhaseOf(phraseKey);

    return owner === undefined || owner === phase;
}

export interface GoalPanelProps {
    goal: Goal;
    phase: StoryPhase;
    /**
     * WORKSPACE (2026-11-29) — THE PHRASE THIS PANEL IS MOUNTED UNDER, which is what decides the levels it lists
     * (`phraseRequirementLevels`). Absent means "the phase decides", the old story-level behavior, so a caller that
     * has no phrase context (an older pane, a test that mounts the panel bare) still gets the phase mapping rather
     * than an empty list.
     */
    phraseKey?: string;
    /** G-2 — the server's per-phase progress string, printed exactly as it arrives. */
    progress: string;
    failing: GoalFailingLine[];
    /** chapter id -> the server's per-chapter progress string. */
    chapterProgress: Record<string, string>;
    chapters: Chapter[];
    /** The server's Goal-level vocabulary (label, question and criterion ids), in level order. */
    levels: GoalLevelView[];
    /** Criterion ids judged per chapter rather than inside a level (the server's `per_chapter`). */
    perChapter: string[];
    /** The checker choices the server accepts for a new criterion (G-3). */
    criterionCheckers: CriterionChecker[];
    /**
     * G-1: every one of these is the Author's right; absent means the endpoint has not landed.
     *
     * The patch is the ROUTE's shape (`GoalPatch` — threshold plus criterion OPS), not a whole
     * criteria list, because the two are not the same statement: sending the list says "these and
     * only these", and a threshold-only edit would then rewrite every criterion's `hard` flag from
     * a possibly stale copy. An op says exactly what changed, in order (G-1), and nothing else.
     */
    onPatchGoal?: (patch: GoalPatch) => void;
    onSetChapterBar?: (chapterId: string, override: string) => void;
}

export function GoalPanel({
    goal,
    phase,
    phraseKey,
    progress,
    failing,
    chapterProgress,
    chapters,
    levels: goalLevels,
    perChapter,
    criterionCheckers,
    onPatchGoal,
    onSetChapterBar
}: GoalPanelProps) {
    // The failing lines are keyed once so each criterion row can read its own evidence + hint.
    const failingById = new Map(failing.map((line) => [line.criterion, line]));
    const criterionById = new Map(goal.criteria.map((criterion) => [criterion.id, criterion]));

    // WORKSPACE (2026-11-29) — the PHRASE decides, and the phase is the fallback (see `phraseRequirementLevels`).
    const levels = phraseKey === undefined ? phaseLevels(phase) : phraseRequirementLevels(phraseKey, phase);
    const levelById = new Map(goalLevels.map((level) => [level.key, level] as const));
    // C1 — THE ONE FLAG THAT DECIDES PASS/FAIL AND PROGRESS. `failing`/`progress`/`chapterProgress` all describe
    // `story.phase`; under a phrase whose phase that is not, they are not this phrase's answers, so no row may be
    // marked and no number may be printed (see `requirementsEvaluatedFor`).
    const evaluated = requirementsEvaluatedFor(phraseKey, phase);

    const [thresholdDraft, setThresholdDraft] = useState(String(goal.threshold_soft));
    const [barDrafts, setBarDrafts] = useState<Record<string, string>>(() =>
        Object.fromEntries(chapters.map((chapter) => [chapter.id, chapter.bar_override ?? '']))
    );
    const [draft, setDraft] = useState({
        id: '',
        label: '',
        question: '',
        checker: 'judge' as CriterionChecker,
        hard: false,
        fix_hint: ''
    });

    /**
     * G-1 — one edit, sent as the ops it actually is. The threshold travels only when it changed,
     * because `PATCH /stories/:id/goal` applies what arrives and a stray `threshold_soft` in a
     * delete-only patch is a second, unintended write.
     */
    const patchGoal = (criteria: GoalCriterionOp[]): void => onPatchGoal?.({ criteria });

    return (
        <section className="sv-pane sv-goal" aria-label="Requirements" data-testid="requirements-pane">
            <header className="sv-pane-head">
                {/* WORKSPACE (2026-11-29) — the panel's word is REQUIREMENTS. It is the phrase's own bar of "what
                    has to be true before this phrase is final", which is what the Goal always was; the wire object,
                    the route and the criterion ids are unchanged. */}
                <h3 className="sv-pane-title">Requirements — {goal.title}</h3>
                {/* P6: pass/fail criteria, never a score. G-2: and never a percentage either. */}
                <span className="sv-pane-badge">pass/fail criteria, not scores (P6)</span>
            </header>

            {/* G-2 — the number line, verbatim from the server, and ONLY for the phrase the server is judging
                (C1). The wire's `phase_progress` names `story.phase`, so under any other phrase it is a number from
                a different bar; the panel says "not evaluated" instead of borrowing it. */}
            {evaluated ? (
                <p className="sv-goal-progress" data-testid="requirements-progress">
                    {progress}
                </p>
            ) : (
                <p className="sv-goal-progress sv-goal-progress-unjudged" data-testid="requirements-unjudged">
                    Not evaluated for this phrase — the server judges the criteria below while the workspace is on the{' '}
                    {requirementsPhaseOf(phraseKey ?? '') ?? phase} phase.
                </p>
            )}

            {levels.map((level) => {
                const levelView = levelById.get(level);

                if (levelView === undefined) return null;

                return (
                <div className="sv-goal-level" key={level}>
                    {/* G-2 renders per-phase progress per level, so the level is named, not implied. */}
                    <h4 className="sv-goal-level-title">{levelView.label}</h4>
                    <p className="sv-goal-level-question">{levelView.question}</p>

                    <ul className="sv-goal-criteria">
                        {levelView.criteria.map((id) => {
                            const criterion = criterionById.get(id);
                            if (!criterion) {
                                // The Author deleted this criterion (G-1) but the roster still names it.
                                return (
                                    <li className="sv-criterion sv-criterion-missing" key={id}>
                                        <span className="sv-criterion-id">{id}</span>
                                        <span className="sv-criterion-label">
                                            removed from these Requirements (G-1)
                                        </span>
                                    </li>
                                );
                            }

                            // C1 — the failing line is the SERVER'S verdict about `story.phase`, so under another
                            // phrase there is no verdict to show. `failure` stays `undefined` there, which retires
                            // the glyph, the evidence and the hint in one place without inventing a third mark.
                            const failure = evaluated ? failingById.get(id) : undefined;

                            return (
                                <li
                                    className={`sv-criterion${
                                        evaluated ? (failure ? ' sv-criterion-failing' : ' sv-criterion-passing') : ' sv-criterion-unjudged'
                                    }`}
                                    key={id}
                                >
                                    {/* G-2's mark is only ever the server's own verdict, so an unevaluated phrase
                                        gets NO state span at all — the absence of a glyph is the claim "not judged". */}
                                    {evaluated ? (
                                        <span
                                            className="sv-criterion-state"
                                            aria-label={failure ? 'failing' : 'passing'}
                                        >
                                            {failure ? '✗' : '✓'}
                                        </span>
                                    ) : null}
                                    <span className="sv-criterion-id">{id}</span>
                                    <span className="sv-criterion-label">{criterion.label}</span>
                                    {/* G-3: `code` runs on the server with no model call; the badge says which is which. */}
                                    <span className="sv-criterion-checker">{criterion.checker}</span>
                                    <span
                                        className={`sv-criterion-hard${criterion.hard ? ' sv-criterion-hard-on' : ''}`}
                                    >
                                        {criterion.hard ? 'hard' : 'soft'}
                                    </span>

                                    {/* G-1: toggle hard, delete. The Author owns the Goal, not the crew (§7). */}
                                    <button
                                        type="button"
                                        className="sv-criterion-toggle"
                                        disabled={!onPatchGoal}
                                        title={
                                            onPatchGoal
                                                ? `Make ${id} ${criterion.hard ? 'soft' : 'hard'} (G-1)`
                                                : 'Requirement edits land with the API'
                                        }
                                        // G-1: the hard/soft dial is the Author's, and it is one op — the
                                        // criterion stays exactly as it is apart from `hard`.
                                        onClick={() => patchGoal([{ op: 'setHard', id, hard: !criterion.hard }])}
                                    >
                                        toggle {criterion.hard ? 'soft' : 'hard'}
                                    </button>
                                    <button
                                        type="button"
                                        className="sv-criterion-delete"
                                        disabled={!onPatchGoal}
                                        title={
                                            onPatchGoal
                                                ? `Drop ${id} from this Story's Goal (G-1)`
                                                : 'Requirement edits land with the API'
                                        }
                                        onClick={() => patchGoal([{ op: 'remove', id }])}
                                    >
                                        delete
                                    </button>

                                    {failure ? (
                                        <div className="sv-criterion-failure">
                                            {/* D-15: a failing line with no citation is invalid, so evidence is expected — and shown. */}
                                            {failure.evidence ? (
                                                <p className="sv-criterion-evidence">evidence — {failure.evidence}</p>
                                            ) : null}
                                            {/* G-2: every failure names the smallest change that would satisfy it. */}
                                            <p className="sv-criterion-hint">fix — {failure.fix_hint}</p>
                                        </div>
                                    ) : null}
                                </li>
                            );
                        })}
                    </ul>
                </div>
                );
            })}

            {/* C1 / W-DESK (2026-11-29) — THE "LEVELS THIS STORY HAS NOT REACHED" LIST IS GONE, and it is a rule
                rather than a deletion. It used to collect every criterion OUTSIDE the phase's levels and show it
                without a badge (L-14). Under the workspace layout that set is no longer "levels ahead of the
                Author": it is the OTHER phrases' Requirements, each of which now prints in its own phrase pane with
                its own controls. Restating them here, twice over on a three-phrase book, is a second place the
                Author has to scroll past to reach the bar the phrase under the cursor actually owns — and a list
                with no controls is the dead end the Folders rail was. Nothing is lost: the criteria are still on
                the wire (`goal.criteria`) and still reachable from the phrase that owns them. */}

            <div className="sv-goal-controls">
                <div className="sv-goal-threshold">
                    <label htmlFor="sv-threshold">Soft threshold — soft passes needed to pass (G-1)</label>
                    <input
                        id="sv-threshold"
                        type="number"
                        min={0}
                        value={thresholdDraft}
                        disabled={!onPatchGoal}
                        onChange={(event) => setThresholdDraft(event.target.value)}
                    />
                    <button
                        type="button"
                        className="sv-goal-threshold-save"
                        disabled={!onPatchGoal}
                        onClick={() => onPatchGoal?.({ threshold_soft: Number(thresholdDraft), criteria: [] })}
                    >
                        Set threshold
                    </button>
                </div>

                {/* G-1 / §14 item 2: the bar is per-Story with a per-chapter override, so the ending can be held higher than chapter 3.
                    `perChapter` — the server's `per_chapter_criteria` roster — stays in the props because the wire and
                    every caller still hand it over; its only reader was the retired "not reached" list above (C1), and
                    the rows below are the controls for exactly those per-chapter criteria. */}
                <div className="sv-goal-bars">
                    <h4>Per-chapter bar override (G-1)</h4>
                    <ul className="sv-goal-bar-rows">
                        {chapters.map((chapter) => (
                            <li className="sv-goal-bar-row" key={chapter.id}>
                                <span className="sv-goal-bar-title">
                                    Ch {chapter.order} — {chapter.title}
                                </span>
                                {/* G-2: the chapter line is the server's string, and `chapter_progress` is part of
                                    the SAME phrase-blind read as `phase_progress` (C1) — so on a phrase the server is
                                    not judging, the honest value is the `n/a` the row already uses for "no progress
                                    yet", not another phase's number. `last_score` is rendered, never re-scored (P6). */}
                                <span className="sv-goal-bar-progress">
                                    {evaluated
                                        ? chapterProgress[chapter.id] ?? chapter.last_score ?? 'n/a'
                                        : 'n/a'}
                                </span>
                                <input
                                    type="text"
                                    className="sv-goal-bar-input"
                                    placeholder="e.g. drop C-12 · +1 soft"
                                    value={barDrafts[chapter.id] ?? ''}
                                    disabled={!onSetChapterBar}
                                    onChange={(event) =>
                                        setBarDrafts((current) => ({ ...current, [chapter.id]: event.target.value }))
                                    }
                                />
                                <button
                                    type="button"
                                    className="sv-goal-bar-save"
                                    disabled={!onSetChapterBar}
                                    onClick={() => onSetChapterBar?.(chapter.id, barDrafts[chapter.id] ?? '')}
                                >
                                    Set bar
                                </button>
                                {chapter.bar_override ? (
                                    <span className="sv-goal-bar-current">current: {chapter.bar_override}</span>
                                ) : null}
                            </li>
                        ))}
                    </ul>
                </div>

                {/* G-1: add a criterion — the full §5.1 shape, because a criterion with no `question` is a
                    criterion no fresh reviewer can answer (P4), and one with no `fix_hint` breaks G-2. */}
                <div className="sv-goal-add">
                    <h4>Add a criterion (G-1)</h4>
                    <div className="sv-goal-add-grid">
                        <input
                            type="text"
                            placeholder="id (e.g. C-16)"
                            value={draft.id}
                            onChange={(event) => setDraft({ ...draft, id: event.target.value })}
                        />
                        <input
                            type="text"
                            placeholder="label"
                            value={draft.label}
                            onChange={(event) => setDraft({ ...draft, label: event.target.value })}
                        />
                        <input
                            type="text"
                            placeholder="the exact question a reviewer answers"
                            value={draft.question}
                            onChange={(event) => setDraft({ ...draft, question: event.target.value })}
                        />
                        <select
                            value={draft.checker}
                            onChange={(event) =>
                                setDraft({ ...draft, checker: event.target.value as CriterionChecker })
                            }
                        >
                            {criterionCheckers.map((checker) => (
                                <option key={checker} value={checker}>
                                    {checker}
                                </option>
                            ))}
                        </select>
                        <label className="sv-goal-add-hard">
                            <input
                                type="checkbox"
                                checked={draft.hard}
                                onChange={(event) => setDraft({ ...draft, hard: event.target.checked })}
                            />
                            hard
                        </label>
                        <input
                            type="text"
                            className="sv-goal-add-hint"
                            placeholder="fix_hint — the smallest change that satisfies it"
                            value={draft.fix_hint}
                            onChange={(event) => setDraft({ ...draft, fix_hint: event.target.value })}
                        />
                    </div>
                    <button
                        type="button"
                        className="sv-goal-add-save"
                        disabled={!onPatchGoal || draft.id.length === 0 || draft.label.length === 0}
                        onClick={() => {
                            // G-1: an added criterion arrives as the full §5.1 record — `question` and
                            // `fix_hint` included, because a criterion without them cannot be judged (P4, G-2).
                            patchGoal([{ op: 'add', criterion: { ...draft } }]);
                            setDraft({ id: '', label: '', question: '', checker: 'judge', hard: false, fix_hint: '' });
                        }}
                    >
                        Add criterion
                    </button>
                </div>
            </div>
        </section>
    );
}
