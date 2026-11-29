// S2 (2026-11-29) — THE INSTANCE MODEL THE RAIL, THE PICKER AND EVERY READ SHARE.
//
// One frame carries a whole family of phrases: several `Summary` instances, each with Plotlines children, each row named
// by the server's projection. Five rules decide whether the desk describes that book correctly, and they live in the
// contract module because the rail, the Seed pane, the handoff card and the store all need the SAME answers:
//
//   1. ONE ORDER (`phraseInstancesInOrder`): catalog `order`, then the per-kind ordinal, then the id. The rail walks the
//      tree in it and the picker lists candidates in it, so the same book is never numbered two ways.
//   2. A SEED SOURCE IS A ROW WITH A COMPILED RESULT TO HAND ON (`isPhraseInstanceSeedable`): signed off, or itself
//      seeded from a compiled result. `Summary 2`, still open, is not one — that is AC3's gate, and it is the wire's
//      `signed_off` / `seed_source` fields rather than a desk guess about the phase pointer.
//   3. CANDIDATES ARE UPSTREAM (`phraseSeedCandidates`): rows whose kind's catalog `order` is BELOW the kind being
//      started, minus the row itself. A Summary offers nothing (it is the tree's root, so its Seed is pasted), and a
//      downstream kind sees every kind above it — the Author seeding a Narrative from a Plotlines result is the case.
//   4. THE option TEXT is the projection's `label` plus the seed identity (`phraseSeedCandidateLabel`):
//      `(parent_phrase_id, seed_from_vector_hash)` is what names a combination server-side, and two compiled results of
//      ONE Summary are otherwise unreadable as the same words.
//   5. THE FOCUS IS PER KIND (`focusedPhraseInstanceId`): `activePhraseId` names ONE row, while a frame carries the
//      groups and chapter entries of every kind at once, so a focus of another kind falls back to that kind's default
//      row instead of emptying the surface the Author is not looking at.
import { describe, expect, it } from 'vitest';

import {
    PLOTLINE_MODE_LABEL,
    focusedPhraseInstanceId,
    phraseInstanceById,
    phraseInstanceLabel,
    phraseInstancesInOrder,
    phraseSeedCandidateLabel,
    phraseSeedCandidates,
    plotlinesCustomStartRefusal,
    plotlinesHandoffRefusal,
    isPhraseInstanceSeedable
} from './story-contract';
import { PHRASE_INSTANCE_ROWS } from '../testing/product-values';
import { fixturePhrase, fixturePhraseInstances, fixtureView } from '../testing/story-fixtures';
import type { PhraseInstanceRow } from '../api';
import type { StoryViewData } from './story-contract';

const ROWS = fixturePhraseInstances();

/** A grouped book whose Summary is compiled and whose Plotlines the caller says whether they have started. */
function groupedView(plotlinesStarted: boolean): StoryViewData {
    return {
        ...fixtureView({ phrase: fixturePhrase() }),
        plotlines_mode: 'groups',
        phrase_started: { summary: true, plotlines: plotlinesStarted },
        summary_compiled: true
    };
}

describe('story-contract — phrase instance rows (S2)', () => {
    it('orders rows by catalog order, then the kind’s own ordinal, then the id', () => {
        // Both Summaries (order 1) come before every Plotlines row (order 2); within a kind the ordinals 1,2,3 decide.
        // A refetch that shuffled the wire's answer cannot move the rail or the picker with this pinned.
        expect(phraseInstancesInOrder(ROWS).map((row) => row.id)).toEqual([
            'ph_summary_1',
            'ph_summary_2',
            'ph_plotlines_1',
            'ph_plotlines_2',
            'ph_plotlines_3'
        ]);
        // Unread and empty are both "no rows" to a caller — the rail's fallback and an empty picker, never a guess.
        expect(phraseInstancesInOrder(null)).toEqual([]);
        expect(phraseInstancesInOrder(undefined)).toEqual([]);
        expect(phraseInstancesInOrder([])).toEqual([]);
    });

    it('reads a row by id, and answers nothing for an id the book does not hold', () => {
        // The id lookup is what `?phrase=` and a write body's `phrase_id` address, so a stale id must be `undefined`
        // rather than a nearby row: sending `?phrase=` for a deleted instance is a 404 on every read of the book.
        expect(phraseInstanceById(ROWS, 'ph_plotlines_3')?.label).toBe('Plotlines 3');
        expect(phraseInstanceById(ROWS, 'ph_plotlines_9')).toBeUndefined();
        expect(phraseInstanceById(null, 'ph_summary_1')).toBeUndefined();
    });

    it('names a row with the projection’s label, and no label at all with the kind’s title', () => {
        expect(phraseInstanceLabel(ROWS[0])).toBe('Summary 1');
        expect(phraseInstanceLabel(ROWS[4])).toBe('Plotlines 3');
        // A row the projection left unnamed still gets a word: the row's own title plus its ordinal, so a blank
        // `label` never prints an empty rail row. `key` is the last resort, for a custom with no title either.
        expect(phraseInstanceLabel({ ...ROWS[0], label: '   ' })).toBe('Summary Phrase 1');
        expect(phraseInstanceLabel({ ...ROWS[0], label: '', title: '', key: 'themes' })).toBe('themes 1');
        // A custom kind the server gave no ordinal (`instance: 0`, which is also how the catalog spells "no number")
        // prints its key alone — no invented " 0" and no phrase number.
        expect(phraseInstanceLabel({ ...ROWS[0], label: '', title: '', key: 'themes', instance: 0 })).toBe('themes');
    });

    it('offers as a Seed source only a row with a compiled result to hand on', () => {
        // The two clauses, each pinned on its own so a future edit cannot drop one:
        //   - signed off (Summary 1) — its groups are the compiled vector a child copies;
        expect(isPhraseInstanceSeedable(ROWS[0])).toBe(true);
        //   - seeded from a compiled result (Plotlines 1: `seed_source:'compiled'`) — it carries a compiled copy even
        //     while its own sign-off is open, so a downstream phrase may take it;
        expect(isPhraseInstanceSeedable(ROWS[1])).toBe(true);
        //   - and the refusal: `Summary 2` is open and its own Seed was pasted, so nothing compiled exists to copy.
        expect(isPhraseInstanceSeedable(ROWS[3])).toBe(false);
        // And the row whose provenance was never recorded at all: neither signed off nor seeded from a compiled
        // result, so there is no compiled vector to copy. `started` is NOT part of the rule on purpose — the two flags
        // are the server's own state, and a desk guess about the phase pointer is how a picker starts offering a Seed
        // the route then refuses.
        expect(
            isPhraseInstanceSeedable({
                ...ROWS[0],
                started: false,
                signed_off: false,
                seed_source: null,
                seed_from_vector_hash: null
            })
        ).toBe(false);
    });

    it('offers only UPSTREAM kinds as Seed sources, in the server’s order, and never the row itself', () => {
        // Plotlines (order 2) sees the Summaries only — and of those, only the signed-off one. `Summary 2` is open, so
        // AC3's gate keeps it out of the list rather than offering a Seed the route would refuse.
        expect(phraseSeedCandidates(ROWS, { key: 'plotlines', order: 2 }).map((row) => row.id)).toEqual([
            'ph_summary_1'
        ]);
        // Narrative (order 3) sees every kind above it, which is the case the tree makes real: prose seeded from a
        // Plotlines result, listed in the server's order.
        expect(phraseSeedCandidates(ROWS, { key: 'narrative', order: 3 }).map((row) => row.id)).toEqual([
            'ph_summary_1',
            'ph_plotlines_1',
            'ph_plotlines_2',
            'ph_plotlines_3'
        ]);
        // A Summary is the tree's ROOT: nothing is upstream of order 1, so its Seed comes from the Author's paste — the
        // picker renders no select for it rather than an empty one.
        expect(phraseSeedCandidates(ROWS, { key: 'summary', order: 1 })).toEqual([]);
        // An instance seeds children, never itself.
        expect(phraseSeedCandidates(ROWS, { key: 'narrative', order: 3 }, 'ph_summary_1').map((row) => row.id)).toEqual(
            ['ph_plotlines_1', 'ph_plotlines_2', 'ph_plotlines_3']
        );
        // A kind the desk has no order for, and unread rows: no candidates, rather than a list invented from nothing.
        expect(phraseSeedCandidates(ROWS, undefined)).toEqual([]);
        expect(phraseSeedCandidates(null, { key: 'plotlines', order: 2 })).toEqual([]);
    });

    it('spells a candidate as its label plus the seed identity that tells two compiled results apart', () => {
        // A row whose own Seed came from outside the tree has no combination to name, so its label stands alone.
        expect(phraseSeedCandidateLabel(ROWS[0])).toBe('Summary 1');
        // A compiled row carries `seed_from_vector_hash`; the Author sees the same short hash the handoff receipt
        // prints. `Plotlines 1` and `Plotlines 2` are two different combinations of one Summary, and this is the only
        // place the difference is visible — which is why `label` alone is not an identity.
        expect(phraseSeedCandidateLabel(ROWS[1])).toBe('Plotlines 1 — seed ab12cd3');
        expect(phraseSeedCandidateLabel(ROWS[2])).toBe('Plotlines 2 — seed ab12cd3');
        expect(phraseSeedCandidateLabel(ROWS[4])).toBe('Plotlines 3 — seed 9f8e7d6');
    });
});

describe('story-contract — the frame the instance reads fills (S2)', () => {
    it('carries the rows, the focus and the read’s failure as three separate facts', () => {
        const view = fixtureView({ phraseInstances: ROWS, activePhraseId: 'ph_summary_2' });

        expect(view.phraseInstances?.map((row) => row.id)).toEqual([
            'ph_summary_1',
            'ph_plotlines_1',
            'ph_plotlines_2',
            'ph_summary_2',
            'ph_plotlines_3'
        ]);
        expect(view.activePhraseId).toBe('ph_summary_2');
        // A book that never had the read is `phraseInstances: null` with no error line: the rail's kind fallback is the
        // honest frame, and an error would claim a failure the desk never asked about.
        expect(view.phraseInstancesError).toBeUndefined();

        const failed: StoryViewData = {
            ...view,
            phraseInstances: null,
            phraseInstancesError: 'the instance route is offline'
        };

        expect(failed.phraseInstances).toBeNull();
        expect(failed.phraseInstancesError).toBe('the instance route is offline');
    });

    it('focuses the row of the kind it is asked about, and the kind’s default row when the focus names another kind', () => {
        const focused = fixtureView({ phraseInstances: ROWS, activePhraseId: 'ph_summary_2' });

        expect(focusedPhraseInstanceId(focused, 'summary')).toBe('ph_summary_2');
        // THE EDGE THE FIXED RAIL COULD NOT EXPRESS: the Author is focused on Summary 2, and the Plotlines rows in the
        // same frame belong to the default Plotlines instance. Asking after Summary 2 as if it addressed the chapter
        // entries would empty the Plotlines pane of rows that exist.
        expect(focusedPhraseInstanceId(focused, 'plotlines')).toBe('ph_plotlines_1');
        // No focus at all is the server's default row of each kind — the lowest ordinal, which is the row the
        // pre-instance reads answered, so a book that never branched is unaffected.
        expect(focusedPhraseInstanceId({ ...focused, activePhraseId: null }, 'summary')).toBe('ph_summary_1');
        expect(focusedPhraseInstanceId({ ...focused, activePhraseId: null }, 'plotlines')).toBe('ph_plotlines_1');
        // A focus naming a row the read does not carry (the instance was deleted under the Author) is stale, and the
        // default row is the honest answer — the same rule `state.ts:setActivePhrase` enforces on the write side.
        expect(focusedPhraseInstanceId({ ...focused, activePhraseId: 'ph_plotlines_9' }, 'plotlines')).toBe(
            'ph_plotlines_1'
        );
        // A kind with no rows has no focus to send, and `undefined` is the caller's "list nothing" signal.
        expect(focusedPhraseInstanceId(focused, 'narrative')).toBeUndefined();
        // Unread rows mean the desk cannot say which instance the frame holds. `null` here would let a read address
        // `?phrase=` for a row it never received.
        expect(focusedPhraseInstanceId({ ...focused, phraseInstances: null }, 'summary')).toBeUndefined();
    });

    it('keeps the frame’s instance fields out of the frame when the read has not landed', () => {
        const base = fixtureView();

        // Unread is UNSET or `null`, never `[]`: an empty array is a landed answer that says this book holds no
        // phrases, and a rail that printed it off a frame which never asked would tell the Author the book is empty.
        expect(base.phraseInstances ?? null).toBeNull();
        expect(base.activePhraseId ?? null).toBeNull();
        expect(base.phraseInstancesError ?? null).toBeNull();
    });
});

describe('story-contract — starting another instance is not a refusal (S2)', () => {
    it('stops refusing a start on a phrase that already started', () => {
        // The rail's "+ phrase" and the Seed pane's second press both start a NEW instance of a kind this book already
        // has, so "the phrase has started" is no longer a reason to refuse. D-72 still holds for the FIRST instance —
        // its copied Seed is never re-seeded — and the Open card says so; what must not happen is a shut button.
        const started = groupedView(true);

        expect(plotlinesHandoffRefusal(started, true)).toBe('');
        expect(plotlinesCustomStartRefusal(started, true)).toBe('');
        // THE ONLY GATE LEFT ON THE CUSTOM ARM is the missing verb — not the phase pointer, not the compiled flag, and
        // not the fact that this kind already has an instance (`routes.ts` accepts a second start of a started kind).
        const uncompiled: StoryViewData = { ...started, summary_compiled: false };

        expect(plotlinesCustomStartRefusal(uncompiled, true)).toBe('');
        expect(plotlinesCustomStartRefusal(started, false)).toBe(
            'The phrase start route is not available in this shell.'
        );
        // The compiled arm keeps the gate that IS real: with no compiled Summary there is no text to copy.
        expect(plotlinesHandoffRefusal(uncompiled, true)).toBe(
            'There is no compiled Summary to start from yet — the Overview (or the reviewed Summary) is the text the phrase copies, so the gate is above this control (R5).'
        );
        expect(plotlinesHandoffRefusal(uncompiled, false)).toBe(
            'The phrase start route is not available in this shell.'
        );
    });

    it('names the Plotlines mode without a phrase number (AC4)', () => {
        // The Settings dial and its sentences used to say "Phrase 2"; the kind's word is `Plotlines`, and the number was
        // a rung in a pipeline that is a tree now.
        expect(PLOTLINE_MODE_LABEL).toContain('Plotlines');
        expect(PLOTLINE_MODE_LABEL).not.toMatch(/Phrase\s*\d/);
        expect(phraseInstanceLabel(ROWS[1])).toBe('Plotlines 1');
    });
});
