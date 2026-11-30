// SEED-ONE-PRESS (2026-11-30 / R2, R3) — THE ONE PRESS THAT MAY WRITE A PREMISE.
//
// `state.ts:submitPhraseSeed` composes two routes for exactly one press, and this module owns the predicate that
// decides which press that is. It lives in the contract — not in the pane and not in the store — because the rule
// has to be readable from both ends: the desk that offers the press and the verb that performs it must agree, and a
// rule that drifts between them is an implicit premise write in a book the Author never touched.
//
// THE PRESS THAT PASSES: the FIRST Summary Seed of a name-only workspace, where `story.idea` is the only Seed the
// Summary's Phase 1 can read. A Start alone there mints Summary 1 over an empty premise and leaves the Editor idle —
// the defect the request named. Every OTHER book is refused by one clause, and each clause is a real case:
//
//   - another kind — a Plotlines or Narrative Seed is that phrase's own text, never the workspace's premise;
//   - another arm — the compiled Overview and a picked upstream instance write no premise;
//   - a premise already written — overwriting it from a Seed box further down the desk is a destructive reset;
//   - a Summary that has started — its copied Seed is written once (D-72), and the rail mints Summary 2, 3, … legitimately;
//   - chapters or plotlines — the belt for a book obviously past the name-only state whose projection has not caught up.
//
// THE WITNESS RULE IS PINNED SEPARATELY (`summaryStarted`): `api.ts:phrase_started` is optional, so an absent flag
// says NOTHING, and a started instance row is the second witness for the same fact. Absent BOTH is the state this
// pane was rebuilt around.
import { describe, expect, it } from 'vitest';

import {
    PHRASE_SUMMARY_KEY,
    PRESET_PHRASE_KEYS,
    isFirstSummarySeedPress,
    phraseInstanceStarted,
    summaryInstancesStarted,
    summaryStarted
} from './story-contract';
import { fixtureChapters, fixturePhraseInstances, fixturePlotlines, fixtureView } from '../testing/story-fixtures';
import { PHRASE_INSTANCE_ROWS } from '../testing/product-values';
import type { PhraseInstanceRow, PhraseStartInput } from '../api';
import type { Story } from '../../types';
import type { StoryViewData } from './story-contract';

const SEED = 'a lighthouse keeper answers a ship that sank forty years ago';

/** The press the Author makes on the Seed leaf: their own words, no upstream instance. */
const CUSTOM: PhraseStartInput = { source: 'custom', text: SEED };

/** The started Summary row the projection answers (`story-fixtures.ts` — `ph_summary_1`). */
const STARTED_SUMMARY = fixturePhraseInstances()[0]!;

/**
 * The same row before its Start: on the rail, with no copied Seed — the state an extra press creates. It has to
 * clear EVERY proof `story-contract.phraseInstanceStarted` reads (the flag, the entry count, the recorded Seed
 * provenance and the sign-off), because one leftover field would make the row started again and this file would be
 * pinning the wrong frame.
 */
const UNSTARTED_SUMMARY: PhraseInstanceRow = {
    ...STARTED_SUMMARY,
    started: false,
    entries: 0,
    seed_source: null,
    signed_off: false,
    signed_off_at: null,
    signed_off_by: null
};

/**
 * A frame, spelled from the clauses the predicate reads. The defaults are the NAME-ONLY book: a blank premise
 * (`fixtureStory` ships a written `idea`, so it is overridden here), no chapters, no plotlines rows, and no
 * started Summary — which is what the desk's whole Seed path was rebuilt around.
 */
function frame(
    options: {
        /** `''` is the payload that says "no premise"; an absent key is the payload that never sent one. */
        idea?: string;
        phraseStarted?: Record<string, boolean>;
        chapters?: StoryViewData['chapters'];
        plotlines?: StoryViewData['plotlines'];
        instances?: PhraseInstanceRow[];
    } = {}
): StoryViewData {
    const base = fixtureView(options.instances === undefined ? {} : { phraseInstances: options.instances });
    // `idea` is REQUIRED on the wire (`types.ts:Story`), and the case "the payload sent no `idea` key at all" needs
    // the key GONE, which TypeScript only lets `delete` do to an optional property. Hence the widened local, cast
    // back to `Story` on the way out — the two blank arms stay distinguishable in the tests below.
    const story = { ...base.story } as Omit<Story, 'idea'> & { idea?: string };

    if (options.idea === undefined) {
        delete story.idea;
    } else {
        story.idea = options.idea;
    }

    return {
        ...base,
        story: story as Story,
        ...(options.phraseStarted === undefined ? {} : { phrase_started: options.phraseStarted }),
        chapters: options.chapters ?? [],
        plotlines: options.plotlines ?? []
    };
}

describe('story-contract — the first-Summary Seed press (SEED-ONE-PRESS / R2)', () => {
    it('the Summary kind is the first preset phrase, so exactly one kind can reach the premise', () => {
        // `isFirstSummarySeedPress` compares against this constant, and `state.ts` PATCHes `story.idea` on the
        // strength of it. If a catalog change ever moved the Summary out of slot 0, the composed verb would follow
        // the list rather than keep a stale literal — and this line is what says so.
        expect(PHRASE_SUMMARY_KEY).toBe('summary');
        expect(PRESET_PHRASE_KEYS[0]).toBe(PHRASE_SUMMARY_KEY);
    });

    it('says YES once, for the name-only book, and its clauses are the whole story', () => {
        expect(isFirstSummarySeedPress(frame({ idea: '' }), [], 'summary', CUSTOM)).toBe(true);
        // An unread instance list (`null`/`undefined`) is the read not landing, not a started Summary.
        expect(isFirstSummarySeedPress(frame({ idea: '' }), null, 'summary', CUSTOM)).toBe(true);
        expect(isFirstSummarySeedPress(frame({ idea: '' }), undefined, 'summary', CUSTOM)).toBe(true);
        // A row on the rail that has NOT started is the same book — that is exactly the extra-press state.
        expect(isFirstSummarySeedPress(frame({ idea: '' }), [UNSTARTED_SUMMARY], 'summary', CUSTOM)).toBe(true);
        // A whitespace premise is not a premise: the trim is what the PATCH body sends anyway.
        expect(isFirstSummarySeedPress(frame({ idea: '   ' }), [], 'summary', CUSTOM)).toBe(true);
        // A payload that sends no `idea` at all is a blank premise, not an unknown one.
        expect(isFirstSummarySeedPress(frame({ idea: undefined }), [], 'summary', CUSTOM)).toBe(true);
    });

    it('says NO for every other phrase kind, whichever arm the press came from', () => {
        // A Seed typed on a Plotlines or Narrative leaf is THAT phrase's text. The premise stays untouched, and the
        // Start goes alone — the same single call the rail has always made (R3).
        for (const key of ['plotlines', 'narrative', 'themes']) {
            expect(isFirstSummarySeedPress(frame({ idea: '' }), [], key, CUSTOM)).toBe(false);
        }
    });

    it('says NO for every arm whose Seed is not the Author’s own words', () => {
        // The compiled Overview and a picked upstream instance seed the phrase from a row, not from the workspace,
        // so a premise write there would attribute another phrase's text to the book's own premise.
        expect(isFirstSummarySeedPress(frame({ idea: '' }), [], 'summary', { source: 'compiled' })).toBe(false);
        expect(
            isFirstSummarySeedPress(frame({ idea: '' }), [], 'summary', {
                source: 'phrase',
                from_phrase_id: 'ph_summary_1',
                text: SEED
            })
        ).toBe(false);
        // The arm with no body at all is the compiled default, and a blank box is no Seed to write.
        expect(isFirstSummarySeedPress(frame({ idea: '' }), [], 'summary', undefined)).toBe(false);
        expect(isFirstSummarySeedPress(frame({ idea: '' }), [], 'summary', { source: 'custom' })).toBe(false);
        expect(isFirstSummarySeedPress(frame({ idea: '' }), [], 'summary', { source: 'custom', text: '   ' })).toBe(false);
        // A `custom` body that also names an upstream row is the picker's hybrid, and its Seed is that row's.
        expect(
            isFirstSummarySeedPress(frame({ idea: '' }), [], 'summary', { source: 'custom', text: SEED, from_phrase_id: 'ph_summary_1' })
        ).toBe(false);
    });

    it('says NO for a book whose premise is already written, however it got there', () => {
        // The home line's Story create writes one; the Author may have typed one on the Summary pane. Either way the
        // text exists, and a Seed box further down the desk may not reset it (the request's no-destructive-reset rule).
        expect(isFirstSummarySeedPress(frame({ idea: 'a cartographer maps the sea that ate her fleet' }), [], 'summary', CUSTOM)).toBe(false);
    });

    it('says NO once a Summary has started — by either witness the mirror can read', () => {
        // THE PROJECTION'S ANSWER: the rail's tick, and the reason a second press must not mint a premise write.
        expect(isFirstSummarySeedPress(frame({ idea: '', phraseStarted: { summary: true } }), [], 'summary', CUSTOM)).toBe(false);
        // THE ROW: the frame where the flag has not landed and the rail still shows a started Summary.
        expect(isFirstSummarySeedPress(frame({ idea: '' }), [STARTED_SUMMARY], 'summary', CUSTOM)).toBe(false);
        // A started instance of ANY other kind says nothing about the Summary — the clause names the Summary's rows.
        const startedPlotlines: PhraseInstanceRow[] = [{ ...PHRASE_INSTANCE_ROWS[1]!, started: true }];
        expect(isFirstSummarySeedPress(frame({ idea: '' }), startedPlotlines, 'summary', CUSTOM)).toBe(true);
    });

    it('says NO for a book that is obviously past the name-only state while its projection catches up', () => {
        // THE BELT. Skipping the PATCH here is the conservative answer: it costs one Start on an empty premise —
        // the state today's desk is in anyway — where running one would rewrite a premise a whole book stands on.
        expect(isFirstSummarySeedPress(frame({ idea: '', chapters: fixtureChapters() }), [], 'summary', CUSTOM)).toBe(false);
        expect(isFirstSummarySeedPress(frame({ idea: '', plotlines: fixturePlotlines() }), [], 'summary', CUSTOM)).toBe(false);
    });
});

describe('story-contract — has the Summary started (SEED-ONE-PRESS / R3)', () => {
    it('takes either witness, and reads an absent flag as no answer rather than as `false`', () => {
        expect(summaryStarted({ phrase_started: { summary: true } })).toBe(true);
        // The flag is false and the ROW is started: the mirror's second witness wins, because a started row is a row
        // the Author can press.
        expect(summaryStarted({ phrase_started: { summary: false }, phraseInstances: [STARTED_SUMMARY] })).toBe(true);
        expect(summaryStarted({ phraseInstances: [STARTED_SUMMARY] })).toBe(true);
        // Absent BOTH is the name-only workspace — the only frame where the desk may write the premise.
        expect(summaryStarted({})).toBe(false);
        expect(summaryStarted({ phrase_started: { summary: false }, phraseInstances: [UNSTARTED_SUMMARY] })).toBe(false);
        expect(summaryStarted({ phraseInstances: null })).toBe(false);
        expect(summaryStarted({ phraseInstances: undefined })).toBe(false);
    });

    it('counts only the Summary’s own rows, and only ones the projection says started', () => {
        const rows = fixturePhraseInstances();

        expect(summaryInstancesStarted(rows)).toBe(true);
        expect(summaryInstancesStarted(rows.filter((row) => row.key !== PHRASE_SUMMARY_KEY))).toBe(false);
        expect(summaryInstancesStarted([UNSTARTED_SUMMARY])).toBe(false);
        // The row's own `started` flag is the one definition, shared with the rail's tick and the Seed pane's receipt.
        expect(phraseInstanceStarted(STARTED_SUMMARY)).toBe(true);
        expect(phraseInstanceStarted(UNSTARTED_SUMMARY)).toBe(false);
    });
});
