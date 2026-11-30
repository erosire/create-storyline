// C7 / R10 — the ONE crew-phrase read behind every phrase mark the desk prints.
//
// WHY A SEPARATE MODULE TEST. `StorylineApp.crew-phrase.test.tsx` pins the mounted status line; `CrewPanel.test.tsx`
// pins the (currently unmounted) thread panel. Both render this helper's words, so the RULE that must not drift is
// pinned here, away from either surface:
//   1. only LIVE threads are answered (§4.13's three live states, via `story-contract.isLiveRun`);
//   2. one mark per phrase, in the rail's fixed order, with the count and the live rows' claim keys;
//   3. `'unknown'` and an ABSENT key share one mark whose words are "phrase not named" — never Phrase ①;
//   4. no rows, no marks: an absent slice is not a claim that Phrase ① is running.
//
// T9 (2026-11-28) ADDS PHRASE ③ TO THAT ORDER, and rule 2 is the one it stresses. `crewPhraseMarks` walks a FIXED
// key list (`['summary','plotlines','narrative','unknown']`) rather than the Map's keys — that is what keeps the
// chips stable across refetches — so a key the server can send that the list omits is grouped, counted and then
// DROPPED. A Narrative thread would simply vanish from the status line: a missing chip, not a wrong one, and the
// kind of gap no assertion against the old three-word list could see. `contract.ts:RunPhraseKey` now carries
// `'narrative'`, so the list carries it too, and the label stays the rail's own word for that key:
// `story-nav.phraseTitle`, which since T5 / T7 C2 is the ONE naming rule — a per-instance label when the spec
// carries one, otherwise the PHRASE ID (`narrative`). A run row ships `phrase_key` and no instance id
// (`projections.ts:runPhraseKeyOf`), so a chip that printed a kind title would be naming a row the wire never
// picked, and a chip that printed `Narrative` beside a rail row reading `narrative` would be two words for one
// phrase. The id is the honest one.
//
// The rows are built off `story-fixtures.ts:fixtureRuns()` (one `working` writer `r-5` claiming `w-9`, one
// `torn_down` editor `r-2` claiming `w-7`, story-fixtures.ts:725-771) so the fixture's own shape — not a row
// invented for this file — decides what "live" and "closed" mean here.
import { describe, expect, it } from 'vitest';

import { crewPhraseMarks } from './story-nav';
import { fixtureNarrativeRuns, fixtureRuns } from '../testing/story-fixtures';
import type { ProjectedRun } from '../api';

const [FIXTURE_LIVE, FIXTURE_CLOSED] = fixtureRuns();

/** The fixture's live writer (`r-5`), with the projection's key and the claim the case cares about. */
function live(
    phrase_key: ProjectedRun['phrase_key'],
    over: { id?: string; work_item_ref?: string; started_at?: string } = {}
): ProjectedRun {
    return {
        ...FIXTURE_LIVE!,
        delegated: [],
        ...(phrase_key === undefined ? {} : { phrase_key }),
        ...(over.id === undefined ? {} : { id: over.id }),
        // `Object.hasOwn` rather than an `undefined` check: a case that asks for NO claim key means it, and a
        // spread of `{work_item_ref: undefined}` is exactly that (§4.13's field is optional).
        ...('work_item_ref' in over ? { work_item_ref: over.work_item_ref } : {}),
        ...(over.started_at === undefined ? {} : { started_at: over.started_at })
    };
}

/** The fixture's torn-down editor (`r-2`) — a row the line must never answer about. */
function closed(phrase_key: ProjectedRun['phrase_key']): ProjectedRun {
    return { ...FIXTURE_CLOSED!, delegated: [], ...(phrase_key === undefined ? {} : { phrase_key }) };
}

describe('story-nav.crewPhraseMarks — the desk’s crew-phrase read (C7/R10)', () => {
    it('a Phrase-② thread reads in the rail’s own words, with its claim key beside it', () => {
        expect(crewPhraseMarks([live('plotlines')])).toEqual([
            { key: 'plotlines', text: 'plotlines', count: 1, claimKeys: ['w-9'] }
        ]);
    });

    it('a torn-down Phrase-① row is not an answer, and never becomes the default (AC3)', () => {
        // The fixture's only closed row, labelled Phrase ①: the live writer below carries no key at all, and the
        // desk says "phrase not named" rather than borrowing the closed row's phrase.
        expect(crewPhraseMarks([closed('summary'), live(undefined)])).toEqual([
            { key: 'unknown', text: 'phrase not named', count: 1, claimKeys: ['w-9'] }
        ]);
    });

    it("'unknown' and an ABSENT key join one mark, oldest thread’s claim first", () => {
        expect(
            crewPhraseMarks([live('unknown'), live(undefined, { id: 'r-6', work_item_ref: 'assistant_story_1_2' })])
        ).toEqual([
            {
                key: 'unknown',
                text: 'phrase not named',
                count: 2,
                // Both threads started at the fixture's `r-5` instant, so the id tie-break is what orders them.
                claimKeys: ['w-9', 'assistant_story_1_2']
            }
        ]);

        // The order follows the clock, not the array: a later thread is listed last.
        expect(
            crewPhraseMarks([
                live(undefined, {
                    id: 'r-6',
                    work_item_ref: 'assistant_story_1_2',
                    started_at: '2026-11-11T12:00:30.000Z'
                }),
                live('unknown', { started_at: '2026-11-11T11:57:30.000Z' })
            ])
        ).toEqual([{ key: 'unknown', text: 'phrase not named', count: 2, claimKeys: ['w-9', 'assistant_story_1_2'] }]);
    });

    it('two live threads on one phrase are ONE mark that counts them', () => {
        const secondLive = { ...FIXTURE_CLOSED!, state: 'working' as const, ended_at: null, delegated: [] };

        expect(
            crewPhraseMarks([
                live('plotlines', { started_at: '2026-11-11T11:57:30.000Z' }),
                { ...secondLive, phrase_key: 'plotlines' as const, started_at: '2026-11-11T11:30:00.000Z' }
            ])
        ).toEqual([
            {
                key: 'plotlines',
                text: 'plotlines',
                count: 2,
                // The older thread's claim leads, so the tooltip cannot reshuffle between refetches.
                claimKeys: ['w-7', 'w-9']
            }
        ]);
    });

    it('both phrases live at once answers BOTH, in the rail’s fixed order, unnamed last', () => {
        expect(
            crewPhraseMarks([
                live('plotlines'),
                live('summary', { id: 'r-7', work_item_ref: 'wi_structure_seed_3f9a1c7b5d2e8a40_1' }),
                live('unknown', { id: 'r-8', work_item_ref: 'wi_group_check_4c1d8e2a77b0f5a3' })
            ]).map((mark) => [mark.key, mark.text, mark.count])
        ).toEqual([
            ['summary', 'summary', 1],
            ['plotlines', 'plotlines', 1],
            ['unknown', 'phrase not named', 1]
        ]);
    });

    // THE T9 REGRESSION. `crewPhraseMarks` iterates a FIXED key list, so a key the list omits is grouped, counted
    // and then dropped — a live Narrative thread used to disappear from the status line entirely (a missing chip,
    // not a wrong one). `RunPhraseKey` carries `'narrative'` now, and the list must carry it with it.
    it('a PHRASE-③ thread reads in the rail’s own words — it is never dropped and never "phrase not named" (T9)', () => {
        expect(crewPhraseMarks([live('narrative')])).toEqual([
            { key: 'narrative', text: 'narrative', count: 1, claimKeys: ['w-9'] }
        ]);
        // THE WORDS ARE THE RAIL'S, not the server's: the projection ships the key and no phrase NAME anywhere
        // (`projections.ts` never spells one), so a rail that renumbers cannot leave the crew line printing an old
        // number — and with the chip's word being the ID (T5 / T7 C2), it cannot print a kind title the rail row
        // beside it stopped printing either. `story-nav.phraseTitle` is the one list-behind-the-word.
        expect(crewPhraseMarks([live('narrative')])[0].text).toBe('narrative');
        // Two prose threads are still ONE chip: the grouping is per phrase, because twelve live prose threads would
        // be twelve chips on a one-line status strip.
        expect(
            crewPhraseMarks([
                live('narrative', { started_at: '2026-11-11T11:57:30.000Z' }),
                {
                    ...FIXTURE_CLOSED!,
                    state: 'working' as const,
                    ended_at: null,
                    delegated: [],
                    phrase_key: 'narrative' as const,
                    started_at: '2026-11-11T11:30:00.000Z'
                }
            ])
        ).toEqual([{ key: 'narrative', text: 'narrative', count: 2, claimKeys: ['w-7', 'w-9'] }]);
    });

    it('names ALL THREE phrases and the unnamed set, in the rail’s order — Phrase ③ between ② and the unnamed (T9)', () => {
        // The order is the pipeline, not the arrival order of the rows: shuffled input, fixed output, so the status
        // line cannot reshuffle between two refetches of the same crew.
        const marks = crewPhraseMarks([
            live('unknown', { id: 'r-8', work_item_ref: 'wi_group_check_4c1d8e2a77b0f5a3' }),
            live('narrative', { id: 'r-6', work_item_ref: 'wi_narrative_chapter_2' }),
            live('plotlines'),
            live('summary', { id: 'r-7', work_item_ref: 'wi_structure_seed_3f9a1c7b5d2e8a40_1' })
        ]);

        expect(marks.map((mark) => [mark.key, mark.text, mark.count])).toEqual([
            ['summary', 'summary', 1],
            ['plotlines', 'plotlines', 1],
            ['narrative', 'narrative', 1],
            ['unknown', 'phrase not named', 1]
        ]);
        // Each chip carries its own thread's claim key — the evidence one hover away, per phrase.
        expect(marks.map((mark) => mark.claimKeys)).toEqual([
            ['wi_structure_seed_3f9a1c7b5d2e8a40_1'],
            ['w-9'],
            ['wi_narrative_chapter_2'],
            ['wi_group_check_4c1d8e2a77b0f5a3']
        ]);
    });

    it('keeps a Phrase-③ thread separate from the unnamed set, which is the whole point of R4’s honest half', () => {
        // A prose thread and a vector-hash pass on the same frame: the prose one is NAMED, the other is not, and
        // folding the two together would claim the crew is working on a phrase the rows do not name.
        expect(
            crewPhraseMarks([
                live('narrative', { id: 'r-6', work_item_ref: 'wi_narrative_chapter_2' }),
                live(undefined, { id: 'r-9', work_item_ref: 'wi_review_groups_9c2b7a4d1e8f3056' })
            ])
        ).toEqual([
            { key: 'narrative', text: 'narrative', count: 1, claimKeys: ['wi_narrative_chapter_2'] },
            { key: 'unknown', text: 'phrase not named', count: 1, claimKeys: ['wi_review_groups_9c2b7a4d1e8f3056'] }
        ]);
    });

    it('no rows, no slice, a closed crew and an unclaimed live thread each say nothing invented', () => {
        expect(crewPhraseMarks([])).toEqual([]);
        expect(crewPhraseMarks(undefined)).toEqual([]);
        expect(crewPhraseMarks([closed('summary'), closed('plotlines')])).toEqual([]);
        // A live row with no claim key still gets its mark; the evidence list is simply empty.
        expect(crewPhraseMarks([live('summary', { work_item_ref: undefined })])).toEqual([
            { key: 'summary', text: 'summary', count: 1, claimKeys: [] }
        ]);
    });
});

// T13/F4 (2026-11-28) — THE SAME READ, FED THE FIXTURE'S OWN PROSE ROWS.
//
// Every case above builds its rows off `fixtureRuns()` (the two UNATTRIBUTED threads) and overlays a `phrase_key`.
// That is the right way to pin the RULE; it cannot pin the fixture, and the rule is only worth anything over rows
// that look like the server's. `fixtureNarrativeRuns()` is the fixture's narrative crew — one live prose batch and
// one torn-down — spelled off `server/loop/work.ts` and carrying the projection's `phrase_key`, so these two
// assertions are the wire-shaped half of the coverage: the fixture drifting away from that shape fails HERE, and
// the case below also proves the live-only rule (rule 1) on a row nobody wrote for this file.
describe('story-nav.crewPhraseMarks — the fixture’s prose crew (T13/F4)', () => {
    it('the live prose thread is ONE Phrase-③ mark and the torn-down one is not an answer', () => {
        expect(crewPhraseMarks(fixtureNarrativeRuns())).toEqual([
            {
                key: 'narrative',
                text: 'narrative',
                // Only `r-nar-2` is live; `r-nar-1` is history, and history never joins a chip.
                count: 1,
                // The claim key is the prose batch family the fixture carries, unchanged.
                claimKeys: ['wi_draft_groups_phrase_narrative_1_c3d5a97e6b281f40_1']
            }
        ]);
    });

    it('the fixture’s live thread sits in the fixed four-set order, taken whole and shuffled in last-but-one', () => {
        const [fixtureProseLive] = fixtureNarrativeRuns();
        // Shuffled on purpose: the ORDER of the marks is the pipeline's, never the arrival order of the rows, and
        // the narrative row enters this frame as the fixture wrote it — only its id is renamed, because this file
        // already has a live `r-5` and two rows with one id would make the tie-break the thing under test.
        const marks = crewPhraseMarks([
            live('unknown', { id: 'r-8', work_item_ref: 'wi_group_check_4c1d8e2a77b0f5a3' }),
            { ...fixtureProseLive!, id: 'r-nar-shuffled' },
            live('plotlines'),
            live('summary', { id: 'r-7', work_item_ref: 'wi_structure_seed_3f9a1c7b5d2e8a40_1' })
        ]);

        expect(marks.map((mark) => [mark.key, mark.text, mark.count])).toEqual([
            ['summary', 'summary', 1],
            ['plotlines', 'plotlines', 1],
            ['narrative', 'narrative', 1],
            ['unknown', 'phrase not named', 1]
        ]);
        // The prose chip's evidence is the fixture's claim ref, verbatim — the family the loop mints for a prose
        // batch, not the placeholder this file used before the fixture had a narrative row of its own.
        expect(marks.map((mark) => mark.claimKeys)).toEqual([
            ['wi_structure_seed_3f9a1c7b5d2e8a40_1'],
            ['w-9'],
            ['wi_draft_groups_phrase_narrative_1_c3d5a97e6b281f40_1'],
            ['wi_group_check_4c1d8e2a77b0f5a3']
        ]);
    });
});
