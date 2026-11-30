// S2 (2026-11-29) — THE RAIL IS A TREE OF INSTANCE ROWS, NAMED BY THE SERVER, NESTED BY `parent_phrase_id`.
//
// The Author's words this suite exists for: "Phrase 2 is displaying under Phrase 1. This is incorrect. … It is like a
// family tree, where any version of compiled summary 1 can be used to generate out plotline 1, plotline 2, plotline 3"
// and "There could be Summary 1, Summary 2, and then from Summary 1, Summary 2, users can sample out Plotline 1,
// Plotline 2." So the rail no longer lists three KINDS on fixed rungs; it lists one row per phrase INSTANCE, names each
// row with the projection's own `label`, and hangs a row under the instance its Seed came from. The rules below are the
// ones the fixed rail got wrong, pinned against the pure model so the component cannot quietly renumber the tree:
//
//   1. A CHILD IS UNDER ITS OWN PARENT, not under its kind's ancestor. `Plotlines 3` is seeded from `Summary 2`, so it
//      renders at depth 1 under `Summary 2` — the claim the old "Plotlines always under Summary ①" nesting denied.
//   2. THE ORDER IS THE SERVER'S. Roots in catalog `order` then ordinal; children in the same order inside their
//      parent. A refetch therefore cannot reshuffle the rail.
//   3. A PARENT THE READ DOES NOT CARRY IS NO PARENT. A row whose `parent_phrase_id` names a deleted instance is filed
//      as a ROOT rather than vanishing from a list nobody can reach.
//   4. NO ROW PRINTS A PHRASE NUMBER (AC4). `phraseLabel` is the one spelling: an instance row prints its `label`
//      VERBATIM, a kind row prints the PHRASE ID, and nothing rebuilds a name from `key` + ordinal. T5 / T7 C2 widened
//      that spelling to the whole desk: `phraseTitle` is the same rule now, so a pane's heading, its sentences and the
//      crew mark print the identical string the rail row does.
//   5. A KIND WITH NO INSTANCE ROW KEEPS ITS KIND ROW (the rail never empties because the instance read is out), and the
//      row's PANE HEADING follows the focused instance — per KIND, because one frame carries every kind's rows at once.
import { describe, expect, it } from 'vitest';

import {
    flattenPhraseTree,
    phraseInstanceSpec,
    customPhraseSpec,
    phraseLabel,
    phrasePaneTitle,
    phraseSeedTitle,
    railPhraseSpecs,
    railPhraseTree,
    railSpawnTarget,
    // T5 / T7 C2 — the SAME authority under the prose surfaces' name (`phraseTitle` = label, else id), pinned beside
    // `phraseLabel` in the test below, plus the row lookup that carries a label into a pane at all.
    phraseSurfaceSpec,
    phraseTitle,
    phraseSpecFor,
    phraseSeedRef,
    selectionTitle
} from './story-nav';
// C3 (2026-11-29) — the trio the rail ships, asserted here rather than re-typed, so a fourth kind appearing in
// `PRESET_PHRASE_KEYS` fails a test instead of quietly adding a rail row. The list lives in the contract module,
// which is also where the rail reads it.
import { PRESET_PHRASE_KEYS, isPresetPhraseKind } from './story-contract';
import { PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW, PHRASE_INSTANCE_ROWS } from '../testing/product-values';
import { fixturePhraseInstances, fixtureView } from '../testing/story-fixtures';
import type { PhraseInstanceRow } from '../api';

/**
 * A BOOK THAT HAS BRANCHED: `Summary 1` (signed off) with `Plotlines 1` and `Plotlines 2`, then a second Summary with a
 * Plotlines child of its own. This is the shape the fixed rail could not draw, so every case below reads off it.
 */
const ROWS = fixturePhraseInstances();

/** One line per rail row: `[row address, printed label, depth]` — the rail's whole shape in one value. */
function railShape(instances: PhraseInstanceRow[] | null | undefined): Array<[string, string, number]> {
    return flattenPhraseTree(railPhraseTree(PHRASE_CATALOG_ROWS, instances)).map((row) => [
        // An instance row is addressed by its id; a kind row has no id, so its panel key is the address.
        row.node.spec.id ?? row.node.spec.key,
        row.node.spec.label ?? row.node.spec.title,
        row.depth
    ]);
}

describe('story-nav — the rail is a tree of phrase instances (S2)', () => {
    it('lists every instance row, in the server’s order, nested under the instance its Seed came from', () => {
        // EXACT, in walk order. `Summary 1` and `Summary 2` are both roots (order 1, ordinal 1 then 2); each kind's
        // children follow their own parent at depth 1 — `Plotlines 3` under `Summary 2`, NOT under `Summary 1` — and the
        // unstarted Narrative keeps its kind row last because the book has no row of that kind.
        expect(railShape(ROWS)).toEqual([
            ['ph_summary_1', 'Summary 1', 0],
            ['ph_plotlines_1', 'Plotlines 1', 1],
            ['ph_plotlines_2', 'Plotlines 2', 1],
            ['ph_summary_2', 'Summary 2', 0],
            ['ph_plotlines_3', 'Plotlines 3', 1],
            ['narrative', 'Narrative', 0]
        ]);
    });

    it('keeps the KIND rail while the instance read is out, and keeps it when the book has no rows at all', () => {
        // `null` is "the read has not landed", which is the rail the desk showed before instances existed — three kind
        // rows at the top level, never an empty rail. An EMPTY list is a landed answer that says "no instances", and the
        // rail still has to offer a row to press "+ phrase" from, so it answers the same three kind rows.
        expect(railShape(null)).toEqual([
            ['summary', 'Summary', 0],
            ['plotlines', 'Plotlines', 0],
            ['narrative', 'Narrative', 0]
        ]);
        expect(railShape([])).toEqual(railShape(null));
    });

    it('files a row whose parent the read does not carry as a root, rather than losing the row', () => {
        // The Author deleted `Summary 2`; its child is still a phrase this book holds, and a rail that hung it on a
        // missing parent would leave it unreachable. Absent parent is the same case, spelled separately.
        const orphan: PhraseInstanceRow = { ...ROWS[4], parent_phrase_id: 'ph_summary_gone' };

        expect(flattenPhraseTree(railPhraseTree(PHRASE_CATALOG_ROWS, [orphan])).slice(0, 1)).toEqual([
            { node: { spec: phraseInstanceSpec(orphan), children: [] }, depth: 0 }
        ]);
    });

    it('names a row with the projection’s label and never with a phrase number (AC4)', () => {
        const labels = flattenPhraseTree(railPhraseTree(PHRASE_CATALOG_ROWS, ROWS)).map(
            (row) => row.node.spec.label ?? row.node.spec.title
        );

        // One assertion over the whole list rather than four substring checks: a rail that printed `Phrase 2` again is
        // the exact defect, and `Phrase 2` also contains the digits of a legitimate label.
        expect(labels.filter((label) => /Phrase\s*\d/.test(label))).toEqual([]);
        expect(labels).toEqual(['Summary 1', 'Plotlines 1', 'Plotlines 2', 'Summary 2', 'Plotlines 3', 'Narrative']);
    });

    it('prints an instance row’s own label through `phraseLabel`, and a kind row’s phrase id', () => {
        // The instance row: the wire's string, byte for byte, including its ordinal.
        expect(phraseLabel(phraseInstanceSpec(ROWS[0]))).toBe('Summary 1');
        expect(phraseLabel(phraseInstanceSpec(ROWS[4]))).toBe('Plotlines 3');
        // WORKSPACE LABEL (2026-11-30) — THE KIND ROW PRINTS ITS ID. `phraseLabel` is the ROW authority, and a label
        // attaches to an instance: a kind this book has not started has no row to name, so it prints the phrase key —
        // the same string the projection answers for a started instance nobody named. The old fallback (the preset's
        // `title`) put the desk's word next to the wire's word, two rows apart, over the same kind.
        expect(phraseLabel(railPhraseSpecs(PHRASE_CATALOG_ROWS).find((spec) => spec.key === 'summary')!)).toBe(
            'summary'
        );
        // A custom phrase keeps its catalog title, and the Seed child takes the row's name.
        expect(phraseLabel({ key: 'world-bible', number: 0, title: 'World Bible' })).toBe('world-bible');
        expect(phraseSeedTitle(phraseInstanceSpec(ROWS[0]))).toBe('Summary 1 · Seed');
    });

    // T5 / T7 C2 — ONE AUTHORITY, PINNED UNDER BOTH NAMES. `phraseLabel` answers "which ROW am I on" and `phraseTitle`
    // answers "which PHRASE is this surface talking about"; the review's contradiction was that they were DIFFERENT
    // rules — the row printed the label or the id, the prose printed the kind's title — so a rail row reading
    // `Summary 1` sat above a Seed pane reading `Summary · Seed`. There is one rule now (trimmed per-instance label,
    // else the phrase ID), and these cases pin that NO spec shape can part the two helpers again.
    it('names every spec by ONE rule — label, else the phrase id — under both helper names', () => {
        // A named instance: the label, verbatim, through both.
        expect(phraseLabel(phraseInstanceSpec(ROWS[0]))).toBe('Summary 1');
        expect(phraseTitle(phraseInstanceSpec(ROWS[0]))).toBe('Summary 1');
        // An instance the projection answers by its key (`label: 'summary'`) is UNLABELED, and the ID is the word in
        // the prose too. A label that only repeats the key is the row introducing itself, not a name the Author gave
        // it; a heading that prettified it would be a second word for one row, and the Author would have no way to
        // tell which of the two they had named.
        const unlabeled = phraseInstanceSpec({
            ...ROWS[0],
            label: 'summary'
        });

        expect(phraseLabel(unlabeled)).toBe('summary');
        expect(phraseTitle(unlabeled)).toBe('summary');
        // A kind row — a phrase this book has not started: the ID in the rail AND in the prose surface.
        const kind = railPhraseSpecs(PHRASE_CATALOG_ROWS).find((spec) => spec.key === 'narrative')!;

        expect(phraseLabel(kind)).toBe('narrative');
        expect(phraseTitle(kind)).toBe('narrative');
        // A custom phrase: the key, whether the catalog's title landed or not. The title is a KIND word
        // (`phraseTitleFor`), and it is no longer what a phrase's printed name is.
        expect(phraseTitle({ key: 'world-bible', number: 0, title: '' })).toBe('world-bible');
        expect(phraseTitle(customPhraseSpec(PHRASE_CUSTOM_ROW))).toBe('world-bible');
        // And the label is TRIMMED, exactly as the rail's row trims it: padding is not part of a name.
        expect(phraseTitle(phraseInstanceSpec({ ...ROWS[0], label: '  the salt road  ' }))).toBe('the salt road');
    });

    // T5 / T7 C2 — THE WIRING THAT MAKES THE RULE REACH A PANE. The naming rule was never the whole defect: the
    // content-area surfaces were HANDED a kind-level spec (`phraseSpecFor(panel)`), which carries no `label` at all,
    // so no authority could print the instance's name. `phraseSurfaceSpec` is the one lookup that resolves the row
    // the Author is standing on — and it is addressed BY ROW ID, because two rows of one kind share a key.
    describe('the surface spec follows the ROW the selection addresses (C2)', () => {
        it('resolves a labeled instance into its label, and falls back to the kind with no row in hand', () => {
            const view = fixtureView({
                phraseInstances: ROWS,
                activePhraseId: 'ph_summary_1'
            });

            // The focused row's own spec: the id, the label, and the kind word for prose that still needs it.
            expect(phraseSurfaceSpec(view, 'summary')).toEqual(phraseInstanceSpec(ROWS[0]));
            // No focus at all: the kind spec, exactly what the pane printed before — the fallback is a fallback, not
            // a guess at an instance.
            expect(phraseSurfaceSpec(fixtureView({ phraseInstances: ROWS }), 'summary')).toEqual(
                phraseSpecFor('summary')
            );
            expect(phraseSurfaceSpec(fixtureView(), 'summary')).toEqual(phraseSpecFor('summary'));
        });

        it('takes the selection’s row id over the frame’s focus, and never borrows another kind’s row', () => {
            // THE ROW-ID HALF, which is the D-71 rule the rename control already follows: a selection that names a
            // row is answered by THAT row, even while the frame's focus points at a different instance of the same
            // kind. Resolve by key and the desk answers whichever row the kind happened to land on.
            const view = fixtureView({
                phraseInstances: ROWS,
                activePhraseId: 'ph_summary_1'
            });

            expect(phraseSurfaceSpec(view, 'summary', { rowId: 'ph_summary_2' })).toEqual(
                phraseInstanceSpec(ROWS[3])
            );
            // A row of ANOTHER kind never titles this one: `activePhraseId` is one row for the whole Story, so a
            // Plotlines focus under a Summary panel is not evidence about the Summary.
            const focusedOnPlotlines = fixtureView({
                phraseInstances: ROWS,
                activePhraseId: 'ph_plotlines_1'
            });

            expect(phraseSurfaceSpec(focusedOnPlotlines, 'summary')).toEqual(phraseSpecFor('summary'));
            expect(phraseSurfaceSpec(focusedOnPlotlines, 'plotlines')).toEqual(phraseInstanceSpec(ROWS[1]));
            // An id the read does not carry is the kind fallback, not a row invented to fill the gap.
            expect(phraseSurfaceSpec(view, 'summary', { rowId: 'ph_gone' })).toEqual(phraseSpecFor('summary'));
        });

        it('titles the content area with the row the selection addresses, and the rail row says the same string', () => {
            const view = fixtureView({
                phraseInstances: ROWS,
                activePhraseId: 'ph_summary_1'
            });

            // ONE STRING, THREE SURFACES: the rail row (`phraseLabel` off the instance spec), the Seed title the
            // content area prints, and the pane heading — all off the row the press addressed.
            const spec = phraseSurfaceSpec(view, 'summary', { rowId: 'ph_summary_1' })!;

            expect(phraseLabel(spec)).toBe('Summary 1');
            expect(phraseSeedTitle(spec)).toBe('Summary 1 · Seed');
            expect(selectionTitle(view, { panel: 'summary', ref: phraseSeedRef(), phrase: 'ph_summary_1' })).toBe(
                'Summary 1 · Seed'
            );
            expect(phrasePaneTitle(view, 'summary')).toBe('Summary 1');
            // The SECOND Summary of the same kind answers with its own label, in the same calls — the case a
            // key-addressed lookup could not tell apart.
            expect(
                selectionTitle(view, { panel: 'summary', ref: phraseSeedRef(), phrase: 'ph_summary_2' })
            ).toBe('Summary 2 · Seed');
            expect(phrasePaneTitle(fixtureView({ phraseInstances: ROWS, activePhraseId: 'ph_summary_2' }), 'summary')).toBe(
                'Summary 2'
            );
            // With no row addressed, the ID is the word — no ordinal, no kind title.
            expect(selectionTitle(fixtureView({ phraseInstances: ROWS }), { panel: 'summary' })).toBe('summary');
        });
    });

    it('keeps every field the wire sends on the spec, and flags a row whose kind the desk does not preset', () => {
        // `title` is the KIND's word (a pane talking about the phrase says "Plotlines"), `label` is the ROW's name, and
        // the sign-off/seed fields are what the picker and the Accept read. Derived nothing: each value is on the row.
        expect(phraseInstanceSpec(ROWS[1])).toEqual({
            key: 'plotlines',
            number: 2,
            title: 'Plotlines',
            label: 'Plotlines 1',
            instance: 1,
            id: 'ph_plotlines_1',
            parentId: 'ph_summary_1',
            // WORKSPACE LABEL (2026-11-30) — the spec carries `started` too, and it is the rail's whole rename gate:
            // only a STARTED row exists on the server as a `PhraseInstanceRow`, so only one has a label to PATCH. The
            // value is the wire's (`started: true` on a row this fixture lists), never a desk guess.
            started: true,
            signedOff: false,
            seedSource: 'compiled',
            seedFromVectorHash: 'ab12cd34ef56ab12'
        });
        // A row of a kind the desk has no preset for is a custom — read off the row's key, not guessed.
        const scenes: PhraseInstanceRow = {
            ...ROWS[0],
            id: 'ph_scenes_1',
            key: 'scenes',
            title: 'Scenes',
            label: 'Scenes 1',
            seed_source: 'custom',
            seed_from_vector_hash: null
        };

        expect(phraseInstanceSpec(scenes)).toEqual({
            key: 'scenes',
            number: 0,
            // A kind the desk has no words for takes the title the catalog had at creation.
            title: 'Scenes',
            label: 'Scenes 1',
            instance: 1,
            id: 'ph_scenes_1',
            // A root row carries NO `parentId` key at all: `parent_phrase_id: null` is the wire's "no parent", and the
            // spec spells absence, so a caller's `spec.parentId === undefined` check is the one test.
            started: true,
            signedOff: true,
            seedSource: 'custom',
            custom: true
        });
    });

    it('opens the NEXT kind in catalog order from a row’s "+ from this Seed" press', () => {
        // No hardcoded summary→plotlines→narrative chain: the target is whatever row sits next in the catalog, so a kind
        // the server adds gets the rule with no desk branch (P15). The LAST enabled kind targets itself — a second
        // Narrative has nothing downstream of it.
        expect(railSpawnTarget(phraseInstanceSpec(ROWS[0]), PHRASE_CATALOG_ROWS)).toBe('plotlines');
        expect(railSpawnTarget(phraseInstanceSpec(ROWS[1]), PHRASE_CATALOG_ROWS)).toBe('narrative');
        // The catalog's custom row is the last enabled kind (`world-bible`, order 4), so the press targets its own kind.
        expect(railSpawnTarget(customPhraseSpec(PHRASE_CUSTOM_ROW), PHRASE_CATALOG_ROWS)).toBe('world-bible');
    });

    // C3 (2026-11-29) — THE SPAWN CHAIN RUNS OVER THE THREE KINDS ONLY. A workspace made before the kinds were fixed
    // still answers a fourth, enabled row, and the old rule ("the next enabled row in the catalog") would put a
    // press onto exactly the kind that has no rail row, no pane and no Requirements.
    it('never spawns onto a legacy custom kind, even one the catalog orders between two presets', () => {
        /** The same catalog with the legacy lane filed between ① and ② — the order a pre-upgrade workspace answers. */
        const legacyCatalog = [
            PHRASE_CATALOG_ROWS[0]!,
            { ...PHRASE_CUSTOM_ROW, order: 2 },
            { ...PHRASE_CATALOG_ROWS[1]!, order: 3 },
            { ...PHRASE_CATALOG_ROWS[2]!, order: 4 }
        ];

        // From Summary the press goes to Plotlines, NOT to `world-bible` — the row that used to be next.
        expect(railSpawnTarget(phraseInstanceSpec(ROWS[0]), legacyCatalog)).toBe('plotlines');
        expect(railSpawnTarget(phraseInstanceSpec(ROWS[1]), legacyCatalog)).toBe('narrative');
        // Narrative is the last PRESET, so a second Narrative spawns another Narrative, whatever the custom row's
        // `order` says it follows.
        expect(railSpawnTarget({ key: 'narrative', number: 3, title: 'Narrative' }, legacyCatalog)).toBe('narrative');
        // A custom spec — a selection a persisted URL still names — spawns another of itself: the one answer that
        // cannot land on a surface the desk does not show.
        expect(railSpawnTarget(customPhraseSpec(PHRASE_CUSTOM_ROW), legacyCatalog)).toBe('world-bible');
        // And with the catalog unread, the chain is the desk’s own trio rather than nothing.
        expect(railSpawnTarget({ key: 'summary', number: 1, title: 'Summary' }, null)).toBe('plotlines');
    });

    it('draws no rail row for a legacy custom kind, and loses no row that hung off one (C3)', () => {
        // The wire shape a pre-upgrade book answers: the branched family, plus a `world-bible` instance and a
        // Plotlines child seeded FROM it.
        const customRow: PhraseInstanceRow = {
            ...PHRASE_INSTANCE_ROWS[0]!,
            id: 'ph_world_bible_1',
            key: 'world-bible',
            title: 'World Bible',
            label: 'World Bible 1',
            order: 4
        };
        const customChild: PhraseInstanceRow = {
            ...PHRASE_INSTANCE_ROWS[1]!,
            id: 'ph_plotlines_9',
            instance: 9,
            label: 'Plotlines 9',
            parent_phrase_id: 'ph_world_bible_1'
        };
        const legacyCatalog = [...PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW];
        const shape = (instances: PhraseInstanceRow[]): Array<[string, string, number]> =>
            flattenPhraseTree(railPhraseTree(legacyCatalog, instances)).map((row) => [
                row.node.spec.id ?? row.node.spec.key,
                row.node.spec.label ?? row.node.spec.title,
                row.depth
            ]);

        // The custom INSTANCE row is gone, AND the custom CATALOG row adds no kind row (the fallback list is the
        // presets), so the rail is byte-identical to the one the same book drew before the lane existed.
        expect(shape([...ROWS, customRow, customChild])).toEqual([
            ['ph_summary_1', 'Summary 1', 0],
            ['ph_plotlines_1', 'Plotlines 1', 1],
            ['ph_plotlines_2', 'Plotlines 2', 1],
            ['ph_summary_2', 'Summary 2', 0],
            ['ph_plotlines_3', 'Plotlines 3', 1],
            // The child of the filtered row SURVIVES, filed as a root by the missing-parent rule: dropping the lane
            // may not silently drop a phrase this book still holds.
            ['ph_plotlines_9', 'Plotlines 9', 0],
            ['narrative', 'Narrative', 0]
        ]);
        // The spec for the filtered row still describes it (a reader of the payload can title it), and the desk's
        // answer to "is this a kind we ship" is the one place every surface reads.
        expect(phraseInstanceSpec(customRow).custom).toBe(true);
        expect(isPresetPhraseKind(customRow.key)).toBe(false);
        expect(PRESET_PHRASE_KEYS).toEqual(['summary', 'plotlines', 'narrative']);
    });

    it('titles a pane after the instance the frame is focused on, and after the PHRASE ID when it is not (T10)', () => {
        const view = fixtureView({ phraseInstances: ROWS });

        // Two Summaries, one frame: the heading says WHICH one the rows belong to, which is the whole point of focus.
        expect(phrasePaneTitle({ ...view, activePhraseId: 'ph_summary_1' }, 'summary')).toBe('Summary 1');
        expect(phrasePaneTitle({ ...view, activePhraseId: 'ph_summary_2' }, 'summary')).toBe('Summary 2');
        expect(phrasePaneTitle({ ...view, activePhraseId: 'ph_plotlines_3' }, 'plotlines')).toBe('Plotlines 3');
        // THE FOCUS IS PER KIND. `activePhraseId` names ONE row while a frame carries every kind's rows, so a Plotlines
        // focus says nothing about the Summary pane and must not relabel it with another kind's name — and the word it
        // falls back to is the KEY, not that other kind's title (T10).
        expect(phrasePaneTitle({ ...view, activePhraseId: 'ph_plotlines_1' }, 'narrative')).toBe('narrative');
        expect(phrasePaneTitle({ ...view, activePhraseId: 'ph_plotlines_1' }, 'summary')).toBe('summary');
        // NO FOCUSED ROW IS THE PHRASE ID, in both of its shapes. No rows at all (the read is out) and an explicit
        // no-focus on a book that HAS rows are the same state for the heading: the frame is the server's DEFAULT
        // instance, which the desk did not choose, so the heading says the word the rail row says. This is the R3
        // half that used to answer the catalog's title (`Summary`, `Narrative`) and thereby disagree with the rail;
        // the caller's `fallback` argument is gone with it, so no caller can put a pretty word back (T10).
        expect(phrasePaneTitle({ ...view, phraseInstances: null }, 'summary')).toBe('summary');
        expect(phrasePaneTitle({ ...view, activePhraseId: null }, 'summary')).toBe('summary');
        expect(phrasePaneTitle({ ...view, activePhraseId: '' }, 'plotlines')).toBe('plotlines');
        // A FOCUSED ROW WITH NO LABEL is the same answer from the other direction: the row is the authority, its
        // absent name falls back to its key (`story-contract.phraseInstanceLabel`), and an older build that answers
        // no `label` still names the row by something the wire itself asserts.
        const [unlabelled] = ROWS;

        expect(
            phrasePaneTitle(
                { ...view, phraseInstances: [{ ...unlabelled, label: '' }], activePhraseId: unlabelled.id },
                'summary'
            )
        ).toBe('summary');
    });
});
