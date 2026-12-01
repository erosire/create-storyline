// T2 (2026-11-28) + WORKSPACE (2026-11-29) — THE BINDING LAYER'S KNOWLEDGE CONTRACT: the one verb whose scope
// travels in the BODY.
//
// `shell-binding.ts` exists because panes speak local shapes and routes speak wire shapes, and almost every
// binding in it fills in the workspace the shell is standing on (`scopeOf`). The knowledge request used to be the
// deliberate exception — `/knowledge/requests` has no Story in its path, so the desk treated the surface as
// host-wide. Knowledge is a WORKSPACE's now: the entry lands in the workspace the Author opened and dies with it,
// so this binding fills the scope in like every neighbour does, and the pin here is WHERE it goes — the top-level
// `story_id` of the BODY, never a path segment. A future edit that dropped the scope would compile, pass every pane
// test, and POST a body the route turns down: since S4 (2026-11-29) the scope is REQUIRED, and a request that names
// no workspace is a 400 that writes no row — the desk used to justify the field by the server's retired fallback
// ("the lowest-id open Story takes it"), which was already another book than the one on screen. A future edit that
// reached for `storyPath(...)` would put the row back under one Story and break the workspace read the pane is
// standing on.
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
            // T19 — the canonical row requires `origin` and both projected read flags. This harness has exactly
            // one open Story, which is what the create route binds (`routes.ts:2114`); the queue row is armed
            // only by that book's sweep, so `work_item_ref` is omitted rather than invented as null.
            origin: 'author' as const,
            story_id: 'story_1',
            entry_missing: false,
            target_missing: false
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

describe('shell-binding — a knowledge request carries its workspace in the body (T2, R6, W-DESK)', () => {
    it('trims the subject, drops a blank brief, scopes the body to the shell, and forwards the rest unchanged', async () => {
        const { client, actions } = await bound();

        await actions.requestKnowledge?.({ kind: 'items', subject: '  the harbour tide bell  ', brief: '   ' });

        // EXACTLY the keys the route validates — the workspace first, then trimmed subject, no `brief` at all
        // (the whitespace-only one is dropped, not sent as `''`), and no invented `story`/`workspace` key.
        expect(posted(client)).toEqual([{ story_id: 'story_1', kind: 'items', subject: 'the harbour tide bell' }]);
    });

    // THE CONTRAST THAT MAKES THE RULE CHECKABLE. Both verbs are addressed to the workspace on screen; they
    // differ in WHERE the scope sits, and that difference is the wire contract. Pinning the pair in one test is
    // what stops a future edit from "fixing" the odd one out in either direction.
    it('scopes the request through the body while the directive beside it scopes through its path', async () => {
        const { client, actions } = await bound();

        await actions.requestKnowledge?.({ kind: 'locations', subject: 'the sealed stack' });
        await actions.sendDirective?.('story_1', 'open the stack', []);

        expect(posted(client)).toEqual([{ story_id: 'story_1', kind: 'locations', subject: 'the sealed stack' }]);
        // The directive is the story-scoped route: the book is an ARGUMENT, and it never appears in this body.
        expect((client.sendDirective as unknown as { mock: { calls: unknown[][] } }).mock.calls).toEqual([
            ['story_1', 'open the stack', []]
        ]);
        // KEY ORDER IS PART OF THE PIN: the scope leads the body, so a caller that spreads its own keys after it
        // cannot accidentally shadow the workspace with a stale id.
        expect(Object.keys(posted(client)[0])).toEqual(['story_id', 'kind', 'subject']);
    });

    // THE SHELL WINS THE SCOPE. The pane is inside a workspace, and a row left over from another book can still
    // hand the binding an id (a rail selection, a restored frame). The scope names the workspace the ANSWER lives
    // in, so a body that trusted the caller would file research in a book the Author is not looking at — and since
    // S4 (2026-11-29) a body that named nothing at all would be refused outright (400) rather than guessed for.
    // Overwriting with `scopeOf()` is what keeps the pending row visible in the pane the press came from.
    it('overwrites a caller-supplied scope with the workspace the shell is standing in', async () => {
        const { client, actions } = await bound();

        await actions.requestKnowledge?.({ story_id: 'story_other', kind: 'items', subject: 'the tide bell' });

        expect(posted(client)).toEqual([{ story_id: 'story_1', kind: 'items', subject: 'the tide bell' }]);
    });

    it('names a dead press instead of POSTing an empty subject', async () => {
        const { client, actions } = await bound();

        // The three shapes a pane can hand over with nothing in them: empty, whitespace, and no subject at all.
        // The last one is CAST, not spelled: `subject` is REQUIRED on the wire (`story-contract.ts` keeps it that
        // way), so this case is about the JS-level shape a sloppy caller produces, and the cast is what stops the
        // compiler from answering the question for us.
        const deadPresses: (KnowledgeRequestInput | undefined)[] = [
            { story_id: 'story_1', kind: 'characters', subject: '' },
            { story_id: 'story_1', kind: 'characters', subject: '   ' },
            { story_id: 'story_1', kind: 'characters' } as KnowledgeRequestInput,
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

    // T11 — AN ENTITY ASK CARRIES THE ROW ID SEPARATELY FROM THE AUTHORED SUBJECT. The body keeps the
    // text the Author typed and adds the exact target only when the caller proves one; a shelf-level
    // ask omits the key, so the two presses stay distinguishable on the wire.
    it('forwards target_id for an entity ask and omits it for a category-only ask', async () => {
        const { client, actions } = await bound();

        await actions.requestKnowledge?.({
            kind: 'items',
            subject: '  what the bell signals  ',
            target_id: '  kn-item-bell  '
        });
        await actions.requestKnowledge?.({ kind: 'items', subject: 'another tide bell', target_id: '   ' });

        expect(posted(client)).toEqual([
            {
                story_id: 'story_1',
                kind: 'items',
                subject: 'what the bell signals',
                target_id: 'kn-item-bell'
            },
            { story_id: 'story_1', kind: 'items', subject: 'another tide bell' }
        ]);
    });

    it('deletes one entry with the pinned (storyId, kind, id, rev) shape', async () => {
        const { client, store } = await bound();
        const actions = shellActions(store, 'story_1');

        const deleted = await actions.deleteKnowledge?.('story_1', 'skills', 'kn-skill-indexing', 3);

        expect(deleted).toEqual({ ok: true, deleted: 'kn-skill-indexing' });
        expect((client.deleteKnowledge as unknown as { mock: { calls: unknown[][] } }).mock.calls).toEqual([
            ['story_1', 'skills', 'kn-skill-indexing', 3]
        ]);
    });

    it('names a dead delete press instead of dialling an undefined address', async () => {
        const { client, actions } = await bound();

        expect(await actions.deleteKnowledge?.(undefined, 'items', undefined)).toEqual({
            ok: false,
            error: 'a knowledge delete needs a shelf and an entry id'
        });
        expect((client.deleteKnowledge as unknown as { mock: { calls: unknown[][] } }).mock.calls).toEqual([]);
    });

    // R3 (2026-12-01) — A MISSING KIND IS PASSED THROUGH, NOT DEFAULTED. The old binding filled `characters` into
    // every subject-only press, which is how a general location question landed on the Characters shelf. Now the
    // store infers the kind from the question, and this binding only omits the key; the POST still carries the
    // canonical wire kind and the shell scope.
    it('infers a missing kind from the question instead of defaulting the first shelf', async () => {
        const { client, actions } = await bound();

        await actions.requestKnowledge?.({ subject: 'the salt road' });

        expect(posted(client)).toEqual([{ story_id: 'story_1', kind: 'locations', subject: 'the salt road' }]);
    });

    // R3 — AN EXPLICIT KIND BEATS THE QUESTION'S CUES. The binding forwards the shelf the caller chose unchanged,
    // even when the subject names another shelf, because the Author's selection is not a hint to classify over.
    it('forwards an explicit kind verbatim even when the subject names another shelf', async () => {
        const { client, actions } = await bound();

        await actions.requestKnowledge?.({ kind: 'characters', subject: 'the sword on the wall' });

        expect(posted(client)).toEqual([
            { story_id: 'story_1', kind: 'characters', subject: 'the sword on the wall' }
        ]);
    });

    // R3 — AN AMBIGUOUS QUESTION FILES NOTHING. A character's sword is both shelves, so the store refuses before
    // the wire and commits the choice the Author has to make; the shell's one error line carries it.
    it('files no request and names the choice when the question names two shelves', async () => {
        const { client, actions, store } = await bound();

        const created = await actions.requestKnowledge?.({ subject: 'which character found the sword?' });

        expect(created).toBeNull();
        expect(posted(client)).toEqual([]);
        expect(store.getSnapshot().error).toBe(
            'a knowledge request has to name a shelf — choose Characters, Locations, Items, or Skills'
        );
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
