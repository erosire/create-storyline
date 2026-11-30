// WORKSPACE (2026-11-29) — THE RAIL LISTS THE THREE KINDS THE PLATFORM SHIPS.
//
// This file used to be the proof that a phrase the Author ADDED was a first-class rail row: a catalog row from
// `GET /phrases` had to reach the rail, open a pane, and grow a remove button. The upgrade retired the fourth kind,
// and the three things it existed to pin are now pinned as ABSENCES — which is a different claim, and a stricter one:
//
//   · THE RAIL'S LIST IS THE PRESET SET. `story-nav.railPhraseSpecs` answers Summary, Plotlines, Narrative. A
//     workspace that still CARRIES a fourth catalog row — a book made before the upgrade — draws no row for it,
//     because a rail row is a promise that the content area can open that phrase and the loop can sign it off, and
//     the desk has no criteria, roles, or Seed rule for a kind it never shipped.
//   · THERE IS NO ADD CONTROL. "+ phrase" POSTed a KIND. It is gone, and it is gone rather than disabled: a
//     disabled control still advertises an act whose only honest outcome is a refusal sentence.
//   · THERE IS NO REMOVE CONTROL. `DELETE /phrases/:key` takes custom rows only, so with no custom rows to list the
//     button had nothing to delete; the preset rows are not deletable at any price.
//
// THE CATALOG READ IS STILL ALIVE, and this file says so: the rail's three rows are a decision about the RAIL, not a
// desk that stopped reading `GET /phrases`. The start form still renders off the catalog — the server's `order`, the
// rows' own `title`s, and WHICH of the three this build has (P15) — but since W-DESK C3 (2026-11-29) the kinds it
// OFFERS are the three presets, not every enabled row: a workspace that still CARRIES a fourth kind is read without
// being offered, because starting another row of a kind the desk no longer lists, pans, or judges is the blank
// surface the same upgrade retires.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { StoryOutline } from './StoryOutline';
import { DEFAULT_STORY_SELECTION } from './story-nav';
import { PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW } from '../testing/product-values';
import { fixtureView } from '../testing/story-fixtures';
import type { PhraseCatalogEntry, PhraseCreateInput, PhraseStartInput } from '../api';
import type { StorySelection } from './story-nav';

/** The rail's phrase rows by name — the row list the content column can open, in rail order. */
function phraseRows(container: HTMLElement): Array<{ name: string | null; hasIndex: boolean }> {
    return Array.from(container.querySelectorAll<HTMLElement>('.outline-item--phrase')).map((row) => ({
        name: row.querySelector('.outline-name')?.textContent ?? null,
        hasIndex: row.querySelector('.outline-index') !== null
    }));
}

function mount({
    phrases,
    onCreatePhrase,
    onRemovePhrase,
    onStartPhrase
}: {
    phrases?: PhraseCatalogEntry[] | null;
    onCreatePhrase?: (input: PhraseCreateInput) => void;
    onRemovePhrase?: (key: string) => void;
    onStartPhrase?: (key: string, input: PhraseStartInput) => void;
} = {}) {
    const selections: StorySelection[] = [];
    const starts: Array<[string, PhraseStartInput]> = [];
    const view = render(
        <StoryOutline
            view={fixtureView()}
            selection={DEFAULT_STORY_SELECTION}
            onSelect={(selection) => selections.push(selection)}
            // Each prop is spread ONLY when the caller passed it: `{...props}` would hand the rail an explicit
            // `undefined` for the verbs, which is the ABSENT-prop case the rail treats as "no press offered". The
            // start verb defaults to a counter so a case can read the body the form sent.
            {...(phrases === undefined ? {} : { phrases })}
            {...(onCreatePhrase === undefined ? {} : { onCreatePhrase })}
            {...(onRemovePhrase === undefined ? {} : { onRemovePhrase })}
            {...(onStartPhrase === undefined
                ? { onStartPhrase: (key: string, input: PhraseStartInput) => starts.push([key, input]) }
                : { onStartPhrase })}
        />
    );

    return { ...view, selections, starts };
}

describe('StoryOutline — the workspace ships three phrase kinds (WORKSPACE)', () => {
    it('lists the three presets, and no row for a custom kind the workspace still carries', () => {
        const { container } = mount({ phrases: [PHRASE_CUSTOM_ROW] });

        // NO ROW WEARS A PHRASE NUMBER either: the chip printed `Phrase 1/2/3`, the rail is a tree of instances now,
        // and a number beside a name would be a second, contradicting claim about the same row (AC4).
        // WORKSPACE LABEL (2026-11-30) — and the three rows print their PHRASE IDS. This rail is the kind-level
        // fallback (no instance rows in the frame), and a row with no label is named by the key the routes address —
        // the same string the projection answers for an instance nobody named (`story-nav.phraseLabel`).
        expect(phraseRows(container)).toEqual([
            { name: 'summary', hasIndex: false },
            { name: 'plotlines', hasIndex: false },
            { name: 'narrative', hasIndex: false }
        ]);
        // The custom kind is absent from the accessible names as well as from the row list — a screen reader never
        // hears a phrase the content area cannot open.
        expect(screen.queryByRole('button', { name: /World Bible/ })).toBeNull();
    });

    it('lists the same three rows while the catalog read is missing, refused, or empty', () => {
        // `null` is "unknown" and `[]` is "this workspace has no rows of its own"; neither may empty the rail,
        // because the three kinds are the platform's, not this workspace's.
        for (const catalog of [undefined, null, []]) {
            const { container } = mount({ phrases: catalog });

            // WORKSPACE LABEL (2026-11-30) — the keys, not the titles: an unlabeled rail row prints its phrase id
            // (`story-nav.phraseLabel`), which is what all three of these rows are (no instance read has landed).
            expect(phraseRows(container).map((row) => row.name)).toEqual(['summary', 'plotlines', 'narrative']);
        }
    });

    it('offers no add-phrase form and no remove affordance, even where the host wires both verbs', () => {
        const onCreatePhrase = vi.fn();
        const onRemovePhrase = vi.fn();
        const { container } = mount({
            // The full catalog answer — three presets plus the workspace's custom row — and BOTH verbs bound, which
            // is the state that used to draw "+ phrase" and a `Remove World Bible` button.
            phrases: [...PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW],
            onCreatePhrase,
            onRemovePhrase
        });

        expect(container.querySelector('[data-testid="outline-add-phrase"]')).toBeNull();
        expect(container.querySelector('[data-testid="outline-phrase-key"]')).toBeNull();
        expect(container.querySelector('[data-testid="outline-phrase-create"]')).toBeNull();
        expect(container.querySelector('#outline-remove-summary')).toBeNull();
        expect(container.querySelector('[data-testid="outline-remove-world-bible"]')).toBeNull();
        expect(container.querySelectorAll('.outline-remove')).toHaveLength(0);
        // A bound verb costs the rail nothing: the store's `createPhrase`/`removePhrase` and their routes stay, and
        // nothing on the rail presses them.
        expect(onCreatePhrase.mock.calls).toEqual([]);
        expect(onRemovePhrase.mock.calls).toEqual([]);
    });

    // W-DESK C3 (2026-11-29) — THE KINDS ON OFFER ARE THE THREE PRESETS, and the catalog still decides the rest.
    // This test used to pin "custom rows included": the form listed every enabled catalog row, which is the rule that
    // let a workspace's legacy fourth kind reach an Author as a START option. Pressing Start on it made another row
    // of a kind the desk no longer lists, pans, or judges — the blank surface C3 names. What P15 actually asked for
    // survives: the catalog supplies the order, the titles, and WHICH of the three this build has (a server with no
    // `narrative` kind gets no option for it), and a persisted fourth row is read without being offered.
    it('feeds the start form from the three presets, in the catalog’s order, and offers no fourth kind (C3 / P15)', () => {
        const { container, starts } = mount({ phrases: [...PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW] });

        // THE ONE ADD VERB LEFT starts an INSTANCE of a kind, and the kinds it can name are the presets.
        fireEvent.click(container.querySelector('[data-testid="outline-start-instance"]') as HTMLElement);

        const kindSelect = container.querySelector('[data-testid="outline-instance-kind"]') as HTMLSelectElement;

        expect(
            Array.from(kindSelect.querySelectorAll('option')).map((option) => [option.value, option.textContent])
        ).toEqual([
            ['summary', 'Summary Phrase'],
            ['plotlines', 'Plotlines Phrase'],
            ['narrative', 'Narrative Phrase']
        ]);
        // THE PERSISTED ROW IS TOLERATED, NOT OFFERED: it costs the form nothing (no crash, no option, no press), and
        // the desk never invents a key the catalog did not name either.
        expect(kindSelect.value).toBe('summary');
        expect(Array.from(kindSelect.querySelectorAll('option')).map((option) => option.value)).not.toContain(
            'world-bible'
        );

        // A PRESET START IS STILL THE FORM'S BUSINESS, Seed and all: the pasted text is the phrase's own Seed, sent
        // as the route's `custom` arm on a kind whose Seed the crew would otherwise compose (C5).
        fireEvent.change(container.querySelector('[data-testid="outline-instance-kind"]') as HTMLElement, {
            target: { value: 'narrative' }
        });
        fireEvent.change(container.querySelector('[data-testid="outline-instance-seed"]') as HTMLElement, {
            target: { value: 'The sea keeps a register of every name it has taken.' }
        });
        fireEvent.click(container.querySelector('[data-testid="outline-instance-start"]') as HTMLElement);

        expect(starts).toEqual([
            ['narrative', { source: 'custom', text: 'The sea keeps a register of every name it has taken.' }]
        ]);
    });

    it('offers only the presets this build actually has, in the server’s order (P15)', () => {
        // A server that ships no `narrative` kind gets no Narrative option, and the order is the catalog's, not a
        // desk constant: this is the half of P15 that survives the C3 filter — the catalog still chooses.
        const { container } = mount({
            phrases: [
                { ...PHRASE_CATALOG_ROWS[1]!, order: 1 },
                { ...PHRASE_CATALOG_ROWS[0]!, order: 2 },
                PHRASE_CUSTOM_ROW
            ]
        });

        fireEvent.click(container.querySelector('[data-testid="outline-start-instance"]') as HTMLElement);

        expect(
            Array.from(
                (container.querySelector('[data-testid="outline-instance-kind"]') as HTMLSelectElement).querySelectorAll(
                    'option'
                )
            ).map((option) => [option.value, option.textContent])
        ).toEqual([
            ['plotlines', 'Plotlines Phrase'],
            ['summary', 'Summary Phrase']
        ]);
    });
});
