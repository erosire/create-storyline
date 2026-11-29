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
//      VERBATIM, a kind row prints the kind's title, and nothing rebuilds a name from `key` + ordinal.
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
    railSpawnTarget
} from './story-nav';
import { PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW } from '../testing/product-values';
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

    it('prints an instance row’s own label through `phraseLabel`, and a kind row’s title', () => {
        // The instance row: the wire's string, byte for byte, including its ordinal.
        expect(phraseLabel(phraseInstanceSpec(ROWS[0]))).toBe('Summary 1');
        expect(phraseLabel(phraseInstanceSpec(ROWS[4]))).toBe('Plotlines 3');
        // The kind row (the fallback rail, and every pane that addresses a kind): the kind's word, with no number.
        expect(phraseLabel(railPhraseSpecs(PHRASE_CATALOG_ROWS).find((spec) => spec.key === 'summary')!)).toBe(
            'Summary'
        );
        // A custom phrase keeps its catalog title, and the Seed child takes the row's name.
        expect(phraseLabel({ key: 'world-bible', number: 0, title: 'World Bible' })).toBe('World Bible');
        expect(phraseSeedTitle(phraseInstanceSpec(ROWS[0]))).toBe('Summary 1 · Seed');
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

    it('titles a pane after the instance the frame is focused on, and after the kind when it is not', () => {
        const view = fixtureView({ phraseInstances: ROWS });

        // Two Summaries, one frame: the heading says WHICH one the rows belong to, which is the whole point of focus.
        expect(phrasePaneTitle({ ...view, activePhraseId: 'ph_summary_1' }, 'summary')).toBe('Summary 1');
        expect(phrasePaneTitle({ ...view, activePhraseId: 'ph_summary_2' }, 'summary')).toBe('Summary 2');
        expect(phrasePaneTitle({ ...view, activePhraseId: 'ph_plotlines_3' }, 'plotlines')).toBe('Plotlines 3');
        // THE FOCUS IS PER KIND. `activePhraseId` names ONE row while a frame carries every kind's rows, so a Plotlines
        // focus says nothing about the Summary pane and must not relabel it with another kind's name.
        expect(phrasePaneTitle({ ...view, activePhraseId: 'ph_plotlines_1' }, 'narrative')).toBe('Narrative');
        // No rows (the read is out) is the kind title, and an explicit no-focus is the SAME even though the book has
        // rows: with no focus the frame is the server's DEFAULT instance, which the desk did not choose, so the heading
        // names the SURFACE rather than claiming a row the Author never picked. The rail's row press sets the focus, and
        // the heading becomes exact the moment it does — which is the two lines above.
        expect(phrasePaneTitle({ ...view, phraseInstances: null }, 'summary')).toBe('Summary');
        expect(phrasePaneTitle({ ...view, activePhraseId: null }, 'summary')).toBe('Summary');
    });
});
