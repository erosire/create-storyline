// T4 (2026-11-29) — THE PHRASE VOCABULARY: CUSTOM ROWS ON THE RAIL, FINDINGS INSIDE THEIR PHRASE.
//
// Two product decisions land in this one module, and both are vocabulary decisions — a component test cannot
// catch either, because a component would render whatever list it is handed:
//
//   1. AC1 — A FINDING BELONGS TO A PHRASE. `Finding.phrase_key` is the server's own answer about who owns a
//      claim (`types.ts:Finding`, mirrored from the projection's `phrase_key` column), and the desk lists rows
//      through it. The story-level Findings folder is gone (`STORY_FOLDERS` has no `findings` key any more), so
//      this file pins WHICH rows reach WHICH phrase pane, including the two frames that are not the easy case:
//      a row keyed `chapters` (the classic lane's phase-③ word, which the rail prints as the `narrative` row)
//      and a row with no key at all (unscoped, and therefore nobody's — it joins every phrase's list rather
//      than disappearing from all of them).
//   2. THE PHRASE VOCABULARY (`railPhraseSpecs` / `phraseSpecFor` / `customPhraseSpec`). The Workspace's column is
//      three kinds — Summary, Plotlines, Narrative — and the rail lists those and nothing else (W-DESK removed the
//      `+ phrase` affordance, so a `custom:true` catalog row is no longer a rail row). What this module still owns
//      is what a KEY means wherever a phrase is named: customs carry NO circle number (`number: 0`, and
//      `phraseLabel` prints a bare title — a custom that borrowed ① would claim a rung of a pipeline the catalog
//      never assigned), an unread catalog is NOT an empty catalog, and a phrase the desk has no words for is still
//      titled by its key rather than collapsing to "the Summary" (R4's no-guessing rule).
//   3. THE RAIL'S NON-PHRASE DESTINATION (`STORY_FOLDERS`): one row, Settings, because the upgrade moved it from a
//      folder under the phrases to a destination of the workspace.
//
// Everything below asserts the WHOLE value — the spec object, the id list, the focus object — not a field or a
// count, so a row that loses its description or a title that drifts fails here rather than rendering quietly
// wrong on screen.
import { describe, expect, it } from 'vitest';

import { PHRASE_CUSTOM_ROW } from '../testing/product-values';
import { fixtureFindings, fixtureView } from '../testing/story-fixtures';
import {
    ALL_STORY_PHRASES,
    STORY_FOLDERS,
    STORY_PHRASES,
    customPhraseSpec,
    directiveFocus,
    phraseFindings,
    phraseLabel,
    // WORKSPACE LABEL (2026-11-30) — the prose authority, pinned beside the row authority below.
    phraseTitle,
    phraseSpecFor,
    phraseTitleFor,
    railPhraseSpecs,
    selectionTitle,
    storyAttention
} from './story-nav';
import type { DirectiveFocusView, StorySelection } from './story-nav';
import type { StoryViewData } from './story-contract';
import type { PhraseCatalogEntry } from '../api';
import type { Finding } from '../../types';

/**
 * A `GET /phrases` row, spelled with the fields a phrase with no loop behind it carries. The rail reads
 * `key`/`title`/`description`/`custom`, and the rest is the wire's own shape — spelled here so a fixture cannot
 * quietly become a shape the route would never answer.
 */
function catalogRow(key: string, title: string, over: Partial<PhraseCatalogEntry> = {}): PhraseCatalogEntry {
    return {
        key,
        title,
        description: '',
        order: 9,
        enabled: true,
        starts_on_demand: false,
        starts_on_create: false,
        entry_policy: 'none',
        brief_kind: 'none',
        seed_source: 'story_idea',
        enters_phase: null,
        ...over
    };
}

/** The catalog as `GET /phrases` answers it: the preset keys unflagged, the Author's rows `custom: true`. */
const CUSTOM_CATALOG: PhraseCatalogEntry[] = [
    catalogRow('summary', 'Summary', { description: 'The Overview the loop signs off.', order: 1 }),
    catalogRow('plotlines', 'Plotlines', { description: 'The chapter contracts.', order: 2 }),
    catalogRow('narrative', 'Narrative', { description: 'The prose.', order: 3 }),
    PHRASE_CUSTOM_ROW
];

/** The spec a custom catalog row becomes: no number, the catalog's title, the catalog's description. */
const CUSTOM_SPEC = {
    key: 'world-bible',
    number: 0,
    title: 'World Bible',
    custom: true,
    description: 'What the workspace knows about the world itself — geography, era, rules nothing may break.'
};

/** A §4.x claim aimed at a Summary artifact, confirmed, and outside the Story's `auto_approve` dial. */
function claim(id: string, phraseKey: string, over: Partial<Finding> = {}): Finding {
    return {
        ...fixtureFindings()[0],
        id,
        // `approved` is the fixture's state; the attention marks read `confirmed`, so a case that wants a mark
        // says so in the call rather than inheriting a state it did not choose.
        state: 'confirmed',
        cost: 'minor',
        related_refs: [],
        phrase_key: phraseKey,
        ...over
    };
}

/** The view with the frames this file needs: no loop hold, the findings list given, and the view's own
 *  undecided internal proposals riding along (they gate nothing — IDEAS, 2026-11-29). */
function viewWith(findings: Finding[]): StoryViewData {
    const base = fixtureView();

    return { ...base, story: { ...base.story, pending_kind: 'none' }, ideas: [], findings };
}

describe("the rail's phrase list — the three presets, and nothing else (W-DESK)", () => {
    // THE CATALOG IS UNREAD, NOT EMPTY. `GET /phrases` has not answered (or refused), and the three presets are
    // facts the desk knows regardless — so the rail keeps drawing the pipeline instead of collapsing to customs-only.
    it('lists the three numbered presets when the catalog is unread, refused, or empty', () => {
        const expected = [
            { key: 'summary', number: 1, title: 'Summary' },
            { key: 'plotlines', number: 2, title: 'Plotlines' },
            { key: 'narrative', number: 3, title: 'Narrative' }
        ];

        expect(railPhraseSpecs(undefined)).toEqual(expected);
        expect(railPhraseSpecs(null)).toEqual(expected);
        expect(railPhraseSpecs([])).toEqual(expected);
    });

    // WORKSPACE (2026-11-29) — THE COLUMN IS FIXED AT THREE. An Author used to be able to add a phrase KIND and
    // watch it appear under the presets, spelled as the catalog row spelled it. The upgrade names the Workspace's
    // phrases — Summary, Plotlines, Narrative — and removed the rail's `+ phrase` form with it, so a catalog row
    // is no longer a rail row. The catalog still feeds every reader that resolves a KIND by key (the next describe
    // pins `phraseSpecFor`, and the start form's kind list is the other).
    it('lists the three presets and NOTHING else, however many customs the catalog carries', () => {
        expect(railPhraseSpecs(CUSTOM_CATALOG)).toEqual([
            { key: 'summary', number: 1, title: 'Summary' },
            { key: 'plotlines', number: 2, title: 'Plotlines' },
            { key: 'narrative', number: 3, title: 'Narrative' }
        ]);
    });

    it('ignores the catalog’s order, because a custom is not a rail row any more', () => {
        const two: PhraseCatalogEntry[] = [
            ...CUSTOM_CATALOG,
            catalogRow('themes', 'Themes', { description: 'What the book is about.', custom: true })
        ];

        expect(railPhraseSpecs(two).map((spec) => spec.key)).toEqual(['summary', 'plotlines', 'narrative']);
        // And the catalog argument is optional in the same breath: the rail needs nothing from the wire to draw
        // its three rows, which is why an unread catalog still draws them.
        expect(railPhraseSpecs()).toEqual([...STORY_PHRASES]);
    });

    // A rail with the same panel twice is a rail whose two rows open the same pane. The preset wins because its
    // number is the fact the loop's sign-off depends on, and an Author naming a phrase `summary` is allowed to.
    it('refuses to put a preset panel in the rail twice, whatever the catalog calls it', () => {
        expect(railPhraseSpecs([catalogRow('summary', 'My Summary', { custom: true })])).toEqual([
            { key: 'summary', number: 1, title: 'Summary' },
            { key: 'plotlines', number: 2, title: 'Plotlines' },
            { key: 'narrative', number: 3, title: 'Narrative' }
        ]);
    });

    it('lists only rows the server flagged as custom, so a catalog of presets changes nothing', () => {
        expect(
            railPhraseSpecs([catalogRow('bible', 'Bible'), catalogRow('notes', 'Notes', { custom: false })])
        ).toEqual([...STORY_PHRASES]);
    });

    // The naming rule did not go away with the rail row — it moved to the reader that resolves a custom by key
    // (`phraseSpecFor`, which is what a pane's title and the crew line's attribution print). A row the Author left
    // untitled still has to be tellable from the next one, and its key is the word the route addresses anyway
    // (`POST /phrases/:key`).
    it('titles an untitled custom by its key, and drops a blank description rather than printing one', () => {
        const loose = [catalogRow('loose-ends', '   ', { description: '  ', custom: true })];

        expect(customPhraseSpec(loose[0])).toEqual({ key: 'loose-ends', number: 0, title: 'loose-ends', custom: true });
        // The same row read off the rail's list: no fourth row, whatever the catalog calls it.
        expect(railPhraseSpecs(loose)).toEqual([...STORY_PHRASES]);
    });
});

describe("the desk's words for a phrase — preset, custom, or a key it has never seen (R4)", () => {
    it("resolves a custom panel through the catalog, and a preset through the desk's own list", () => {
        expect(phraseSpecFor('world-bible', CUSTOM_CATALOG)).toEqual(CUSTOM_SPEC);
        expect(phraseSpecFor('narrative')).toEqual({ key: 'narrative', number: 3, title: 'Narrative' });
    });

    it('has no spec for a custom whose catalog read has not landed, and never invents a preset', () => {
        expect(phraseSpecFor('world-bible')).toBeUndefined();
        expect(phraseSpecFor('world-bible', [])).toBeUndefined();
        expect(phraseSpecFor('world-bible', null)).toBeUndefined();
    });

    // THE UNIFORM FALLBACK: a key is the honest word, in the pane heading and in the rail row alike. THE CASE THIS
    // WAVE REMOVED (T5 / T7 C2) is `phraseTitle` keeping a catalog TITLE as its own last word — the two tests below
    // are where that used to show. `phraseTitleFor` still answers a KEY to a KIND (its title, or the key when nothing
    // titles it), because an unfocused pane heading and a start form's kind list name a KIND; it is no longer what a
    // phrase's own printed name is.
    it('names a phrase by its catalog title when it has one and by its key when it does not', () => {
        expect(phraseTitleFor('world-bible', CUSTOM_CATALOG)).toBe('World Bible');
        expect(phraseTitleFor('world-bible')).toBe('world-bible');
        expect(phraseTitleFor('narrative')).toBe('Narrative');
        // A key NEITHER list carries is still printed, not swallowed: this is what a widened union must never do.
        expect(phraseTitleFor('whatever-the-loop-named')).toBe('whatever-the-loop-named');
    });

    it('prints a custom and a preset by the SAME word under both helper names — the id (T5 / T7 C2)', () => {
        // ONE NAMING RULE: the trimmed per-instance `label`, else the phrase ID. A spec with no label — a kind this
        // book has not started, or a custom catalog row — prints the KEY the routes address, under `phraseLabel` (the
        // rail's row) and under `phraseTitle` (the pane heading, the crew chip, the panes' sentences) alike. The
        // pretty title was not a name: it was a second word for one row, and it is what let a rail row read
        // `Summary 1` while the Seed pane under it read `Summary · Seed`.
        expect(phraseLabel(customPhraseSpec(PHRASE_CUSTOM_ROW))).toBe('world-bible');
        expect(phraseLabel(STORY_PHRASES[0])).toBe('summary');
        expect(phraseLabel(ALL_STORY_PHRASES[3])).toBe('chapters');
        expect(phraseTitle(customPhraseSpec(PHRASE_CUSTOM_ROW))).toBe('world-bible');
        expect(phraseTitle(STORY_PHRASES[0])).toBe('summary');
        expect(phraseTitle(ALL_STORY_PHRASES[3])).toBe('chapters');
        // THE OTHER HALF OF THE RULE, in the same test: a spec that really carries an instance label prints it
        // VERBATIM, through both names — which is what puts the Author's own words on the rail AND in the pane.
        expect(phraseLabel({ key: 'summary', number: 1, title: 'Summary', label: 'the salt road' })).toBe(
            'the salt road'
        );
        expect(phraseTitle({ key: 'summary', number: 1, title: 'Summary', label: 'the salt road' })).toBe(
            'the salt road'
        );
    });

    it("titles a custom phrase's pane by its key, read or unread (T5 / T7 C2)", () => {
        const view = fixtureView();
        const selection: StorySelection = { panel: 'world-bible' };

        // THE CATALOG READ NO LONGER CHANGES THE WORD. A custom with no instance row in front of it is an unnamed row,
        // and an unnamed row answers with the key its route addresses — the same string whether `GET /phrases` has
        // landed or not. A title that appeared on one refetch and not the next is the desk guessing at a name no row
        // ever carried, and the Author cannot tell the two states apart.
        expect(selectionTitle(view, selection, undefined, CUSTOM_CATALOG)).toBe('world-bible');
        expect(selectionTitle(view, selection)).toBe('world-bible');
    });
});

describe('findings reach the phrase that owns them (AC1)', () => {
    // The three frames that decide the rule: a row keyed to this phrase, a row keyed to the classic lane's
    // phase-③ word, and a row nobody keyed. The last two are why the filter is not `finding.phrase_key === panel`.
    it("lists on ③ the rows that are ③'s work, including the classic lane's `chapters` spelling", () => {
        const view = viewWith([
            claim('sum-1', 'summary', { target_ref: 'sum1' }),
            claim('nar-1', 'narrative', { target_ref: 'c1' }),
            // `chapters` is the loop's word for the stage the rail calls Narrative (T9's mapping); it must land on
            // the row the rail actually prints, or the claim has no pane at all.
            claim('cha-1', 'chapters', { target_ref: 'c2' }),
            // A claim nobody attributed is nobody's: it joins EVERY phrase's list rather than vanishing from all.
            claim('free-1', '')
        ]);

        expect(phraseFindings(view, 'narrative').map((row) => row.id)).toEqual(['nar-1', 'cha-1', 'free-1']);
        expect(phraseFindings(view, 'summary').map((row) => row.id)).toEqual(['sum-1', 'free-1']);
        // A custom phrase addresses its rows by its own key, and a key nobody has is simply not this phrase's.
        expect(phraseFindings(view, 'world-bible').map((row) => row.id)).toEqual(['free-1']);
    });

    // The wire order survives: the panes list rows in the order the server sent them, so a re-sort here would
    // move rows between two fetches and make the pane flicker.
    it("keeps the wire order rather than sorting a phrase's rows", () => {
        const view = viewWith([
            claim('z-last', 'narrative', { title: 'z' }),
            claim('a-first', 'narrative', { title: 'a' })
        ]);

        expect(phraseFindings(view, 'narrative').map((row) => row.id)).toEqual(['z-last', 'a-first']);
    });

    // The fixture pair is what the desk ships into the chapters/narrative panes: `f1` open-ish and `f2` closed.
    it('lists the fixture pair on the ③ pane, in wire order, both states intact', () => {
        const view = fixtureView();

        expect(phraseFindings(view, 'narrative').map((row) => [row.id, row.state])).toEqual([
            ['f1', 'approved'],
            ['f2', 'fixed']
        ]);
        expect(phraseFindings(view, 'summary')).toEqual([]);
    });

    it('lights the phrase that owns the work, and leaves the other phrase rows unlit', () => {
        const view = viewWith([claim('sum-1', 'summary', { target_ref: 'sum1' }), ...fixtureFindings()]);

        // ONE mark, on Summary, and it names the count. The chapters-keyed fixtures are auto-approved (`major`)
        // or closed (`fixed`), so they contribute nothing — which is the point: a pane's badge and the rail agree
        // because both read `phraseFindings`.
        expect(storyAttention(view).filter((item) => item.label.includes('finding'))).toEqual([
            { panel: 'summary', label: '1 finding to approve', tone: 'awaiting' }
        ]);

        // The same row, keyed to ③, moves the dot to ③ — the mark follows `phrase_key`, not the artifact.
        const sameElsewhere = viewWith([claim('sum-1', 'narrative', { target_ref: 'sum1' }), ...fixtureFindings()]);

        expect(storyAttention(sameElsewhere).filter((item) => item.label.includes('finding'))).toEqual([
            { panel: 'narrative', label: '1 finding to approve', tone: 'awaiting' }
        ]);
    });

    it('lights a phrase row for the approval hold, because the rail prints no Findings row to light', () => {
        const base = viewWith([claim('sum-1', 'summary', { target_ref: 'sum1' })]);
        const view: StoryViewData = { ...base, story: { ...base.story, pending_kind: 'finding_approval' } };

        expect(storyAttention(view).filter((item) => item.label === 'approve findings')).toEqual([
            { panel: 'summary', label: 'approve findings', tone: 'awaiting' }
        ]);

        const drained: StoryViewData = { ...base, story: { ...base.story, pending_kind: 'drained' } };

        expect(storyAttention(drained).filter((item) => item.panel === 'findings')).toEqual([]);
    });
});

describe('the directive bar speaks a custom phrase (AC2)', () => {
    const focusView: DirectiveFocusView = { ...fixtureView(), phrases: CUSTOM_CATALOG };

    it('addresses the phrase the Author added by its key, with no artifact refs (T5 / T7 C2)', () => {
        // The bar is a WIRE view — `DirectiveFocusView` carries a panel key and no instance row — so the naming rule
        // answers with the ID here, and it never invents an association to a row the wire did not name. What this
        // case still pins is the pair the Author reads together: label, target and placeholder all say the SAME
        // string, because a bar naming the phrase one way in its label and another in its target is the desk
        // disagreeing with itself.
        expect(directiveFocus(focusView, { panel: 'world-bible' })).toEqual({
            label: 'world-bible → Editor',
            target: 'the world-bible phrase',
            placeholder: 'what should change in the world-bible phrase?',
            refs: []
        });
    });

    it('falls back to the key while the catalog is unread, rather than naming a preset it is not', () => {
        const noCatalog: DirectiveFocusView = { ...fixtureView(), phrases: null };

        expect(directiveFocus(noCatalog, { panel: 'world-bible' })).toEqual({
            label: 'world-bible → Editor',
            target: 'the world-bible phrase',
            placeholder: 'what should change in the world-bible phrase?',
            refs: []
        });
    });

    it("keeps a preset sentence byte-for-byte, so customs did not move the pipeline's words", () => {
        expect(directiveFocus(focusView, { panel: 'summary' })).toEqual({
            label: 'Summary → Editor',
            target: 'the Summary',
            placeholder: 'e.g. tighten the premise · keep the ending',
            refs: ['sum1']
        });
    });
});

describe('the folder rail is gone, and Settings is a destination of the workspace (W-DESK, D5)', () => {
    it('keeps exactly one workspace destination in the title table: Settings', () => {
        // THE WHOLE TABLE, SPELLED. The upgrade removed four folders, and each removal is a product decision rather
        // than a cleanup: `continuity` (the crew's findings and the phrase panes already print every row of that
        // board), `goal` (the Goal is the phrase's own Requirements panel now — see `GoalPanel`), `ideas` (the tray
        // panel, the rail mark and the queue row are all gone, so the folder had nothing left to open), `digest`
        // (a second telling of what the phrase panes print) — and
        // `findings`, which T4 had already moved inside the phrases. Settings stayed and moved UP, then off the rail
        // entirely (WORKSPACE SETTINGS, 2026-11-30): its press is the gear on the workspace list's row, and this table
        // is what still titles the pane and the directive bar's destination.
        expect(STORY_FOLDERS).toEqual([{ key: 'settings', title: 'Settings' }]);
    });

    it('leaves `findings` out of the phrase vocabulary too, so no rail row or pane title can claim it', () => {
        expect(STORY_PHRASES.map((phrase) => phrase.key)).toEqual(['summary', 'plotlines', 'narrative']);
        expect(ALL_STORY_PHRASES.map((phrase) => phrase.key)).toEqual([
            'summary',
            'plotlines',
            'narrative',
            'chapters'
        ]);
        // The fallback that used to answer `panel:'findings'` now titles the key itself — a stale selection reads
        // as the word it was handed, and never as "the Summary".
        expect(selectionTitle(fixtureView(), { panel: 'findings' })).toBe('findings');
    });
});
