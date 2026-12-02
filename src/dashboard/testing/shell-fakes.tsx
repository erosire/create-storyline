// Test scaffolding for the W9/W12 shell: an `ApiClient` double plus fixture builders.
//
// WHY A DOUBLE INSTEAD OF `vi.mock('./api')`: `createDashboardStore` takes the client as a
// parameter, so a test injects a fake and asserts the METHOD CALLS the UI made — which is
// exactly the pinned T7 contract. Mocking the module would instead assert that the component
// imported the right symbol, and would leak module state across files.
//
// Named `shell-fakes` (not `fakes`) because the W10/W11 wave owns its own component fixtures;
// one shared file would be a cross-wave write race.
import { act, fireEvent, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import type {
    ApiClient,
    PhraseDetailView,
    PhraseEntryReviseResult,
    PhraseInstanceRow,
    PhraseGroupLockResult,
    PhraseGroupReviseResult,
    PhraseGroupRow,
    PhraseGroupScore,
    // WORKSPACE LABEL (2026-11-30) — the label route's body, part of the wire this file stands in for.
    PhraseLabelInput,
    PhraseReviewedChooseResult,
    PhraseReviewedGroup,
    PhraseReviewedSummary,
    // R1 (W2) — the create form's phrase list is part of the wire this file stands in for.
    PhraseCatalogEntry,
    PhraseStartResult,
    PhraseView,
    QueueItem,
    // T12 — the structured question's wire shape and the receipt the answer route returns.
    QueueQuestion,
    AnswerQuestionReceipt,
    // R7 — the desk's cleanup read is part of the wire this file stands in for.
    SeedCleanupProposal,
    StoryRow,
    StoryView
} from '../api';
// T6 (2026-11-28) — the value import (the type-only block above cannot carry it): the fake answers a phrase read by
// the SAME key constant the routes, the store and the panes use, so a rename cannot leave the fakes behind.
// WORKSPACE LABEL (2026-11-30) — `ApiError` joins it: the label route 404s an id it has no row for, and the fake has
// to refuse with the same class the real client throws, so a test asserting the refusal sees the desk's own path.
import { ApiError, PHRASE_NARRATIVE_KEY } from '../api';
import { DashboardContext, createDashboardStore, type DashboardStore } from '../state';
import {
    DEFAULT_AUTO_APPROVE_COSTS,
    fixtureVocabulary,
    orderedPhraseGroupDefinitions,
    // R1 (W2) — the create form's phrase list is product truth the desk mirrors, so the fake answers with it.
    PHRASE_CATALOG_ROWS,
    // S2 (2026-11-29) — the rail's TREE rows, answered by every Story the fake stands in for. The mirror is the wire's
    // own shape (`api.ts:PhraseInstanceRow`), labels included, so a test that renders the rail is testing the strings
    // the projection sends rather than a shape the fixture invented.
    PHRASE_INSTANCE_ROWS,
    seedHashOf
} from './product-values';
// T2 (2026-11-28) — the workspace knowledge rows, so the fake answers `GET /knowledge` and
// `GET /knowledge/requests` with the same fixtures the pane tests assert against. One source for both, which is
// the difference between a shell test that pins the wire and one that pins a fixture nobody shares.
import { fixtureKnowledgeEntries, fixtureKnowledgeRequests, fixturePhraseVersions } from './story-fixtures';
import type { Goal, Story, WorkspaceKnowledgeCategory } from '../../types';

/** One STORIES-panel row with §4.1-plausible defaults; override what the test cares about. */
export function storyRow(id: string, overrides: Partial<StoryRow> = {}): StoryRow {
    return {
        id,
        title: `story ${id}`,
        phase: 'summary',
        status: 'ready',
        pending_kind: 'none',
        summary_locked: false,
        plotlines_locked: false,
        levels: { summary: '2/2', plotlines: 'n/a', chapters: 'n/a', whole: '2/2' },
        trend: 'unknown',
        auto_approve: [...DEFAULT_AUTO_APPROVE_COSTS],
        active_runs: 0,
        completion_proposed: false,
        // T4 (2026-11-30) — the workspace row always carries the knowledge holds as an array; `[]` is the honest
        // "nothing is held" default, and a test overrides it with the shelves a stop materialized.
        stopped_knowledge: [],
        ...overrides
    };
}

/** One queue item (U-10), defaulted to a confirmed `major` finding as the Editor rewrote it. */
export function queueItem(id: string, overrides: Partial<QueueItem> = {}): QueueItem {
    return {
        kind: 'finding',
        story_id: 'story_1',
        story_title: 'Hollow Sea',
        id,
        title: 'the mentor dies twice, and the second death goes unnoticed',
        detail: 'ch3 establishes the death as final; ch9 keeps him teaching with no bridge',
        evidence: 'ch3 ¶4 "he died on the beach" · ch9 ¶1 "the mentor corrected the map"',
        cost: 'major',
        created_at: '2026-11-09T10:00:00.000Z',
        ...overrides
    };
}

/**
 * T12 — one structured question payload, defaulted to a closed Author-target ask with two literal options.
 *
 * The ids are deliberately unlike their labels: a test that reads the option by its LABEL must still see the
 * LITERAL go on the wire, so an implementation that submitted `option.label` or the array index fails here.
 */
export function queueQuestion(overrides: Partial<QueueQuestion> = {}): QueueQuestion {
    return {
        prompt: 'which name should the sea keep?',
        context: 'two crews named it differently in the same chapter',
        target: 'author',
        options: [
            { id: 'option_keep_nameless', label: 'keep it nameless' },
            { id: 'option_name_salt', label: 'name it the Salt Cartography' }
        ],
        asker_role: 'editor',
        asker_role_name: 'the Editor',
        ...overrides
    };
}

/** T12 — one `kind: 'question'` queue row carrying a structured payload. */
export function questionItem(id: string, overrides: Partial<QueueItem> = {}): QueueItem {
    const question = overrides.question ?? queueQuestion();

    return queueItem(id, {
        kind: 'question',
        title: question.prompt,
        detail: question.context,
        evidence: '',
        cost: undefined,
        question,
        ...overrides
    });
}

/**
 * T12 — the answer route's receipt, defaulted to a prose-only answer by the Author.
 *
 * A test that asserts the success path uses this object verbatim; a test that wants a different answer half
 * overrides the nested `answer` (the shallow merge below is enough for every case this form distinguishes).
 */
export function answerQuestionReceipt(
    questionId: string,
    overrides: Omit<Partial<AnswerQuestionReceipt>, 'answer'> & { answer?: Partial<AnswerQuestionReceipt['answer']> } = {}
): AnswerQuestionReceipt {
    const { answer, ...rest } = overrides;

    return {
        question_id: questionId,
        task_id: `task_${questionId}`,
        state: 'done',
        answer: {
            option_id: null,
            custom: '',
            answered_by: 'author',
            answered_at: '2026-11-09T10:05:00.000Z',
            ...answer
        },
        directive_id: `directive_${questionId}`,
        ...rest
    };
}

/**
 * The `GET /stories/:id` read, minimal but complete — `openStory` refreshes a real view.
 *
 * R4 — `storyOverrides` exists because `Story.chapter_count_request` has THREE states (a declared number, `null`
 * for "the Editor decides", and ABSENT on a book written before the create asked), and a fixture that could only
 * build the last one would leave two of them unpinned. The default stays ABSENT: that is what a book the field
 * never touched looks like, and it is the state a pane must not read back as "the Author asked for this count".
 */
export function storyView(row: StoryRow, storyOverrides: Partial<Story> = {}): StoryView {
    const now = '2026-11-09T10:00:00.000Z';
    const story: Story = {
        id: row.id,
        rev: 1,
        created_at: now,
        updated_at: now,
        title: row.title,
        phase: row.phase,
        idea: 'a cartographer maps the sea that ate her fleet',
        summary_locked: row.summary_locked,
        plotlines_locked: row.plotlines_locked,
        pending_kind: row.pending_kind,
        status: row.status,
        status_reason: row.status_reason,
        trend: row.trend,
        auto_approve: row.auto_approve,
        author_stop: row.status === 'stopped',
        progress: row.progress,
        blocked_on: row.blocked_on,
        digest_rev: 1,
        template_refs: [],
        chapter_deps: {},
        // T4 (2026-11-30) — the Story frame carries the shelf holds too, so a surface handed only `view` can render
        // Resume-vs-Stop without a second fetch. The list row remains the shell's source (`StoryRow.stopped_knowledge`).
        stopped_knowledge: [...(row.stopped_knowledge ?? [])],
        ...storyOverrides
    };
    const goal: Goal = {
        id: `goal_${row.id}`,
        rev: 1,
        created_at: now,
        updated_at: now,
        story_id: row.id,
        title: 'the book as the Author wants it',
        threshold_soft: 3,
        criteria: [],
        flat_rounds: 4,
        regress_tolerance: 2
    };
    return {
        story,
        summary: null,
        plotlines: [],
        chapters: [],
        // T2 (2026-11-28) — no `cast` key: the Story payload stopped carrying the cast slice when the
        // collection was retired. A fake that still sent one would let a shell test pass while the real route
        // answers nothing, which is how a pane ends up reading rows the server no longer ships.
        ledger: [],
        goal: { goal, phase_progress: row.levels.summary, failing: [], chapter_progress: {} },
        ideas: [],
        revisions: [],
        findings: [],
        proposals: [],
        runs: [],
        templates: [],
        cost_distribution: { confirmed_per_cost: { critical: 0, major: 0, minor: 0, taste: 0 }, downgrades: 0 },
        vocabulary: fixtureVocabulary(),
        completion_preview: null,
        digest: null
    };
}

/**
 * The D-65/T3 scoring pass the clean five-group book carries: ONE Critic run over the whole group vector, so
 * all five rows carry the same `vector_hash` and `at` (`api.ts:PhraseGroupScore`'s rule — a test may not invent
 * a per-group pass). The numbers are pinned by the shell tests: `StorylineApp.groups.test.tsx` and
 * `StoryOutline.test.tsx` print them as `84% / 76% / 70% / 88% / 66%`, and their mean (384 / 5 = 76.8 → `77%`)
 * is the phrase header's overall score.
 */
const LIVE_SCORE_HASH = 'vh-9';
const LIVE_SCORE_AT = '2026-11-09T12:00:00.000Z';
const LIVE_SCORE_VALUES: Record<string, number> = { premise: 84, promise: 76, theme: 70, tone: 88, ending: 66 };

/** One Critic score row, in the shape the projection attaches to a group (`api.ts:PhraseGroupScore`). */
function scoreRow(value: number, hash: string, at: string): PhraseGroupScore {
    return { value, vector_hash: hash, at, run_ref: `run_critic_${hash}` };
}

/**
 * ONE group's row inside the Reviewed Summary block (D-67), defaulted to the shape the block exists to show
 * when it HAS a selection: a clean revision that IS the newest text, with no open issue and no score attached.
 *
 * The defaults are readable rather than random because a test asserts the ref the selection forms: the selected
 * row's id is `rev-<key>-<number>` and the clean verdict names `run_clean_<key>`, so a pane's `title` string
 * (`SummaryGroupPane.test.tsx`'s `(run run_clean_premise)`) is derivable from the group the test names.
 *
 * A test overrides only what its case is about (`scores`, `gap`, `superseded`); `id` and `key` are required so
 * the derived defaults cannot silently point at the wrong group.
 */
export function reviewedGroup(
    overrides: Partial<PhraseReviewedGroup> & Pick<PhraseReviewedGroup, 'id' | 'key'>
): PhraseReviewedGroup {
    return {
        selected_revision: 1,
        selected_id: `rev-${overrides.key}-1`,
        clean_run_ref: `run_clean_${overrides.key}`,
        latest_revision: 1,
        superseded: false,
        issues_open: false,
        gap: null,
        scores: [],
        ...overrides
    };
}

/**
 * The Reviewed Summary block (D-67/D-68), defaulted to the EMPTY `pending` block the wire sends for a book
 * with no groups (`api/projections.ts:PhraseView.reviewed` is ALWAYS present, so the fake never omits it).
 *
 * `story-contract.ts:EMPTY_REVIEWED` is the client's tolerance for a payload that predates the feature; this is
 * the payload itself. A test that models a real state passes the fields that state has and leaves the rest.
 */
export function reviewedBlock(overrides: Partial<PhraseReviewedSummary> = {}): PhraseReviewedSummary {
    return {
        state: 'pending',
        complete: false,
        vector: {},
        vector_hash: '',
        overview: '',
        groups: [],
        chosen: null,
        stale: false,
        blocking_issues: [],
        writer_busy: false,
        ...overrides
    };
}

/**
 * R6 — the `GET /stories/:id/phrases` read, DEFAULTING TO THE SAMPLING ECHO the server sends for a legacy book
 * (`mode:'sampling'`, empty rows, never a 404 — `server/api/projections.ts`). That default is what keeps every
 * shell test written before the phrase read existed behaving exactly as it did: a Story with no `summary_mode`
 * is not grouped, so the rail has no groups to draw and the desk shows the round.
 *
 * A grouped test passes `groupedPhraseView` (or its own rows) through `fakeApi({ getPhrase })`.
 */
export function phraseView(storyId: string, overrides: Partial<PhraseView> = {}): PhraseView {
    return {
        story_id: storyId,
        mode: 'sampling',
        phrase_id: null,
        revision: 0,
        overview: '',
        groups: [],
        findings: [],
        tasks: [],
        review: {
            mode: 'sampling',
            unwritten_groups: [],
            written_groups: 0,
            vector: {},
            vector_hash: 'sampling',
            review_seats: 0,
            reviews_on_current_vector: 0,
            deep_reviews_on_current_vector: 0,
            open_findings: 0,
            blocking_findings: 0,
            open_tasks: 0,
            mirror: { summary_id: null, in_sync: true, locked: false, fields: [] }
        },
        // D-67 — the reviewed block travels on EVERY phrase read, including a sampling book's echo: the wire
        // answers `pending` with nothing in it rather than dropping the key, so the fake may not either.
        reviewed: reviewedBlock(),
        ...overrides
    };
}

/**
 * The five SUMMARY GROUPS, built from `shared/phrase`'s own catalog so a test can never drift from the product
 * data (the five keys, titles, descriptions and composition order — and World rules is NOT one of them).
 *
 * The ids are readable, not random: a selection ref is `<prefix><id>`, and a test that asserts a ref
 * (`summary-group:grp-premise`) or a stale-ref fallback reads better with names than with uuids. It also pins
 * the invariant the redesign lives or dies on — the dashboard addresses a group by its id STRING, never by an
 * index or by the shape of the id, so the server's real uuids need no client-side parsing (U2).
 *
 * Defaults: every group written once with clean text, no findings, no open tasks, nothing unwritten. A test
 * overrides the rows it cares about (`groups: [...]`, `findings: [...]`) rather than reading a story out of a
 * fixture it cannot see.
 */
export function groupedPhraseView(storyId: string, overrides: Partial<PhraseView> = {}): PhraseView {
    const groups = orderedPhraseGroupDefinitions().map((definition, index) => ({
        id: `grp-${definition.key}`,
        key: definition.key,
        title: definition.title,
        description: definition.description,
        order: definition.order,
        content: `${definition.title} — the text the Writer installed (group ${index + 1}).`,
        revision: 1,
        updated_by: 'writer',
        previous_content: '',
        history: [
            {
                id: `rev-${definition.key}-1`,
                number: 1,
                state: 'latest',
                at: '2026-11-09T10:00:00.000Z',
                run_ref: 'run_1',
                finding_refs: [],
                task_refs: [],
                chars: 48,
                // D-67 — this book's ONE revision per group is the clean one: a cross-group Critic pass closed
                // on it with no unresolved defect, which is the only thing that makes it selectable into the
                // reviewed Summary. `SummaryGroupPane.test.tsx`'s clean-stamp case pins the badge and the
                // `(run run_clean_<key>)` title off exactly these two fields.
                clean: true,
                clean_run_ref: `run_clean_${definition.key}`
            }
        ],
        owed_by_findings: [] as string[],
        writer_busy: false,
        // T3 — the one pass that scored this book's vector, attached to every group. The rail prints the number
        // and the header prints their mean; `story-contract.ts:phraseOverallScore` stays silent if any is missing.
        scores: [scoreRow(LIVE_SCORE_VALUES[definition.key], LIVE_SCORE_HASH, LIVE_SCORE_AT)]
    }));

    // D-67 — the reviewed block for the cleanest grouped book the shell tests use: every group written ONCE, and
    // that one revision is clean, so the selection is COMPLETE and `ready` — which is what lets the Overview
    // pane offer the Author's choose (`SummaryOverviewPane.test.tsx`'s "drops nothing" case) and lets every other
    // shell test keep reading a grouped book without naming the reviewed state by hand.
    const cleanGroups = groups.map((group) =>
        reviewedGroup({
            id: group.id,
            key: group.key,
            selected_revision: group.revision,
            selected_id: group.history[0].id,
            latest_revision: group.revision,
            // The wire's join is the reviewed vector's hash, and on THIS book the clean vector IS the live
            // vector — one pass, one hash, so both reads report the same rows.
            scores: group.scores ?? []
        })
    );

    return phraseView(storyId, {
        mode: 'groups',
        phrase_id: 'phrase_summary_1',
        revision: 1,
        overview: groups.map((group) => group.content).join('\n\n'),
        groups,
        review: {
            mode: 'groups',
            unwritten_groups: [],
            written_groups: groups.length,
            vector: Object.fromEntries(groups.map((group) => [group.id, group.revision])),
            // The digest the Critic pass below scored (`LIVE_SCORE_HASH`) — the same hash on the score rows, so
            // the rail's number describes the text the read is showing (D-65's join, `projections.ts`).
            vector_hash: LIVE_SCORE_HASH,
            review_seats: 1,
            reviews_on_current_vector: 1,
            deep_reviews_on_current_vector: 1,
            open_findings: 0,
            blocking_findings: 0,
            open_tasks: 0,
            mirror: { summary_id: 'sum_1', in_sync: true, locked: false, fields: [] }
        },
        reviewed: reviewedBlock({
            state: 'ready',
            complete: true,
            vector: Object.fromEntries(groups.map((group) => [group.id, group.revision])),
            vector_hash: LIVE_SCORE_HASH,
            overview: groups.map((group) => group.content).join('\n\n'),
            groups: cleanGroups
        }),
        ...overrides
    });
}

/**
 * T-W4 — PHRASE ②'s read (`GET /stories/:id/phrases/plotlines`), the second entry surface.
 *
 * THE DEFAULT IS A STARTED, GROUPED PHRASE with three chapter entries, each written once, because that is the
 * frame every Phrase ② test starts from and the one a test then narrows (`mode:'classic'`, `groups: []`, a
 * `brief` that is still a draft). Like `groupedPhraseView`, the ids are readable rather than random: a rail ref
 * is `plotlines-group:entry-chapter_1`, and a test that asserts a ref or a stale-ref fallback reads better with
 * names than with uuids.
 *
 * WHAT IS DIFFERENT FROM THE SUMMARY'S READ, on purpose:
 *   - `key:'plotlines'` and `mode:'groups'|'classic'` (the Summary's off word is `sampling`);
 *   - NO `review.mirror` — R6's legacy `summaries` prose check is the Summary's, and Phrase ②'s downstream sync
 *     is the `plotlines` contract the entry rows already show;
 *   - `seed_head`/`seed_chars`, the copied Seed's prefix and true length (the pane prints them so the Author can
 *     recognise which text the phrase was started from);
 *   - `brief`, the structure decision the chapter entries were materialized from.
 * `scores` is absent on the entry rows: nothing in the loop scores a chapter contract the way a Reader pass
 * scores a Summary section, and an invented `0` would claim a review that never ran.
 */
export function phraseDetailView(storyId: string, overrides: Partial<PhraseDetailView> = {}): PhraseDetailView {
    // THE COPIED SEED, and it is the WHOLE text on purpose: R3 put `seed` beside `seed_head`/`seed_chars` so the
    // pane can show the entire Seed, and a fixture whose head and whole text disagree would let a test pass that the
    // real read could not produce. `seed_chars` is the true length of THAT text, and `seed_head` is the read's prefix
    // of it (under the server's 400-character window, so head and whole are the same bytes here).
    const seed = 'A smuggler pays the tide to cross the salt road, and the road collects.';
    const chapters = [1, 2, 3];
    const groups: PhraseGroupRow[] = chapters.map((n) => ({
        id: `entry-chapter_${n}`,
        key: `chapter_${n}`,
        title: `Chapter ${n} — The Salt Road`,
        description: `The ${n}${n === 1 ? 'st' : n === 2 ? 'nd' : 'rd'} chapter's contract: the beats it has to deliver, in order.`,
        order: n,
        // R5 — the row carries the COMPOSED text, which is what the route stores (`phrase/plotpoints.ts:
        // chapterEntryContent`): `Heading:`, then `Beats:` with one `- ` bullet per beat IN ORDER, then the
        // guardrail block ONLY when the chapter states any. The three chapters are the three shapes R-T4d puts the
        // desk through, with no second fixture: chapter 3 has NO block (omitted, not printed empty), chapter 1
        // carries the LEGACY `Important dialogue:` label the route still parses, and chapter 2 carries the current
        // `Guardrails:` label the composer writes.
        content:
            `Heading: The Salt Road\nBeats:\n- The crossing is attempted.\n- The mentor's price is paid.` +
            (n === 3
                ? ''
                : n === 1
                  ? `\nImportant dialogue:\n- The road collects its own toll.`
                  : `\nGuardrails:\n- The road collects its own toll.`),
        revision: 1,
        updated_by: 'writer',
        previous_content: '',
        history: [
            {
                id: `rev-chapter_${n}-1`,
                number: 1,
                state: 'latest',
                at: '2026-11-09T10:00:00.000Z',
                run_ref: 'run_1',
                finding_refs: [],
                task_refs: [],
                chars: 96,
                clean: true,
                clean_run_ref: `run_clean_chapter_${n}`
            }
        ],
        owed_by_findings: [],
        writer_busy: false
    }));

    return {
        story_id: storyId,
        key: 'plotlines',
        mode: 'groups',
        phrase_id: 'phrase_plotlines_1',
        revision: 1,
        overview: groups.map((group) => group.content).join('\n\n'),
        groups,
        findings: [],
        tasks: [],
        review: {
            mode: 'groups',
            unwritten_groups: [],
            written_groups: groups.length,
            vector: Object.fromEntries(groups.map((group) => [group.id, group.revision])),
            vector_hash: 'plotlines-vector-1',
            review_seats: 0,
            reviews_on_current_vector: 0,
            deep_reviews_on_current_vector: 0,
            open_findings: 0,
            blocking_findings: 0,
            open_tasks: 0
        },
        reviewed: reviewedBlock(),
        // The read's PREFIX (the server's own 400-character window) and the Seed's TRUE length — and with R3 the
        // whole text beside them, so the pane's primary reading is the Seed rather than the window.
        seed_head: seed.slice(0, 400),
        seed_chars: seed.length,
        seed,
        // R12 — recorded once in the Start commit (`routes.ts:recordSeedSource`). The default fixture matches this
        // file's default `startPhrase` fake, which copies the compiled Overview; a test that wants the Author's own
        // text, or a row from before the field existed, overrides this key (`'custom'`, or `undefined`).
        seed_source: 'compiled',
        brief: { status: 'accepted', chapter_count: 3, accepted_at: '2026-11-09T10:00:00.000Z' },
        ...overrides
    };
}

/**
 * T6 (2026-11-28) — PHRASE ③'s read (`GET /stories/:id/phrases/narrative`), the THIRD entry surface and the one
 * whose rows are PROSE.
 *
 * WHY THE ROWS MIRROR `phraseDetailView`'s chapters, and why their ids do NOT. The same three chapters carry the
 * same titles and the same `chapter_<n>` keys, because that is the wire's own story: the prose loop expands Phase
 * ②'s contracts chapter by chapter, so a test that walks the handoff reads one book rather than two. The IDS are
 * deliberately different (`entry-narrative_chapter_1`, never `entry-chapter_1`) — a prose entry and its contract
 * twin are two rows with two UUIDs, and the desk addresses each through a prefixed ref. A fixture that reused the
 * ids would let a cross-phrase ref resolve in both surfaces and hide the mis-slot bug the prefixes exist to prevent.
 *
 * WHAT IS DIFFERENT FROM PHRASE ②'s READ, on purpose:
 *   · `content` is PAGE PROSE, not the composed contract — no `Heading:`/`Beats:` block to decode, which is why the
 *     pane renders it through the prose editor rather than the plotpoints one;
 *   · `revision: 2` and a real `previous_content`, because prose gets revised and the pane's diff needs both sides;
 *   · `scores` ARE present on the rows: the Reader pass scores prose (a contract is scored nowhere), and chapter 3
 *     carries none — "never scored" and "scored zero" are different claims the rail has to render apart;
 *   · `brief: null`, because the structure brief is Phrase ②'s artifact; this phrase's Seed is the composed
 *     Summary-plus-contracts package, so `seed_source` answers where THAT text came from (T10).
 */
export function narrativeDetailView(storyId: string, overrides: Partial<PhraseDetailView> = {}): PhraseDetailView {
    // THE COPIED SEED, shaped the way the SERVER composes it (T10, 2026-11-28): `narrativeSeedOf` puts the accepted
    // Summary the Phase-② sign-off froze FIRST, then every chapter's contract in chapter order, and copies that
    // whole text as Phrase ③'s Seed (`routes.ts:568` / `routes.ts:2295` feed it `acceptSeedOf(...).seed`). The
    // fixture used to carry the contracts alone — the same half-truth the desk's copy carried — which let a pane
    // prove a "contracts only" sentence the wire never answers. Prose is still expanded from the CONTRACTS beat for
    // beat, and the Critic still verifies each chapter against the whole text, Overview included.
    const seed =
        '## Premise\nA flooded city keeps its memory in a sealed cathedral of data, and the archivist must choose between the record and the person she was.\n\n' +
        '## Ending\nShe seals the index with her own voice in it.\n\n' +
        'Heading: The Salt Road\nBeats:\n- The crossing is attempted.\n- The mentor\u2019s price is paid.\n\n' +
        'Heading: The Tide Ledger\nBeats:\n- The ledger is opened.\n- The debt is named aloud.';
    const chapters = [1, 2, 3];
    // The Reader's marks, newest pass first. Chapter 3 has NO score at all, which is the state the rail and the
    // pane must render as absence rather than as `0%`.
    const scores: Record<number, number> = { 1: 84, 2: 71 };

    const groups: PhraseGroupRow[] = chapters.map((n) => {
        const prose =
            `The smuggler paid the tide in advance, which was the first mistake, because the road keeps ` +
            `its own accounts and collects at the far end.\n\n` +
            `Her mentor had named the price on the quay and had not blinked while doing it. ${
                n === 1 ? 'The crossing began as all of them did: quietly, and with too much rope.' : ''
            }`;

        return {
            id: `entry-narrative_chapter_${n}`,
            key: `chapter_${n}`,
            title: `Chapter ${n} — The Salt Road`,
            description: `The ${n}${n === 1 ? 'st' : n === 2 ? 'nd' : 'rd'} chapter's prose: its Plotlines contract expanded beat for beat.`,
            order: n,
            content: prose,
            revision: 2,
            updated_by: 'writer',
            previous_content:
                `The smuggler paid the tide in advance, which was the first mistake.\n\n` +
                `Her mentor had named the price on the quay.`,
            history: [
                {
                    id: `rev-narrative_chapter_${n}-2`,
                    number: 2,
                    state: 'latest',
                    at: '2026-11-10T09:00:00.000Z',
                    run_ref: 'run_3',
                    finding_refs: [],
                    task_refs: [],
                    chars: prose.length,
                    clean: true,
                    clean_run_ref: `run_clean_narrative_chapter_${n}`
                },
                {
                    id: `rev-narrative_chapter_${n}-1`,
                    number: 1,
                    state: 'archived',
                    at: '2026-11-09T18:00:00.000Z',
                    run_ref: 'run_2',
                    finding_refs: [],
                    task_refs: [],
                    // Metadata only (R2): the wire sends NO archived prose, which is why the pane diffs against
                    // `previous_content` rather than against a history row.
                    chars: 104
                }
            ],
            owed_by_findings: [],
            writer_busy: false,
            ...(scores[n] === undefined
                ? {}
                : {
                      scores: [
                          {
                              value: scores[n] as number,
                              vector_hash: `narrative-vector-${n}`,
                              at: '2026-11-10T10:00:00.000Z',
                              run_ref: 'run_4',
                              rationale: `The chapter holds its beats in order; the middle loses the guardrail.`
                          }
                      ]
                  })
        };
    });

    return {
        story_id: storyId,
        key: 'narrative',
        mode: 'groups',
        phrase_id: 'phrase_narrative_1',
        revision: 2,
        overview: groups.map((group) => group.content).join('\n\n'),
        groups,
        findings: [],
        tasks: [],
        review: {
            mode: 'groups',
            unwritten_groups: [],
            written_groups: groups.length,
            vector: Object.fromEntries(groups.map((group) => [group.id, group.revision])),
            vector_hash: 'narrative-vector-1',
            review_seats: 1,
            reviews_on_current_vector: 1,
            deep_reviews_on_current_vector: 1,
            open_findings: 0,
            blocking_findings: 0,
            open_tasks: 0
        },
        reviewed: reviewedBlock(),
        seed_head: seed.slice(0, 400),
        seed_chars: seed.length,
        seed,
        // B4 — the compiled arm is this fixture's DEFAULT arm, not the only one the phrase accepts: a Narrative start
        // may copy any started phrase's clean version or the Author's own text. The read's own `seed_source` records
        // the start that happened, and `overrides` is how a test asks for the custom arm.
        seed_source: 'compiled',
        brief: null,
        ...overrides
    };
}

/**
 * T6 (2026-11-28) — WHICH READ the fake route answers with, in the two ways the real route picks it.
 *
 * `routes.ts:phraseVerbView` chooses the refreshed read from the GROUP ROW's phrase rather than from the verb's name,
 * and `GET /stories/:id/phrases/:key` chooses it from the key. The fakes have to answer the same way or they cannot
 * exercise the store's slotting (`state.ts:surfaceOfLockView` / `phraseViewPatch`): a fake that always handed back
 * Phrase ②'s read would let a prose revise file chapter prose in the contracts cache and the test would still pass.
 *
 * THE ROW TEST IS THE FIXTURE's OWN ID, not a rule the desk claims about the wire: `narrativeDetailView` gives its
 * rows the `entry-narrative_` prefix precisely so the fake can tell the two phrases' rows apart the way the server
 * does — by which phrase the row belongs to.
 *
 * THE CASTS ARE THE PUBLISHED TYPE BEING NARROWER THAN THE ROUTE. `PhraseGroupReviseResult.view` and
 * `PhraseGroupLockResult.view` name `PhraseView`, while the route answers a chapter row's verb with the phrase's
 * `PhraseDetailView` (it carries `key`, and `mode`'s word set is per-phrase). The wire shape is the server's, the
 * assertion is the fixture's, and `state.ts` reads the runtime `key` rather than trusting the field type — which is
 * the only reading that survives both spellings.
 */
function phraseReadForGroupRow(storyId: string, groupId: string): PhraseView {
    return groupId.startsWith('entry-narrative_')
        ? (narrativeDetailView(storyId) as unknown as PhraseView)
        : groupedPhraseView(storyId);
}

function phraseReadForKey(storyId: string, key: string): PhraseDetailView {
    return key === PHRASE_NARRATIVE_KEY ? narrativeDetailView(storyId) : phraseDetailView(storyId);
}

/**
 * T6 (2026-11-28) — THE LOCK VERB'S ANSWER: the read it was handed, with THIS row's lock fields moved.
 *
 * This is what the fake wrote inline for a Summary group before T6, applied to whichever phrase the row belongs to:
 * the lock fields mean the same thing on a Summary section and on a chapter's prose, so the only change is which row
 * list it walks. An UNLOCK does not call it — the route answers an unlock with the plain read, and the rows never
 * gain a `locked: false` key they did not carry, which is what keeps every pre-lock frame a pinned test compares
 * byte-for-byte.
 */
function moveGroupLock(read: PhraseView, groupId: string): PhraseView {
    return {
        ...read,
        groups: read.groups.map((group) =>
            group.id === groupId
                ? {
                      ...group,
                      locked: true,
                      locked_revision: group.revision,
                      locked_by: 'author' as const,
                      locked_at: '2026-11-09T10:00:00.000Z'
                  }
                : group
        )
    };
}

/**
 * The D-67/D-68 reviewed frames the Summary tab branches on. `stale` and `writer_busy` are NOT wire states —
 * the wire's three are `pending` / `ready` / `chosen` — they are the two flag combinations the panes have to
 * render differently (`reviewed.stale` beside `state:'ready'`, and `reviewed.writer_busy` refusing the choose),
 * so the fixture names them to keep a test's intent legible.
 */
export type ReviewedFixtureState = 'pending' | 'ready' | 'chosen' | 'stale' | 'writer_busy';

// The three Ending texts, and the reason all three exist: the Summary tab's whole claim is that the LIVE
// Overview appears nowhere on it, and that is only an assertion when the live and reviewed texts are DIFFERENT
// texts (`SummaryOverviewPane.test.tsx`'s D-67 cases). `newest` is what the Writer installed and no pass closed;
// `clean` is the r2 the Reviewers passed; `chose` is the text the Author took.
const LIVE_ENDING_TEXT = 'Ending — the newest text the Writer installed, which no pass has closed on.';
const CLEAN_ENDING_TEXT = 'Ending — the clean text the Reviewers passed at Revision 2.';
const CHOSEN_TEXT_SUFFIX = ' — the text the Author chose.';

/** The vector the CLEAN selection is keyed by, and the numbers that judged it (D-67's join). */
const CLEAN_VECTOR_HASH = 'vh-clean-1';
const CLEAN_SCORE_AT = '2026-11-09T13:00:00.000Z';
const CLEAN_SCORE_VALUES: Record<string, number> = { premise: 79, promise: 71, theme: 66, tone: 83, ending: 62 };

/** The vector the AUTHOR's choice adopted. It differs from the clean one, which is the only reason `stale` is true. */
const CHOSEN_VECTOR_HASH = 'vh-chosen-1';
const CHOSEN_SCORE_AT = '2026-11-09T12:00:00.000Z';
const CHOSEN_AT = '2026-11-09T14:00:00.000Z';
const STALE_CHOSEN_AT = '2026-11-08T09:00:00.000Z';
const CHOSEN_SCORE_VALUES: Record<string, number> = { premise: 74, promise: 75, theme: 76, tone: 77, ending: 78 };

/** A partial selection still has a hash; it is the one thing no Reader row claims, so the strip prints no numbers. */
const PARTIAL_VECTOR_HASH = 'vh-partial';

/** One `PhraseRevisionRow`, so the two history lists below stay one-line and cannot drift from the wire's shape. */
function fixtureRevision(
    key: string,
    number: number,
    state: string,
    chars: number,
    clean: boolean,
    at: string
): PhraseGroupRow['history'][number] {
    return {
        id: `rev-${key}-${number}`,
        number,
        state,
        at,
        run_ref: `run_write_${key}_${number}`,
        finding_refs: [],
        task_refs: [],
        chars,
        clean,
        clean_run_ref: clean ? `run_clean_${key}` : null
    };
}

/**
 * The grouped book in ONE reviewed state — the fixture the D-67/D-68 pane, store, and contract tests share.
 *
 * It deliberately models the pair of numbers the feature exists to show: the Ending's newest revision (r3) is
 * NOT the clean one, so the selection stands at r2 while the book has moved past it. The live rows carry their
 * D-65 trend scores (`vh-9`: 84/76/70/88/66) and the reviewed rows carry the DIFFERENT numbers that judged the
 * clean vector (`vh-clean-1`: 79/71/66/83/62) — a wrong join therefore prints a visible wrong number rather than
 * a plausible one (`story-contract.groups.test.ts`'s D-67 join case).
 *
 * Each state also keeps the wire's own arithmetic, because the panes read the fields independently:
 *   - `ready` — complete selection, no choice, no writer, no blocking issue;
 *   - `stale` — the SAME ready selection plus a recorded choice on a different hash (`stale` is a flag beside
 *     `state:'ready'`, never a third state — see `story-contract.ts:reviewedChooseRefusal`);
 *   - `chosen` — the choice record is the only reviewed Summary the book has: the installed rows carry no clean
 *     stamp, so the live selection is empty and the pane must read the numbers off the CHOICE (D-68);
 *   - `pending` — a PARTIAL selection (Premise r2 and Ending r1 are in, three groups are not), each missing
 *     group for a different reason, and one unresolved issue holding a clean verdict back;
 *   - `writer_busy` — `ready` while a live Writer pass holds the Ending group, the state the choose refuses on
 *     (R4: the same read the route's 409 answers with).
 */
export function reviewedPhraseView(storyId: string, state: ReviewedFixtureState = 'ready'): PhraseView {
    const base = groupedPhraseView(storyId);
    const byKey = new Map(base.groups.map((group) => [group.key, group]));

    /** The five reviewed rows for a complete selection: every group clean at r1, the Ending one revision old. */
    const cleanSelection = (groups: PhraseGroupRow[]): PhraseReviewedGroup[] =>
        groups.map((group) =>
            reviewedGroup({
                id: group.id,
                key: group.key,
                selected_revision: group.key === 'ending' ? 2 : group.revision,
                selected_id: group.key === 'ending' ? `rev-ending-2` : `rev-${group.key}-1`,
                latest_revision: group.revision,
                superseded: group.key === 'ending',
                scores: [scoreRow(CLEAN_SCORE_VALUES[group.key], CLEAN_VECTOR_HASH, CLEAN_SCORE_AT)]
            })
        );

    /** The clean Overview: the four installed groups, and the Ending's CLEAN r2 — never the live r3 text. */
    const cleanOverview = (groups: PhraseGroupRow[]): string =>
        groups.map((group) => (group.key === 'ending' ? CLEAN_ENDING_TEXT : group.content)).join('\n\n');

    /** The chosen Overview, recomposed from the rows the choice names (D-68). */
    const chosenOverview = (groups: PhraseGroupRow[]): string =>
        groups.map((group) => `${group.title}${CHOSEN_TEXT_SUFFIX}`).join('\n\n');

    const chosenRecord = (groups: PhraseGroupRow[], at: string) => ({
        vector: Object.fromEntries(groups.map((group) => [group.id, 1])),
        vector_hash: CHOSEN_VECTOR_HASH,
        at,
        overview: chosenOverview(groups),
        scores: Object.fromEntries(
            groups.map((group) => [
                group.id,
                [scoreRow(CHOSEN_SCORE_VALUES[group.key], CHOSEN_VECTOR_HASH, CHOSEN_SCORE_AT)]
            ])
        )
    });

    // ── `pending` — the mid-review book: partial selection, four different waits, one unresolved issue ──
    if (state === 'pending') {
        const groups = base.groups.map((group) =>
            group.key === 'premise'
                ? {
                      ...group,
                      revision: 2,
                      // r2 is the text a cross-group pass closed on; r1 predates the fix and never passed, which
                      // is why the selection names r2 and the history keeps both (R2's retained history).
                      history: [
                          fixtureRevision('premise', 2, 'latest', 52, true, '2026-11-09T11:30:00.000Z'),
                          {
                              ...fixtureRevision('premise', 1, 'archived', 48, false, '2026-11-09T10:00:00.000Z'),
                              clean_run_ref: `run_clean_premise`,
                              clean: false
                          }
                      ]
                  }
                : group
        );
        const idOf = (key: string): string => byKey.get(key)?.id ?? `grp-${key}`;
        const reviewedGroups = groups.map((group) => {
            if (group.key === 'premise' || group.key === 'ending') {
                return reviewedGroup({
                    id: group.id,
                    key: group.key,
                    selected_revision: group.revision,
                    selected_id: group.history[0].id,
                    latest_revision: group.revision
                });
            }

            if (group.key === 'promise') {
                // Written, never passed, and an unresolved ISSUE names it — the wait the Author can act on.
                return reviewedGroup({
                    id: group.id,
                    key: group.key,
                    selected_revision: null,
                    selected_id: null,
                    clean_run_ref: null,
                    latest_revision: group.revision,
                    issues_open: true,
                    gap: 'no_clean_revision'
                });
            }

            if (group.key === 'theme') {
                return reviewedGroup({
                    id: group.id,
                    key: group.key,
                    selected_revision: null,
                    selected_id: null,
                    clean_run_ref: null,
                    latest_revision: group.revision,
                    gap: 'unwritten'
                });
            }

            // Tone is written and clean-less with nothing open on it — the plain "awaiting a clean pass".
            return reviewedGroup({
                id: group.id,
                key: group.key,
                selected_revision: null,
                selected_id: null,
                clean_run_ref: null,
                latest_revision: group.revision,
                gap: 'no_clean_revision'
            });
        });

        return phraseView(storyId, {
            ...base,
            story_id: storyId,
            groups,
            findings: [
                {
                    id: 'f-clean-block',
                    title: 'the promise names a cost the premise never sets up',
                    cost: 'major',
                    // An ISSUE, not a proposal: only an issue holds a clean verdict back (D-67).
                    kind: 'issue',
                    state: 'confirmed',
                    seen_count: 2,
                    group_refs: [idOf('promise')],
                    unscoped: false,
                    targeted: [idOf('promise')],
                    resolved: [],
                    missing: [idOf('promise')],
                    resolved_all: false
                }
            ],
            review: { ...base.review, open_findings: 1, blocking_findings: 1 },
            reviewed: reviewedBlock({
                state: 'pending',
                complete: false,
                // A partial selection still names the groups it HAS (Premise r2, Ending r1).
                vector: { [idOf('premise')]: 2, [idOf('ending')]: 1 },
                vector_hash: PARTIAL_VECTOR_HASH,
                // `''` while the selection is partial — the rule that keeps the live Overview off the tab.
                overview: '',
                groups: reviewedGroups,
                blocking_issues: [
                    {
                        id: 'f-clean-block',
                        title: 'the promise names a cost the premise never sets up',
                        cost: 'major',
                        group_keys: ['promise']
                    }
                ]
            })
        });
    }

    // ── `chosen` — the Author took the Summary; the installed rows carry no clean stamp ──────────────
    if (state === 'chosen') {
        const groups = base.groups.map((group) => ({
            ...group,
            // The choose installs the chosen text, so it IS the live text here — and a `discarded` row is
            // hidden from `history` (D-68), which is why the list is the one row that stands.
            content: `${group.title}${CHOSEN_TEXT_SUFFIX}`,
            // Installed, not reviewed: nobody has re-read the text the choose just wrote, so the clean verdicts
            // are gone and the live selection is empty. The strip reads the CHOICE record instead.
            history: [{ ...group.history[0], clean: false, clean_run_ref: null }],
            previous_content: '',
            scores: group.scores
        }));

        return phraseView(storyId, {
            ...base,
            story_id: storyId,
            groups,
            overview: chosenOverview(groups),
            reviewed: reviewedBlock({
                state: 'chosen',
                complete: false,
                vector: {},
                vector_hash: CHOSEN_VECTOR_HASH,
                overview: '',
                groups: groups.map((group) =>
                    reviewedGroup({
                        id: group.id,
                        key: group.key,
                        selected_revision: null,
                        selected_id: null,
                        clean_run_ref: null,
                        latest_revision: group.revision,
                        gap: 'no_clean_revision'
                    })
                ),
                chosen: chosenRecord(groups, CHOSEN_AT)
            })
        });
    }

    // ── `ready` / `stale` / `writer_busy` — one complete selection, three differences beside it ──────
    const groups = base.groups.map((group) =>
        group.key === 'ending'
            ? {
                  ...group,
                  content: LIVE_ENDING_TEXT,
                  revision: 3,
                  // r3 replaced the clean r2, and r2's body is the one older text the wire still sends.
                  previous_content: CLEAN_ENDING_TEXT,
                  history: [
                      fixtureRevision('ending', 3, 'latest', 76, false, '2026-11-09T12:30:00.000Z'),
                      fixtureRevision('ending', 2, 'archived', 60, true, '2026-11-09T11:00:00.000Z'),
                      fixtureRevision('ending', 1, 'archived', 48, false, '2026-11-09T10:00:00.000Z')
                  ],
                  // R4 — the Writer holding the group is the state `writer_busy` refuses the choose on, and the
                  // SAME read the revise/choose routes 409 with (`phrase/exclusion.ts`).
                  writer_busy: state === 'writer_busy'
              }
            : group
    );
    const vector = Object.fromEntries(groups.map((group) => [group.id, group.key === 'ending' ? 2 : group.revision]));

    return phraseView(storyId, {
        ...base,
        story_id: storyId,
        groups,
        overview: groups.map((group) => group.content).join('\n\n'),
        reviewed: reviewedBlock({
            state: 'ready',
            complete: true,
            vector,
            vector_hash: CLEAN_VECTOR_HASH,
            overview: cleanOverview(groups),
            groups: cleanSelection(groups),
            // `stale` is the flag beside `state:'ready'` that renames the verb: a choice on an OLDER hash.
            chosen: state === 'stale' ? chosenRecord(groups, STALE_CHOSEN_AT) : null,
            stale: state === 'stale',
            writer_busy: state === 'writer_busy'
        })
    });
}

/**
 * The client double. Every method is a `vi.fn` so an unexpected call is loud, and every
 * default is a resolved value so a refresh-after-mutation (which `state.ts` always does)
 * never hangs a test.
 */
export function fakeApi(overrides: Partial<ApiClient> = {}): ApiClient {
    // S-5 — the fake keeps the ceiling the way the engine does: the PATCH sets it and `GET /loop`
    // reports it, so a test that writes through `setLoopLimit` can assert the control re-renders from
    // the value the server now holds rather than from the value that was typed.
    let globalMaxConcurrent = 4;

    // WORKSPACE LABEL (2026-11-30) — THE INSTANCE ROWS ARE MUTABLE STATE, and this is the only reason they are: the
    // label route WRITES a row, so a fake that answered `PHRASE_INSTANCE_ROWS` fresh on every read would let a test
    // press Save, see the rail commit the new name, and then watch the store's re-read erase it — the fake disagreeing
    // with the route it stands in for. `PATCH /stories/:id/phrases/:id/label` therefore edits THIS copy and the rail
    // read answers from it, which is what `routes.ts` does. The copy is per-`fakeApi()` (never the imported const), so
    // one test's rename cannot leak into the next test's rail, and a test that wants its own rows still overrides the
    // read verb with a `vi.fn`, exactly as before.
    const instanceRows = PHRASE_INSTANCE_ROWS.map((row) => ({ ...row }));

    const base: ApiClient = {
        listStories: vi.fn(async () => [] as StoryRow[]),
        createStory: vi.fn(async (input) => storyRow('story_new', { title: input.title })),
        deleteStory: vi.fn(async (storyId: string) => ({ deleted: storyId })),
        getStory: vi.fn(async (storyId) => storyView(storyRow(storyId))),
        // R6 — the phrase read is a SEPARATE route from `getStory`, and the store caches it separately
        // (`snapshot.phrases`). The default is the sampling echo, so a test that never mentions groups sees the
        // desk it saw before this read existed; a grouped test overrides it.
        getPhrase: vi.fn(async (storyId: string, options?: { phraseId?: string }) =>
            // S2 (2026-11-29) - `?phrase=` FOCUSES the group read on ONE instance, and the fake reports which row it
            // answered by setting `phrase_id` on the read it returns. A test that wants to prove the desk asked about
            // the right row asserts the call; a test that wants two Summaries with DIFFERENT groups overrides this verb
            // with its own `vi.fn`, which is the standing rule for a fake default (L-13: the default stays a faithful
            // copy of the route, and a case is expressed by overriding it, not by editing it).
            phraseView(storyId, options?.phraseId === undefined ? {} : { phrase_id: options.phraseId })
        ),
        // S2 (2026-11-29) - `GET /stories/:id/phrases`' OTHER consumer: the rail's instance list. One answer for every
        // Story the fake serves (the store keys it per Story regardless). WHAT IT ANSWERS IS THE CLIENT'S OUTPUT, not
        // the route's body (D-1): the route answers a `PhraseView` OBJECT whose rows are the `instances` key
        // (`routes.ts:2521`), and `api.ts:instanceRowsOf` is what turns that body into this list — the object
        // envelope, and the legacy bare-array and `{phrases:[…]}` fallbacks, are pinned at the wire in
        // `api.vectors.test.ts`. A test that wants a book that has branched overrides this verb with
        // `fixturePhraseInstances()`; a test that wants an unread or failed rail overrides it with a rejecting `vi.fn`.
        // WORKSPACE LABEL (2026-11-30) — the answer comes from the fake's MUTABLE copy (see `instanceRows` above), so a
        // label written through `patchPhraseLabel` survives the store's re-read the way it survives it on the server.
        getStoryPhraseInstances: vi.fn(async () => instanceRows.map((row) => ({ ...row }))),
        // R2 — the Author's rewrite of ONE group. The result carries the fresh `view`, which is what the store
        // commits immediately (one phrases fetch per mutation, so a test can count the calls).
        //
        // T6 (2026-11-28) — THE ROW DECIDES WHICH READ COMES BACK, exactly as `routes.ts:phraseVerbView` does. Since
        // the prose edit goes through this same verb, a fake that always answered the Summary's read would let the
        // store file a chapter's prose into the Summary's cache and still call the frame green; answering by row is
        // what lets a test pin the slotting (`state.ts:surfaceOfLockView`/`phraseViewPatch`) against the shape the
        // server actually sends.
        revisePhraseGroup: vi.fn(
            async (storyId: string, groupId: string, input): Promise<PhraseGroupReviseResult> => ({
                story_id: storyId,
                phrase_id: groupId.startsWith('entry-narrative_') ? 'phrase_narrative_1' : 'phrase_summary_1',
                revision: 2,
                installed: [{ group_id: groupId, group_key: 'premise', revision_id: `rev-${groupId}-2`, number: 2 }],
                archived: [{ group_id: groupId, group_key: 'premise', revision_id: `rev-${groupId}-1`, number: 1 }],
                mirror: { summary_id: 'sum_1', fields: ['premise'], written: true },
                view: phraseReadForGroupRow(storyId, groupId)
            })
        ),
        // R1 — the two lock verbs, defaulted on the revise route's convention: the result carries the
        // refreshed `view` with THIS group's lock fields moved, which is what `state.ts:groupLockWrite`
        // commits. A test that wants a refusal overrides these with a rejecting `vi.fn` (a 409), so the
        // pane's refusal line is pinned against the same shape the server sends.
        //
        // T6 (2026-11-28) — and the read is the ROW's phrase's, same as the revise above: the lock route addresses
        // a row by UUID and answers with the surface that row lives on, so a chapter's lock comes back on the
        // Narrative read and a Summary section's on the Summary's. `phraseReadForGroupRow` is the one place that
        // decides, so the two verbs cannot drift apart.
        lockPhraseGroup: vi.fn(
            async (storyId: string, groupId: string): Promise<PhraseGroupLockResult> => ({
                story_id: storyId,
                phrase_id: groupId.startsWith('entry-narrative_') ? 'phrase_narrative_1' : 'phrase_summary_1',
                group_id: groupId,
                locked: true,
                locked_revision: 1,
                locked_by: 'author',
                locked_at: '2026-11-09T10:00:00.000Z',
                view: moveGroupLock(phraseReadForGroupRow(storyId, groupId), groupId)
            })
        ),
        unlockPhraseGroup: vi.fn(
            async (storyId: string, groupId: string): Promise<PhraseGroupLockResult> => ({
                story_id: storyId,
                phrase_id: groupId.startsWith('entry-narrative_') ? 'phrase_narrative_1' : 'phrase_summary_1',
                group_id: groupId,
                locked: false,
                locked_revision: null,
                locked_by: null,
                locked_at: null,
                // The plain read, as this fake always answered: an unlock installs no lock fields, so the rows come
                // back exactly as the phrase read sends them. The row's phrase still decides WHICH read.
                view: phraseReadForGroupRow(storyId, groupId)
            })
        ),
        // T-W4 — PHRASE ②'s read, on the same convention as `getPhrase`: a SEPARATE route with its own cache slot
        // (`snapshot.phraseDetails`), so the default is the plain read and a Phrase ② test overrides it
        // (`fakeApi({ getPhraseDetail: vi.fn(async () => phraseDetailView('s1', {…})) })`).
        //
        // T6 (2026-11-28) — THE KEY IS AN ARGUMENT HERE, and the fake honours it the way `routes.ts` does: asking for
        // `narrative` answers the chapter-prose read, and every other key keeps Phrase ②'s. A fake that ignored the
        // key would make the store's third cache unreachable from a shell test — the desk would appear to file the
        // prose rows somewhere and a slotting test could not tell `narrativeDetails` from `phraseDetails`.
        getPhraseDetail: vi.fn(async (storyId, key) => phraseReadForKey(storyId, key)),
        // T-W4 — the on-demand start. The default answers the COMPILED arm (what the handoff button sends) with the
        // started phrase read, which is what `state.ts:startPhrase` commits straight away; a test that wants the
        // 409 (already started / no compiled Summary / empty custom text) overrides this with a rejecting `vi.fn`,
        // so the refusal line is pinned against the sentence the server actually sends.
        startPhrase: vi.fn(
            async (storyId: string, key: string, input): Promise<PhraseStartResult> => ({
                story_id: storyId,
                phrase_id: 'phrase_plotlines_1',
                key,
                // S2 (2026-11-29) - the PICKER's arm reports itself honestly: `source:'phrase'` is what a start seeded
                // from an upstream instance sends, and a receipt that relabelled it `'compiled'` would let a test pass
                // while the desk sent a body the route would answer differently.
                source: input?.source === 'custom' ? 'custom' : input?.source === 'phrase' ? 'phrase' : 'compiled',
                // B4 (2026-12-02) — the receipt is the 13-key shape the route answers: the NEW row's ordinal and its
                // lineage edge, and a BOOLEAN `started` (the journal object is not part of this contract).
                instance: 2,
                parent_phrase_id: input?.source === 'phrase' ? (input.from_phrase_id ?? null) : null,
                seed_from_vector_hash: input?.source === 'phrase' ? (input.from_vector_hash ?? null) : null,
                seed_chars: 67,
                seed_head:
                    input?.source === 'custom'
                        ? (input.text ?? '')
                        : 'A smuggler pays the tide to cross the salt road, and the road collects.',
                started: true,
                // R11 / T1 — THE TWO POINTER FIELDS ARE ON THE WIRE, so the fake that stands in for the route has to
                // carry them too, and T7 re-points them at what the route ACTUALLY answers now: a Phrase ② start
                // signs the unsigned phase below it (`routes.ts:lockAndOpenPhaseOnStart` → `engine.signOffPhase`),
                // ends that phase's runs, and moves the pointer, so on a book with an unsigned Summary — every
                // fixture book here — the press answers `phase_opened: true` with an empty reason. The two arms
                // that still answer `false`, each with its own sentence pinned by the server's
                // `api/phrase-start-routes.test.ts`, are: the Story already at or past the phase —
                // `the Story is already in phase plotlines, which is where the loop's pointer belongs; a Plotlines
                // Phrase start does not move it again (L-7: each phase transition is the Author's sign-off)` — and
                // the pointer write failing after the phrase row committed. A test that wants either one overrides
                // this whole verb with its own `vi.fn` rather than editing the default, which is what keeps the
                // default a faithful copy of the route (L-13).
                phase_opened: true,
                phase_open_reason: '',
                view: phraseDetailView(storyId)
            })
        ),
        /**
         * WORKSPACE LABEL (2026-11-30) — `PATCH /stories/:id/phrases/:phraseId/label`, the row's own name.
         *
         * THE FAKE EDITS THE ROW, because the route does: it trims, stores `null` for a blank name, and answers the
         * row it wrote (`routes.ts`), which is the shape `state.ts:renamePhrase` commits and the rail renders. The
         * unlabeled state is `label: <key>` (the projection's fallback), NOT an absent field — a fake that answered
         * `null` there would let a test pass against a row shape the server never sends.
         *
         * THE 404 IS WHY THE ROW LOOKUP IS HERE AT ALL: an id the fake's rail does not carry is an id the route has
         * no row for, and a fake that quietly answered a row it invented would let the desk believe a write landed on
         * an instance nobody listed. A test that wants a refusal overrides this verb with its own rejecting `vi.fn`,
         * the standing rule for a fake default.
         */
        patchPhraseLabel: vi.fn(async (storyId: string, phraseId: string, input: PhraseLabelInput) => {
            const index = instanceRows.findIndex((row) => row.id === phraseId);

            if (index < 0) throw new ApiError(404, `Phrase instance not found: ${phraseId}`, storyId);

            const trimmed = input.label.trim();
            // THE KEY IS THE NAME, exactly as the projection spells an unlabeled row (`api.ts:PhraseInstanceRow.label`);
            // `instance` and `title` stay on the row because they are data, not the words the rail prints.
            const row = { ...instanceRows[index]!, label: trimmed === '' ? instanceRows[index]!.key : trimmed };

            instanceRows.splice(index, 1, row);

            return { ...row };
        }),
        // R7 / R6 (W2) — the one-time Seed cleanup, BOTH legs. THE DEFAULT IS "NOTHING TO FIX": the pass answers the
        // Author's own draft back unchanged (`changed:false`), which is the one proposal arm every fixture can render
        // without pretending a rewrite happened. A test that wants a real proposal, or a guard refusal, overrides
        // these with its own `vi.fn` — the same shape as `startPhrase`'s 409 arms. Both legs call one function
        // server-side, so both answers are the same `SeedCleanupProposal`; the story-scoped one is the in-story
        // handoff card's, the draft one is the create form's (there is no Story yet to address).
        requestPhraseSeedCleanup: vi.fn(
            async (_storyId: string, _key: string, seed: string): Promise<SeedCleanupProposal> => ({
                ok: true,
                // THE REAL HASH, not a stand-in: the desk compares it against the draft in the Seed box to prove a
                // proposal belongs to the text it was computed over, so a fake that invented one would hide a
                // mismatch. `shared/seed-hash.ts` is the browser-side module the desk itself dials.
                source_hash: seedHashOf(seed),
                text: seed,
                changed: false
            })
        ),
        requestSeedCleanupDraft: vi.fn(
            async (_key: string, seed: string): Promise<SeedCleanupProposal> => ({
                ok: true,
                source_hash: seedHashOf(seed),
                text: seed,
                changed: false
            })
        ),
        // R1 (W2) — THE CATALOG the create form's selector is built from: the server's own rows, mocked verbatim
        // (`PHRASE_CATALOG_ROWS`). A form that read this list from a fixture of its own would be a second catalog.
        getPhraseCatalog: vi.fn(
            async (): Promise<PhraseCatalogEntry[]> => PHRASE_CATALOG_ROWS.map((row) => ({ ...row }))
        ),
        // T4 (AC2a) — the custom ADD. The fake answers a FULL catalog row (the desk's `PhraseCatalogEntry`
        // needs every field the presets carry) with `custom: true`, echoing the pressed key/title and the
        // optional description, at the end of the catalog's order. Tests that want a collision refusal
        // replace this mock; the point here is that a successful add is legible to the rail without the test
        // hand-assembling a row.
        createPhrase: vi.fn(async (input) => ({
            key: input.key,
            title: input.title,
            description: input.description ?? '',
            order: PHRASE_CATALOG_ROWS.length + 1,
            enabled: true,
            starts_on_demand: false,
            starts_on_create: false,
            entry_policy: 'none' as const,
            brief_kind: 'none' as const,
            seed_source: 'story_idea' as const,
            enters_phase: null,
            custom: true
        })),
        // T4 (AC2c) — the custom REMOVE: `{deleted: <key>}`, the same shape `deleteStory` answers.
        deletePhrase: vi.fn(async (key) => ({ deleted: key })),
        // T-W4 — ONE CHAPTER ENTRY's hand revision: the revise envelope, but with the PHRASE ② read as `view`
        // (`routes.ts:phraseVerbView` answers the phrase that was written, never the Summary by default).
        revisePhraseEntry: vi.fn(
            async (storyId: string, groupId: string): Promise<PhraseEntryReviseResult> => ({
                story_id: storyId,
                phrase_id: 'phrase_plotlines_1',
                revision: 2,
                installed: [{ group_id: groupId, group_key: 'chapter_1', revision_id: `rev-${groupId}-2`, number: 2 }],
                archived: [{ group_id: groupId, group_key: 'chapter_1', revision_id: `rev-${groupId}-1`, number: 1 }],
                mirror: { summary_id: null, fields: [], written: false, reason: 'no_summary' },
                view: phraseDetailView(storyId)
            })
        ),
        // D-68 — the Author's whole-Summary choose. The default answers what the route answers: the install
        // report plus the REFRESHED read, which the projection reports as `state:'chosen'` (the rows the choose
        // installed carry no clean stamp). `state.ts` commits that `view` and then re-reads, so a test asserting
        // the frame is asserting the read, not this echo.
        choosePhraseReviewed: vi.fn(async (storyId: string): Promise<PhraseReviewedChooseResult> => {
            const phrase = reviewedPhraseView(storyId, 'chosen');

            return {
                story_id: storyId,
                phrase_id: 'phrase_summary_1',
                revision: 7,
                vector: Object.fromEntries(phrase.groups.map((group) => [group.id, 1])),
                vector_hash: CHOSEN_VECTOR_HASH,
                at: CHOSEN_AT,
                overview: phrase.reviewed.chosen?.overview ?? '',
                installed: phrase.groups.map((group) => ({
                    group_id: group.id,
                    group_key: group.key,
                    revision_id: `rev-${group.key}-1`,
                    number: 1
                })),
                // The Ending's r3 is the text the clean r2 selection passed over — the drop the pane names.
                discarded: [{ group_id: 'grp-ending', group_key: 'ending', revision_id: 'rev-ending-3', number: 3 }],
                sources: phrase.groups.map((group) => ({
                    group_id: group.id,
                    group_key: group.key,
                    source_revision: 1,
                    source_id: `rev-${group.key}-1`,
                    installed_revision: 1
                })),
                mirror: {
                    summary_id: 'sum_1',
                    fields: phrase.groups.map((group) => group.key),
                    written: true
                },
                view: phrase
            };
        }),
        getStoryKnowledge: vi.fn(async (storyId) => ({
            story_id: storyId,
            story_title: storyRow(storyId).title,
            sections: [],
            degraded: false
        })),
        // T2 (2026-11-28) — THE WORKSPACE KNOWLEDGE SURFACE. The defaults are the fixture rows, so a shell test
        // that clicks the rail's Characters / Locations / Items rows sees real entries on the first frame; a test
        // that wants the unread state overrides this with `vi.fn(async () => { throw new ApiError(503, …) })` or
        // an empty surface, exactly as the phrase reads do.
        //
        // THE FAKE CARRIES NO STORY ARGUMENT, because the route does not: the same rows answer for every book,
        // which is what lets a test pin "knowledge is not filtered by the open Story".
        getWorkspaceKnowledge: vi.fn(async () => fixtureKnowledgeEntries()),
        // The POST answers the REQUEST, in `pending`, echoing the body the pane sent — never an entry. A research
        // pass is a separate thread, so a fake that landed an entry here would let a test assert an entry the
        // real desk could not have read yet.
        createKnowledgeRequest: vi.fn(async (input) => ({
            id: 'kreq_new',
            rev: 1,
            created_at: '2026-11-09T10:00:00.000Z',
            updated_at: '2026-11-09T10:00:00.000Z',
            kind: input.kind,
            subject: input.subject,
            ...(input.brief === undefined ? {} : { brief: input.brief }),
            // T4 (AC0) — the canonical row: the field is `status`, there is no `requested_by`, and the send
            // answers in the OPEN state. The `dispatch` half of the 201 (`{request, dispatch}`) is unwrapped
            // by `api.ts:createKnowledgeRequest`, so the fake answers the row, envelope-free — and the workspace
            // it names is the one the BODY carried (C7/S4: required on the send, and the dispatch repeats it).
            status: 'pending' as const,
            // T19 — the canonical row always carries the origin and both projected read flags. The queue row
            // does not exist until that workspace's sweep claims it, so `work_item_ref` is OMITTED (not null).
            origin: 'author' as const,
            story_id: 's1',
            entry_missing: false,
            target_missing: false,
            requested_at: '2026-11-09T10:00:00.000Z'
        })),
        // D1 (2026-11-29) — this fake stands in for the CLIENT, and the client resolves to ROWS
        // (`api.ts:listKnowledgeRequests` unwraps the route's `{ requests: [...] }` envelope). The envelope
        // itself is pinned where the wire is: `api.knowledge.test.ts` stubs `fetch` with the envelope, and
        // `StorylineApp.knowledge.test.tsx` mounts the desk over the REAL client method to prove the pane
        // paints those envelope rows. A fake of this method that answered the envelope would be the desk
        // disagreeing with its own client, not the desk agreeing with the server.
        listKnowledgeRequests: vi.fn(async () => fixtureKnowledgeRequests()),
        listAgents: vi.fn(async () => [
            {
                kind: 'writer',
                title: 'Writer',
                status: 'idle' as const,
                rank: 'A' as const,
                model: 'local/basalt',
                model_source: 'default' as const,
                template_models: [],
                working: [],
                recent: []
            },
            {
                kind: 'editor',
                title: 'Editor',
                status: 'idle' as const,
                rank: 'A' as const,
                model: 'local/basalt',
                model_source: 'default' as const,
                template_models: [],
                working: [],
                recent: []
            },
            {
                kind: 'reader',
                title: 'Reader',
                status: 'idle' as const,
                rank: 'A' as const,
                model: 'local/basalt',
                model_source: 'default' as const,
                template_models: [],
                working: [],
                recent: []
            },
            {
                kind: 'checker',
                title: 'Checker',
                status: 'idle' as const,
                rank: 'A' as const,
                model: 'local/basalt',
                model_source: 'default' as const,
                template_models: [],
                working: [],
                recent: []
            },
            // The fifth roster row (documents/phase-1-research-pipeline.md §3.1): `GET /agents`
            // answers five employees, so the panel tests must cover five tiles, not four.
            {
                kind: 'researcher',
                title: 'Researcher',
                status: 'idle' as const,
                rank: 'A' as const,
                model: 'local/basalt',
                model_source: 'default' as const,
                template_models: [],
                working: [],
                recent: []
            }
        ]),
        // U-8 — the provider catalog the roster dropdown offers.
        listAgentModels: vi.fn(async () => ({
            base_url: 'http://localhost:8800/providers/private/v1',
            models: ['local/basalt']
        })),
        // U-8 — the tile-opened thread surface: empty until a test names the threads it wants.
        listAgentThreads: vi.fn(async (kind: string) => ({ kind, threads: [] })),
        // U-8 — the model write answers the refreshed roster, exactly like the route.
        setAgentModel: vi.fn(async (kind: string, model: string | null) => [
            {
                kind,
                title: kind,
                status: 'idle' as const,
                rank: 'A' as const,
                model: model ?? 'local/basalt',
                model_source: model === null ? ('default' as const) : ('agent' as const),
                template_models: [],
                working: [],
                recent: []
            }
        ]),
        // S-5 — the loop's ceiling: the PATCH sets the number, and both reads report it. `live_runs`
        // stays 0 because the thread fixtures live on the agent rows, not on run rows.
        getLoopSettings: vi.fn(async () => ({ global_max_concurrent: globalMaxConcurrent, live_runs: 0 })),
        setGlobalMaxConcurrent: vi.fn(async (limit: number) => {
            globalMaxConcurrent = limit;

            return { global_max_concurrent: limit, live_runs: 0 };
        }),
        patchStory: vi.fn(async (storyId) => storyRow(storyId)),
        stop: vi.fn(async (storyId) => storyRow(storyId, { status: 'stopped' })),
        // T4 (2026-11-30) — the per-piece lifecycle routes answer no body the desk reads: the store's `mutate`
        // re-reads the projections. The doubles answer `undefined` so a test that accidentally depends on a refined
        // response fails visibly instead of pinning a shape the contract does not promise.
        stopPhrase: vi.fn(async () => undefined),
        resumePhrase: vi.fn(async () => undefined),
        // B4 (2026-12-02) — the per-instance sign-off and hard delete, and the version read. The sign-off edits the
        // fake's MUTABLE instance row the way `routes.ts` edits the row (idempotent: signing twice is the same row
        // back), so a test can press Sign off, watch the store's re-read, and see the badge stay signed off. Delete
        // removes the row and answers `{deleted}`; a row the fake does not carry is the route's 404.
        signOffPhrase: vi.fn(async (_storyId: string, phraseId: string): Promise<PhraseInstanceRow> => {
            const index = instanceRows.findIndex((row) => row.id === phraseId);

            if (index < 0) throw new ApiError(404, `Phrase instance not found: ${phraseId}`, _storyId);

            const row: PhraseInstanceRow = {
                ...instanceRows[index]!,
                signed_off: true,
                signed_off_at: '2026-11-09T10:00:00.000Z',
                signed_off_by: 'author'
            };

            instanceRows.splice(index, 1, row);

            return { ...row };
        }),
        deletePhraseInstance: vi.fn(async (_storyId: string, phraseId: string) => {
            const index = instanceRows.findIndex((row) => row.id === phraseId);

            if (index < 0) throw new ApiError(404, `Phrase instance not found: ${phraseId}`, _storyId);

            instanceRows.splice(index, 1);

            return { deleted: phraseId };
        }),
        // The B1 versions route: newest first, only selectable clean versions. The default list is the shared fixture
        // so the Seed pane and the rail's start form can be driven from one answer; a case that wants "No clean
        // version yet" overrides this verb with `vi.fn(async () => ({ phrase_id, versions: [] }))`.
        getPhraseVersions: vi.fn(async (_storyId: string, phraseId: string) => fixturePhraseVersions(phraseId)),
        stopKnowledge: vi.fn(async () => undefined),
        resumeKnowledge: vi.fn(async () => undefined),
        // T11 — the entry DELETE answers the id it removed, like the route. A test that wants a refusal
        // replaces this with a throwing stub; the store's re-reads then run only on the success path.
        deleteKnowledge: vi.fn(async (_storyId: string, _kind: WorkspaceKnowledgeCategory, entryId: string) => ({
            deleted: entryId
        })),
        clearPending: vi.fn(async (storyId) => storyRow(storyId, { status: 'ready', pending_kind: 'none' })),
        lockPhase: vi.fn(async (storyId) => storyRow(storyId, { status: 'ready', pending_kind: 'none' })),
        backtrack: vi.fn(async (storyId) => storyRow(storyId)),
        approveFinding: vi.fn(async (storyId) => storyRow(storyId)),
        discardFinding: vi.fn(async (storyId) => storyRow(storyId)),
        selectIdea: vi.fn(async (storyId) => storyRow(storyId)),
        discardIdea: vi.fn(async (storyId) => storyRow(storyId)),
        deferIdea: vi.fn(async (storyId) => storyRow(storyId)),
        editSection: vi.fn(async (storyId) => storyRow(storyId)),
        unapproveChapter: vi.fn(async (storyId) => storyRow(storyId)),
        // U-10b — the chapter's whole approval (api/routes.ts's `findings/approve-all`).
        approveChapterFindings: vi.fn(async (storyId) => storyRow(storyId)),
        acceptProposal: vi.fn(async (storyId) => storyRow(storyId)),
        rejectProposal: vi.fn(async (storyId) => storyRow(storyId)),
        undo: vi.fn(async (storyId) => storyRow(storyId)),
        // U-13 / D-24 and U-13a / D-23 — the Author's two revision verbs. Both answer with the
        // refreshed stories-row, which is the shape the real routes return.
        selectRevisionAuthor: vi.fn(async (storyId) => storyRow(storyId)),
        mergeRevisions: vi.fn(async (storyId) => storyRow(storyId)),
        requestSummaryRevision: vi.fn(async (storyId) => storyRow(storyId)),
        sendDirective: vi.fn(async (storyId) => storyRow(storyId)),
        // T12 — the structured answer route's default: a receipt echoing the answer half the caller sent. A test
        // that asserts the exact request still replaces this with its own `vi.fn`; this default exists so the
        // store's `mutate` fan-out settles and the form can clear on success.
        answerQuestion: vi.fn(async (_storyId: string, questionId: string, input) =>
            answerQuestionReceipt(questionId, {
                answer: {
                    option_id: input.option_id ?? null,
                    custom: input.custom ?? ''
                }
            })
        ),
        acceptCompletion: vi.fn(async (storyId) => storyRow(storyId, { status: 'completed' })),
        assignTemplates: vi.fn(async (storyId) => storyRow(storyId)),
        patchGoal: vi.fn(async (storyId) => storyView(storyRow(storyId)).goal),
        setChapterBar: vi.fn(async (storyId) => storyRow(storyId)),
        listTemplates: vi.fn(async () => []),
        createTemplate: vi.fn(async () => ({}) as never),
        patchTemplate: vi.fn(async () => ({}) as never),
        listRuns: vi.fn(async () => []),
        killRun: vi.fn(async () => ({}) as never),
        getQueue: vi.fn(async () => [] as QueueItem[]),
        requestAssistant: vi.fn(async () => ({}) as never),
        // The stream is inert in tests: a poll would tick during assertions.
        subscribeEvents: vi.fn(() => () => undefined)
    };
    return { ...base, ...overrides };
}

/**
 * A store over the double, seeded with the rows and queue items a test describes. It hands
 * back the client too, so a test asserts the CALL the UI made rather than a rendered artefact
 * for the write paths — the pinned T7 contract is the method call.
 */
export function fakeHarness(rows: StoryRow[], queue: QueueItem[] = [], overrides: Partial<ApiClient> = {}) {
    const client = fakeApi({
        listStories: vi.fn(async () => rows),
        getQueue: vi.fn(async () => queue),
        getStory: vi.fn(async (storyId) => storyView(rows.find((row) => row.id === storyId) ?? storyRow(storyId))),
        ...overrides
    });
    return { client, store: createDashboardStore(client) };
}

/** Render inside the store's context — the only wrapper a shell component needs. */
export function renderWithStore(ui: ReactNode, store: DashboardStore) {
    return render(<DashboardContext.Provider value={store}>{ui}</DashboardContext.Provider>);
}

/**
 * The one helper the shell tests use: build the harness, load the first read BEFORE mounting
 * (so the first paint already has the rows the test describes), and mount inside `act` so the
 * store's post-write refresh chain settles without React warnings.
 */
export async function renderShell(
    ui: ReactNode,
    rows: StoryRow[] = [],
    queue: QueueItem[] = [],
    overrides: Partial<ApiClient> = {},
    openStoryId?: string
) {
    const harness = fakeHarness(rows, queue, overrides);
    await harness.store.reload();
    // A test that needs THE STORY region mounted selects the Story before mounting, so the
    // first paint is already the selected state rather than a click mid-assertion.
    if (openStoryId) {
        await harness.store.openStory(openStoryId);
    }
    let view!: ReturnType<typeof render>;
    await act(async () => {
        view = renderWithStore(ui, harness.store);
    });
    return { ...harness, ...view };
}

/** Clicks a control and lets every write + refetch the store fires afterwards settle. */
export async function click(element: Element): Promise<void> {
    await act(async () => {
        fireEvent.click(element);
        await Promise.resolve();
        await Promise.resolve();
    });
}

/** Types into a field the way a keyboard does, then settles the store. */
export async function type(element: HTMLElement, value: string): Promise<void> {
    await act(async () => {
        fireEvent.change(element, { target: { value } });
        await Promise.resolve();
    });
}
