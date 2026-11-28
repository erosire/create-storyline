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
//   2. AC2 — AN AUTHOR ADDS A PHRASE. `GET /phrases` answers rows with `custom: true`, and the rail lists them
//      after the three numbered presets. The rules that only exist at this level: customs carry NO circle
//      number (`number: 0`, and `phraseLabel` prints a bare title — a custom that borrowed ① would claim a rung
//      of a pipeline the catalog never assigned), the catalog being unread is NOT an empty catalog, a catalog
//      row that repeats a preset key cannot put the same panel in the rail twice, and a phrase the desk has no
//      words for is still titled by its key rather than collapsing to "the Summary" (R4's no-guessing rule).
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

/** The view with the frames this file needs: no loop hold, no Ideas tray, and the findings list given. */
function viewWith(findings: Finding[]): StoryViewData {
    const base = fixtureView();

    return { ...base, story: { ...base.story, pending_kind: 'none' }, ideas: [], findings };
}

describe('the rail\'s phrase list — the presets, then the workspace\'s customs (AC2)', () => {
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

    it('appends the Author\'s phrase after the presets, spelled exactly as the catalog row said it', () => {
        expect(railPhraseSpecs(CUSTOM_CATALOG)).toEqual([
            { key: 'summary', number: 1, title: 'Summary' },
            { key: 'plotlines', number: 2, title: 'Plotlines' },
            { key: 'narrative', number: 3, title: 'Narrative' },
            CUSTOM_SPEC
        ]);
    });

    it('keeps the catalog\'s order among customs, because that is the order the Author added them in', () => {
        const two: PhraseCatalogEntry[] = [
            ...CUSTOM_CATALOG,
            catalogRow('themes', 'Themes', { description: 'What the book is about.', custom: true })
        ];

        expect(railPhraseSpecs(two).map((spec) => spec.key)).toEqual([
            'summary',
            'plotlines',
            'narrative',
            'world-bible',
            'themes'
        ]);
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

    // A row the Author left untitled still has to be tellable from the next row, and its key is the word the
    // route addresses anyway (`POST /phrases/:key`).
    it('titles an untitled custom by its key, and drops a blank description rather than printing one', () => {
        expect(
            railPhraseSpecs([catalogRow('loose-ends', '   ', { description: '  ', custom: true })])
        ).toEqual([
            ...STORY_PHRASES,
            { key: 'loose-ends', number: 0, title: 'loose-ends', custom: true }
        ]);
    });
});

describe('the desk\'s words for a phrase — preset, custom, or a key it has never seen (R4)', () => {
    it('resolves a custom panel through the catalog, and a preset through the desk\'s own list', () => {
        expect(phraseSpecFor('world-bible', CUSTOM_CATALOG)).toEqual(CUSTOM_SPEC);
        expect(phraseSpecFor('narrative')).toEqual({ key: 'narrative', number: 3, title: 'Narrative' });
    });

    it('has no spec for a custom whose catalog read has not landed, and never invents a preset', () => {
        expect(phraseSpecFor('world-bible')).toBeUndefined();
        expect(phraseSpecFor('world-bible', [])).toBeUndefined();
        expect(phraseSpecFor('world-bible', null)).toBeUndefined();
    });

    // THE UNIFORM FALLBACK: a key is the honest word, in the pane heading and in the rail row alike.
    it('names a phrase by its catalog title when it has one and by its key when it does not', () => {
        expect(phraseTitleFor('world-bible', CUSTOM_CATALOG)).toBe('World Bible');
        expect(phraseTitleFor('world-bible')).toBe('world-bible');
        expect(phraseTitleFor('narrative')).toBe('Narrative');
        // A key NEITHER list carries is still printed, not swallowed: this is what a widened union must never do.
        expect(phraseTitleFor('whatever-the-loop-named')).toBe('whatever-the-loop-named');
    });

    it('prints a custom without a circle number, and a preset with its own', () => {
        expect(phraseLabel(customPhraseSpec(PHRASE_CUSTOM_ROW))).toBe('World Bible');
        expect(phraseLabel(STORY_PHRASES[0])).toBe('Phrase 1 — Summary');
        expect(phraseLabel(ALL_STORY_PHRASES[3])).toBe('Phrase 3 — Chapters');
    });

    it('titles a custom phrase\'s pane from the catalog, and by its key while the read is missing', () => {
        const view = fixtureView();
        const selection: StorySelection = { panel: 'world-bible' };

        expect(selectionTitle(view, selection, undefined, CUSTOM_CATALOG)).toBe('World Bible');
        expect(selectionTitle(view, selection)).toBe('world-bible');
    });
});

describe('findings reach the phrase that owns them (AC1)', () => {
    // The three frames that decide the rule: a row keyed to this phrase, a row keyed to the classic lane's
    // phase-③ word, and a row nobody keyed. The last two are why the filter is not `finding.phrase_key === panel`.
    it('lists on ③ the rows that are ③\'s work, including the classic lane\'s `chapters` spelling', () => {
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
    it('keeps the wire order rather than sorting a phrase\'s rows', () => {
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

    it('addresses the phrase the Author added by its own title, with no artifact refs', () => {
        expect(directiveFocus(focusView, { panel: 'world-bible' })).toEqual({
            label: 'World Bible → Editor',
            target: 'the World Bible phrase',
            placeholder: 'what should change in the world bible phrase?',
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

    it('keeps a preset sentence byte-for-byte, so customs did not move the pipeline\'s words', () => {
        expect(directiveFocus(focusView, { panel: 'summary' })).toEqual({
            label: 'Summary → Editor',
            target: 'the Summary',
            placeholder: 'e.g. tighten the premise · keep the ending',
            refs: ['sum1']
        });
    });
});

describe('the story-level Findings folder is gone (AC1)', () => {
    it('lists no folder named `findings`, and keeps the five that remain in rail order', () => {
        expect(STORY_FOLDERS.map((folder) => folder.key)).toEqual([
            'continuity',
            'goal',
            'ideas',
            'digest',
            'settings'
        ]);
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
