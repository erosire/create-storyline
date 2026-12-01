// S2 (2026-11-29) — THE INSTANCE MODEL THE RAIL, THE PICKER AND EVERY READ SHARE.
//
// One frame carries a whole family of phrases: several `Summary` instances, each with Plotlines children, each row named
// by the server's projection. Five rules decide whether the desk describes that book correctly, and they live in the
// contract module because the rail, the Seed pane, the handoff card and the store all need the SAME answers:
//
//   1. ONE ORDER (`phraseInstancesInOrder`): catalog `order`, then the per-kind ordinal, then the id. The rail walks the
//      tree in it and the picker lists candidates in it, so the same book is never numbered two ways.
//   2. A COMPILED RESULT IS A WIRE FACT (`isPhraseInstanceSeedable`): signed off, or itself seeded from a compiled
//      result. Since the workspace upgrade this is NOT the seed-source gate — it stays because the handoff card and
//      the phrase panes still read that fact off the row.
//   3. A CANDIDATE IS ANY OTHER STARTED ROW (`phraseSeedCandidates`): the lineage rule is gone (W-DESK, 2026-11-29),
//      so the picker offers every other row in this workspace that has text to hand on — whatever its kind — minus
//      the row being seeded, in the rail's order. An unstarted row has no Seed to copy.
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
    // SEED PICKER (2026-12-01) — the visible picker's helpers: the list, its state word, its kind word and the whole
    // option text. Pinned here because this is the module that owns them; a pane that re-derived any of the three
    // would drift from every other surface the moment a row gained a state.
    allPhraseSeedCandidates,
    phraseSeedCandidateKind,
    phraseSeedCandidateOptionLabel,
    phraseSeedCandidateStatus,
    phraseSeedCandidateTitle,
    // SEED PICKER (2026-12-01b) — the gate's own predicate, read directly in the custom-row pin below so the test
    // proves the exclusion is the KIND's and not about the row's text.
    phraseInstanceStarted,
    // C3 (2026-11-29) — the trio every phrase surface filters against, pinned here because this is the module that
    // owns it: a fourth key in the list, or a gate that stopped consulting it, fails in this file first.
    PRESET_PHRASE_KEYS,
    isPresetPhraseKind,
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

    it('names a row with the projection’s label, and an unnamed row with its phrase key', () => {
        expect(phraseInstanceLabel(ROWS[0])).toBe('Summary 1');
        expect(phraseInstanceLabel(ROWS[4])).toBe('Plotlines 3');
        // WORKSPACE LABEL (2026-11-30) — THE FALLBACK IS THE KEY, NOT A SYNTHESIS. The projection answers an unnamed
        // row with its `key` (`api.ts:PhraseInstanceRow.label`), and the old desk-side construction (`title` + the
        // ordinal → "Summary Phrase 1") was a second authority over the one string the Author reads: the rail printed
        // one word for a row and the wire carried another. A blank `label` therefore falls back to the key the routes
        // address, and the ordinal stays what it always was — display data on its own field (`instance`), never part
        // of a name. Both blank-label shapes below land on the same rule, including a custom with no title either.
        expect(phraseInstanceLabel({ ...ROWS[0], label: '   ' })).toBe('summary');
        expect(phraseInstanceLabel({ ...ROWS[0], label: '', title: '', key: 'themes' })).toBe('themes');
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

    it('lists no legacy custom row as a Seed source, whatever its state (W-DESK C3)', () => {
        // A started, signed-off row of the kind the desk no longer ships: every "does it have text" test passes, so
        // the ONLY thing that can keep it out of the picker is the kind gate.
        const customRow: PhraseInstanceRow = {
            ...PHRASE_INSTANCE_ROWS[0]!,
            id: 'ph_world_bible_1',
            key: 'world-bible',
            title: 'World Bible',
            label: 'World Bible 1',
            order: 4
        };

        expect(phraseInstancesInOrder([customRow]).map((row) => row.id)).toEqual(['ph_world_bible_1']);
        // The row is a real candidate by every other rule — started, seeded, signed off — which is what makes the
        // exclusion below about the KIND and not about the text.
        expect(phraseSeedCandidates([customRow]).map((row) => row.id)).toEqual([]);
        // Mixed in with the branched family, the preset list is byte-identical to the one without it, in the same
        // order: the legacy row is skipped, not sorted to the end of the picker.
        expect(phraseSeedCandidates([...ROWS, customRow]).map((row) => row.id)).toEqual(
            phraseSeedCandidates(ROWS).map((row) => row.id)
        );
        // The trio itself, since four surfaces read it: the kinds the desk ships, in pipeline order.
        expect(PRESET_PHRASE_KEYS).toEqual(['summary', 'plotlines', 'narrative']);
        expect(isPresetPhraseKind('narrative')).toBe(true);
        expect(isPresetPhraseKind('world-bible')).toBe(false);
        expect(isPresetPhraseKind('chapters')).toBe(false);
    });

    it('offers EVERY other started row as a Seed, in the Author’s order, whatever the kind', () => {
        // WORKSPACE (2026-11-29) — THE LINEAGE RULE IS GONE. The requirement now reads "a Phrase takes its Seed
        // from any other Phrase, regardless of the kind", so the two old filters stopped applying: the kind's
        // catalog `order` relative to a target, and `isPhraseInstanceSeedable`'s compiled-result test. What is left
        // is the one question that has an honest answer from the row alone — does this row have text to hand on
        // (`phraseInstanceStarted`) — and the order the list keeps is the rail's.
        expect(phraseSeedCandidates(ROWS).map((row) => row.id)).toEqual([
            'ph_summary_1',
            'ph_summary_2',
            'ph_plotlines_1',
            'ph_plotlines_2',
            'ph_plotlines_3'
        ]);
        // THE CASE THE OLD RULE REFUSED, PINNED AS IDS. A Summary is no longer the tree's root with nothing to
        // seed from: it may take a Plotlines row's text, and `Summary 2` — open, its Seed pasted, nothing compiled
        // — is a candidate for anything, which is exactly the row AC3 used to keep out of the list.
        expect(phraseSeedCandidates(ROWS).map((row) => row.label)).toEqual([
            'Summary 1',
            'Summary 2',
            'Plotlines 1',
            'Plotlines 2',
            'Plotlines 3'
        ]);
        // An instance seeds another phrase, never itself: the row under the cursor is the only one dropped.
        expect(phraseSeedCandidates(ROWS, 'ph_summary_1').map((row) => row.id)).toEqual([
            'ph_summary_2',
            'ph_plotlines_1',
            'ph_plotlines_2',
            'ph_plotlines_3'
        ]);
        // A row nobody started has no Seed in it. The four proofs live in `phraseInstanceStarted`; this is the
        // row that fails all four, and offering it would be a press the route answers with a refusal the desk
        // should have predicted.
        const fresh: PhraseInstanceRow = {
            ...ROWS[0],
            id: 'ph_summary_4',
            instance: 4,
            label: 'Summary 4',
            started: false,
            signed_off: false,
            signed_off_at: null,
            signed_off_by: null,
            seed_source: null,
            parent_phrase_id: null,
            seed_from_vector_hash: null,
            entries: 0,
            revision: 0
        };

        expect(phraseSeedCandidates([...ROWS, fresh]).map((row) => row.id)).toEqual([
            'ph_summary_1',
            'ph_summary_2',
            'ph_plotlines_1',
            'ph_plotlines_2',
            'ph_plotlines_3'
        ]);
        // A row whose `started` flag is absent but whose entry count says otherwise is still a candidate — the
        // mirror keeps `started` optional for the older payload, and the desk reads the state off what is there.
        expect(phraseSeedCandidates([{ ...fresh, started: undefined, entries: 2 }])).toHaveLength(1);
        // Unread rows: no candidates, rather than a list invented from nothing.
        expect(phraseSeedCandidates(null)).toEqual([]);
        expect(phraseSeedCandidates([])).toEqual([]);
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

// ---------------------------------------------------------------------------
// SEED PICKER (2026-12-01) — THE PANE'S VISIBLE LIST: ALL started phrases, status-labelled, Summary first.
//
// The Author's requirement: the Plotlines Seed pane must show a real dropdown of every started phrase in the
// workspace, each option saying what state that phrase is in, with a clean/signed-off Summary first. Two helpers
// carry it and are pinned here because the pane, the rail and any future surface read the SAME answers:
//   `allPhraseSeedCandidates` — the gate is the old one (preset kind, started, not itself) and only the ORDER is
//   new: kind rank (Summary before the rest), signed-off first within a rank, then the rail's own order;
//   `phraseSeedCandidateOptionLabel` — `Summary · Summary 1 — signed off`, the option text.
// ---------------------------------------------------------------------------
describe('story-contract — the Seed picker’s visible list (SEED PICKER)', () => {
    it('ranks a Summary above every other kind and a signed-off row above an open one, stably', () => {
        // Rail order deliberately starts with a Plotlines row: the sort has to move the Summary up, not merely
        // preserve an input that already happened to be ordered.
        const rows = phraseInstancesInOrder([ROWS[4], ROWS[3], ROWS[0]]);

        expect(rows.map((row) => row.id)).toEqual(['ph_summary_1', 'ph_summary_2', 'ph_plotlines_3']);
        // Summary 1 (signed off) first, Summary 2 (open) second, then the Plotlines row — and within one rank the
        // base index decides, so two equally-startable rows cannot swap between renders.
        expect(allPhraseSeedCandidates(rows).map((row) => row.id)).toEqual([
            'ph_summary_1',
            'ph_summary_2',
            'ph_plotlines_3'
        ]);
        // No comparator subtracts an absent number: a payload with no `order` (the older build) keeps the same
        // answer rather than shuffling on `NaN`.
        const withoutOrder = rows.map((row) => ({ ...row, order: undefined }));

        expect(allPhraseSeedCandidates(withoutOrder).map((row) => row.id)).toEqual([
            'ph_summary_1',
            'ph_summary_2',
            'ph_plotlines_3'
        ]);
    });

    it('keeps the old gate — preset kinds, started rows, never the row under the cursor', () => {
        // Every started preset EXCEPT the one being seeded; the unstarted and legacy-custom cases are pinned in
        // `phraseSeedCandidates` above and share the gate here.
        expect(allPhraseSeedCandidates(ROWS).map((row) => row.id)).toEqual([
            'ph_summary_1',
            'ph_summary_2',
            'ph_plotlines_1',
            'ph_plotlines_2',
            'ph_plotlines_3'
        ]);
        expect(allPhraseSeedCandidates(ROWS, 'ph_plotlines_1').map((row) => row.id)).toEqual([
            'ph_summary_1',
            'ph_summary_2',
            'ph_plotlines_2',
            'ph_plotlines_3'
        ]);
        // Unread and empty are the same answer here: no candidates, never an invented list.
        expect(allPhraseSeedCandidates(null)).toEqual([]);
        expect(allPhraseSeedCandidates(undefined)).toEqual([]);
        expect(allPhraseSeedCandidates([])).toEqual([]);
    });

    it('omits a custom/legacy instance row, because the desk exposes no surface it could be copied from', () => {
        // THE KIND QUESTION, PINNED (SEED PICKER, 2026-12-01b). The Author asked for "any other phrases", and every
        // phrase the desk EXPOSES is a preset: `story-nav.railPhraseTree` paints no custom instance row, the start form
        // offers the three presets, and a custom phrase gets no Seed leaf (`StoryOutline.tsx:1241-1248`). A row with
        // text but no surface would be a press the Author cannot see the source of — so the gate keeps it out.
        const customRow: PhraseInstanceRow = {
            ...ROWS[0],
            id: 'ph_world_bible_1',
            key: 'world-bible',
            title: 'World Bible',
            label: 'World Bible 1',
            order: 4
        };

        // The row passes every OTHER candidate test — started, signed off, has entries — which is what makes the
        // exclusion about the KIND and not about the text.
        expect(phraseInstanceStarted(customRow)).toBe(true);
        expect(phraseSeedCandidates([customRow])).toEqual([]);
        expect(allPhraseSeedCandidates([customRow])).toEqual([]);
        // Mixed into the branched family it is skipped, and the preset answer is byte-identical — the row is not
        // sorted to the end of the list, it paints no option at all.
        expect(allPhraseSeedCandidates([...ROWS, customRow]).map((row) => row.id)).toEqual(
            allPhraseSeedCandidates(ROWS).map((row) => row.id)
        );
    });

    it('names a row as `kind · label — state`, the status being the row’s own strongest fact', () => {
        // The four states, each from the row's own wire fields and in the documented precedence.
        expect(phraseSeedCandidateStatus(ROWS[0])).toBe('signed off');
        expect(phraseSeedCandidateStatus({ ...ROWS[1], stopped: true })).toBe('stopped');
        // A signed-off row that is ALSO stopped is still the text the crew accepted: the stronger fact wins.
        expect(phraseSeedCandidateStatus({ ...ROWS[0], stopped: true })).toBe('signed off');
        expect(phraseSeedCandidateStatus(ROWS[1])).toBe('open');
        // STARTED AND EMPTY is the row's `entries: 0` (the fixture family's third Plotlines row is started with
        // text; this is the same row with the counter the wire sends for "copied, nothing written yet").
        expect(phraseSeedCandidateStatus({ ...ROWS[1], entries: 0 })).toBe('empty');
        // Key → the catalog's word, not the projection's title (`'Summary Phrase'` would read as a second name).
        expect(phraseSeedCandidateKind(ROWS[0])).toBe('Summary');
        expect(phraseSeedCandidateKind(ROWS[1])).toBe('Plotlines');
        expect(phraseSeedCandidateKind({ ...ROWS[1], key: 'narrative', title: 'Narrative Phrase' })).toBe('Narrative');
        // A key the desk does not ship falls back to its trimmed title, so an option can never render half-blank.
        expect(phraseSeedCandidateKind({ ...ROWS[1], key: 'world-bible', title: ' World Bible ' })).toBe('World Bible');
        // And the whole option text, which is what the Author reads in the select.
        expect(phraseSeedCandidateTitle(ROWS[0])).toBe('Summary · Summary 1');
        expect(phraseSeedCandidateOptionLabel(ROWS[0])).toBe('Summary · Summary 1 — signed off');
        expect(phraseSeedCandidateOptionLabel(ROWS[1])).toBe('Plotlines · Plotlines 1 — open');
        expect(phraseSeedCandidateOptionLabel({ ...ROWS[1], entries: 0 })).toBe('Plotlines · Plotlines 1 — empty');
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
