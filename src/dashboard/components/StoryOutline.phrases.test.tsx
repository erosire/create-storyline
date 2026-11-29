// T4 (2026-11-29) — A PHRASE THE AUTHOR ADDED IS A RAIL ROW, AND THE RAIL IS WHERE IT IS ADDED AND REMOVED.
//
// AC2 puts a custom phrase in three places at once — a row on the rail, a pane behind it, and a pressable verb
// at each end — and the rail is where all three are visible. What the cases below refuse to accept:
//
//   - A CUSTOM ROW WEARING A PRESET'S BADGES. The circle numbers ①②③ are the pipeline's own vocabulary, and a
//     custom has no rung: a row that printed "Phrase 4 — World Bible" would claim a place in a sequence the
//     catalog never assigned (and `number: 0` is how the desk spells that, `story-nav.ts:customPhraseSpec`).
//   - A CUSTOM ROW WITH PIPELINE CHILDREN. The Seed leaf is the preset loop's compiled input; a phrase with no
//     loop has no Seed to open, and a row that led with one would navigate to an empty pane.
//   - A VERB THE SHELL HAS NOT BONDED. `onCreatePhrase`/`onRemovePhrase` are optional props for a reason: the
//     desk's create/delete routes exist behind the store, and a rail that offered "+ phrase" with nothing behind
//     it would take a click and produce nothing. Symmetrically, a PRESET never grows a remove button, because
//     `DELETE /phrases/:key` refuses presets and the desk does not offer a press it knows is a refusal.
//   - A CREATE THAT GUESSES. The form's own checks are the two the server will refuse anyway (a phrase needs a
//     key AND a title; a key that already has a row would put the same panel in the rail twice), and the value
//     the verb receives is asserted as an exact object, so an untrimmed field, a stray empty `description`, or a
//     field the Author never typed cannot ride along to `POST /phrases`.
//
// `PHRASE_CUSTOM_ROW` (testing/product-values.ts) is the wire's own answer for a workspace that has one custom
// phrase, and it is deliberately NOT part of `PHRASE_CATALOG_ROWS`: the rail sees it only through the `phrases`
// prop, which is what makes "the rail lists the catalog" a testable claim rather than a fixture assumption.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { StoryOutline } from './StoryOutline';
import { DEFAULT_STORY_SELECTION } from './story-nav';
import { PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW } from '../testing/product-values';
import { fixtureView } from '../testing/story-fixtures';
import type { PhraseCatalogEntry, PhraseCreateInput } from '../api';
import type { StorySelection } from './story-nav';

/** The rail's phrase rows by name — the row list the content column can open, in rail order. */
function phraseRows(container: HTMLElement): Array<{ name: string | null; hasIndex: boolean }> {
    return Array.from(container.querySelectorAll<HTMLElement>('.outline-item--phrase')).map((row) => ({
        name: row.querySelector('.outline-name')?.textContent ?? null,
        hasIndex: row.querySelector('.outline-index') !== null
    }));
}

function mount(props: {
    phrases?: PhraseCatalogEntry[] | null;
    onCreatePhrase?: (input: PhraseCreateInput) => void;
    onRemovePhrase?: (key: string) => void;
}) {
    const selections: StorySelection[] = [];
    const view = render(
        <StoryOutline
            view={fixtureView()}
            selection={DEFAULT_STORY_SELECTION}
            onSelect={(selection) => selections.push(selection)}
            {...props}
        />
    );

    return { ...view, selections };
}

describe("StoryOutline — the Author's phrase is a rail row (AC2)", () => {
    it('lists the custom after the three presets, titled as the catalog titled it', () => {
        const { container } = mount({ phrases: [PHRASE_CUSTOM_ROW] });

        // S2 (2026-11-29) — NO ROW WEARS A PHRASE NUMBER. The chip printed `Phrase 1`/`Phrase 2`/`Phrase 3` beside
        // the name; the rail is a tree of instances now, so the name IS the row's identity and a number beside it
        // would be a second, contradicting claim about the same row. The custom row never had one, and now nothing
        // does — which is why the four rows differ only by their titles.
        expect(phraseRows(container)).toEqual([
            { name: 'Summary', hasIndex: false },
            { name: 'Plotlines', hasIndex: false },
            { name: 'Narrative', hasIndex: false },
            { name: 'World Bible', hasIndex: false }
        ]);

        // Its accessible name is the catalog's word, so a keyboard Author hears the phrase they added and not a
        // panel key.
        expect(screen.getByRole('button', { name: /World Bible/ })).toBeTruthy();
    });

    it('lists nothing but the presets while the catalog read is missing, refused, or empty', () => {
        for (const catalog of [undefined, null, []]) {
            const { container } = mount({ phrases: catalog });

            expect(phraseRows(container).map((row) => row.name)).toEqual(['Summary', 'Plotlines', 'Narrative']);
        }
    });

    it('gives the custom row no Seed child, because a phrase with no loop has no Seed to open', () => {
        const { container } = mount({ phrases: [PHRASE_CUSTOM_ROW] });

        expect(container.querySelector('#outline-children-world-bible')).toBeNull();
        expect(container.querySelectorAll('[data-testid="outline-seed"]')).toHaveLength(3);
    });

    it('selects the phrase by its catalog key, which is the key every route addresses', () => {
        const { container, selections } = mount({ phrases: [PHRASE_CUSTOM_ROW] });
        const row = Array.from(container.querySelectorAll<HTMLElement>('.outline-item--phrase')).find((element) =>
            element.textContent?.includes('World Bible')
        )!;

        fireEvent.click(row);

        expect(selections).toEqual([{ panel: 'world-bible' }]);
    });

    it('keeps folding a custom row with the same disclosure the presets use', () => {
        const { container } = mount({ phrases: [PHRASE_CUSTOM_ROW] });
        const row = screen.getByRole('button', { name: /World Bible/ });

        // `aria-expanded` is always present and current (the rail's rule for every phrase header, so a reader's
        // announced state never goes stale mid-fold), and `aria-controls` names a list only while that list is in
        // the DOM — a custom phrase has no rows, so the IDREF is absent rather than pointing at nothing.
        expect(row.getAttribute('aria-expanded')).toBe('true');
        expect(row.getAttribute('aria-controls')).toBeNull();
        expect(container.querySelector('#outline-children-world-bible')).toBeNull();
    });
});

describe('StoryOutline — the verbs on the phrase rows (AC2)', () => {
    it('offers remove only on the custom row, and only where the host binds the verb', () => {
        const onRemovePhrase = vi.fn();
        const { container } = mount({ phrases: [PHRASE_CUSTOM_ROW], onRemovePhrase });

        expect(
            Array.from(container.querySelectorAll<HTMLElement>('.outline-remove')).map((row) =>
                row.getAttribute('aria-label')
            )
        ).toEqual(['Remove World Bible phrase']);

        fireEvent.click(screen.getByTestId('outline-remove-world-bible'));

        expect(onRemovePhrase.mock.calls).toEqual([['world-bible']]);
    });

    it('offers no remove for a preset, whose route would answer with a refusal', () => {
        const { container } = mount({
            // The full catalog answer: the three presets (unflagged) plus the workspace's one custom row.
            phrases: [...PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW],
            onRemovePhrase: vi.fn()
        });

        expect(container.querySelector('#outline-remove-summary')).toBeNull();
        expect(container.querySelectorAll('.outline-remove')).toHaveLength(1);
    });

    it('shows no affordance at all when the shell wires no verb', () => {
        const { container } = mount({ phrases: [PHRASE_CUSTOM_ROW] });

        expect(container.querySelector('.outline-remove')).toBeNull();
        expect(container.querySelector('[data-testid="outline-add-phrase"]')).toBeNull();
    });
});

describe('StoryOutline — the add-phrase form (AC2)', () => {
    /** Opens the form and returns the three fields plus its controls. */
    function openForm() {
        fireEvent.click(screen.getByTestId('outline-add-phrase'));

        return {
            key: screen.getByTestId('outline-phrase-key') as HTMLInputElement,
            title: screen.getByTestId('outline-phrase-title') as HTMLInputElement,
            description: screen.getByTestId('outline-phrase-description') as HTMLInputElement,
            create: screen.getByTestId('outline-phrase-create')
        };
    }

    it('refuses a phrase with no key or no title, and sends nothing', () => {
        const onCreatePhrase = vi.fn();
        mount({ phrases: [PHRASE_CUSTOM_ROW], onCreatePhrase });

        const fields = openForm();

        fireEvent.change(fields.key, { target: { value: '   ' } });
        fireEvent.click(fields.create);

        expect(screen.getByTestId('outline-add-phrase-error').textContent).toBe('a phrase needs a key and a title');
        expect(onCreatePhrase.mock.calls).toEqual([]);

        fireEvent.change(fields.title, { target: { value: 'Themes' } });
        fireEvent.change(fields.key, { target: { value: '' } });
        fireEvent.click(fields.create);

        expect(screen.getByTestId('outline-add-phrase-error').textContent).toBe('a phrase needs a key and a title');
        expect(onCreatePhrase.mock.calls).toEqual([]);
    });

    it('refuses a key that already has a row — a preset key and a custom key alike', () => {
        const onCreatePhrase = vi.fn();
        // The rail's own row keys are the collision list, so "a row already exists" is the SAME fact the rail
        // printed rather than a second list the form could drift away from.
        mount({ phrases: [...PHRASE_CATALOG_ROWS, PHRASE_CUSTOM_ROW], onCreatePhrase });

        const fields = openForm();

        fireEvent.change(fields.title, { target: { value: 'Another Bible' } });

        for (const taken of ['summary', 'world-bible']) {
            fireEvent.change(fields.key, { target: { value: taken } });
            fireEvent.click(fields.create);

            expect(screen.getByTestId('outline-add-phrase-error').textContent).toBe(
                'that key already has a row on the rail'
            );
        }

        expect(onCreatePhrase.mock.calls).toEqual([]);
    });

    it('sends the trimmed phrase, and omits a description the Author left blank', () => {
        const onCreatePhrase = vi.fn();
        const { container } = mount({ phrases: [PHRASE_CUSTOM_ROW], onCreatePhrase });

        const fields = openForm();

        fireEvent.change(fields.key, { target: { value: '  themes  ' } });
        fireEvent.change(fields.title, { target: { value: ' Themes ' } });
        fireEvent.change(fields.description, { target: { value: '   ' } });
        fireEvent.click(fields.create);

        expect(onCreatePhrase.mock.calls).toEqual([[{ key: 'themes', title: 'Themes' }]]);
        // The form closes itself: the row that arrives is the receipt, and a field left open would invite the
        // same phrase twice.
        expect(container.querySelector('[data-testid="outline-add-phrase-form"]')).toBeNull();
    });

    it('keeps the description it was given, trimmed, in the create input', () => {
        const onCreatePhrase = vi.fn();
        const { container } = mount({ phrases: null, onCreatePhrase });

        const fields = openForm();

        fireEvent.change(fields.key, { target: { value: 'world-bible' } });
        fireEvent.change(fields.title, { target: { value: 'World Bible' } });
        fireEvent.change(fields.description, { target: { value: '  the rules nothing may break  ' } });
        fireEvent.click(fields.create);

        expect(onCreatePhrase.mock.calls).toEqual([
            [{ key: 'world-bible', title: 'World Bible', description: 'the rules nothing may break' }]
        ]);
        // With the catalog unread the form is still the desk's one way to add a phrase, and `world-bible` is not
        // a row the desk knows, so nothing is refused.
        expect(container.querySelector('[data-testid="outline-add-phrase-error"]')).toBeNull();
    });

    it('cancels without a word to the server', () => {
        const onCreatePhrase = vi.fn();
        const { container } = mount({ phrases: [PHRASE_CUSTOM_ROW], onCreatePhrase });

        const fields = openForm();

        fireEvent.change(fields.key, { target: { value: 'themes' } });
        fireEvent.click(screen.getByTestId('outline-phrase-cancel'));

        expect(onCreatePhrase.mock.calls).toEqual([]);
        expect(container.querySelector('[data-testid="outline-add-phrase-form"]')).toBeNull();
    });
});
