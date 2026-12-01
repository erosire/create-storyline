// W12 smoke + U-9/D-19: the bar sends one line of intent, and it is not a chat box.
//
// U-9 now also means the bar speaks for the pane: the label line and artifact refs come from
// the rail's selection, so "make it colder" while looking at chapter 4 reaches the Editor as a
// direction about chapter 4 — not as a free-floating suggestion.
import { describe, expect, it } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { DirectiveBar } from './DirectiveBar';
import { click, renderShell, storyRow, storyView, type } from '../testing/shell-fakes';
// U-25 — the rail's Seed rows are addressed by this ref, and the bar has to speak for the one the rail is on.
import { phraseSeedRef } from './story-nav';
import type { Chapter } from '../../types';

const rows = () => [storyRow('story_3', { title: 'Second Death', phase: 'chapters', status: 'ready' })];

function chapter(id: string, order: number, title: string): Chapter {
    return {
        id,
        rev: 1,
        created_at: '2026-11-09T10:00:00.000Z',
        updated_at: '2026-11-09T10:00:00.000Z',
        story_id: 'story_3',
        order,
        title,
        sections: [],
        state: 'drafting',
        author_locked: false,
        round: 1
    };
}

describe('DirectiveBar — one line of Author intent (U-9 / D-19)', () => {
    it('sends the line as a directive on the selected Story and empties the bar (W12)', async () => {
        const { client } = await renderShell(<DirectiveBar />, rows(), [], {}, 'story_3');

        const input = screen.getByTestId('directive-input');
        expect(document.querySelector<HTMLElement>('.directive-bar__label')?.textContent).toBe('Summary → Editor');

        await type(input, '  kill the mentor in ch4  ');
        await click(screen.getByTestId('directive-send'));

        expect(client.sendDirective).toHaveBeenCalledTimes(1);
        expect(client.sendDirective).toHaveBeenCalledWith('story_3', 'kill the mentor in ch4', []);
        // No hint line: the label line over the field is the whole explanation of what the input does.
        expect(document.querySelector('.directive-bar__hint')).toBeNull();
        // One line in, one line gone: no transcript is kept (U-9, §13 "not a chat client").
        expect((screen.getByTestId('directive-input') as HTMLInputElement).value).toBe('');
    });

    it('changes the direction to the chapter the Author is reading (U-9 / U-4)', async () => {
        const view = storyView(rows()[0]!);
        view.chapters = [chapter('c4', 4, 'Act Two, Drowned')];
        const { client } = await renderShell(
            <DirectiveBar selection={{ panel: 'chapters', ref: 'c4' }} />,
            rows(),
            [],
            { getStory: async () => view },
            'story_3'
        );

        expect(document.querySelector<HTMLElement>('.directive-bar__label')?.textContent).toBe(
            'Chapter 4 — Act Two, Drowned → Editor'
        );

        await type(screen.getByTestId('directive-input'), 'kill the mentor here');
        await click(screen.getByTestId('directive-send'));

        expect(client.sendDirective).toHaveBeenCalledWith('story_3', 'kill the mentor here', ['c4']);
    });

    it('starts a Story from the prompt and sends it to that Story’s Editor (U-9 / U-12)', async () => {
        const { client, container } = await renderShell(<DirectiveBar />, rows());

        // C4 — the default `homeTab` is 'requests' and the label is STILL the create: with no workspace open the
        // press opens one, and the label has to say what the press does rather than which tab is showing.
        expect(document.querySelector<HTMLElement>('.directive-bar__label')?.textContent).toBe('Create New Workspace');
        expect((screen.getByTestId('directive-input') as HTMLInputElement).disabled).toBe(false);

        const direction = 'create me a story about a cartographer who maps the sea that ate her fleet';
        await type(screen.getByTestId('directive-input'), direction);
        await click(screen.getByTestId('directive-send'));

        // The prompt is the Seed; the server names the Story, and the Editor receives the same
        // sentence as its first direction — no form required.
        expect(client.createStory).toHaveBeenCalledWith({ idea: direction });
        expect(client.sendDirective).toHaveBeenCalledWith('story_new', direction, []);

        // The anti-chat check: a directive bar has no message list, no scroll region, and no
        // history element — the response is the Story changing, not a reply.
        expect(container.querySelectorAll('ul, ol, [data-transcript], [data-thread]')).toHaveLength(0);
    });

    it('labels the prompt with the home action it will perform, on EITHER home tab, and starts no phrase (U-9 / U-12, C4)', async () => {
        // C4 — the two tabs are the two home VIEWS; the bar's press is the same act on both, so its label is the
        // same words on both. A reader of this pin should not be able to move the default tab back to 'requests'
        // and still call the bar honest.
        for (const tab of ['create', 'requests'] as const) {
            const { client, container } = await renderShell(<DirectiveBar homeTab={tab} />, rows());

            // Scoped to THIS mount: the loop renders twice into the same document, and a bar whose workspace the
            // previous iteration opened would otherwise answer for the one under test.
            expect(container.querySelector<HTMLElement>('.directive-bar__label')?.textContent).toBe(
                'Create New Workspace'
            );
            expect(container.querySelector<HTMLElement>('.directive-bar')?.dataset.homeTab).toBe(tab);

            await type(container.querySelector('[data-testid="directive-input"]') as HTMLTextAreaElement, `a Seed typed on the ${tab} tab`);
            await click(container.querySelector('[data-testid="directive-send"]') as HTMLElement);

            // WORKSPACE (2026-11-29) — the home action is the workspace create, and NOTHING else: no
            // `start_phrase` in the body, and no call to the phrase-start route. A sentence cannot start a phrase
            // before it has become a Seed.
            expect(client.createStory).toHaveBeenCalledWith({ idea: `a Seed typed on the ${tab} tab` });
            expect(client.startPhrase).not.toHaveBeenCalled();
            expect(client.sendDirective).toHaveBeenCalledWith('story_new', `a Seed typed on the ${tab} tab`, []);
        }
    });

    // U-25 — THE SEED IS A PHRASE CHILD, AND THE BAR SPEAKS FOR THE ONE THE RAIL IS ON. The two rows the rail now
    // offers look identical (`Seed`) and are not the same text: Phrase ①'s Seed is the Author's idea, Phrase ②'s is
    // the copy that phrase was started from. A bar that fell through to its panel's default would say "Summary" or
    // "the plotline set" over a Seed, which is the sentence the Editor receives.
    it('addresses Phrase ①’s Seed with the Seed sentence it has always used (U-25)', async () => {
        const { client } = await renderShell(
            <DirectiveBar selection={{ panel: 'summary', ref: phraseSeedRef() }} />,
            rows(),
            [],
            {},
            'story_3'
        );

        expect(document.querySelector<HTMLElement>('.directive-bar__label')?.textContent).toBe('Seed → Editor');

        await type(screen.getByTestId('directive-input'), 'the seed stands — write to it');
        await click(screen.getByTestId('directive-send'));

        // No artifact refs: the Seed is the loop's input, not a row the server resolves one hop wider (P5).
        expect(client.sendDirective).toHaveBeenCalledWith('story_3', 'the seed stands — write to it', []);
    });

    it('addresses Phrase ②’s own Seed with its own sentence, not the plotline set’s (U-25)', async () => {
        const { client } = await renderShell(
            <DirectiveBar selection={{ panel: 'plotlines', ref: phraseSeedRef() }} />,
            rows(),
            [],
            {},
            'story_3'
        );

        // The label is the whole point of this suite: `Plotlines → Editor` is what the bar prints over the chapter
        // entries, and the same words over a Seed would tell the Editor to write a plotline.
        expect(document.querySelector<HTMLElement>('.directive-bar__label')?.textContent).toBe(
            'Plotlines → Seed → Editor'
        );

        await type(screen.getByTestId('directive-input'), 'the chapters should open on the road, not the archive');
        await click(screen.getByTestId('directive-send'));

        // The refs stay empty HERE, and that is the shell's real state rather than a shortcut: the phrase row's id
        // comes from `phraseDetail`, which the store fetches only for the grouped dial (`state.ts:phraseDetailWanted`),
        // and the fake Story view this harness opens is on the classic dial. So this case proves the SENTENCE and the
        // absence; the grouped frame, where the same bar sends `['phrase_plotlines_1']`, is the case below, and the
        // model itself is pinned in `story-nav.seed.test.ts`.
        expect(client.sendDirective).toHaveBeenCalledWith(
            'story_3',
            'the chapters should open on the road, not the archive',
            []
        );
    });

    it('addresses Phrase ②’s Seed with the phrase row’s id once that read is in the frame (U-25)', async () => {
        // THE GROUPED FRAME, which the case above cannot have: its Story sits on the classic dial, so the store never
        // fetches the Phrase ② read (`state.ts:phraseDetailWanted`) and its empty `refs` proves only that the bar
        // invents an address it was not given. Here the dial is on `groups`, the read arrives with the Story, and the
        // refs the bar sends are the phrase row's own id — the address the Editor resolves one hop wider.
        const grouped = storyView(rows()[0]!);
        grouped.plotlines_mode = 'groups';
        grouped.story.plotlines_mode = 'groups';

        const { client } = await renderShell(
            <DirectiveBar selection={{ panel: 'plotlines', ref: phraseSeedRef() }} />,
            rows(),
            [],
            { getStory: async () => grouped },
            'story_3'
        );

        // The sentence is the classic frame's, unchanged: the dial moves the address, never what the line is about.
        expect(document.querySelector<HTMLElement>('.directive-bar__label')?.textContent).toBe(
            'Plotlines → Seed → Editor'
        );

        await type(screen.getByTestId('directive-input'), 'the chapters should open on the road, not the archive');
        await click(screen.getByTestId('directive-send'));

        // `phrase_plotlines_1` is the id `shell-fakes.ts:phraseDetailView` carries — the same value
        // `story-nav.seed.test.ts` pins against the pure model, now pinned through the bar that sends it.
        expect(client.sendDirective).toHaveBeenCalledWith(
            'story_3',
            'the chapters should open on the road, not the archive',
            ['phrase_plotlines_1']
        );
    });
});

describe('DirectiveBar — a knowledge pane asks the Researcher (WORKSPACE REQUEST, 2026-11-30)', () => {
    it('labels the one input as the kind’s request, and files the line as a {kind, subject} knowledge request', async () => {
        const { client } = await renderShell(
            <DirectiveBar selection={{ panel: 'characters' }} />,
            rows(),
            [],
            {},
            'story_3'
        );

        const input = screen.getByTestId('directive-input');
        expect(document.querySelector<HTMLElement>('.directive-bar__label')?.textContent).toBe('Character Request');
        expect(input.getAttribute('placeholder')).toBe('Name or describe a character…');
        // The verb is the Researcher's, not the Editor's — a reader of the send control can tell.
        expect(screen.getByTestId('directive-send').getAttribute('aria-label')).toBe(
            'Send the Character Request to the Researcher'
        );

        await type(input, '  Hale, the archivist  ');
        await click(screen.getByTestId('directive-send'));

        // The line is the SUBJECT alone; the kind is the subdirectory, and the store stamps the workspace on
        // screen. No Editor directive is sent from a knowledge pane.
        expect(client.createKnowledgeRequest).toHaveBeenCalledTimes(1);
        expect(client.createKnowledgeRequest).toHaveBeenCalledWith({
            story_id: 'story_3',
            kind: 'characters',
            subject: 'Hale, the archivist'
        });
        expect(client.sendDirective).not.toHaveBeenCalled();
        // One line in, one line gone, same as a directive.
        expect((screen.getByTestId('directive-input') as HTMLTextAreaElement).value).toBe('');
    });

    it('follows the rail into Locations and Items with each kind’s own request', async () => {
        for (const [panel, label, placeholder] of [
            ['locations', 'Location Request', 'Name or describe a location…'],
            ['items', 'Item Request', 'Name or describe a physical object…']
        ] as const) {
            const { client, unmount } = await renderShell(
                <DirectiveBar selection={{ panel }} />,
                rows(),
                [],
                {},
                'story_3'
            );

            expect(document.querySelector<HTMLElement>('.directive-bar__label')?.textContent).toBe(label);
            expect(screen.getByTestId('directive-input').getAttribute('placeholder')).toBe(placeholder);

            await type(screen.getByTestId('directive-input'), `something in the ${panel}`);
            await click(screen.getByTestId('directive-send'));

            expect(client.createKnowledgeRequest).toHaveBeenCalledWith({
                story_id: 'story_3',
                kind: panel,
                subject: `something in the ${panel}`
            });

            unmount();
        }
    });
});

// R3 (2026-12-01) — THE CROSS-KIND DESTINATION'S COMPOSER. The Research Requests view spans all four shelves, so
// the bar asks a general question and the store infers the shelf; the selector is the explicit override, and an
// ambiguous question must leave the text in the field and post nothing.
describe('DirectiveBar — the Research Requests destination asks a general knowledge question (R3)', () => {
    const crossKind = { panel: 'research-requests' as const };

    it('labels the composer as a Knowledge Request and infers the shelf from the question', async () => {
        const { client } = await renderShell(<DirectiveBar selection={crossKind} />, rows(), [], {}, 'story_3');

        const input = screen.getByTestId('directive-input');
        expect(document.querySelector<HTMLElement>('.directive-bar__label')?.textContent).toBe('Knowledge Request');
        expect(input.getAttribute('placeholder')).toBe(
            'Ask about a character, location, item, or skill…'
        );
        expect(screen.getByTestId('directive-send').getAttribute('aria-label')).toBe(
            'Send the Knowledge Request to the Researcher'
        );

        // The selector is present ONLY in this generic mode, and its default is Auto — no shelf is invented.
        const select = screen.getByTestId('directive-knowledge-kind') as HTMLSelectElement;
        expect(select.value).toBe('');
        expect(Array.from(select.options).map((option) => option.textContent)).toEqual([
            'Auto — infer from the question',
            'Characters',
            'Locations',
            'Items',
            'Skills'
        ]);

        await type(input, 'Where is the drowned city?');
        await click(screen.getByTestId('directive-send'));

        // The inferred shelf travels as the canonical wire kind; the store stamps the workspace, and no
        // Editor directive is sent from this destination.
        expect(client.createKnowledgeRequest).toHaveBeenCalledTimes(1);
        expect(client.createKnowledgeRequest).toHaveBeenCalledWith({
            story_id: 'story_3',
            kind: 'locations',
            subject: 'Where is the drowned city?'
        });
        expect(client.sendDirective).not.toHaveBeenCalled();
        expect((screen.getByTestId('directive-input') as HTMLTextAreaElement).value).toBe('');
    });

    it('sends an explicitly selected shelf verbatim, even when the question names another one', async () => {
        const { client } = await renderShell(<DirectiveBar selection={crossKind} />, rows(), [], {}, 'story_3');

        const select = screen.getByTestId('directive-knowledge-kind') as HTMLSelectElement;
        await act(async () => {
            fireEvent.change(select, { target: { value: 'characters' } });
        });
        expect(select.value).toBe('characters');

        await type(screen.getByTestId('directive-input'), 'Where is the drowned city?');
        await click(screen.getByTestId('directive-send'));

        // The selector is the Author's instruction, not a hint: the store forwards it untouched.
        expect(client.createKnowledgeRequest).toHaveBeenCalledTimes(1);
        expect(client.createKnowledgeRequest).toHaveBeenCalledWith({
            story_id: 'story_3',
            kind: 'characters',
            subject: 'Where is the drowned city?'
        });

        // T9 — A SUCCESSFUL MANUAL CHOICE IS NOT STICKY. The selector returns to Auto, and the next question is
        // inferred from its own words instead of silently reusing the previous shelf.
        expect(select.value).toBe('');
        await type(screen.getByTestId('directive-input'), 'Where is the drowned city?');
        await click(screen.getByTestId('directive-send'));

        expect(client.createKnowledgeRequest).toHaveBeenCalledTimes(2);
        expect(client.createKnowledgeRequest).toHaveBeenLastCalledWith({
            story_id: 'story_3',
            kind: 'locations',
            subject: 'Where is the drowned city?'
        });

        // A shelf pane never grows the selector: its kind already comes from the rail.
        const shelf = await renderShell(
            <DirectiveBar selection={{ panel: 'items' }} />,
            rows(),
            [],
            {},
            'story_3'
        );
        expect(shelf.container.querySelector('[data-testid="directive-knowledge-kind"]')).toBeNull();
    });

    it('posts nothing, keeps the question, and names the choice when the question is ambiguous', async () => {
        const { client, store } = await renderShell(
            <DirectiveBar selection={crossKind} />,
            rows(),
            [],
            {},
            'story_3'
        );

        await type(screen.getByTestId('directive-input'), 'Which character found the sword?');
        await click(screen.getByTestId('directive-send'));

        expect(client.createKnowledgeRequest).not.toHaveBeenCalled();
        expect(client.sendDirective).not.toHaveBeenCalled();
        expect((screen.getByTestId('directive-input') as HTMLTextAreaElement).value).toBe(
            'Which character found the sword?'
        );
        expect(store.getSnapshot().error).toBe(
            'a knowledge request has to name a shelf — choose Characters, Locations, Items, or Skills'
        );
    });

    // T9 — A REFUSED PRESS KEEPS THE MANUAL SHELF. Only success resets the selector to Auto; a route refusal has to
    // leave both the text and the chosen shelf ready for an immediate retry.
    it('keeps the explicit selection and the question when the request is refused', async () => {
        const refusal = new Error('a request for that subject is already open');
        const { client, store } = await renderShell(
            <DirectiveBar selection={crossKind} />,
            rows(),
            [],
            {
                createKnowledgeRequest: vi.fn(async () => {
                    throw refusal;
                })
            },
            'story_3'
        );

        const select = screen.getByTestId('directive-knowledge-kind') as HTMLSelectElement;
        await act(async () => {
            fireEvent.change(select, { target: { value: 'locations' } });
        });

        await type(screen.getByTestId('directive-input'), 'the harbour tide bell');
        await click(screen.getByTestId('directive-send'));

        expect(client.createKnowledgeRequest).toHaveBeenCalledWith({
            story_id: 'story_3',
            kind: 'locations',
            subject: 'the harbour tide bell'
        });
        expect(select.value).toBe('locations');
        expect((screen.getByTestId('directive-input') as HTMLTextAreaElement).value).toBe(
            'the harbour tide bell'
        );
        expect(store.getSnapshot().error).toBe('a request for that subject is already open');
    });
});

// ---------------------------------------------------------------------------
// SEED-ONE-PRESS (2026-11-30 / R4) — the composer steps aside when the Seed is the sentence.
// The defect was the affordance, not the wording: on a phrase's Seed row with nothing written in
// it yet, this bar looked like THAT input (a textarea under a "Plotlines → Seed → Editor" label)
// while the press that carries a Seed sits above it. So on a WITNESSED `phrase_started[key] ===
// false` the field is inert, the send is inert, Enter cannot reach the loop, and one line says
// where the Seed goes. An absent flag is not that answer — the last test pins the old send alive.
// ---------------------------------------------------------------------------
describe('DirectiveBar — a Seed leaf with nothing written in it yet (R4)', () => {
    const seedLeaf = { panel: 'summary' as const, ref: phraseSeedRef() };

    /** The bar over a Summary Seed leaf whose started flag is the given value (undefined = older payload). */
    async function onSeedLeaf(phraseStarted?: Record<string, boolean>) {
        const row = storyRow('story_3', { title: 'Second Death' });
        const view = storyView(row);
        // `phrase_started` is a TOP-LEVEL StoryView field (`api.ts:573`), so it rides the payload rather than
        // the `story` object — assigning it is how every other optional slice is set in these suites.
        if (phraseStarted !== undefined) {
            view.phrase_started = phraseStarted;
        }
        return renderShell(
            <DirectiveBar selection={seedLeaf} />,
            [row],
            [],
            { getStory: async () => view },
            'story_3'
        );
    }

    /** Enter on the field — the path a disabled control cannot prove, because it never sees a click. */
    async function pressEnter(element: HTMLElement) {
        await act(async () => {
            fireEvent.keyDown(element, { key: 'Enter' });
            await Promise.resolve();
            await Promise.resolve();
        });
    }

    it('inert field, inert send, and one line naming the field that does carry a Seed (R4)', async () => {
        await onSeedLeaf({ summary: false });

        const input = screen.getByTestId('directive-input') as HTMLTextAreaElement;
        expect(input.disabled).toBe(true);
        // The placeholder is the tell: the prompt this field normally offers is GONE, replaced by the
        // sentence that points at the control above. A reader cannot mistake the two boxes again.
        expect(input.getAttribute('placeholder')).toBe(
            'Write the Seed above and press Start — the Editor starts on it there.'
        );
        expect(screen.queryByPlaceholderText('Tell the Editor what to change…')).toBeNull();
        expect((screen.getByTestId('directive-send') as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByTestId('directive-seed-hint').textContent).toBe(
            'This phrase has no Seed yet: the field above its Start is where you write one, and the Editor begins from that press. This line directs a phrase that already exists.'
        );
    });

    it('refuses a directive typed into the inert field, and gives the line back (R4)', async () => {
        const { client } = await onSeedLeaf({ summary: false });

        await type(screen.getByTestId('directive-input'), 'kill the mentor in ch4');
        await pressEnter(screen.getByTestId('directive-input'));

        // No fake send (R2's rule for the whole flow): the loop never sees a sentence about a row it
        // has not created, and nothing is reported as working.
        expect(client.sendDirective).not.toHaveBeenCalled();
        // And the draft survives the refusal — swallowing a typed sentence is its own regression.
        expect((screen.getByTestId('directive-input') as HTMLTextAreaElement).value).toBe('kill the mentor in ch4');
    });

    it('keeps the old send for a Seed that is already written', async () => {
        const { client } = await onSeedLeaf({ summary: true });

        const input = screen.getByTestId('directive-input') as HTMLTextAreaElement;
        expect(input.disabled).toBe(false);
        expect(input.getAttribute('placeholder')).toBe('Tell the Editor what to change…');
        expect(screen.queryByTestId('directive-seed-hint')).toBeNull();

        await type(input, 'make the drowning colder');
        await pressEnter(input);

        // The refs are still the Seed branch's — none — because the loop reads the Seed as input.
        expect(client.sendDirective).toHaveBeenCalledTimes(1);
        expect(client.sendDirective).toHaveBeenCalledWith('story_3', 'make the drowning colder', []);
    });
});
