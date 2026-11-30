// WORKSPACE LABEL / WORKSPACE NESTING (2026-11-30) — the rail's OWN promises, pinned on the rail.
//
// R3 — A ROW IS NAMED BY ITS ROW. The workspace holds several instances of one kind ("dozens of summary going", and
// "from Summary 1, Summary 2, users can sample out Plotline 1, Plotline 2"), and the rail used to print the KIND's
// title on every one of them: three Summary rows all reading `Summary`, which is not three names. The row now prints
// the projection's `label` verbatim, and an UNLABELED row prints its phrase id — `story-nav.phraseLabel`, the one
// spelling the row, the `label` press name and the start press name all read from. The prose surfaces (the selection
// title, the crew chips, the Seed pane's sentences) keep the reading words through `story-nav.phraseTitle`; the two
// authorities are deliberate, and `story-nav.instances.test.ts` pins the difference.
//
// THE NAME IS WRITTEN FROM THE ROW, ADDRESSED BY ROW ID. `PATCH /stories/:id/phrases/:phraseId/label` takes the
// INSTANCE row, never the kind (`api.ts:patchPhraseLabel`): an affordance addressed by `key` would name whichever row
// the kind resolved to, which is the D-71 defect class — the rail lit on one row while the write landed on another.
// So the control, the field, and the payload all carry the row's id, and a blank save is the CLEAR (`''`), after
// which the row shows its id again. The field pre-fills BLANK for a row whose projected label is its key, because
// prefiling `summary` and pressing Save would invent a name the Author never typed.
//
// R4 — KNOWLEDGE READS AS CHILDREN OF KNOWLEDGE. Characters, Locations and Items are the Knowledge section's
// subdirectories, and the rail drew them level with the section's own heading, so the nesting was a guess. The list
// now carries `outline-folders--nested`, whose rule (`styles/app.css`) indents one step and draws the same guide
// line the phrase children use. Settings is NOT nested — it is a workspace destination, not a knowledge kind, and a
// blanket indent would claim it is one.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fireEvent, render } from '@testing-library/react';

import { StoryOutline } from './StoryOutline';
import { DEFAULT_STORY_SELECTION } from './story-nav';
import { railRowLabels } from '../testing/rail-queries';
import { PHRASE_CATALOG_ROWS, PHRASE_INSTANCE_ROWS } from '../testing/product-values';
import { fixturePhrase, fixturePhraseInstances, fixtureView } from '../testing/story-fixtures';
import type { PhraseInstanceRow, PhraseStartInput } from '../api';
import type { StorySelection } from './story-nav';
import type { StoryViewData } from './story-contract';

/**
 * A branched book, focused on nothing: every rail row is on screen, both Summaries and all three Plotlines.
 * `extraInstances` lets a case ADD a row the desk's shared fixture does not carry (an unlabeled instance) without
 * restating the tree.
 */
function branchView(extraInstances: PhraseInstanceRow[] = []): StoryViewData {
    return fixtureView({
        phrase: fixturePhrase(),
        phraseInstances: [...fixturePhraseInstances(), ...extraInstances],
        // Unfocused: the record-row children are one instance's, and a test about ROWS must not be reading a frame.
        activePhraseId: null
    });
}

/**
 * Mounts the rail and collects the two phrase verbs SEPARATELY: a start (`onStartPhrase`) and a rename
 * (`onRenamePhrase`). `noRename` is the ABSENT prop spelled deliberately — the rail renders no label press when the
 * host wires no verb behind it.
 */
function mount(
    props: {
        view?: StoryViewData;
        selection?: StorySelection;
        noRename?: boolean;
        noStart?: boolean;
    } = {}
) {
    const renames: Array<[string, string]> = [];
    const starts: Array<[string, PhraseStartInput]> = [];
    const selections: StorySelection[] = [];

    const view = render(
        <StoryOutline
            view={props.view ?? branchView()}
            phrases={PHRASE_CATALOG_ROWS}
            selection={props.selection ?? DEFAULT_STORY_SELECTION}
            onSelect={(selection) => selections.push(selection)}
            {...(props.noStart === true
                ? {}
                : { onStartPhrase: (key: string, input: PhraseStartInput) => starts.push([key, input]) })}
            {...(props.noRename === true
                ? {}
                : { onRenamePhrase: (phraseId: string, label: string) => renames.push([phraseId, label]) })}
        />
    );

    // Scoped to THIS render rather than `screen`, the standing rule for a file that mounts a rail per test.
    const rail = view.container.querySelector<HTMLElement>('[data-testid="story-outline"]')!;

    return {
        ...view,
        renames,
        starts,
        selections,
        rail,
        find: (testId: string): HTMLElement => {
            const found = rail.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

            if (found === null) throw new Error(`no [data-testid="${testId}"] in the rail`);

            return found;
        },
        absent: (testId: string): boolean => rail.querySelector(`[data-testid="${testId}"]`) === null
    };
}

describe('the rail names each instance by its own row (T4 R3)', () => {
    it('names a labeled instance with its label, verbatim, and never with the kind title', () => {
        const { rail } = mount();

        // EXACT, top to bottom. The ordinals come off the wire (`PhraseInstanceRow.label`), untouched: the rail adds
        // no index, no `Phrase N`, and no rebuilt `<Title> <instance>` string.
        expect(railRowLabels(rail)).toEqual(['Summary 1', 'Plotlines 1', 'Plotlines 2', 'Summary 2', 'Plotlines 3', 'narrative']);
        expect(document.querySelectorAll('.outline-index')).toHaveLength(0);
    });

    it('names an UNLABELED instance with its phrase id, which is the address every phrase route takes', () => {
        // The projection's unlabeled state: `label` is the row's own key (`api.ts:PhraseInstanceRow.label` says so),
        // because a server that has no name for the row answers the id rather than the kind's title.
        const unlabeled: PhraseInstanceRow = {
            ...PHRASE_INSTANCE_ROWS[0],
            id: 'ph_summary_9',
            instance: 9,
            label: 'summary'
        };
        const { rail } = mount({
            view: fixtureView({
                phrase: fixturePhrase(),
                // The one row, alone: an unlabeled row must print `summary` on ITS OWN, with no labeled sibling to
                // hide behind.
                phraseInstances: [unlabeled],
                activePhraseId: null
            })
        });

        expect(railRowLabels(rail)).toEqual(['summary', 'plotlines', 'narrative']);
        // The kind's READING word is still available where prose prints it (`story-nav.phraseTitle`), but the row the
        // Author clicks is the id. This is the whole R3 complaint, in one assertion.
        expect(railRowLabels(rail)[0]).toBe('summary');
    });

    it('addresses the label control, the field and the payload by the ROW ID, so two rows of one kind cannot collide', () => {
        const { find, absent, renames, rail } = mount();

        // Both Summaries grew their own control, and the ids are the rows' — not the kind.
        expect(absent('outline-rename-ph_summary_1')).toBe(false);
        expect(absent('outline-rename-ph_summary_2')).toBe(false);
        // The kind-level placeholder (a kind this book never started) has no row to write, so it grows no press.
        expect(absent('outline-rename-narrative')).toBe(true);

        fireEvent.click(find('outline-rename-ph_plotlines_2'));

        // The field that opens belongs to the pressed row alone: its id is in every test id, so a Save cannot land on
        // the sibling that shares the kind.
        expect(absent('outline-rename-form-ph_plotlines_1')).toBe(true);
        const input = find('outline-rename-input-ph_plotlines_2') as HTMLInputElement;

        expect(input.value).toBe('Plotlines 2');
        expect(find('outline-rename-note-ph_plotlines_2').textContent).toBe(
            'blank shows the phrase id (“plotlines”); a name is this row’s alone, never its kind’s.'
        );

        fireEvent.change(input, { target: { value: 'Plotlines the second' } });
        fireEvent.click(find('outline-rename-save-ph_plotlines_2'));

        // ONE payload, addressed by the row's id, with the name VERBATIM — the trim is the store's and the route's.
        expect(renames).toEqual([['ph_plotlines_2', 'Plotlines the second']]);
        // The write closes the field: a rail showing the old name under a write it just made is the rail disagreeing
        // with itself.
        expect(absent('outline-rename-form-ph_plotlines_2')).toBe(true);
        // And nothing was navigated: naming a row is not visiting it.
        expect(rail.querySelector('.outline-item--phrase[data-active="true"]')).toBeNull();
    });

    it('saves a BLANK as the clear, which is the route’s other answer and not a refusal', () => {
        const { find, renames, absent } = mount();

        fireEvent.click(find('outline-rename-ph_summary_1'));
        fireEvent.change(find('outline-rename-input-ph_summary_1'), { target: { value: '' } });
        fireEvent.click(find('outline-rename-save-ph_summary_1'));

        // `''` is the Author REMOVING a name; the row then displays its phrase id. An implementation that treated
        // blank as "nothing typed" would send no request at all and leave the old name on the rail.
        expect(renames).toEqual([['ph_summary_1', '']]);
        expect(absent('outline-rename-form-ph_summary_1')).toBe(true);
    });

    it('prefills an id-named row with a BLANK, so saving it cannot invent a name nobody typed', () => {
        const unlabeled: PhraseInstanceRow = {
            ...PHRASE_INSTANCE_ROWS[0],
            id: 'ph_summary_9',
            instance: 9,
            // The projected fallback: the row's label IS its key while nobody has named it.
            label: 'summary'
        };
        const { find } = mount({
            view: fixtureView({
                phrase: fixturePhrase(),
                phraseInstances: [unlabeled],
                activePhraseId: null
            })
        });

        fireEvent.click(find('outline-rename-ph_summary_9'));

        // The field is empty rather than holding `summary`: pre-filling the fallback would turn a Save into a NAME,
        // and the row would stop being unlabeled by an accident of focus.
        expect((find('outline-rename-input-ph_summary_9') as HTMLInputElement).value).toBe('');
        expect(find('outline-rename-input-ph_summary_9').getAttribute('placeholder')).toBe(
            'the name this row shows — blank shows “summary”'
        );
    });

    it('cancels a rename without a payload, and Escape is the cancel', () => {
        const { find, renames, absent } = mount();

        fireEvent.click(find('outline-rename-ph_plotlines_1'));
        fireEvent.change(find('outline-rename-input-ph_plotlines_1'), { target: { value: 'Half a name' } });
        fireEvent.keyDown(find('outline-rename-form-ph_plotlines_1'), { key: 'Escape' });

        // An abandoned rename sends NOTHING — the wire never saw the half-typed text.
        expect(renames).toEqual([]);
        expect(absent('outline-rename-form-ph_plotlines_1')).toBe(true);

        fireEvent.click(find('outline-rename-ph_plotlines_1'));
        fireEvent.click(find('outline-rename-cancel-ph_plotlines_1'));

        expect(renames).toEqual([]);
    });

    it('renders no label press at all where the host wires no rename verb', () => {
        const { rail, absent } = mount({ noRename: true });

        // The standing rule: the rail never offers a press with no route behind it. Not a disabled press, not a
        // silent one — no element, on any row.
        expect(Array.from(rail.querySelectorAll('[data-testid^="outline-rename"]'))).toHaveLength(0);
        expect(absent('outline-rename-ph_summary_1')).toBe(true);
    });
});

describe('the phrase list is grown from its own heading (T4 R2)', () => {
    it('hangs the `+` beside the `Phrases` heading, and points at the form only while the form is open', () => {
        const { find, rail } = mount();

        // The trigger is a sibling of the heading, INSIDE the heading row, and immediately after the word it acts on.
        const add = find('outline-start-instance');
        const heading = rail.querySelector('.outline-heading');

        expect(heading?.textContent).toBe('Phrases');
        expect(add.parentElement).toBe(heading?.parentElement);
        expect((heading?.parentElement?.children[1] as HTMLElement) ?? null).toBe(add);
        expect(add.textContent).toBe('+');
        // A bare plus needs a name: this one is `New phrase`, and it says what opens.
        expect(add.getAttribute('aria-label')).toBe('New phrase');
        expect(add.getAttribute('aria-expanded')).toBe('false');
        // The IDREF is omitted while the form is unmounted — a pointer at an id that is not in the DOM is the
        // dangling-IDREF rule the phrase headers already follow.
        expect(add.getAttribute('aria-controls')).toBeNull();

        fireEvent.click(add);

        expect(add.getAttribute('aria-expanded')).toBe('true');
        expect(add.getAttribute('aria-controls')).toBe('outline-start-instance-form');
        expect(rail.querySelector('[data-testid="outline-start-instance-form"]')).not.toBeNull();
    });

    it('renders no `+` where the host wires no start verb', () => {
        const { absent } = mount({ noStart: true });

        expect(absent('outline-start-instance')).toBe(true);
    });

    it('carries the optional name on the start body, and sends NO `label` key when the box is blank', () => {
        const { find, starts, absent } = mount();

        // The form is rail furniture: it opens under the tree it grows, and a start that lands closes it (`reset()` +
        // `onClose()`), so the second press re-opens it. That is also what the Author does.
        const openForm = (): void => {
            fireEvent.click(find('outline-start-instance'));
        };

        openForm();

        const label = find('outline-instance-label') as HTMLInputElement;

        // The ask is OPTIONAL, and the placeholder spells the fallback so "leave it blank" is not a guess.
        expect(label.value).toBe('');
        expect(label.getAttribute('placeholder')).toBe('blank shows “summary”');

        // Blank name, real Seed: the route's unlabeled state is an OMITTED field, so the body carries the Seed arm
        // alone. (A blank SEED is the other guard — the form refuses that press before the round-trip, which
        // `StoryOutline.instances.test.tsx` pins.)
        fireEvent.change(find('outline-instance-seed'), { target: { value: 'the bell stays under the water' } });
        fireEvent.click(find('outline-instance-start'));

        expect(starts).toEqual([['summary', { source: 'custom', text: 'the bell stays under the water' }]]);
        expect(absent('outline-start-instance-form')).toBe(true);

        openForm();

        fireEvent.change(find('outline-instance-seed'), { target: { value: 'the bell stays under the water' } });
        fireEvent.change(find('outline-instance-label'), { target: { value: '  Summary the ninth  ' } });
        fireEvent.click(find('outline-instance-start'));

        // The name rides the SAME body as the Seed arm (it is not a third arm), trimmed by the client so the row the
        // rail names and the row the route stores are the same string.
        expect(starts[1]).toEqual([
            'summary',
            { source: 'custom', text: 'the bell stays under the water', label: 'Summary the ninth' }
        ]);
    });
});

describe('Knowledge reads as the parent of its three kinds (T4 R4)', () => {
    it('hangs Characters, Locations and Items inside the Knowledge list, one indent deep', () => {
        const { rail } = mount();

        const knowledge = rail.querySelector('[data-testid="outline-knowledge"]') as HTMLElement;

        expect(knowledge.className).toContain('outline-folders');
        // The class IS the nesting: the rows are unchanged, and the list they sit in says who their parent is.
        expect(knowledge.className).toContain('outline-folders--nested');

        const names = Array.from(knowledge.querySelectorAll('.outline-name')).map((node) => node.textContent);

        expect(names).toEqual(['Characters', 'Locations', 'Items']);
        // Settings is the workspace's own destination, not a knowledge kind, and stays OUT of the indent: it is the
        // other `.outline-folders` list, and it carries no `--nested` on it.
        const flat = Array.from(rail.querySelectorAll<HTMLElement>('.outline-folders:not(.outline-folders--nested)'));

        expect(flat).toHaveLength(1);
        expect(flat[0]?.querySelector('.outline-name')?.textContent).toBe('Settings');
    });

    it('draws the indent in the stylesheet — one step and a guide line, the phrase children’s own measure', () => {
        const css = readFileSync(`${import.meta.dirname}/../styles/app.css`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
        const rule = (selector: string): string | null => {
            const match = css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`));

            return match === null ? null : (match[1] ?? '').replace(/\s+/g, ' ').trim();
        };

        // EXACT declarations: 12px out, 8px of inner gutter, and the guide line in `--line-strong`. The line is the
        // part that carries the meaning ("these rows hang off the heading above"), and it is the SAME line the phrase
        // children draw (`.outline-children`, `app.css:1894`), so the rail has one indentation language; the step
        // (12 + 8 = 20px) is the phrase step (22px) within the row's own padding. The line rides the `<ul>`, so it
        // runs unbroken across all three kinds — the row that belongs to the section cannot be told from one that
        // does not.
        expect(rule('.outline-folders--nested')).toBe(
            'margin-left: 12px; padding-left: 8px; border-left: 1px solid var(--line-strong);'
        );
        // The flat list keeps its own rule untouched, so the nesting is ONE class on one list rather than a restyle of
        // every folder row on the rail.
        expect(rule('.outline-folders')).toBe(
            'display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 0; list-style: none;'
        );
        expect(rule('.outline-children')).toContain('border-left: 1px solid var(--line-strong);');
    });
});
