// C7 / R10 (AC1) — the phrase attribution is VISIBLE on the surface the Author actually gets.
//
// WHAT THE AUTHOR SAW. The desk's phrase mark existed only on `CrewPanel`, and `CrewPanel` is not mounted in the
// shell (§10.1's three regions are Stories+Rail | content | employee roster). So the rail could be lit on
// Phrase ① while the crew worked Phrase ② and the desk said nothing — symptom 3 as reported.
//
// THE SURFACE THIS PINS (the shell as it is mounted today, no new panel):
//   `StorylineApp` → `StoryView` → the ONE status line above every pane (`.sv-story-status`).
// It is mounted on every pane, it is the frame's only place that already reports engine state (the status badge,
// the reason sentence, phase ①'s sampling round), and `StoryView` already reads this same `runs` slice for its
// live count. The rows are the ones the shell's `getStory` answered — the `GET /stories/:id` payload — which is
// also the frame `state.ts:refreshStory` parks in the crew slot, so this file proves the label travels on the
// path the desk uses FIRST, without a second `GET /runs`.
//
// The rows are labelled the way the server labels them (`projections.ts:runPhraseKeyOf`, pinned by
// `run-phrase-attribution-story-view.test.ts`); here the desk's READING of those labels is what is pinned.
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';

import { StorylineApp } from './StorylineApp';
import { fakeHarness, renderWithStore, storyRow, storyView } from './testing/shell-fakes';
// T13/F4 — the mounted chip is pinned against the FIXTURE's prose threads as well as the rows this file builds.
import { fixtureNarrativeRuns } from './testing/story-fixtures';
import type { ApiClient, ProjectedRun, StoryView as StoryViewPayload } from './api';
import type { Run } from '../types';

/** The Story the shell's `getStory` answers with, over the rows one case cares about. */
function payloadWith(runs: ProjectedRun[]): StoryViewPayload {
    return { ...storyView(storyRow('story_1', { title: 'Hollow Sea' })), runs } as StoryViewPayload;
}

/** A §4.13 row in the shape `run/executor.ts` writes, plus the `phrase_key` the projection adds. */
function crewRow(
    id: string,
    init: { state: Run['state']; work_item_ref: string; phrase_key?: ProjectedRun['phrase_key'] }
): ProjectedRun {
    return {
        id,
        rev: 1,
        created_at: '2026-11-09T09:50:00.000Z',
        updated_at: '2026-11-09T09:55:00.000Z',
        story_id: 'story_1',
        work_item_ref: init.work_item_ref,
        template_ref: 'writer-plotlines',
        role: 'writer',
        state: init.state,
        started_at: '2026-11-09T09:55:00.000Z',
        tokens: 1200,
        kind: 'work',
        delegated: [],
        ...(init.phrase_key === undefined ? {} : { phrase_key: init.phrase_key })
    };
}

/**
 * Mounts the WHOLE shell over one Story, with the story region already open: the rail, the content column and the
 * real `StoryView` (nothing stubbed). `runs` is the Story payload's slice, so the desk is fed by `getStory` only.
 */
async function mountDesk(runs: ProjectedRun[]) {
    const listRuns = vi.fn(async () => runs);
    const overrides: Partial<ApiClient> = {
        getStory: async () => payloadWith(runs),
        listRuns
    };
    const harness = fakeHarness([storyRow('story_1', { title: 'Hollow Sea' })], [], overrides);

    await harness.store.reload();
    await harness.store.openStory('story_1');

    let rendered!: RenderResult;

    await act(async () => {
        rendered = renderWithStore(<StorylineApp store={harness.store} />, harness.store);
    });

    return { ...harness, ...rendered, listRuns };
}

/** The status line the shell mounts above the pane — the surface AC1 is about, read as ONE string. */
function statusLine(container: HTMLElement): string {
    const line = container.querySelector<HTMLElement>('.sv-story-status');

    expect(line === null ? null : line.textContent).not.toBeNull();

    return String(line!.textContent);
}

/** The crew chip itself, by phrase key; `null` is the honest "this frame says nothing about the phrase". */
function crewChip(
    container: HTMLElement,
    key: 'summary' | 'plotlines' | 'narrative' | 'unknown'
): HTMLElement | null {
    return container.querySelector<HTMLElement>(`.sv-story-crew-${key}`);
}

describe('the mounted desk names the phrase the crew is on (C7/R10, AC1)', () => {
    it('a live Phrase-② thread reads Phrase 2 on the one line above every pane', async () => {
        const { container } = await mountDesk([
            // The shape the loop mints for Phrase ②'s Writer batch: claim keyed on the plotlines phrase row.
            crewRow('run_1', {
                state: 'working',
                work_item_ref: 'wi_draft_groups_00000000-0000-4000-8000-00000000a11f_9b7c5d3e1f2a4068_2',
                phrase_key: 'plotlines'
            })
        ]);

        // The chip, verbatim, on the mounted surface — the rail's own words, not a paraphrase.
        expect(crewChip(container, 'plotlines')!.textContent).toBe('crew: Phrase 2 — Plotlines');

        const line = statusLine(container);

        // THE DEFECT, pinned as an absence: a Phrase-② thread never presented as Phrase ① work, and never
        // silently unlabelled either.
        expect(line).not.toContain('Phrase 1');
        expect(line).not.toContain('phrase not named');
        expect(line).toContain('crew: Phrase 2 — Plotlines');
    });

    it('a live Phrase-① thread reads Phrase 1, while the desk is standing on the Summary pane', async () => {
        const { container } = await mountDesk([
            crewRow('run_0', {
                state: 'working',
                work_item_ref: 'wi_draft_groups_summary_0_9b7c5d3e1f2a4068_1',
                phrase_key: 'summary'
            })
        ]);

        expect(crewChip(container, 'summary')!.textContent).toBe('crew: Phrase 1 — Summary');
        expect(statusLine(container)).not.toContain('Phrase 2');

        // And the desk is standing on the Summary pane while it says this: the label is about the CREW, and a
        // rail lit on Phrase ① is not evidence of what the staff is doing (nor is a Summary pane).
        expect(container.querySelector('.sv-summary')).not.toBeNull();
    });

    // T9 (2026-11-28) — PHRASE ③ ON THE MOUNTED LINE. `crewPhraseMarks` walks a FIXED key list (that is what keeps
    // the chips stable between refetches), so a key the list omits is grouped, counted and then DROPPED: a live
    // prose thread used to leave this line with NO chip, which is the missing-chip half of the symptom this whole
    // chain exists to close. `api.ts:RunPhraseKey` carries `'narrative'` (spelled identically to the server's
    // `contract.ts:RunPhraseKey`), the list carries it, and the words stay the rail's own — the projection ships a
    // KEY and never a phrase name, so a rail that renumbers cannot leave the crew line printing an old number.
    it('a Phrase-③ thread reads Phrase 3 — Narrative on the line above every pane (T9)', async () => {
        const { container } = await mountDesk([
            crewRow('run_7', {
                state: 'working',
                work_item_ref: 'wi_draft_group_narrative_chapter_2_9b7c5d3e1f2a4068_3',
                phrase_key: 'narrative'
            })
        ]);

        expect(crewChip(container, 'narrative')?.textContent).toBe('crew: Phrase 3 — Narrative');
        // The test id the acceptance check reads, spelled off the mark's key (`StoryView.tsx`'s crew chip).
        expect(container.querySelector('[data-testid="crew-phrase-narrative"]')).toBeTruthy();
        // Nothing else on the line: the prose thread is not Summary work, not Plotlines work, and not unnamed.
        expect(crewChip(container, 'summary')).toBeNull();
        expect(crewChip(container, 'plotlines')).toBeNull();
        expect(crewChip(container, 'unknown')).toBeNull();

        const line = statusLine(container);

        expect(line).toContain('crew: Phrase 3 — Narrative');
        expect(line).not.toContain('phrase not named');
        // The evidence rides in the tooltip, one hover away, exactly as the other phrases' chips carry it.
        expect(crewChip(container, 'narrative')!.getAttribute('title')).toContain(
            'claims: wi_draft_group_narrative_chapter_2_9b7c5d3e1f2a4068_3'
        );
    });

    it('a Narrative thread and an unattributable pass each keep their own words, in the rail’s order (T9)', async () => {
        const { container } = await mountDesk([
            crewRow('run_7', {
                state: 'working',
                work_item_ref: 'wi_draft_group_narrative_chapter_2_9b7c5d3e1f2a4068_3',
                phrase_key: 'narrative'
            }),
            crewRow('run_4', {
                state: 'working',
                work_item_ref: 'wi_group_check_4c1d8e2a77b0f5a3',
                phrase_key: 'unknown'
            })
        ]);

        // Two chips, in the PIPELINE's order rather than the order the rows arrived in: Phrase ③ before the unnamed
        // set. Same fixed order the module suite pins, now proven on the mounted surface.
        expect(
            Array.from(container.querySelectorAll<HTMLElement>('.sv-story-crew')).map((chip) => chip.textContent)
        ).toEqual(['crew: Phrase 3 — Narrative', 'crew: phrase not named']);
    });

    it('a thread the projection could not attribute is never shown as Phrase 1 (AC3)', async () => {
        const { container } = await mountDesk([
            // A `wi_group_check_*` pass: the claim key is a group-set hash ALL THREE phrases mint (T13/F8), so the
            // server answered `'unknown'`, and the desk says so rather than defaulting to the Summary.
            crewRow('run_4', { state: 'working', work_item_ref: 'wi_group_check_4c1d8e2a77b0f5a3', phrase_key: 'unknown' })
        ]);

        expect(crewChip(container, 'unknown')!.textContent).toBe('crew: phrase not named');
        expect(statusLine(container)).not.toContain('Phrase 1');
        expect(crewChip(container, 'summary')).toBeNull();
    });

    it('a row from a route that attributed nothing is treated the same honest way', async () => {
        // No `phrase_key` at all — the shape `POST /runs/:id/kill` answers, and the shape the Story payload had
        // before this wave. Absent is NOT Phrase ①.
        const { container } = await mountDesk([
            crewRow('run_9', { state: 'spawning', work_item_ref: 'assistant_story_1_1' })
        ]);

        expect(crewChip(container, 'unknown')!.textContent).toBe('crew: phrase not named');
        expect(crewChip(container, 'summary')).toBeNull();
        expect(statusLine(container)).not.toContain('Phrase 1');
    });

    it('two live threads on one phrase are ONE chip that counts them, and a closed Phrase-① row stays off the line', async () => {
        const { container } = await mountDesk([
            crewRow('run_1', {
                state: 'reporting',
                work_item_ref: 'wi_draft_groups_00000000-0000-4000-8000-00000000a11f_9b7c5d3e1f2a4068_1',
                phrase_key: 'plotlines'
            }),
            crewRow('run_2', {
                state: 'working',
                work_item_ref: 'wi_draft_groups_00000000-0000-4000-8000-00000000a11f_9b7c5d3e1f2a4068_2',
                phrase_key: 'plotlines'
            }),
            // Phrase ①'s last pass, torn down: history, and not an answer to "what are they on now".
            crewRow('run_0', {
                state: 'torn_down',
                work_item_ref: 'wi_structure_seed_3f9a1c7b5d2e8a40_1',
                phrase_key: 'summary'
            })
        ]);

        expect(crewChip(container, 'plotlines')!.textContent).toBe('crew: Phrase 2 — Plotlines ×2');
        expect(crewChip(container, 'summary')).toBeNull();
        expect(container.querySelectorAll('.sv-story-crew')).toHaveLength(1);

        // The claim keys of both live threads are the evidence behind the words — one hover, not a second panel.
        expect(crewChip(container, 'plotlines')!.getAttribute('title')).toContain(
            'claims: wi_draft_groups_00000000-0000-4000-8000-00000000a11f_9b7c5d3e1f2a4068_1, wi_draft_groups_00000000-0000-4000-8000-00000000a11f_9b7c5d3e1f2a4068_2'
        );
    });

    it('a Story whose crew is all closed puts no phrase on the line', async () => {
        const { container } = await mountDesk([
            crewRow('run_0', {
                state: 'torn_down',
                work_item_ref: 'wi_structure_seed_3f9a1c7b5d2e8a40_1',
                phrase_key: 'summary'
            })
        ]);

        expect(container.querySelectorAll('.sv-story-crew')).toHaveLength(0);
        expect(statusLine(container)).not.toContain('phrase not named');
    });

    it('the label arrives on the Story payload alone — the desk never needs `GET /runs` to say the phrase', async () => {
        const { container, listRuns } = await mountDesk([
            crewRow('run_1', {
                state: 'working',
                work_item_ref: 'wi_structure_plotlines_3f9a1c7b5d2e8a40_1',
                phrase_key: 'plotlines'
            })
        ]);

        expect(crewChip(container, 'plotlines')!.textContent).toBe('crew: Phrase 2 — Plotlines');
        expect(listRuns).toHaveBeenCalled();
    });

    it('a pane switch keeps the phrase line: the rail moving does not move the crew out of sight', async () => {
        const { container } = await mountDesk([
            crewRow('run_1', {
                state: 'working',
                work_item_ref: 'wi_structure_plotlines_3f9a1c7b5d2e8a40_1',
                phrase_key: 'plotlines'
            })
        ]);

        // Click the rail's Phrase ② header (the rail is another wave's file; the row is found, not re-described).
        const railRows = Array.from(container.querySelectorAll('.outline-phases button'));
        const plotlinesRow = railRows.find((row) => (row.textContent ?? '').includes('Plotlines'));

        expect(plotlinesRow === undefined ? null : plotlinesRow.textContent).toContain('Plotlines');

        await act(async () => {
            fireEvent.click(plotlinesRow!);
        });

        // The content column moved to Phrase ②'s pane; the crew line stayed, still naming Phrase ②.
        expect(crewChip(container, 'plotlines')!.textContent).toBe('crew: Phrase 2 — Plotlines');
    });
});

// T13/F4 (2026-11-28) — THE CHIP, OFF THE FIXTURE'S OWN PROSE THREADS.
//
// The cases above mount rows this file builds. The one below mounts `story-fixtures.ts:fixtureNarrativeRuns()` — a
// live prose batch and a torn-down one, spelled the way `server/loop/work.ts` and
// `server/api/projections.ts:projectRunRow` spell them — because the chip is the surface the Author actually reads,
// and a fixture that drifted away from the wire's shape has to fail somewhere the copy cannot hide it. Only
// `story_id` is renamed: this harness's book is `story_1`, and the fixtures belong to `s1`.
describe('the mounted desk names the phrase the crew is on, from the fixture’s own prose threads (T13/F4)', () => {
    it('the fixture’s live prose thread mounts the Phrase-③ chip, counting one thread and claiming its real ref', async () => {
        const [proseLive, proseTorn] = fixtureNarrativeRuns();
        const { container } = await mountDesk([
            { ...proseLive!, story_id: 'story_1' },
            { ...proseTorn!, story_id: 'story_1' }
        ]);

        const chip = crewChip(container, 'narrative')!;

        expect(chip.getAttribute('data-testid')).toBe('crew-phrase-narrative');
        // One thread: the torn-down prose batch is history, so it never inflates the chip.
        expect(chip.textContent).toBe('crew: Phrase 3 — Narrative');
        // THE WHOLE TOOLTIP, not a fragment: the derivation sentence, the thread count, and the claim the live
        // thread holds — in the panel's own join order.
        expect(chip.getAttribute('title')).toBe(
            [
                "which phrase the crew's live threads belong to — read off the group rows each thread holds or the phrase its claim key is keyed on (R4, V-3, R10)",
                '1 thread on it',
                'claims: wi_draft_groups_phrase_narrative_1_c3d5a97e6b281f40_1'
            ].join(' · ')
        );
        // The fixture's two prose threads are one chip, and the frame says nothing about any other phrase.
        expect(Array.from(container.querySelectorAll<HTMLElement>('.sv-story-crew')).map((row) => row.textContent)).toEqual([
            'crew: Phrase 3 — Narrative'
        ]);
        expect(statusLine(container)).toContain('crew: Phrase 3 — Narrative');
        expect(statusLine(container)).not.toContain('phrase not named');
    });
});
