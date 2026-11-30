/**
 * state.phrase-catalog.test.ts — the STARTABLE PHRASE CATALOG in the store (R1).
 *
 * The create form's phrase selector, its "what will this book open on?" sentence and its start
 * control all read `snapshot.phraseCatalog`, and the shape of that slot is the whole contract:
 *
 *   - the catalog is the SERVER's list (`GET /phrases`), cached as-is — the store pre-filters
 *     nothing, because "pressable" is `starts_on_demand` and "starts on create" is
 *     `starts_on_create`, and a store that dropped the on-create row would take the Author's
 *     knowledge of what the book does with them out of the desk;
 *   - it is ONE global read, not one per book: a create has no story id to key it on yet;
 *   - `null` and `[]` are different facts and the form prints a different sentence for each —
 *     `null` is "the desk does not know" (never fetched, or the read failed) and `[]` is "this
 *     build offers no on-demand phrase". A 503 that committed `[]` would print the second
 *     sentence over the first, which is the honesty this suite pins;
 *   - a failure is CACHED (`phraseCatalogError`) and retriable: it never sticks over a later
 *     read that answers.
 */
import { describe, expect, it, vi } from 'vitest';

import { ApiError, type ApiClient, type PhraseBriefKind, type PhraseCatalogEntry, type PhraseSeedSource } from './api';
import { fakeHarness, storyRow } from './testing/shell-fakes';
import { PHRASE_CATALOG_ROWS } from './testing/product-values';

/**
 * The desk over one Story, with `GET /phrases` under the test's control. The fake is wrapped in
 * `vi.fn` by `fakeHarness`'s override path, so the call count is the read's own.
 */
function harness(overrides: { getPhraseCatalog?: ApiClient['getPhraseCatalog'] } = {}) {
    return fakeHarness([storyRow('s1', { title: 'Hollow Sea' })], [], {
        getPhraseCatalog: vi.fn(overrides.getPhraseCatalog ?? (async () => PHRASE_CATALOG_ROWS))
    });
}

/** The catalog read's calls, one entry per request. */
function catalogCalls(client: ApiClient): number {
    return (client.getPhraseCatalog as unknown as { mock: { calls: unknown[][] } }).mock.calls.length;
}

/**
 * The stream handler is synchronous and the refresh it starts is not, so a test that boots the desk
 * has to let the chain settle. Two macrotask turns cover the client's own awaits without reaching any
 * timer this store owns.
 */
async function flush(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('the store — the phrase catalog (R1)', () => {
    it('caches the catalog exactly as the Server ordered it, with both start flags intact', async () => {
        const { client, store } = harness();

        await store.reload();

        // The selector's order IS the catalog's order, and the store re-sorts nothing: a future kind
        // reaches the form in the place the server put it.
        expect(store.getSnapshot().phraseCatalog).toEqual(PHRASE_CATALOG_ROWS);
        expect(
            (store.getSnapshot().phraseCatalog ?? []).map((row) => [
                row.key,
                row.starts_on_create,
                row.starts_on_demand
            ])
        ).toEqual([
            // T6 (2026-11-28) — the mirror gains PHRASE ③, and the two flags are the pins: `starts_on_create:false`
            // (a create cannot start a phrase whose Seed is a phrase that has not run yet) and
            // `starts_on_demand:true` (the plotlines accept opens it, and the desk's Open card is the edge-case arm).
            ['summary', true, false],
            ['plotlines', false, true],
            ['narrative', false, true]
        ]);
        expect(store.getSnapshot().phraseCatalogError).toBeNull();
        expect(catalogCalls(client)).toBe(1);
    });

    it("reads the catalog when the desk boots, so the form never fills in under the Author's hand", async () => {
        const { client, store } = harness();

        // `start()` is first paint: the home desk IS the create form for an Author with no Story open,
        // and a selector that arrives after the paint is a control that moves under a hand already on it.
        store.start();
        await flush();

        expect(catalogCalls(client)).toBe(1);
        // T6 (2026-11-28) — the mirror's third row is part of the same read; the promise this test pins is that the
        // boot read answers with EVERY kind the server offers, in the server's order.
        expect(store.getSnapshot().phraseCatalog?.map((row) => row.key)).toEqual(['summary', 'plotlines', 'narrative']);
        // The boot read is global, so it happens with no Story open at all.
        expect(store.getSnapshot().activeStoryId).toBeNull();
    });

    it('asks once for the whole desk: opening a Story adds no catalog read', async () => {
        const { client, store } = harness();

        await store.reload();
        await store.openStory('s1');
        await store.reload();

        // The catalog is a capability list, not a per-book projection: `POST /stories` takes a catalog
        // key on a book that does not exist yet, so nothing about it depends on which Story is open.
        // (The second reload is the desk's own reload, which is allowed to re-read; see the next case.)
        expect(catalogCalls(client)).toBe(2);
        expect(store.getSnapshot().phraseCatalog).toEqual(PHRASE_CATALOG_ROWS);
    });

    it('re-reads on reload, so a phrase kind the server turns on mid-session reaches the form', async () => {
        let rows: PhraseCatalogEntry[] = PHRASE_CATALOG_ROWS.slice(0, 1);
        const { client, store } = harness({ getPhraseCatalog: async () => rows });

        await store.reload();
        expect(store.getSnapshot().phraseCatalog?.map((row) => row.key)).toEqual(['summary']);

        rows = PHRASE_CATALOG_ROWS;
        await store.reload();

        // The cache is a mirror, not a memory: the desk shows what the server offers NOW, including a
        // kind that was not enabled when the desk booted.
        // T6 — three kinds, and the assertion is the same one: the cache is a mirror, so a kind the server turns on
        // mid-session reaches the form on the next read without the desk remembering the old list.
        expect(store.getSnapshot().phraseCatalog?.map((row) => row.key)).toEqual(['summary', 'plotlines', 'narrative']);
        expect(catalogCalls(client)).toBe(2);
    });

    it("keeps the slot unknown and caches the route's own sentence when the read fails", async () => {
        const { store } = harness({
            getPhraseCatalog: async () => {
                throw new ApiError(503, 'the phrase catalog is unavailable');
            }
        });

        await store.reload();

        // ABSENT, NOT EMPTY: the read did not answer, so the form must say "the desk cannot tell what a
        // book can open on" rather than "this build starts nothing on demand".
        expect(store.getSnapshot().phraseCatalog).toBeNull();
        expect(store.getSnapshot().phraseCatalogError).toBe('the phrase catalog is unavailable');
        // The server's sentence travels on the shell's strip too, verbatim (L-13) — the desk adds nothing.
        expect(store.getSnapshot().error).toBe('the phrase catalog is unavailable');
        // A failed catalog read never took the rest of the desk with it.
        expect(store.getSnapshot().stories.map((row) => row.id)).toEqual(['s1']);
    });

    it('treats an empty catalog as a legal answer, and still tells it apart from a failure', async () => {
        let failure = false;
        const { store } = harness({
            getPhraseCatalog: async () => {
                if (failure) throw new ApiError(503, 'the phrase catalog is unavailable');

                return [];
            }
        });

        await store.reload();

        // `[]` means this build offers no startable phrase — a fact about the server, and the one case
        // where an empty list is the whole answer.
        expect(store.getSnapshot().phraseCatalog).toEqual([]);
        expect(store.getSnapshot().phraseCatalogError).toBeNull();

        failure = true;
        await store.reload();

        // The failure does NOT leave the stale `[]` in the slot: the desk would otherwise keep claiming
        // "this build starts nothing" through an outage that has no opinion about it.
        expect(store.getSnapshot().phraseCatalog).toBeNull();
        expect(store.getSnapshot().phraseCatalogError).toBe('the phrase catalog is unavailable');
    });

    it('clears the cached refusal as soon as a later read answers', async () => {
        let failure = true;
        const { store } = harness({
            getPhraseCatalog: async () => {
                if (failure) throw new ApiError(503, 'the phrase catalog is unavailable');

                return PHRASE_CATALOG_ROWS;
            }
        });

        await store.reload();
        expect(store.getSnapshot().phraseCatalog).toBeNull();

        failure = false;
        await store.reload();

        expect(store.getSnapshot().phraseCatalog).toEqual(PHRASE_CATALOG_ROWS);
        expect(store.getSnapshot().phraseCatalogError).toBeNull();
    });

    it("hands a create the phrase key the form chose, and re-reads that phrase's own rows", async () => {
        const { client, store } = harness();

        await store.reload();

        await store.createStory({ title: 'Hollow Sea', idea: 'A smuggler pays the tide.', start_phrase: 'plotlines' });

        const snapshot = store.getSnapshot();

        // The created book becomes THE story, and the phrase the create started is read on its own key —
        // the pane's Seed (R3) comes from that read, which the rail has not asked for on a one-frame-old book.
        expect(snapshot.activeStoryId).toBe('story_new');
        expect(snapshot.phraseDetails.story_new).toBeDefined();
        // The landing hint is the shell's to spend, so the store keeps it until the frame proves the start.
        expect(snapshot.phraseLanding).toEqual({ story_id: 'story_new', phrase_key: 'plotlines' });
        expect(store.takePhraseLanding()).toEqual({ story_id: 'story_new', phrase_key: 'plotlines' });
        expect(store.takePhraseLanding()).toBeNull();
        // The key the FORM picked is the key the read is addressed with — not a default the store
        // invented, and not the Summary the rail would otherwise open.
        expect(
            (client.getPhraseDetail as unknown as { mock: { calls: unknown[][] } }).mock.calls.map((call) => [
                call[0],
                call[1]
            ])
        ).toEqual([['story_new', 'plotlines']]);
    });
});

// ---------------------------------------------------------------------------
// T9 (2026-11-28) — THE NARRATIVE MIRROR ROW IS THE SERVER'S ROW, not the desk's guess
//
// WHY THIS SUITE EXISTS. `testing/product-values.ts:PHRASE_CATALOG_ROWS` is the fakes' answer to
// `GET /phrases`, and every other suite in the desk pins against THAT list — so a pin that reads the list back
// cannot catch the list itself drifting. T6 therefore labelled the two fields it could not know
// (`brief_kind`, `seed_source`) as placeholders, and T9 re-synced them once the server's narrative kind landed
// (`packages/underload/storyline/src/shared/phrase.ts`, read-only). The row is spelled as a LITERAL below, so the
// day someone edits the mirror away from the wire, this file is the one that fails.
//
// WHAT THE TWO WIDENED WORDS MEAN, because the desk's copy leans on them and a future reader will ask:
//   · `brief_kind:'none'` — Phrase ③ has NO structuring pass. The chapter SET is Phrase ②'s accepted decision, and
//     a second structuring seat here would re-author `summaries.chapter_count` (D-3b). It is catalog DATA, not an
//     absent field: the seat lookup reads this field, not a phrase-name branch.
//   · `seed_source:'derived'` — the SERVER composes this phrase's Seed at the Start (the compiled Summary plus every
//     chapter's heading, beats and guardrails, `server/phrase/narrative.ts:narrativeSeedOf`). That is the DEFAULT arm,
//     and since S3 (2026-11-29) it is all this field says: `routes.ts` takes `source:'custom'` and `source:'phrase'`
//     on a derived definition exactly as on a `'supplied'` one, and only a press that names no arm reads the
//     definition. The desk therefore uses it to title the default press — never to decide which Seed arms exist.
// THE ROW VOCABULARY STAYS SEPARATE from `PhraseDetailView.seed_source` (`'custom' | 'compiled'` provenance,
// `types.ts:1416`) — do not read one through the other.
// ---------------------------------------------------------------------------

/**
 * The wire's narrative row, spelled out here (NOT read from the mirror) so the mirror has something fixed to
 * match. `description` is the server's sentence copied VERBATIM — curly apostrophes, the circled two, the section
 * sign and the backticks around `chapters` all included, because the desk renders it as the selector's sub-label.
 */
const NARRATIVE_WIRE_ROW: PhraseCatalogEntry = {
    key: 'narrative',
    title: 'Narrative Phrase',
    description:
        'The book’s prose, one entry per chapter: each entry is that chapter’s finished Markdown, drafted beat for beat against the contract Phrase ② settled and verified against it, and the `chapters` rows are the mirror the loop and §4.4 already read.',
    order: 3,
    enabled: true,
    starts_on_demand: true,
    starts_on_create: false,
    entry_policy: 'chapter_entries',
    brief_kind: 'none',
    seed_source: 'derived',
    enters_phase: 'chapters'
};

describe("the phrase catalog — the narrative mirror row is the server's row, field for field (T9)", () => {
    it('matches the wire row exactly: title, description, order, both start flags, and the two fields T6 guessed', () => {
        const mirror = PHRASE_CATALOG_ROWS.find((row) => row.key === 'narrative');

        // ONE `toEqual` over the whole row: a field that drifts — a reworded description, a flipped flag, a
        // placeholder that came back — fails here with the diff to read, instead of quietly changing what the
        // create form tells the Author the book will open on.
        expect(mirror).toEqual(NARRATIVE_WIRE_ROW);
    });

    it("spells the two fields with the wire's words, and not with the placeholders T6 had to guess", () => {
        const mirror = PHRASE_CATALOG_ROWS.find((row) => row.key === 'narrative')!;

        // `plotline_brief` was the guess ("prose expands chapter contracts, so it must be the chapter-shaped brief").
        // The server's answer is that this phrase has NO brief to structure at all.
        expect(mirror.brief_kind).toBe('none');
        expect(mirror.brief_kind).not.toBe('plotline_brief');
        // `supplied` was the guess ("the accept hands the contracts to the Start"). The server COMPOSES the Seed —
        // the caller hands in nothing — and that is also what makes `source:'custom'` illegal at this verb.
        expect(mirror.seed_source).toBe('derived');
        expect(mirror.seed_source).not.toBe('supplied');
    });

    it('carries the wire vocabulary in the desk types, so a row with the new words is a typed row and not a cast', () => {
        // THE UNION IS THE CONTRACT. `getPhraseCatalog` answers these values at runtime, so a desk union that
        // stopped at two words would force every consumer to cast the row; the widened unions carry them
        // additively, and these two literals are the compile-time lock on that (removing a word from `api.ts`
        // turns this line into a type error, while the `toEqual` keeps the runtime order pinned too).
        const briefKinds: PhraseBriefKind[] = ['seed_brief', 'plotline_brief', 'none'];
        const seedSources: PhraseSeedSource[] = ['story_idea', 'supplied', 'derived'];

        expect(briefKinds).toEqual(['seed_brief', 'plotline_brief', 'none']);
        expect(seedSources).toEqual(['story_idea', 'supplied', 'derived']);
        // The mirror row's own words are members of the widened unions (a literal assignment is checked at
        // compile time; this keeps the fact visible to a reader of the diff).
        expect([NARRATIVE_WIRE_ROW.brief_kind, NARRATIVE_WIRE_ROW.seed_source]).toEqual(['none', 'derived']);
    });

    it('commits a row answering `none`/`derived` unchanged: the store normalizes no wire word', async () => {
        // THE OTHER HALF OF THE CONTRACT. The desk renders `brief_kind`/`seed_source` off the cached row, so a
        // store that defaulted one ("an unknown brief kind must be a brief") would put words on screen that the
        // server never said. The row handed in here is written in this test, not read from the mirror, so the
        // assertion below cannot be satisfied by the mirror agreeing with itself.
        const { store } = harness({ getPhraseCatalog: async () => [{ ...NARRATIVE_WIRE_ROW }] });

        await store.reload();

        expect(store.getSnapshot().phraseCatalog).toEqual([NARRATIVE_WIRE_ROW]);
        expect(store.getSnapshot().phraseCatalog?.[0].brief_kind).toBe('none');
        expect(store.getSnapshot().phraseCatalog?.[0].seed_source).toBe('derived');
    });
});

// ---------------------------------------------------------------------------
// T13/F7 (2026-11-28) — THE PLOTLINES MIRROR ROW GETS THE SAME PROBE, because it was THIS
// row that had drifted. The independent review found `testing/product-values.ts` rendering
// the Phrase-② description with curly apostrophes (`book\u2019s`, `chapter\u2019s`) where the server's row spells
// both with a straight one (`packages/underload/storyline/src/shared/phrase.ts:421`), and the create form was
// therefore showing the Author a sentence the wire never sends. The row is spelled out below — read off the
// read-only server package, STRAIGHT apostrophes, em-dashes and the backticked `plotlines` included — so the
// mirror cannot drift again without this file failing. The same probe already covers the narrative row above (T9);
// the summary row and this one are now byte-checked against the server by the scan in the desk's Temp scratch, and
// this is the pin that keeps the result.
// ---------------------------------------------------------------------------

/** The wire's plotlines row, spelled out HERE (not read from the mirror) so the mirror has something fixed to match. */
const PLOTLINES_WIRE_ROW: PhraseCatalogEntry = {
    key: 'plotlines',
    title: 'Plotlines Phrase',
    // Double-quoted on purpose: the server's own apostrophes are STRAIGHT, and a single-quoted literal would have
    // to escape them into invisibility, which is how the curly ones got in unnoticed.
    description:
        "The book's chapter contracts, one entry per chapter: each entry holds that chapter's precise plotpoints — the beats it has to deliver, in order, and the guardrails that have to happen exactly as stated (lines, thoughts, events), owner written inline — and the `plotlines` rows are the mirror the loop already reads.",
    order: 2,
    enabled: true,
    starts_on_demand: true,
    starts_on_create: false,
    entry_policy: 'chapter_entries',
    brief_kind: 'plotline_brief',
    seed_source: 'supplied',
    enters_phase: 'plotlines'
};

describe('the phrase catalog — the plotlines mirror row is the server’s row, byte for byte (T13/F7)', () => {
    it('matches the wire row exactly: title, description, order, both start flags and the three catalog words', () => {
        const mirror = PHRASE_CATALOG_ROWS.find((row) => row.key === 'plotlines');

        // ONE `toEqual` over the whole row, the same shape as the narrative probe: a field that drifts fails here
        // with the diff to read, instead of quietly changing what the create form offers the Author.
        expect(mirror).toEqual(PLOTLINES_WIRE_ROW);
    });

    it('spells the description with the server’s STRAIGHT apostrophes — the exact byte the mirror got wrong', () => {
        const mirror = PHRASE_CATALOG_ROWS.find((row) => row.key === 'plotlines')!;

        expect(mirror.description).toContain("The book's chapter contracts");
        expect(mirror.description).toContain("each entry holds that chapter's precise plotpoints");
        // THE REGRESSION, pinned as an absence: a curly apostrophe anywhere in this sentence is a byte the server
        // does not emit, and it is invisible in a diff that only looks at the words.
        expect(mirror.description).not.toContain('\u2019');
        expect(mirror.description.includes('\u2019')).toBe(false);
        // The length is the byte budget the selector's sub-label renders: 315 characters, of which the only
        // non-ASCII ones are the two em-dashes the server itself writes.
        expect(mirror.description.length).toBe(315);
        expect(mirror.description === PLOTLINES_WIRE_ROW.description).toBe(true);
    });
});
