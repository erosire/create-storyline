// T7 / C1 — THE CENTRAL CREATE IS NAME-ONLY, and this file is the pin for that.
//
// The desk's create surfaces make the same promise with the same body: `POST /stories` with EXACTLY `{ title }`.
// `NewWorkspaceDialog.tsx` (the rail's ask) already did; this form — formerly the HomeDesk "Create New Workspace" tab —
// was still collecting a Seed, a chapter count and an Editor proofread, which is the contradiction the review named.
// The tab is gone and this form remains exported, so the tests below still assert FOUR things, all of them exact:
//
//   1. THE BODY. One key, `title`, trimmed — no `idea`, no `chapter_count`, no `start_phrase`, whatever the phrase
//      catalog answers (the catalog is overridden with a different `starts_on_create` row to prove the form reads
//      nothing off it any more).
//   2. THE GATE. A name, and only a name, opens the press; a box of spaces is no name, and the shut button's sentence
//      names that one missing fact (U-16).
//   3. THE CONTROLS THAT ARE GONE. The Seed box, the count box, the proofread switch and its panel are not on this
//      form — they are `queryByTestId(...) === null`, because a control that still renders but stopped feeding the
//      body would still mislead the Author. Their features are NOT gone: the proofread lives on the phrase's Seed
//      pane and in `PlotlinesHandoff` (`api.ts:requestSeedCleanupDraft`), and the count is still a wire field a
//      create can send (`api.ts:CreateStoryInput.chapter_count`). Those surfaces keep their own suites.
//   4. THE AFTERMATH. A landed create makes the new workspace the active one (`state.ts:createStory`) and clears the
//      box; a refused create keeps the name and puts the server's sentence on the shell's line (L-13).
//
// Copy is asserted as the literal the component prints, so a copy edit that changes what the create claims — the C3
// rule — fails here instead of rendering quietly wrong.
import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { NewStoryForm } from './NewStoryForm';
import { click, renderShell, type } from '../testing/shell-fakes';
import { PHRASE_CATALOG_ROWS } from '../testing/product-values';
import { ApiError } from '../api';
import type { ApiClient } from '../api';

/** The create body the client actually received, as the literal object it sent. */
function createCalls(client: ApiClient): Array<Record<string, unknown>> {
    return (client.createStory as unknown as { mock: { calls: Array<[Record<string, unknown>]> } }).mock.calls.map(
        ([input]) => input
    );
}

describe('NewStoryForm — a name is the whole create (T7 / C1)', () => {
    it('sends exactly `{ title }` for a name, and nothing else', async () => {
        const { client } = await renderShell(<NewStoryForm />);

        await type(screen.getByTestId('field-title'), 'The Second Death');
        await click(screen.getByTestId('field-create'));

        // ONE KEY. No `idea` (the Seed belongs to a phrase), no `chapter_count` (the count binds a phase the
        // workspace has not entered), no `start_phrase` (`routes.ts` treats an omitted key as the ordinary create).
        expect(createCalls(client)).toEqual([{ title: 'The Second Death' }]);
    });

    it('sends the TRIMMED name, so the box can hold the Author’s own spacing', async () => {
        const { client } = await renderShell(<NewStoryForm />);

        await type(screen.getByTestId('field-title'), '   the salt road   ');
        await click(screen.getByTestId('field-create'));

        expect(createCalls(client)).toEqual([{ title: 'the salt road' }]);
    });

    it('opens the press on a name alone, and shuts it on the one fact the route cannot work around (U-16)', async () => {
        await renderShell(<NewStoryForm />);

        const create = screen.getByTestId('field-create') as HTMLButtonElement;

        expect(create.disabled).toBe(true);
        expect(create.getAttribute('title')).toBe('A workspace needs a name.');

        await type(screen.getByTestId('field-title'), 'The Second Death');

        expect(create.disabled).toBe(false);
        // The live sentence says what the press does NOT do, which is where an Author looking for the Seed box the
        // form used to hold is told the Seed went instead of left to find out.
        expect(create.getAttribute('title')).toBe(
            'Creates the workspace with this name. No phrase starts on this press, and no Seed is asked for — a phrase starts on the Seed you give it, on that phrase’s own pane.'
        );
    });

    it('treats a box of spaces as no name, rather than a workspace titled “”', async () => {
        await renderShell(<NewStoryForm />);

        const create = screen.getByTestId('field-create') as HTMLButtonElement;

        await type(screen.getByTestId('field-title'), '   ');

        expect(create.disabled).toBe(true);
        expect(create.getAttribute('title')).toBe('A workspace needs a name.');
    });

    it('retires the Seed box, the chapter count and the proofread switch from this form (C1)', async () => {
        await renderShell(<NewStoryForm />);

        // ABSENT, not merely inert: each of these controls used to be the form’s own, and one that still rendered
        // while the body ignored it would keep promising a create the desk no longer performs here.
        expect(screen.queryByTestId('field-seed')).toBeNull();
        expect(screen.queryByTestId('field-chapter-count-block')).toBeNull();
        expect(screen.queryByTestId('field-chapter-count')).toBeNull();
        expect(screen.queryByTestId('field-chapter-count-note')).toBeNull();
        expect(screen.queryByTestId('field-cleanup-block')).toBeNull();
        expect(screen.queryByTestId('field-cleanup')).toBeNull();
        expect(screen.queryByTestId('field-cleanup-panel')).toBeNull();
        // The phrase selector retired in WORKSPACE (2026-11-29) stays retired.
        expect(screen.queryByTestId('field-phrase')).toBeNull();
        expect(screen.queryByTestId('field-phrase-none')).toBeNull();
        // And the form is ONE field deep: the name.
        expect(screen.getByTestId('field-title')).toBeTruthy();
        expect(screen.getByTestId('field-create').textContent).toBe('Create the Workspace');
    });

    it('says the create needs only a name, in the heading and the hint (C1 / C3)', async () => {
        const { container } = await renderShell(<NewStoryForm />);

        expect(screen.getByText('Create a Workspace')).toBeTruthy();
        // THE SAME SENTENCE `NewWorkspaceDialog` prints: two create surfaces, one promise, and no wording left that
        // tells an Author a Seed is owed before the workspace exists.
        expect(container.querySelector('.panel__hint')?.textContent).toBe(
            'a name is all a workspace needs to exist — its Seed arrives on each phrase’s own pane.'
        );
        expect(screen.getByText('Name', { selector: '.field__label' })).toBeTruthy();
    });

    it('sends no `idea` and no `start_phrase` whatever the catalog answers (P1)', async () => {
        // The proof of "the form reads nothing off the catalog any more": move the row the server says arrives WITH
        // the workspace — the fact the Seed proofread used to be addressed to — and the create body does not move.
        const flipped = PHRASE_CATALOG_FLIPPED;
        const { client } = await renderShell(<NewStoryForm />, [], [], {
            getPhraseCatalog: vi.fn(async () => flipped)
        });

        await type(screen.getByTestId('field-title'), 'Hollow Sea');
        await click(screen.getByTestId('field-create'));

        expect(createCalls(client)).toEqual([{ title: 'Hollow Sea' }]);
    });

    it('makes the workspace the active one and clears the box only when the create landed', async () => {
        const { client, store } = await renderShell(<NewStoryForm />);

        await type(screen.getByTestId('field-title'), 'The Second Death');
        await click(screen.getByTestId('field-create'));

        // `state.ts:createStory` makes the new row THE active Story, which is the desk opening around the workspace
        // the Author just named.
        expect(store.getSnapshot().activeStoryId).toBe('story_new');
        expect((screen.getByTestId('field-title') as HTMLInputElement).value).toBe('');
        expect(createCalls(client)).toEqual([{ title: 'The Second Death' }]);
    });

    it('keeps the name on a refused create, and puts the server’s sentence on the shell’s line (L-13)', async () => {
        const { store } = await renderShell(<NewStoryForm />, [], [], {
            createStory: vi.fn(async (): Promise<never> => {
                throw new ApiError(409, 'a workspace with that name already exists');
            })
        });

        await type(screen.getByTestId('field-title'), 'The Second Death');
        await click(screen.getByTestId('field-create'));

        // The draft survives the failure — the Author typed the name once, and a refused create does not make them
        // type it again — and the refusal is the server's words, in the shell's one error line, not a rewrite.
        expect((screen.getByTestId('field-title') as HTMLInputElement).value).toBe('The Second Death');
        expect(store.getSnapshot().error).toBe('a workspace with that name already exists');
        expect(store.getSnapshot().activeStoryId).toBeNull();
    });
});

/**
 * A catalog whose `starts_on_create` row is NOT `summary` — the state that used to decide which kind the form's
 * proofread was addressed to. It is spelled here rather than imported so the test names the fact it is flipping.
 */
const PHRASE_CATALOG_FLIPPED = PHRASE_CATALOG_ROWS.map((row) =>
    row.key === 'summary'
        ? { ...row, starts_on_create: false, starts_on_demand: true }
        : row.key === 'plotlines'
          ? { ...row, starts_on_create: true, starts_on_demand: false }
          : row
);
