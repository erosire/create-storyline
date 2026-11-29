// T2 (2026-11-28) — THE BINDING LAYER'S KNOWLEDGE CONTRACT: the one verb on the desk that takes NO Story.
//
// `shell-binding.ts` exists because panes speak local shapes and routes speak wire shapes, and almost every
// binding in it fills in the Story the shell is standing on (`scopeOf`). The knowledge request is the deliberate
// exception, and this file is where that exception is pinned: the pane is inside a book, the button looks like a
// book-level action, and a future edit that "helpfully" scoped the request would compile, pass every pane test,
// and put the row back under one Story — which is the product decision T2 removes.
//
// The second pin is the dead press. A blank subject cannot become a request the Researcher can act on, so the
// desk names it client-side (L-13) instead of POSTing an empty subject and reporting a server refusal.
import { describe, expect, it, vi } from 'vitest';
import { shellActions, storyViewData } from './shell-binding';
import { fakeHarness, storyRow, storyView } from './testing/shell-fakes';
import type { KnowledgeRequestInput } from './api';

/** The desk bound to one open Story, with every route counted. */
async function bound() {
    const harness = fakeHarness([storyRow('story_1')], [], {
        getStory: vi.fn(async () => storyView(storyRow('story_1'))),
        createKnowledgeRequest: vi.fn(async (input: KnowledgeRequestInput) => ({
            id: 'kreq_new',
            rev: 1,
            created_at: '2026-11-09T10:00:00.000Z',
            updated_at: '2026-11-09T10:00:00.000Z',
            kind: input.kind,
            subject: input.subject,
            ...(input.brief === undefined ? {} : { brief: input.brief }),
            // T4 (AC0) — canonical row: `status`, no requester field.
            status: 'pending' as const,
            // D5 (2026-11-29) — the mirror requires the binding pair. This harness has exactly one open Story,
            // which is what the create route binds (`routes.ts:2114`), and the queue row is armed only by that
            // book's sweep — so the fake answers the book and a literal `null`, the way the route does.
            story_id: 'story_1',
            work_item_ref: null
        })),
        // The route emits a Story row; the fake answers with one so this file's fakes match the wire even though
        // no case here presses a directive.
        sendDirective: vi.fn(async (id: string) => storyRow(id))
    });

    await harness.store.openStory('story_1');

    return { ...harness, actions: shellActions(harness.store, 'story_1') };
}

/** The POST bodies the binding put on the wire, in order. */
function posted(client: Awaited<ReturnType<typeof bound>>['client']): KnowledgeRequestInput[] {
    return (client.createKnowledgeRequest as unknown as { mock: { calls: [KnowledgeRequestInput][] } }).mock.calls.map(
        ([input]) => input
    );
}

describe('shell-binding — a knowledge request carries no Story (T2, R6)', () => {
    it('trims the subject, drops a blank brief, and forwards the wire body unchanged', async () => {
        const { client, actions } = await bound();

        await actions.requestKnowledge?.({ kind: 'items', subject: '  the harbour tide bell  ', brief: '   ' });

        // EXACTLY the keys the route validates — trimmed subject, no `brief` at all (the whitespace-only one is
        // dropped, not sent as `''`), and no `story_id`/`story` key the binding invented.
        expect(posted(client)).toEqual([{ kind: 'items', subject: 'the harbour tide bell' }]);
    });

    // THE CONTRAST THAT MAKES THE RULE CHECKABLE. Every neighbour of this binding fills the shell's scope; this
    // one must not. Pinning the pair in one test is what stops a future edit from "fixing" the odd one out.
    it('sends no Story scope, while the directive beside it does', async () => {
        const { client, actions } = await bound();

        await actions.requestKnowledge?.({ kind: 'locations', subject: 'the sealed stack' });
        await actions.sendDirective?.('story_1', 'open the stack', []);

        expect(posted(client)).toEqual([{ kind: 'locations', subject: 'the sealed stack' }]);
        // The directive is the story-scoped route: it carries the book, and the request never does.
        expect((client.sendDirective as unknown as { mock: { calls: unknown[][] } }).mock.calls).toEqual([
            ['story_1', 'open the stack', []]
        ]);
        expect(Object.keys(posted(client)[0])).toEqual(['kind', 'subject']);
    });

    it('names a dead press instead of POSTing an empty subject', async () => {
        const { client, actions } = await bound();

        // The three shapes a pane can hand over with nothing in them: empty, whitespace, and no subject at all.
        // The last one is CAST, not spelled: `subject` is REQUIRED on the wire (`story-contract.ts` keeps it that
        // way), so this case is about the JS-level shape a sloppy caller produces, and the cast is what stops the
        // compiler from answering the question for us.
        const deadPresses: (KnowledgeRequestInput | undefined)[] = [
            { kind: 'characters', subject: '' },
            { kind: 'characters', subject: '   ' },
            { kind: 'characters' } as KnowledgeRequestInput,
            // And the caller that hands over nothing at all, which the pane's own guard never emits.
            undefined
        ];
        for (const input of deadPresses) {
            await expect(actions.requestKnowledge?.(input)).rejects.toThrow(
                'a knowledge request has to name a subject'
            );
        }

        // Four presses, zero flights: the Author is not charged a round trip for a question with no subject,
        // and the Researcher is not sent a row it cannot work.
        expect(posted(client)).toEqual([]);
    });

    it('defaults the kind when a caller names only a subject', async () => {
        const { client, actions } = await bound();

        // The pane always names a kind (its selector is defaulted to the subdirectory); this is the tolerant
        // shape for any other caller, and the default is the section's first kind rather than a guess at a story.
        // CAST, not spelled: the contract requires a `kind` because the route validates one, so this case is the
        // runtime tolerance for a caller that skips it — which is exactly what the binding's default is for.
        await actions.requestKnowledge?.({ subject: 'the salt road' } as KnowledgeRequestInput);

        expect(posted(client)).toEqual([{ kind: 'characters', subject: 'the salt road' }]);
    });
});

describe('shell-binding — the Story frame carries no knowledge slice (T2, R1)', () => {
    it('assembles the desk story frame without `cast` and without a knowledge field', () => {
        const rail = storyViewData(storyView(storyRow('story_1')), []);

        // `cast` is retired with the collection, so the frame cannot grow it back; and the WORKSPACE rows are not
        // in the per-Story frame either — they arrive as their own prop (`StoryView.tsx`'s `knowledge`).
        expect(Object.keys(rail)).not.toContain('cast');
        expect(Object.keys(rail)).not.toContain('knowledge');
        // The frame is still the Story's own projection — the sections that really are per-book all stayed, so
        // the two absences above are a removal and not a frame that stopped assembling. These are typed reads, so
        // a renamed field fails to compile rather than passing a string check.
        expect(rail.story.id).toBe('story_1');
        expect(rail.chapters).toBeDefined();
        expect(rail.goal).toBeDefined();
        expect(rail.ideas).toBeDefined();
    });
});
