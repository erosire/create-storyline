/**
 * Deterministic fixtures for the story-surface tests (spec §6 / §10, W10–W13).
 *
 * WHY THE CLOCK IS FIXED: elapsed time, staleness and "last change" all render from timestamps,
 * and a test may not assert a value it has to compute at runtime (S-6 shows elapsed; a test that
 * reads `new Date()` has no answer to compare against). `NOW` is a frozen instant and every
 * fixture timestamp is an offset from it, so `formatElapsed(run.started_at, run.ended_at, NOW)`
 * has ONE value a reader can verify by eye.
 *
 * WHAT THE FIXTURE STATE IS (each piece exists to pin one spec rule):
 *   - Story at phase ③, `pending / idea_selection`, both lower locks signed (L-31's precondition).
 *   - Four chapters, one per activity group (decision 0/5): contested (c2), awaiting a fix (c4),
 *     drafting (c3, and with no plotline — C-1), clean (c1).
 *   - Three Ideas open in phase ③ (so the lock gate has a reason, L-7a), one of them a repeat of a
 *     decided Idea (D-32) and one verified (D-27's ordering).
 *   - Two competing drafts on c2 (D-23's gate) plus a Summary unit (U-13's standalone pane), and the
 *     §4.9 verdict rows that judge them — per-draft for one (U-13/D-21), unit-targeted only for the
 *     other, so both the populated and the "no verdicts yet" branch of the pane have real data.
 *   - One live writer run and one torn-down editor run (U-7's row set, S-3's end reason,
 *     U-17's "runs the pause stopped" count).
 *
 * `fixtureActions()` records every call, so a test asserts the EXACT route arguments a click
 * produced (U-16's button, D-35's dial, G-1's ops) rather than "something happened".
 */
import type {
    Chapter,
    Criterion,
    Finding,
    Idea,
    LedgerEntry,
    Plotline,
    Proposal,
    Revision,
    Run,
    Story,
    Summary,
    Template,
    Verdict,
    // T2 (2026-11-28) — the workspace knowledge records (see `fixtureKnowledgeEntries`). `CastMember` is gone
    // with the `cast` collection it mirrored, so no fixture here pretends a Story owns its people.
    KnowledgeImportance,
    WorkspaceKnowledgeCategory,
    WorkspaceKnowledgeEntry,
    WorkspaceKnowledgeField,
    WorkspaceKnowledgeLink,
    WorkspaceKnowledgeRequest,
    WorkspaceKnowledgeRequestState
} from '../../types';
import type {
    GoalSurface,
    // B4 (2026-12-02) — the clean-version read the Seed picker renders and the start form's second select lists.
    PhraseCleanVersion,
    PhraseVersionsResult,
    PhraseFindingRow,
    PhraseGroupRow,
    PhraseGroupScore,
    PhraseRevisionRow,
    PhraseTaskRow,
    PhraseView,
    // T13/F4 — the narrative crew rows carry the crew listing's phrase attribution, so the fixture states them as
    // the projected row (`api.ts:ProjectedRun`), which is the row type `CrewPanel` takes.
    ProjectedRun,
    // R7 — the stub's cleanup answer is a wire value, so the fixture states it as one (see `fixtureActions`).
    SeedCleanupProposal,
    // T2 — the workspace knowledge read and the frame the panes take, both wire shapes (`api.ts`).
    WorkspaceKnowledgeFrame,
    WorkspaceKnowledgeSurface,
    // T2 — the request PRESS the `fixtureActions` stub records, so the fixture asserts the body the form sent.
    // C7 (2026-11-29) — the PRESS, not the wire body: the pane sends the question and the shell adds the workspace,
    // and `api.ts` now keeps those two shapes apart.
    KnowledgeRequestPress,
    // S2 (2026-11-29) - the rail's TREE rows. The fixture states them as the wire row (`api.ts:PhraseInstanceRow`)
    // because the rail renders `label` VERBATIM: a test that pinned a reshaped object would be pinning the desk's
    // invention rather than the string the projection sends.
    PhraseInstanceRow
} from '../api';
// R3 (2026-12-01) — the request stub answers a WIRE row, which requires a kind, while a press may now omit one.
// It resolves the missing kind with the same pure resolver the store uses, so the fixture cannot silently
// reintroduce the old `characters` default the production path retired.
import { knowledgeKindFromQuestion } from '../knowledge-request-kind';
// R6 — the five Summary groups come from the catalog module, not from a copy: the rail, the panes and these
// fixtures all read the same product data, so a test cannot pin a group set the server does not send (R1).
// R7 — the stub's `source_hash` is the same 8 hex digits the server journals for these bytes
// (`shared/seed-hash.ts`), so a card that compares a proposal against the draft it was computed over is testing
// its real comparison here rather than one against an invented digest.
import {
    DEFAULT_SUMMARY_CRITICS,
    criterionById,
    fixtureVocabulary,
    orderedPhraseGroupDefinitions,
    // S2 (2026-11-29) - the single-branch book's rows, which `fixturePhraseInstances()` branches off of rather than
    // restating: one copy of the wire shape, so a field the contract adds lands in both places at once.
    PHRASE_INSTANCE_ROWS,
    seedHashOf
} from './product-values';
import type { CompletionPreview, StoryActions, StoryViewData } from '../components/story-contract';

/** Frozen "now" — every relative figure in the story surface is measured against this instant. */
export const NOW = '2026-11-11T12:00:00.000Z';

/** Minutes before `NOW`, as the ISO string the records store (§4 `created_at`/`updated_at`). */
function ago(minutes: number): string {
    return new Date(Date.parse(NOW) - minutes * 60_000).toISOString();
}

/** The Seed: Author-written, read-only for every agent, every phase (P5). */
export const SEED_IDEA =
    'An archivist in a flooded megacity discovers the cathedral of data her successor sealed, and finds her own voice in the index.';

/** §4.1 — the Story at phase ③, awaiting the Author (L-37a's `awaiting`, not `stalled`). */
export function fixtureStory(editorGroupLocking = false): Story {
    return {
        id: 's1',
        rev: 14,
        created_at: ago(600),
        updated_at: ago(6),
        title: 'Neon Cathedral',
        phase: 'chapters',
        idea: SEED_IDEA,
        summary_locked: true,
        plotlines_locked: true,
        pending_kind: 'idea_selection',
        status: 'pending',
        // IDEAS (2026-11-29) — THIS ROW IS DELIBERATELY A LEGACY SHAPE, and the two fields say so together. The
        // loop stopped producing `idea_selection` when the tray arms left the ladder
        // (`server/loop/status.ts`'s C4 note), but a book written before that change still carries the value on
        // its stored row (`shared/types.ts:66-71` keeps the value legal for exactly this read), and its
        // `status_reason` is the sentence that sweep wrote. So the desk's legacy-tolerance path has a real frame
        // to render: the badge says crew activity and the server's own reason prints beside it, unchanged
        // (`story-contract.storyStatusLabel` + `StoryView`'s `.sv-story-reason`).
        status_reason: 'The Critic proposed three directions; the Author has not chosen one (D-28).',
        consistency: 'Seed→Summary 2/2 · Summary→Plotlines 6/7 · Plotlines→Chapters 1/3 · Whole Story 0/3',
        trend: 'flat',
        goal_ref: 'g1',
        auto_approve: ['critical', 'major'],
        author_stop: false,
        progress: 'chapters 2 of 4 drafted · 1 hole in act two · 3 setups unpaid',
        // `blocked_on` is the SERVER's line, and `status.ts:lockLabel` answers the phase's lock — never an Ideas
        // tray. The fixture used to spell it "the Ideas tray (3 open)", which no sweep has ever written.
        blocked_on: 'the chapters',
        digest_rev: 7,
        template_refs: ['t-chapters'],
        // L-9: the declared dependency set — what D-37a's recheck walks when the Author edits.
        chapter_deps: { c2: ['c4', 'c5'] },
        // R2 — the Editor-locking Setting. ABSENT IS THE DEFAULT (the flag is additive on `Story`, and
        // `story-contract.isEditorGroupLockingEnabled` reads absence as OFF), so the no-arg fixture keeps
        // sending no key at all; `fixtureStory(true)` is how a test opts the Story INTO the Setting.
        ...(editorGroupLocking ? ({ editor_group_locking: true } as Partial<Story>) : {})
    } as Story;
}

/** §4.2 — the locked Summary (L-30: the only way back in is a backtrack). */
export function fixtureSummary(): Summary {
    return {
        id: 'sum1',
        rev: 9,
        created_at: ago(500),
        updated_at: ago(120),
        story_id: 's1',
        chapter_count: 7,
        premise: 'A flooded city keeps its memory in a sealed cathedral of data.',
        promise: 'The archivist will have to choose between the record and the person she was.',
        theme: 'Memory is a decision, not a store.',
        tone: 'Close third, present tense, spare and technical; no irony.',
        ending: 'She seals the index with her own voice in it.',
        world_rules: 'Data decays unless it is read; the sealed stacks dream.',
        locked: true
    };
}

/**
 * §4.3 — the chapter contracts, side by side with the prose they govern (U-4).
 *
 * R5 (W2) — A CONTRACT IS ITS ORDERED BEATS. C-7 asks whether the prose delivers every beat in the order the
 * contract lists them, and C-3/C-8 ask about the LAST beat, so the list is written as a list here and its last item
 * is the change the chapter owes. The five prose fields stay filled because a real §4.3 row still carries them
 * (`types.ts` documents them deprecated): they are the compatibility mirror `story-contract.plotlineBeatsOf` falls
 * back to when a row has NO `beats`, and a fixture that dropped them could not show that a row carrying BOTH answers
 * from `beats` — the server's own precedence, which this desk mirrors rather than re-decides.
 */
export function fixturePlotlines(): Plotline[] {
    return [
        {
            id: 'p1',
            rev: 4,
            created_at: ago(420),
            updated_at: ago(90),
            story_id: 's1',
            chapter_ref: 'c1',
            order: 1,
            heading: 'The Sealed Stack',
            // The change is the LAST beat, which is what C-3 reads and what the old `must_change` field used to hold
            // as a separate sentence.
            beats: ['She is refused entry and names the refusal.', 'She goes from archivist to trespasser.'],
            must_happen: 'She is refused entry and names the refusal.',
            must_change: 'She goes from archivist to trespasser.',
            pov: 'Hale',
            setups: 'The sealed stack · her own voice in the index',
            payoffs: '—',
            contract_locked: true,
            aligned: true,
            needs_recheck: false
        },
        {
            id: 'p2',
            rev: 3,
            created_at: ago(400),
            updated_at: ago(30),
            story_id: 's1',
            chapter_ref: 'c2',
            order: 2,
            heading: 'Ghost Index',
            beats: ['The index answers in a voice that is not hers.', 'She stops trusting the record.'],
            // R-T4d — the CURRENT key: what this chapter has to hold to, in order, and the only contract field
            // besides the beats the desk prints. The label was `Important dialogue` until R-T4d widened the field to
            // any constraint (a line, a fact, a tone), and this row is the migrated shape the desk writes.
            guardrails: ['"That is my voice, and it is not in the catalogue."'],
            // C-2: an unaligned plotline is shown as the gap it is, not silently corrected.
            must_happen: 'The index answers in a voice that is not hers.',
            must_change: 'She stops trusting the record.',
            pov: 'Hale',
            setups: 'her own voice in the index',
            payoffs: 'the sealed stack dreams',
            contract_locked: true,
            aligned: false,
            needs_recheck: true
        }
    ];
}

/** §4.4 — sections are the addressable prose (D-7); `origin: 'author'` is the protected span (P9). */
export function fixtureChapters(): Chapter[] {
    return [
        {
            // `clean`: one selected revision, no open approved finding, state `done`.
            id: 'c1',
            rev: 11,
            created_at: ago(390),
            updated_at: ago(70),
            story_id: 's1',
            plotline_ref: 'p1',
            order: 1,
            title: 'The Sealed Stack',
            summary: 'Hale is refused entry and names the refusal.',
            sections: [
                {
                    id: 's1',
                    text: 'The stack door did not open for her badge. Hale read the refusal aloud, to the corridor, as a citation.',
                    origin: 'writer',
                    last_run_ref: 'r-1',
                    last_why: 'C-4: no scene break in the chapter (evidence: ch. 1, ¶1).'
                },
                {
                    id: 's2',
                    text: 'She kept the citation in her coat, against the cold of the index.',
                    origin: 'author'
                }
            ],
            state: 'done',
            current_revision: 'rv-sel-1',
            author_locked: false,
            round: 2,
            last_score: '4/5 criteria passed'
        },
        {
            // `contested`: two competing drafts (D-23) — the unit cannot advance.
            id: 'c2',
            rev: 8,
            created_at: ago(380),
            updated_at: ago(12),
            story_id: 's1',
            plotline_ref: 'p2',
            order: 2,
            title: 'Ghost Index',
            summary: 'The index answers in someone else\u2019s voice.',
            sections: [
                {
                    id: 's3',
                    text: 'The index answered before she touched it, in a voice she had heard read aloud years earlier.',
                    origin: 'writer',
                    last_run_ref: 'r-2',
                    last_why: 'C-8: the chapter must change who speaks.'
                }
            ],
            state: 'in_review',
            author_locked: false,
            // G-1 / §14 item 2: the per-chapter bar, held higher than its neighbours.
            bar_override: 'drop C-12 · +1 soft',
            round: 3,
            last_score: '2/5 criteria passed'
        },
        {
            // `drafting`, and with NO plotline: C-1 fails, so nothing can judge it (P4).
            id: 'c3',
            rev: 3,
            created_at: ago(200),
            updated_at: ago(20),
            story_id: 's1',
            order: 3,
            title: 'The Water Line',
            sections: [
                {
                    id: 's4',
                    text: 'The water line crossed the floor of the reading room at exactly the speed of a decision.',
                    origin: 'writer'
                }
            ],
            state: 'drafting',
            author_locked: false,
            round: 1
        },
        {
            // `awaiting`: the plotline says needs_recheck, and an approved finding is queued work (D-34, L-11a).
            id: 'c4',
            rev: 6,
            created_at: ago(180),
            updated_at: ago(9),
            story_id: 's1',
            order: 4,
            title: 'Act Two, Drowned',
            sections: [
                { id: 's5', text: 'Nine hundred words passed with nothing in them changing.', origin: 'writer' }
            ],
            state: 'needs_recheck',
            author_locked: false,
            round: 2,
            last_score: '1/5 criteria passed'
        }
    ];
}

/**
 * T2 (2026-11-28) — THE WORKSPACE KNOWLEDGE ROWS, which replace `fixtureCast()`.
 *
 * WHY THEY ARE IN A STORY-FIXTURES FILE AT ALL: these are the desk's record fixtures, and the desk's record
 * fixtures live here — but they are WORKSPACE rows, not Story rows. There is no `story_id` on any of them,
 * no Story filter in the panes that read them, and deleting a Story leaves them standing. A fixture that
 * looked story-shaped here would invite a test to write the filter the product forbids.
 *
 * WHY THESE PARTICULAR ROWS. Every subject is fictional (the fixture library's own rule): the flood, the
 * sealed stack, the tide bell and the badge system are the same invented world `SEED_IDEA` describes, so no
 * row reads as a claim about a real place or person. `kn-char-vance` is the one entry that MODELS a real
 * reference — "based on a living surveyor, written as fiction" — because the product's rule is that a
 * knowledge row is whatever the Author or Editor asked for, not a verified fact, and a fixture set with no
 * such row would let a test assume "characters are invented".
 *
 * T11 (2026-11-30) — THE FIXTURES ARE STRUCTURED. Each row carries the canonical `name`/`summary`/`fields`/
 * `links` record, and the set deliberately covers every render arm: a string, a number, a boolean, `null`, a
 * string list and an object value; a resolved cross-shelf link, a derived backlink and one DANGLING edge
 * (`kn-char-curator` → `kn-char-missing`); a cited field; and the Skills shelf beside Items so the ability/
 * object distinction has real rows behind it.
 *
 * The ids are readable, not generated, because a test asserts them as selection refs
 * (`{panel:'locations', ref:'kn-loc-stack'}`) and as `data-testid` suffixes (`knowledge-entry-kn-item-bell`).
 */
export function fixtureKnowledgeEntries(): WorkspaceKnowledgeSurface {
    const field = (
        key: string,
        value: WorkspaceKnowledgeField['value'],
        sources?: WorkspaceKnowledgeField['sources']
    ): WorkspaceKnowledgeField => ({ key, value, ...(sources === undefined ? {} : { sources }) });
    const link = (
        relation: string,
        target_kind: WorkspaceKnowledgeCategory,
        target_id: string
    ): WorkspaceKnowledgeLink => ({ relation, target_kind, target_id });
    const entry = (
        id: string,
        kind: WorkspaceKnowledgeCategory,
        name: string,
        summary: string,
        fields: WorkspaceKnowledgeField[],
        links: WorkspaceKnowledgeLink[],
        importance: KnowledgeImportance,
        author: string,
        created: number,
        updated: number,
        extra: Partial<Pick<WorkspaceKnowledgeEntry, 'origin' | 'origin_story_id' | 'request_id' | 'retired'>> = {}
    ): WorkspaceKnowledgeEntry => ({
        id,
        rev: 1,
        created_at: ago(created),
        updated_at: ago(updated),
        kind,
        name,
        summary,
        fields,
        links,
        importance,
        // The fixture's default origin is the Author's own desk write; individual rows override it when
        // provenance is the point of the row (the Researcher's Vance, the Editor's stack).
        origin: extra.origin ?? 'author',
        origin_story_id: extra.origin_story_id ?? null,
        ...(extra.request_id === undefined ? {} : { request_id: extra.request_id }),
        ...(extra.retired === undefined ? {} : { retired: extra.retired }),
        author
    });

    return {
        characters: [
            entry(
                'kn-char-hale',
                'characters',
                'Hale',
                'The archivist who sealed the index and now has to read it.',
                [
                    // R1/R2 (2026-12-01) — the canonical character presets, in the product's reading order. The
                    // card MUST sort them before the legacy `want`/`need`/`arc` keys below, so this row is the
                    // preset-complete exemplar: it carries every required category and the three related ones.
                    field('description', 'The archivist who sealed the index and now has to read it.'),
                    // A newline proves the field-value CSS keeps an Author's own line breaks (`.kn-value--string`
                    // is pre-wrap); `textContent` still carries the `\n`, which is what the test pins.
                    field('appearance', 'Tall, ink to the wrist.\nWears the old badge on the wrong shoulder.'),
                    field('temperament', 'Precise, guarded, slow to trust a badge she did not stamp herself.'),
                    field('goal', 'Open the sealed stack without becoming the next refusal citation.'),
                    field('voice', 'Clipped, technical, cites everything, goes quiet when frightened.'),
                    field('chronology', '1889 — signs the index shut.\n1911 — strikes the flood year from the record.\nNow — reads what she sealed.'),
                    field('current_state', 'Reads the index herself; the badge no longer answers her.'),
                    field('relationships', ['The Curator — warden of the stack', 'Professor Vance — the surveyor she cites']),
                    field('aliases', ['H. Vale', 'the reader', 'the second archivist']),
                    // The LEGACY keys follow the presets: an old entry still reads naturally, and none of them is
                    // reported by the missing-preset notice.
                    field('want', 'Wants the sealed stack opened.'),
                    field('need', 'Needs to admit she wrote the index herself.'),
                    field('arc', 'archivist → trespasser → author of the record'),
                    field(
                        'state_now',
                        'holds the refusal citation and no longer trusts the badge system'
                    ),
                    // Every JSON arm in one fixture: an object with mixed values, a boolean and a null. A renderer
                    // that only handles strings fails visibly here. (The array arm is `aliases` above.)
                    field('marks', { left_hand: 'ink stain', badge_revoked: true, clearance: null }),
                    field('secret', null),
                    field('case_open', true)
                ],
                [
                    link('haunts', 'locations', 'kn-loc-stack'),
                    link('holds', 'items', 'kn-item-citation')
                ],
                'critical',
                'writer',
                420,
                90,
                { origin: 'crew' }
            ),
            entry(
                'kn-char-curator',
                'characters',
                'The Curator',
                'The voice of the sealed cathedral, answering before anyone touches it.',
                [
                    field('want', 'Wants the cathedral sealed and the water out.'),
                    field('need', 'Needs to be read by someone who remembers the flood.'),
                    field('voice', 'Warm, procedural, never angry.'),
                    field('state_now', 'answers before Hale touches the index.'),
                    field('aliases', ['the keeper of the stacks'])
                ],
                [
                    link('warden of', 'locations', 'kn-loc-stack'),
                    // DELIBERATELY DANGLING: this target is on no shelf. The pane must print the id as
                    // unavailable (never invent a same-named row), and the workspace export must list
                    // the edge under `dangling_links`.
                    link('remembers', 'characters', 'kn-char-missing')
                ],
                'high',
                'writer',
                400,
                30,
                { origin: 'editor' }
            ),
            // The one row that models a living reference: the subject is a real-world kind of person, written
            // as fiction, and the entry says so — the desk shows it exactly like the invented two.
            entry(
                'kn-char-vance',
                'characters',
                'Professor Vance',
                'A living surveyor written as fiction; the tide-survey method is theirs, the motives are the book’s.',
                [
                    field('want', 'Wants the 1911 gauge table read as evidence, not as folklore.'),
                    field('method', 'Cites the 1911 gauge table; will not discuss the flood year.', [
                        {
                            url_or_title: 'Harbour Gauge Table 1911',
                            claim: 'The 1911 gauge table records the flood year at the harbour mouth.',
                            accessed_at: ago(50)
                        }
                    ]),
                    field('citations', [
                        {
                            url_or_title: 'City Water Bulletin 14',
                            claim: 'The stacks resonate at 40 Hz when the pumps cycle.',
                            accessed_at: ago(45)
                        }
                    ])
                ],
                [
                    link('trained in', 'skills', 'kn-skill-surveying'),
                    link('surveyed', 'locations', 'kn-loc-road')
                ],
                'high',
                'researcher',
                210,
                120,
                { origin: 'researcher', origin_story_id: 's1', request_id: 'kreq-vance' }
            )
        ],
        locations: [
            entry(
                'kn-loc-stack',
                'locations',
                'The sealed stack',
                'The lower cathedral, bricked up after the flood.',
                [
                    // R1/R2 (2026-12-01) — the canonical location presets, in reading order. The card must sort
                    // these before the legacy `what_happens`/`how_it_reads`/`forbids`/`hours` keys below; this row
                    // carries every preset, so it is also the location-order exemplar.
                    field('description', 'The lower cathedral, bricked up after the flood.'),
                    // A field-level source proves location citations are STORED even though the card hides the
                    // inline list (R3) — the export still carries it.
                    field('geography', 'Under the nave, one hatch above the waterline, no windows.', [
                        {
                            url_or_title: 'Cathedral Fabric Survey 1888',
                            claim: 'The lower cathedral was bricked up above the flood line.',
                            accessed_at: ago(70)
                        }
                    ]),
                    field('chronology', 'The flood year — bricked up.\nOne reopening, for Hale.\nSealed again at dawn.'),
                    field('population', 'None — the stack is sealed; the Curator answers from inside it.'),
                    field('atmosphere', 'Dry air, cold stone, a held breath.'),
                    field('inhabitants', ['The Curator']),
                    field('notable_sites', ['the hatch', 'the sealed index shelves']),
                    field('access', null),
                    field('dangers', ['the hatch opens only from outside', 'a second entry after dusk']),
                    field('rules', ['no fire', 'no second entry after dusk']),
                    field('economy', 'none — nothing is bought or sold inside the stack'),
                    // The LEGACY keys follow the presets; `access` and `geography` above are the canonical copies.
                    field('what_happens', 'Hale is refused entry and names the refusal.'),
                    field(
                        'how_it_reads',
                        'Dry air, no windows, one hatch that only opens from outside.'
                    ),
                    field('forbids', ['any fire', 'any second entry after dusk']),
                    field('hours', { opens: 'dusk', closes: 'dawn', exceptions: ['flood year'] })
                ],
                [link('holds', 'items', 'kn-item-citation')],
                'critical',
                'editor',
                380,
                75,
                { origin: 'editor' }
            ),
            entry(
                'kn-loc-road',
                'locations',
                'The salt road',
                'A causeway that runs only at low tide and collects a crossing toll in kind.',
                [
                    field('what_happens', 'Crossings are bought, not given.'),
                    field('how_it_reads', 'A white line of salt at the edge of the water.'),
                    field('forbids', ['a cart', 'a second crossing on the same day']),
                    field('tide', { open: 'low', close: 'high' })
                ],
                [
                    link('carries', 'items', 'kn-item-bell'),
                    link('needs', 'skills', 'kn-skill-surveying')
                ],
                'normal',
                'researcher',
                190,
                100,
                { origin: 'researcher', origin_story_id: 's1', request_id: 'kreq-road' }
            )
        ],
        items: [
            entry(
                'kn-item-citation',
                'items',
                'The refusal citation',
                'A badge record Hale signed against herself.',
                [
                    field('what_it_is', 'A badge record Hale signed against herself.'),
                    field('held_by', 'Hale'),
                    field('can', ['be read once in public', 'prove the index was sealed on purpose']),
                    field('cannot', ['survive the seal breaking', 'be copied']),
                    field('provenance', 'Issued by the badge system, refused at the sealed stack.'),
                    field('condition', null)
                ],
                [link('held by', 'characters', 'kn-char-hale')],
                'critical',
                'writer',
                360,
                60,
                { origin: 'crew' }
            ),
            entry(
                'kn-item-bell',
                'items',
                'The harbour tide bell',
                'Rung from the harbour mouth to warn the salt road.',
                [
                    // R3 (2026-12-01) — Items keep their inline citations, so this field's source must render on
                    // the card (the counterpart of the Character/Location hiding pinned in the pane test).
                    field('what_it_is', 'A bronze bell on the harbour mouth.', [
                        {
                            url_or_title: 'Harbour Foundry Ledger 1888',
                            claim: 'The second foundry cast the tide bell in 1888.',
                            accessed_at: ago(60)
                        }
                    ]),
                    field('held_by', 'the harbourmaster'),
                    field('can', ['warn the salt road', 'ring on the wrong tide once per chapter']),
                    field('cannot', ['be rung from inland']),
                    field('provenance', { cast_by: 'the second foundry', year: 1888 }),
                    field('condition', 'sound')
                ],
                [link('warns', 'locations', 'kn-loc-road')],
                'normal',
                'researcher',
                150,
                45,
                { origin: 'researcher', origin_story_id: 's1', request_id: 'kreq-bell' }
            )
        ],
        skills: [
            entry(
                'kn-skill-indexing',
                'skills',
                'Index reading',
                'The trained ability to read a sealed index without waking it.',
                [
                    field('ability', 'Reads a sealed index without waking it.'),
                    field('trained_by', 'The cathedral’s own archive school.'),
                    field('limits', ['cannot read a burned index', 'fails after a second reading in one night']),
                    field('cost', { effort: 'exhausting', hours: 2 }),
                    field('proficiency', 'expert')
                ],
                [
                    link('requires', 'items', 'kn-item-citation'),
                    link('practised at', 'locations', 'kn-loc-stack')
                ],
                'high',
                'editor',
                340,
                80,
                { origin: 'editor' }
            ),
            entry(
                'kn-skill-surveying',
                'skills',
                'Tide surveying',
                'The ability to read a tide table against a drowned shoreline.',
                [
                    field('ability', 'Reads a tide table against a shoreline that has moved.', [
                        {
                            url_or_title: 'Tide Survey Primer',
                            claim: 'A moved shoreline is read against the 1911 gauge table.',
                            accessed_at: ago(55)
                        }
                    ]),
                    field('trained_by', 'Professor Vance'),
                    field('limits', ['needs the 1911 gauge table', 'useless in fresh water']),
                    field('cost', null),
                    field('proficiency', 'competent')
                ],
                [
                    link('taught by', 'characters', 'kn-char-vance'),
                    link('measured at', 'locations', 'kn-loc-road')
                ],
                'normal',
                'researcher',
                170,
                90,
                { origin: 'researcher', origin_story_id: 's1' }
            )
        ]
    };
}

/**
 * The research REQUESTS the Knowledge panes list, one per status, across the four shelves.
 *
 * Each row exists so a test can pin the status word the list prints rather than "a row appeared": the wire's
 * states are `pending`/`researching`/`fulfilled`/`refused` — under the field name `status`, the frozen
 * canonical shape (T4) — and the fulfilled one carries the `entry_id` of the row above (`kn-char-vance`) so
 * the request→entry link is a fixture fact, not a form's local memory. The `dispatch` binding the server
 * answers a send with is exercised by the request-leg tests (`StorylineApp.knowledge.test.tsx`).
 *
 * T19 — THE FIXTURE SPEAKS THE ACTUAL `KnowledgeRequestRow`. `origin` and both read flags are required,
 * flags defaulting to `false` because the projection always computes them; `story_id`/`work_item_ref` are
 * optional and are spread only when a case supplies them (the real create route omits `work_item_ref`
 * until the sweep arms it, and the probe proved that absence). `outcome` is the optional settled-pass
 * sentence. Two rows name `s1`, one arms a queue row, and the rest omit the optional columns.
 */
export function fixtureKnowledgeRequests(): WorkspaceKnowledgeRequest[] {
    const request = (
        id: string,
        kind: WorkspaceKnowledgeCategory,
        subject: string,
        status: WorkspaceKnowledgeRequestState,
        created: number,
        fields: {
            brief?: string;
            note?: string;
            entryId?: string;
            targetId?: string;
            entryMissing?: boolean;
            targetMissing?: boolean;
            origin?: WorkspaceKnowledgeRequest['origin'];
            storyId?: string | null;
            workItemRef?: string | null;
            outcome?: string;
            requestedAt?: number;
            resolvedAt?: number;
        } = {}
    ): WorkspaceKnowledgeRequest => ({
        id,
        rev: 1,
        created_at: ago(created),
        updated_at: ago(created - 10),
        kind,
        subject,
        status,
        origin: fields.origin ?? 'author',
        ...(fields.brief === undefined ? {} : { brief: fields.brief }),
        ...(fields.note === undefined ? {} : { note: fields.note }),
        ...(fields.outcome === undefined ? {} : { outcome: fields.outcome }),
        ...(fields.entryId === undefined ? {} : { entry_id: fields.entryId }),
        // T11 — the exact entity the ask was about, and the server's read flags for a link it could not
        // resolve. Only requests that name one carry the key; a shelf-level ask stays target-less.
        ...(fields.targetId === undefined ? {} : { target_id: fields.targetId }),
        // T19 — the projection always computes these, so the fixture states them on every row.
        entry_missing: fields.entryMissing ?? false,
        target_missing: fields.targetMissing ?? false,
        // T19 — optional wire columns: present only when a case names them. In particular an unarmed
        // request omits `work_item_ref`; the old `?? null` manufactured a key the server never sends.
        ...(fields.storyId === undefined ? {} : { story_id: fields.storyId }),
        ...(fields.workItemRef === undefined ? {} : { work_item_ref: fields.workItemRef }),
        ...(fields.requestedAt === undefined ? {} : { requested_at: ago(fields.requestedAt) }),
        ...(fields.resolvedAt === undefined ? {} : { resolved_at: ago(fields.resolvedAt) })
    });

    return [
        request('kreq-bell', 'items', 'the harbour tide bell', 'fulfilled', 160, {
            brief: 'what it signals, and when it lies',
            entryId: 'kn-item-bell',
            targetId: 'kn-item-bell',
            storyId: 's1',
            requestedAt: 165,
            resolvedAt: 120
        }),
        request('kreq-road', 'locations', 'the salt road', 'fulfilled', 200, {
            brief: 'what a crossing costs',
            entryId: 'kn-loc-road',
            targetId: 'kn-loc-road',
            requestedAt: 205,
            resolvedAt: 180
        }),
        request('kreq-vance', 'characters', 'Professor Vance', 'fulfilled', 220, {
            brief: 'a living surveyor, written as fiction',
            // T19 — the settled pass's own sentence travels beside the row's `note`.
            outcome: 'the pass reported no outside fact',
            entryId: 'kn-char-vance',
            targetId: 'kn-char-vance',
            requestedAt: 225,
            resolvedAt: 200
        }),
        request('kreq-archive', 'locations', 'the drowned gauge station', 'researching', 40, {
            brief: 'whether the flood year is on the record',
            note: 'a Researcher thread holds it',
            targetId: 'kn-loc-stack',
            // T19 — a non-author origin, so the export proves the domain union rather than defaulting it.
            origin: 'editor',
            storyId: 's1',
            workItemRef: 'wi_research_s1_archive',
            requestedAt: 45
        }),
        // THE TWO MISSING-LINK STATES. `kreq-ledger` is resolved by nobody: its target is on no shelf, and
        // the server's read flag says so outright. The pane must print an unavailable id, not a title.
        request('kreq-ledger', 'items', 'the sealed ledger of the second flood', 'pending', 20, {
            note: 'queued behind the standing briefs',
            targetId: 'kn-item-ledger',
            targetMissing: true,
            requestedAt: 22
        }),
        request('kreq-noise', 'characters', 'the harbourmaster’s brother', 'refused', 12, {
            note: 'no mention of this figure in the current Summary or the books',
            requestedAt: 15,
            resolvedAt: 8
        })
    ];
}

/**
 * The FRAME the panes, the rail and the title helper read: the entries, the requests, no error.
 *
 * A pane test that wants a different frame state passes its own object: `entries:null` is an entries read that has
 * not landed, and since T6 correction (2026-12-01) the REQUESTS read has its own state — `requestsLanded` and
 * `requestsError`. `fixtureKnowledgeFrame({entries:null})` therefore still carries the landed request list (a legal
 * frame: the two routes are independent), while `{requests: [], requestsLanded: false}` is a requests read still in
 * flight and `{requestsLanded: false, requestsError: '…'}` is a refused one. The defaults below are the both-landed
 * frame every pane test usually wants.
 */
export function fixtureKnowledgeFrame(overrides: Partial<WorkspaceKnowledgeFrame> = {}): WorkspaceKnowledgeFrame {
    return {
        entries: fixtureKnowledgeEntries(),
        requests: fixtureKnowledgeRequests(),
        error: null,
        requestsLanded: true,
        requestsError: null,
        ...overrides
    };
}

/** §4.6 — the continuity facts the Continuity folder renders (C-5/C-6 are server checks). */
export function fixtureLedger(): LedgerEntry[] {
    return [
        {
            id: 'ledger_1',
            rev: 2,
            created_at: ago(410),
            updated_at: ago(90),
            story_id: 's1',
            kind: 'setup',
            subject: 'the sealed stack',
            detail: 'The closed stack behind the reading room must be entered before chapter 3.',
            chapter_ref: 'c1',
            status: 'open',
            fingerprint: 'fp-ledger-stack'
        },
        {
            id: 'ledger_2',
            rev: 1,
            created_at: ago(200),
            updated_at: ago(30),
            story_id: 's1',
            kind: 'fact',
            subject: 'her own voice in the index',
            detail: 'The index speaks in Hale’s voice before the reader hears her speak aloud.',
            chapter_ref: 'c2',
            status: 'conflict',
            fingerprint: 'fp-ledger-voice'
        }
    ];
}

/**
 * §4.10 — one approved finding (queued Writer work) and one fixed (not open).
 *
 * T3 — the two rows also carry the two CLAIM TYPES, because every surface that reads these rows (the Findings
 * folder, a chapter's rows, the stalled-Story line) has to show the distinction and the folder's closed list is
 * where a resolved Proposal has to be legible as one. `f1` is an Issue: the chapter contradicting the book's own
 * shape is a defect, and an Issue owns `critical`/`major`/`minor` (§4.10's cost ladder). `f2` is a Proposal — a
 * structural change that would improve the opening rather than a commitment the text breaks — and a Proposal owns
 * `major`/`minor`/`taste`, never `critical`, which is why it sits at `minor` here and not on `f1`.
 */
export function fixtureFindings(): Finding[] {
    return [
        {
            id: 'f1',
            rev: 3,
            created_at: ago(60),
            updated_at: ago(8),
            story_id: 's1',
            target_ref: 'c4',
            criterion_ref: 'C-8',
            title: 'Act two changes nothing',
            detail: 'The chapter opens and closes with the same arrangement of facts.',
            evidence: 'ch. 4, ¶2 — 900 words, no reversal, no new knowledge.',
            cost: 'major',
            kind: 'issue',
            fingerprint: 'fp-c4-no-change',
            state: 'approved',
            confirmed_by: 'r-3',
            approved_by: 'auto',
            seen_count: 3,
            // T4 (AC1) — the finding's OWN phrase, straight off the wire row: it targets chapter `c4`, so it is
            // phase ③'s claim. `'chapters'` is the classic-lane spelling, and `story-nav.findingPanel` folds it
            // onto the rail's ③ row (`narrative`), which is how ONE row reaches both phrase panes.
            phrase_key: 'chapters',
            related_refs: ['c4']
        },
        {
            id: 'f2',
            rev: 4,
            created_at: ago(150),
            updated_at: ago(75),
            story_id: 's1',
            target_ref: 'c1',
            criterion_ref: 'C-4',
            title: 'No scene break at the door',
            evidence: 'ch. 1, ¶1 — one unbroken block.',
            cost: 'minor',
            kind: 'proposal',
            fingerprint: 'fp-c1-block',
            state: 'fixed',
            confirmed_by: 'r-1',
            approved_by: 'author',
            seen_count: 1,
            // T4 (AC1) — same phase ③ ownership as `f1`, and it stays CLOSED (`fixed`): the per-phrase pane has
            // to be able to show both halves of the folder it replaces.
            phrase_key: 'chapters'
        }
    ];
}

/**
 * U4 (2026-11-29) — CLAIMS THAT NAME ONE PHRASE INSTANCE, for the D-33 per-instance findings scope.
 *
 * `fixtureFindings()` is the single-Summary book: its rows name a `phrase_key` and no instance, which is exactly
 * the legacy shape, and it stays that way so the pre-U4 tests keep answering the question they answer today. This
 * list is the book U2/S1 made real - TWO live instances of one kind (`fixturePhraseInstances()`'s `Summary 1` and
 * `Summary 2`, ids `ph_summary_1` / `ph_summary_2`) raising claims against the SAME chapter (`c1`) - which is the
 * only shape that can tell a scoped surface from an unscoped one. Every row targets `c1` on purpose: the chapter
 * rows in `PlotlineChapters` and the per-phrase panel then read the same seven rows, and a surface that forgets
 * the instance cut shows 7 where a scoped one shows 5 or 3.
 *
 * THE STATES ARE CHOSEN PER ROW, not at random, so one list covers the whole U4/U1 matrix:
 *   - `f-sum1-*` belong to Summary 1 (the pane under Summary 2 may print neither);
 *   - `f-sum2-open` is `unconfirmed` and `f-sum2-confirmed` is `confirmed` - both PENDING, so both get the
 *     Author's Approve/Discard pair (`story-contract.isPendingFinding`);
 *   - `f-sum2-auto` is `approved` + `approved_by:'auto'` - crew-accepted, FINAL, so it gets no pair and prints
 *     `CREW_ACCEPTED_NOTICE` instead (`story-contract.isCrewAcceptedFinding`), and it is still OPEN;
 *   - `f-sum2-second` is a second `confirmed` row, so the chapter batch button's count can differ between the
 *     two instances rather than being 2 under both;
 *   - `f-legacy` names NO instance - the row raised before the instance model - and the rule at
 *     `story-contract.findingsForPhraseInstance` keeps it under EVERY instance, because a hidden claim is a
 *     claim the Author can never answer;
 *   - `f-sum1-fixed` is the only CLOSED row, so the panel's `N closed findings` summary is instance-specific.
 *
 * COSTS ARE NOT DECORATIVE: `fixtureStory().auto_approve` is `['critical','major']` (D-35's dial), so the
 * `major` rows are crew-drained and only the `minor` confirmed rows are the Author's approval work - which is
 * what the rail's `N findings to approve` mark counts (`story-nav.storyAttention`).
 *
 * THE MIRROR NOW CARRIES THE KEY, SO NO ROW IS WIDENED. The server files a claim against an instance
 * (`server/shared/types.ts`'s optional `phrase_id`) and the story route copies the stored record whole
 * (`projections.ts:796` spreads `{...finding}`), so the key IS on the wire; the desk's `src/types.ts:Finding`
 * mirror declares it as the optional field it is, so a fixture row that names an instance is a `Finding`
 * without a cast (the widening cast this fixture used to carry, and the paragraph explaining it, are gone).
 * `story-contract.PhraseScopedFindingRow` reads the key structurally, so these rows filter exactly like the
 * wire rows do, and no test casts.
 */
export function fixtureInstanceFindings(): Finding[] {
    const row = (
        id: string,
        state: Finding['state'],
        cost: Finding['cost'],
        phraseId: string | undefined,
        title: string
    ): Finding => {
        const base: Finding = {
            id,
            rev: 1,
            created_at: ago(30),
            updated_at: ago(6),
            story_id: 's1',
            // PHASE (3)'S KEY ON EVERY ROW: `story-nav.findingPanel` folds it onto the rail's (3) row, and these
            // rows are Summary-instance claims, so the key is `'summary'` and the INSTANCE is the differentiator.
            phrase_key: 'summary',
            // Every row names the same chapter, so the instance cut is the ONLY thing that separates the lists.
            target_ref: 'c1',
            criterion_ref: 'C-8',
            title,
            evidence: 'ch. 1, para 1 - the promise the Summary 2 Overview makes is not the one the text keeps.',
            cost,
            kind: 'issue',
            fingerprint: `fp-u4-${id}`,
            state,
            seen_count: 1
        };

        // THE KEY RIDES ONLY WHEN THE ROW NAMES AN INSTANCE. An absent `phrase_id` is the pre-instance row U4's
        // fallback keeps under EVERY instance (`story-contract.findingsForPhraseInstance`), so it is left
        // unwritten rather than set to `undefined`, and no cast is needed since `types.ts:Finding` declares it.
        return phraseId === undefined ? base : { ...base, phrase_id: phraseId };
    };

    return [
        row('f-sum1-confirmed', 'confirmed', 'major', 'ph_summary_1', "Summary 1's promise outlives its premise"),
        row('f-sum1-fixed', 'fixed', 'major', 'ph_summary_1', 'Summary 1 already repaired this'),
        row('f-sum2-open', 'unconfirmed', 'minor', 'ph_summary_2', 'Summary 2 restates the Seed as a constraint'),
        row('f-sum2-confirmed', 'confirmed', 'minor', 'ph_summary_2', 'Summary 2 never says who is lying'),
        row('f-sum2-auto', 'approved', 'minor', 'ph_summary_2', 'Summary 2 double-books the keeper'),
        row('f-sum2-second', 'confirmed', 'minor', 'ph_summary_2', 'Summary 2 drops the flood from the record'),
        // THE FALLBACK ROW: no `phrase_id` key at all, so it survives every instance cut (U4's doctrine).
        row('f-legacy', 'confirmed', 'minor', undefined, 'A claim from before the book had instances')
    ].map((finding) =>
        // U1 - the crew-accepted row needs the stamp, and `approved_by` is optional on the mirror, so only this
        // one row carries it (`story-contract.AUTO_APPROVED_BY`, D-35).
        finding.id === 'f-sum2-auto' ? { ...finding, approved_by: 'auto' } : finding
    );
}

/** §4.17 — the Ideas of the CURRENT phase, plus one from phase ① (D-36: trays are phase-scoped). */ export function fixtureIdeas(): Idea[] {
    const decided: Idea = {
        // D-32: the earlier decision the repeat must be shown WITH.
        id: 'i-old',
        rev: 2,
        created_at: ago(300),
        updated_at: ago(240),
        story_id: 's1',
        phase: 'chapters',
        body: 'Make the curator an early copy of the archivist.',
        kind: 'direction',
        author: 'critic',
        sources: [],
        fingerprint: 'fp-copy',
        seen_count: 1,
        state: 'discarded',
        selection_note: 'Refuted at the phase ② lock — too early to land.'
    };

    return [
        {
            // Verified first (D-27), and the one Idea whose Select fires without a confirm.
            id: 'i-verified',
            rev: 2,
            created_at: ago(40),
            updated_at: ago(10),
            story_id: 's1',
            phase: 'chapters',
            unit_ref: 'c2',
            body: 'Let the archive hum only when she lies.',
            kind: 'possibility',
            author: 'editor',
            sources: [
                {
                    url_or_title: 'City Water Bulletin 14',
                    claim: 'The stacks resonate at 40 Hz when the pumps cycle.',
                    accessed_at: ago(45)
                }
            ],
            fingerprint: 'fp-hum',
            seen_count: 1,
            state: 'verified',
            verification: {
                verdict: 'verified',
                evidence: 'Bulletin 14, p. 3 — the resonance claim is measured, not inferred.',
                meets_guidelines: true,
                checked_by_run: 'r-4',
                checked_at: ago(11)
            }
        },
        {
            // Unverified: selecting it needs the explicit \u201cI know\u201d (D-27), and it repeats a settled Idea (D-32).
            id: 'i-repeat',
            rev: 1,
            created_at: ago(30),
            updated_at: ago(30),
            story_id: 's1',
            phase: 'chapters',
            unit_ref: 'c4',
            body: 'Make the curator an early copy of the archivist.',
            kind: 'direction',
            author: 'critic',
            sources: [],
            fingerprint: 'fp-copy',
            seen_count: 3,
            state: 'proposed',
            verification: {
                verdict: 'unverifiable',
                evidence: 'No record of the curator precedes chapter 3 (C-15).',
                meets_guidelines: false,
                checked_by_run: 'r-4',
                checked_at: ago(25)
            }
        },
        {
            id: 'i-warning',
            rev: 1,
            created_at: ago(18),
            updated_at: ago(18),
            story_id: 's1',
            phase: 'chapters',
            unit_ref: 'c3',
            body: 'Cut the relay scene: it repeats the chapter before it.',
            kind: 'warning',
            author: 'reader',
            sources: [],
            fingerprint: 'fp-relay',
            seen_count: 1,
            state: 'proposed'
        },
        {
            // Phase ①\u2019s tray — must NOT appear while the Story is at phase ③ (D-36).
            id: 'i-phase1',
            rev: 1,
            created_at: ago(480),
            updated_at: ago(480),
            story_id: 's1',
            phase: 'summary',
            body: 'Open the book on the flood, not the archive.',
            kind: 'direction',
            author: 'critic',
            sources: [],
            fingerprint: 'fp-open',
            seen_count: 1,
            state: 'proposed'
        },
        decided,
        {
            // A selected Idea: below the tray, with the note that decided it (D-29).
            id: 'i-selected',
            rev: 3,
            created_at: ago(90),
            updated_at: ago(50),
            story_id: 's1',
            phase: 'chapters',
            body: 'Give Hale the door code nobody issued.',
            kind: 'possibility',
            author: 'critic',
            sources: [],
            fingerprint: 'fp-code',
            seen_count: 2,
            state: 'selected',
            selection_note: 'Taken — becomes the next Writer\u2019s brief (D-29).',
            absorbed_into: 'w-9'
        }
    ];
}

/** §4.15 — the competing drafts (c2), one selected draft (c1), and the Summary unit (U-13). */
export function fixtureRevisions(): Revision[] {
    return [
        {
            id: 'rv-c2-a',
            rev: 1,
            created_at: ago(14),
            updated_at: ago(14),
            story_id: 's1',
            unit_kind: 'chapter',
            unit_ref: 'c2',
            body: [
                {
                    id: 's3',
                    text: 'The index answered before she touched it, in a voice she had heard read aloud years earlier.'
                }
            ],
            run_ref: 'r-5',
            template_ref: 't-chapters',
            state: 'competing',
            verdict_refs: ['v-1', 'v-2']
        },
        {
            id: 'rv-c2-b',
            rev: 1,
            created_at: ago(13),
            updated_at: ago(13),
            story_id: 's1',
            unit_kind: 'chapter',
            unit_ref: 'c2',
            body: 'The index answered in her own voice, and she did not recognise it.',
            run_ref: 'r-6',
            template_ref: 't-chapters',
            state: 'competing',
            verdict_refs: []
        },
        {
            id: 'rv-sel-1',
            rev: 2,
            created_at: ago(80),
            updated_at: ago(70),
            story_id: 's1',
            unit_kind: 'chapter',
            unit_ref: 'c1',
            body: [
                {
                    id: 's1',
                    text: 'The stack door did not open for her badge. Hale read the refusal aloud, to the corridor, as a citation.'
                }
            ],
            run_ref: 'r-1',
            template_ref: 't-chapters',
            state: 'selected',
            verdict_refs: ['v-3'],
            selection_note: 'Chose the citation line: it makes the refusal a fact she can quote (D-24).'
        },
        {
            // The Summary unit: not a chapter, so the standalone comparison pane renders it (U-13).
            id: 'rv-sum-a',
            rev: 1,
            created_at: ago(130),
            updated_at: ago(130),
            story_id: 's1',
            unit_kind: 'summary',
            unit_ref: 'sum1',
            body: {
                premise: 'A flooded city keeps its memory in a sealed cathedral of data.',
                ending: 'She seals the index with her own voice in it.'
            },
            run_ref: 'r-0',
            template_ref: 't-builtin',
            state: 'competing',
            verdict_refs: []
        }
    ];
}

/**
 * §4.9 — the verdict rows behind U-13. D-21's side-by-side panes show what the readers said ABOUT
 * EACH DRAFT, and §6.2a files those against a `revision_N` (v-1, v-2 on rv-c2-a; v-4 on c1's selected
 * draft). v-3 is the UNIT-targeted row that c2's second draft falls back to, so the pane's two
 * branches — "this draft was judged" and "only the unit was" — both have real data. `rv-c2-b`
 * deliberately has no verdict of its own, keeping the fallback next to the populated case.
 */
export function fixtureVerdicts(): Verdict[] {
    return [
        {
            id: 'v-1',
            rev: 1,
            created_at: ago(12),
            updated_at: ago(12),
            story_id: 's1',
            target_ref: 'rv-c2-a',
            target_kind: 'chapter',
            run_ref: 'r-7',
            template_ref: 't-chapters',
            round: 1,
            criteria_passed: [
                { criterion: 'C-7', result: true, evidence: 'the index answers in the chapter' },
                {
                    criterion: 'C-8',
                    result: false,
                    evidence: 'the 1911 survey is named once and never paid off (D-15 evidence)',
                    finding_ref: 'f-2'
                }
            ],
            hard_pass: false,
            soft_count: 1,
            recommendation: 'fix'
        },
        {
            id: 'v-2',
            rev: 1,
            created_at: ago(11),
            updated_at: ago(11),
            story_id: 's1',
            target_ref: 'rv-c2-a',
            target_kind: 'chapter',
            run_ref: 'r-8',
            template_ref: 't-chapters',
            round: 2,
            criteria_passed: [
                { criterion: 'C-7', result: true, evidence: 'the index answers in the chapter' },
                { criterion: 'C-8', result: true, evidence: 'the survey line is answered by the steeple bell' }
            ],
            hard_pass: true,
            soft_count: 2,
            recommendation: 'advance'
        },
        {
            // Unit-targeted: this is what c2's second draft falls back to when it has no verdict of
            // its own (the tool convention §8.3 files, `target_ref` = the unit).
            id: 'v-3',
            rev: 1,
            created_at: ago(10),
            updated_at: ago(10),
            story_id: 's1',
            target_ref: 'c2',
            target_kind: 'chapter',
            run_ref: 'r-9',
            template_ref: 't-chapters',
            round: 1,
            criteria_passed: [
                { criterion: 'C-9', result: false, evidence: 'the chapter ends before its contract pays off' }
            ],
            hard_pass: false,
            soft_count: 0,
            recommendation: 'fix'
        },
        {
            // The selected draft of c1 carries its OWN verdict — a unit that has already been through the
            // loop still shows the judgement that stands against the prose that survived (D-22: the note
            // and the verdicts outlive the drafts that lost to it).
            id: 'v-4',
            rev: 1,
            created_at: ago(70),
            updated_at: ago(70),
            story_id: 's1',
            target_ref: 'rv-sel-1',
            target_kind: 'chapter',
            run_ref: 'r-1',
            template_ref: 't-chapters',
            round: 1,
            criteria_passed: [{ criterion: 'C-7', result: true, evidence: 'the citation line delivers the refusal' }],
            hard_pass: true,
            soft_count: 2,
            recommendation: 'advance'
        }
    ];
}

/** §4.16 — one pending proposal against c2's section, one already decided (U-5's filter). */
export function fixtureProposals(): Proposal[] {
    return [
        {
            id: 'pr-1',
            rev: 1,
            created_at: ago(12),
            updated_at: ago(12),
            story_id: 's1',
            target_ref: 's3',
            target_field: 'sections[].text',
            patch: {
                section_id: 's3',
                text: 'The index answered before she touched it, in a voice she had heard read aloud — and it was hers.'
            },
            why: 'C-8: the chapter must change who speaks, and it does not yet (D-20).',
            run_ref: 'r-2',
            state: 'pending'
        },
        {
            // Decided already, and against another chapter: ProseEditor must not list it (U-5).
            id: 'pr-2',
            rev: 2,
            created_at: ago(70),
            updated_at: ago(65),
            story_id: 's1',
            target_ref: 's1',
            target_field: 'sections[].text',
            patch: { section_id: 's1', text: 'The stack door did not open for her badge, so she cited the corridor.' },
            why: 'C-4: a scene break the reviewer can see.',
            run_ref: 'r-1',
            state: 'accepted'
        }
    ];
}

/** §4.13 — one live writer run, one torn-down editor run (the pause's own count). */
export function fixtureRuns(): Run[] {
    return [
        {
            id: 'r-5',
            rev: 1,
            created_at: ago(3),
            updated_at: ago(1),
            story_id: 's1',
            work_item_ref: 'w-9',
            template_ref: 't-chapters',
            role: 'writer',
            state: 'working',
            // 2m30s before `NOW` — so the row's elapsed figure is exactly `2m 30s`.
            started_at: '2026-11-11T11:57:30.000Z',
            ended_at: null,
            tokens: 1234,
            kind: 'work',
            // D-38: three writer agents inside ONE run, and the panel disagreed (U-8d's marker).
            delegated: [
                {
                    role: 'reader',
                    task: 'check C-8 against the plotline',
                    summary: '1 of 3 preferred the earlier cut — dissent recorded in the selection note.',
                    tokens: 300
                }
            ]
        },
        {
            id: 'r-2',
            rev: 2,
            created_at: ago(35),
            updated_at: ago(30),
            story_id: 's1',
            work_item_ref: 'w-7',
            template_ref: 't-builtin',
            role: 'editor',
            state: 'torn_down',
            started_at: '2026-11-11T11:30:00.000Z',
            ended_at: '2026-11-11T11:34:20.000Z',
            tokens: 900,
            kind: 'work',
            // S-3 records WHY: this is the row U-17's banner counts as stopped by the pause.
            end_reason: 'killed by author stop (D-37)',
            delegated: []
        }
    ];
}

/**
 * T13/F4 (2026-11-28) — THE PHRASE-③ CREW THREADS, live and torn down, in the shape the SERVER writes them.
 *
 * WHY THE FIXTURES NEEDED THEM. Every crew row the fixtures carry is unattributed, so the narrative leg of the
 * phrase mark (`api.ts:ProjectedRun.phrase_key`, rendered by `CrewPanel.tsx:phraseMark` and
 * `story-nav.ts:crewPhraseMarks`) had been pinned only against rows that tests invented on the spot. A mark that
 * only ever meets a synthetic row is a mark that can drift: the claim-key family, the held-group witness and the
 * live/closed split all have real shapes, and pinning them here is what makes the pins below say something about
 * the wire. The fixture's own two rows (`fixtureRuns()`, one live writer and one torn-down editor) stay exactly
 * as they are, because the U-7 panel pins count those two threads, and folding a third live thread into them
 * would turn a precise pin ("1 running") into a moving one.
 *
 * THE SHAPE, field by field, with the server as the authority:
 *   - `work_item_ref` is `wi_draft_groups_<claim ref>_<vector hash>_<attempt>`, and on Phrase ③ the claim ref is
 *     the NARRATIVE PHRASE ROW id (seam S8; `server/loop/work.ts:2032` / `:2040` mint it, and the hash is the
 *     batch's group set at revision 0, which is why the two rows below carry two different hashes — they are two
 *     different batches, not one batch twice);
 *   - `template_ref` is `writer-narrative`, the slug `server/loop/work.ts:2076` binds for the prose crew. It is
 *     deliberately NOT one of `fixtureTemplates()`' ids: the fixture Story's `templates` list assigns only
 *     `t-chapters`, so the panel prints the wire's own slug — the honest shape of a thread whose template this
 *     book has not assigned, and a reminder that the template label is a LOOKUP that may legitimately miss;
 *   - `group_refs` are the prose entry rows the thread holds while it works. It is the FIRST witness
 *     `server/api/projections.ts:runPhraseKeyOf` reads, and the claim ref above is the second: both name Phrase ③,
 *     which is why these two rows answer `'narrative'` rather than `'unknown'`;
 *   - `phrase_key` is what `projectRunRow` puts there (`runPhraseKeyOf` → `'narrative'`), NOT a desk guess: the desk
 *     reads this field and nothing else, and the fixture carries it for the same reason the wire does.
 *   - the torn-down row carries no `end_reason`, which is a real §4.13 shape (S-3 records one when a teardown
 *     has a reason to record) and the panel prints the end instant alone.
 */
export function fixtureNarrativeRuns(): ProjectedRun[] {
    return [
        {
            id: 'r-nar-2',
            rev: 1,
            created_at: ago(9),
            updated_at: ago(2),
            story_id: 's1',
            work_item_ref: 'wi_draft_groups_phrase_narrative_1_c3d5a97e6b281f40_1',
            template_ref: 'writer-narrative',
            role: 'writer',
            state: 'working',
            started_at: ago(4),
            ended_at: null,
            tokens: 2140,
            kind: 'work',
            group_refs: ['entry-narrative_chapter_2', 'entry-narrative_chapter_3'],
            delegated: [],
            phrase_key: 'narrative'
        } satisfies ProjectedRun,
        {
            id: 'r-nar-1',
            rev: 2,
            created_at: ago(41),
            updated_at: ago(34),
            story_id: 's1',
            work_item_ref: 'wi_draft_groups_phrase_narrative_1_2f7c81d9e4a6b035_1',
            template_ref: 'writer-narrative',
            role: 'writer',
            state: 'torn_down',
            started_at: ago(38),
            ended_at: '2026-11-11T11:26:00.000Z',
            tokens: 1880,
            kind: 'work',
            group_refs: ['entry-narrative_chapter_1'],
            delegated: [],
            phrase_key: 'narrative'
        } satisfies ProjectedRun
    ];
}

/**
 * §16.1 job 5 — the deep-review Run rows a settled phase-① round leaves behind for its winner: one row
 * per pass, keyed the way the ledger mints the claim (`records.ts:deepReviewKeyOf` /
 * `story-contract.ts:deepReviewKeyOf` = `wi_review_<revisionId>_a<pass>`).
 *
 * WHY A FIXTURE NEEDS TO SHOW THESE (T11/F1): `StoryView.runs` is a REQUIRED, uncapped slice
 * (`api.ts:StoryView`, `server/api/projections.ts` sends every run row of the Story), so a phase-①
 * baseline that carries no `wi_review_` row is not a clean Story — it is a revision nobody has read, and
 * `deepReviewProgress` owes all `summary_critics` passes for it. A test that wants "the review is done"
 * has to say so with these rows; only an explicitly legacy payload may omit the slice.
 */
export function fixtureReviewRuns(
    revisionId: string,
    passes = DEFAULT_SUMMARY_CRITICS,
    state: Run['state'] = 'torn_down'
): Run[] {
    return Array.from({ length: passes }, (_, index) => {
        const pass = index + 1;

        return {
            id: `r-review-${revisionId}-a${pass}`,
            rev: 1,
            created_at: ago(40),
            updated_at: ago(35),
            story_id: 's1',
            work_item_ref: `wi_review_${revisionId}_a${pass}`,
            template_ref: 't-builtin',
            role: 'critic',
            state,
            started_at: ago(40),
            ended_at: state === 'working' ? null : ago(35),
            tokens: 800,
            kind: 'work',
            delegated: []
        } satisfies Run;
    });
}

/** §4.12 — the catalogue: one Author crew (assignable, editable), one built-in (duplicate-only). */
export function fixtureTemplates(): Template[] {
    return [
        {
            id: 't-chapters',
            rev: 3,
            created_at: ago(500),
            updated_at: ago(20),
            name: 'chapters',
            title: 'Chapter crew',
            description: 'The crew that writes and judges chapters.',
            roles: [
                {
                    name: 'writer',
                    kind: 'writer',
                    prompt: 'Write the chapter to the plotline contract.',
                    model: 'local-large',
                    agents: 3,
                    aggregate: 'merge'
                },
                { name: 'editor', kind: 'editor', prompt: 'Select one draft and write the selection note.', agents: 1 },
                {
                    name: 'critic',
                    kind: 'critic',
                    prompt: 'Read for the Goal criteria.',
                    web: true,
                    agents: 2,
                    aggregate: 'majority'
                }
            ],
            serves_phase: ['chapters'],
            done_definition: 'every criterion the plotline names is answerable from the prose',
            selection_rules: 'Prefers the draft that changes who speaks; refuses a draft that only reads better.',
            attempts: 2,
            escalation_rule: 'two flat rounds on the same criterion (L-18)',
            builtin: false,
            editable: true
        },
        {
            id: 't-builtin',
            rev: 1,
            created_at: ago(900),
            updated_at: ago(900),
            name: 'core-critic',
            title: 'Core critic (built-in)',
            roles: [{ name: 'critic', kind: 'critic', prompt: 'Judge the artifact against the Goal.' }],
            serves_phase: ['summary'],
            done_definition: 'a verdict per criterion',
            attempts: 1,
            builtin: true,
            editable: false
        }
    ];
}

/** The Goal's criterion list, cloned from the built-in roster (G-1: the Author edits their own copy). */
function goalCriteria(): Criterion[] {
    const ids = ['C-7', 'C-8', 'C-9', 'C-10', 'C-11', 'C-13', 'C-12', 'C-0', 'C-14'];
    return ids
        .map((id) => criterionById(id))
        .filter((criterion): criterion is Criterion => criterion !== undefined)
        .map((criterion) => ({ ...criterion }));
}

/** The Goal surface exactly as `getStory` returns it (G-2's strings are printed verbatim). */
export function fixtureGoal(): GoalSurface {
    return {
        goal: {
            id: 'g1',
            rev: 5,
            created_at: ago(600),
            updated_at: ago(40),
            story_id: 's1',
            title: 'Consistent at every level, and written like mine',
            threshold_soft: 3,
            criteria: goalCriteria(),
            flat_rounds: 3,
            regress_tolerance: 2
        },
        phase_progress: '4/7 \u00b7 failing: C-8, C-11',
        failing: [
            {
                criterion: 'C-8',
                fix_hint: 'Change who speaks by the end of chapter 2 (C-8).',
                evidence: 'ch. 2, \u00b61 — the index answers, and she is unchanged by it.'
            },
            {
                criterion: 'C-11',
                fix_hint: 'Pay the promise the Summary makes, in act two (C-11).',
                evidence: 'ch. 4 — the promise is unmentioned after chapter 3.'
            }
        ],
        chapter_progress: {
            c1: '4/5 criteria passed',
            c2: '2/5 criteria passed',
            c4: '1/5 criteria passed'
        }
    };
}

/** Decision 17 — the cost block, with the downgrade count that makes the pattern visible. */
export function fixtureCostDistribution() {
    return {
        confirmed_per_cost: { critical: 0, major: 4, minor: 9, taste: 12 },
        downgrades: 11
    };
}

/** §6.9 — the completion preview with L-25b's exact numbers. */
export function fixtureCompletion(): CompletionPreview {
    return { open_findings: 47, open_ideas: 12, oldest: 'chapter 2' };
}

/**
 * The whole `getStory` payload the panels render. `completion_preview` is `null` by default
 * (the panel must be absent, not empty), and `fixtureCompletion()` supplies it when a test needs it.
 */
/**
 * R6 — the `GET /stories/:id/phrases` read, built from `shared/phrase`'s OWN catalog so the five groups, their
 * titles, their descriptions and their composition order cannot drift from the product data (and so a test can
 * assert that World rules is NOT one of the five — R1).
 *
 * The default state is a grouped book mid-review, chosen so the group surface's whole range is on screen at once
 * without a test assembling rows itself:
 *
 *   - Premise  — written twice, clean, with TWO superseded rows (so `2 archived` is a count a reader can check).
 *   - Promise  — open findings: one CRITICAL it shares with Theme (the cross-group chip) and one MINOR alone.
 *   - Theme    — `writer_busy`: the Writer is replacing its text now, and the revise control must shut (R4/F8).
 *   - Tone     — written, and the target of the finding the Reviewer never scoped to a group (`unscoped`), which
 *                by R3's rule therefore stands against ALL FIVE groups (the U5 case a flat list hides).
 *   - Ending   — `revision: 0`: never written, so the pane shows its purposeful empty state and the Overview
 *                reports one of five unwritten (R1/U4).
 *   - Findings — the three open rows above PLUS one `fixed` row against Premise, which must appear NOWHERE:
 *                a fixed finding is archived out of every active list (U5).
 *   - Scores   — T3: two passes over the four WRITTEN groups, newest first, one vector per pass (`vh-2` then
 *                `vh-3`, the current hash matching `review.vector_hash`). Premise 78→84 and Promise 55→62 are
 *                the improvements, Tone 64→58 is the rewrite that went backwards, Theme has a single pass (so
 *                no delta), and Ending carries no `scores` KEY because it has no text — which is also why this
 *                book's rail header prints no overall average (one unscored group silences it; the average is
 *                pinned on `testing/shell-fakes.tsx:groupedPhraseView`, where all five are scored).
 *   - Kinds    — T3: `f-cross` is an explicit Issue, `f-minor` an explicit Proposal (it asks for a word change,
 *                not for a repair), and `f-wide`/`f-fixed` carry NO kind at all — the legacy rows every findings
 *                surface has to read as an Issue.
 *
 * The ids are readable (`grp-premise`, `f-cross`) rather than random. That is deliberate: the dashboard addresses
 * a group by its id STRING, so a readable id asserts the same contract a uuid does — and every ref in a test
 * (`summary-group:grp-premise`) stays readable (U2).
 */
export function fixturePhrase(overrides: Partial<PhraseView> = {}): PhraseView {
    const definitions = orderedPhraseGroupDefinitions();
    const group = (key: string, row: Partial<PhraseGroupRow>): PhraseGroupRow => {
        const definition = definitions.find((candidate) => candidate.key === key);

        return {
            id: `grp-${key}`,
            key,
            title: definition?.title ?? key,
            description: definition?.description ?? `The ${key} group of the Summary.`,
            order: definition?.order ?? 0,
            content: '',
            revision: 0,
            updated_by: null,
            previous_content: '',
            history: [],
            owed_by_findings: [],
            writer_busy: false,
            ...row
        };
    };

    /** One revision-history row: metadata and `chars`, because the projection sends no archived prose (R2). */
    const revision = (key: string, number: number, state: string, chars: number): PhraseRevisionRow => ({
        id: `rev-${key}-${number}`,
        number,
        state,
        at: ago(30 - number * 5),
        run_ref: `run_${key}_${number}`,
        finding_refs: [],
        task_refs: [],
        chars
    });

    /**
     * T3 — one scoring pass over ONE group, in the shape the projection sends (`api.ts:PhraseGroupScore`).
     *
     * `hash` is the pass's text vector, and it is the reason the fixture passes them out in pairs: a single
     * Critic pass scores ALL FIVE groups with the same `vector_hash`, `at` and `run_ref`, so a test may not
     * invent a per-group pass — and a group's `scores` list is newest first, exactly like `history`. `value`
     * is the 0–100 percentage the rail prints; `phraseScorePercent` is what turns it into the number.
     */
    const score = (value: number, hash: string, at: string, rationale?: string): PhraseGroupScore => ({
        value,
        vector_hash: hash,
        at,
        run_ref: `run_critic_${hash}`,
        ...(rationale === undefined ? {} : { rationale })
    });

    const allIds = definitions.map((definition) => `grp-${definition.key}`);

    const groups: PhraseGroupRow[] = [
        group('premise', {
            content: 'A keeper of a lighthouse begins lying to the sea, and the sea believes her.',
            revision: 3,
            updated_by: 'writer',
            // The revision immediately before the latest, verbatim — the one body the wire sends so the pane
            // can diff `begins` against the `starts` it replaced.
            previous_content: 'A keeper of a lighthouse starts lying to the sea, and the sea believes her.',
            // Newest first, `latest` INCLUDED (R2) — the pane counts the archived rows and never opens them.
            history: [
                revision('premise', 3, 'latest', 74),
                revision('premise', 2, 'archived', 75),
                revision('premise', 1, 'archived', 40)
            ],
            // T3 — two passes, the newer one against the vector the review is on (`vh-3`, the same hash in
            // `review` below), the older one before the rewrite that fixed the set-up. 78 → 84 is the rail's
            // "this group is converging" case, and the rationale is the Critic's own sentence for the number.
            scores: [
                score(84, 'vh-3', ago(10), 'the lie is set up in the first sentence and paid for in the last'),
                score(78, 'vh-2', ago(90))
            ]
        }),
        group('promise', {
            content: 'The reader is promised that the lie will cost her the light itself.',
            revision: 2,
            updated_by: 'writer',
            // Only the latest-vs-previous body; the older archived text stays off the wire.
            previous_content: 'The reader is warned the lie will cost her the light itself.',
            history: [revision('promise', 2, 'latest', 68), revision('promise', 1, 'archived', 60)],
            // T3 — up 7. No rationale on either pass: the pane prints the number and the movement, and prints
            // NOTHING where the Critic wrote no sentence.
            scores: [score(62, 'vh-3', ago(10)), score(55, 'vh-2', ago(90))]
        }),
        group('theme', {
            content: 'What the book is about: the price of a story told to keep the dark out.',
            revision: 1,
            updated_by: 'writer',
            history: [revision('theme', 1, 'latest', 66)],
            // T3 — ONE pass, so there is no previous percentage and the pane prints no delta line. The Writer
            // holds this group right now, which is exactly the state where a second number would be a lie: the
            // text the next pass scores does not exist yet.
            scores: [score(71, 'vh-3', ago(10))],
            // R4/F8: the same read the revise route 409s on, so a disabled control cannot disagree with the wire.
            writer_busy: true,
            // R3: the finding this group's NEXT text has to answer.
            owed_by_findings: ['f-cross']
        }),
        group('tone', {
            content: 'Plain sentences, salt in every image, and no authorial wink.',
            revision: 1,
            updated_by: 'writer',
            history: [revision('tone', 1, 'latest', 47)],
            // T3 — the REGRESSION case, and it is a real one rather than a made-up number: the vh-2 pass scored
            // the mirrored text (see `review.mirror` below, in sync and holding `tone`), the group's first own
            // revision replaced it, and the vh-3 pass that scored THAT text rates it six points worse. The pane's
            // `down 6` sentence and the rail's tooltip are the only places the desk admits a rewrite went wrong.
            scores: [
                score(58, 'vh-3', ago(10), 'two authorial winks survive in the middle paragraph'),
                score(64, 'vh-2', ago(90))
            ]
        }),
        group('ending', {
            // R1: `revision: 0` IS "never written" — the empty state's authority, not a missing field.
            content: '',
            revision: 0,
            // T3 — NO `scores` key at all, and it stays that way on purpose: an unscored group must render
            // nothing on the rail and no score block in its pane, and one unscored group is what keeps this
            // book's phrase header from printing an overall average (the all-or-nothing rule in
            // `story-contract.ts:phraseOverallScore`). The header's number is pinned on the clean five-group
            // view in `testing/shell-fakes.tsx:groupedPhraseView`.
            history: []
        })
    ];

    const findings: PhraseFindingRow[] = [
        {
            id: 'f-cross',
            title: 'the promise names a cost the premise never sets up',
            cost: 'critical',
            // T3 — an Issue, and the cost proves it: `critical` is the ladder's word for a contradiction the
            // text cannot live with, which is a claim no Proposal is ever allowed to make (§4.10).
            kind: 'issue',
            state: 'confirmed',
            seen_count: 3,
            group_refs: ['grp-promise', 'grp-theme'],
            unscoped: false,
            targeted: ['grp-promise', 'grp-theme'],
            resolved: ['grp-promise'],
            // R3: Theme's text has not answered it yet, which is the fact the chip beside the finding states.
            missing: ['grp-theme'],
            resolved_all: false
        },
        {
            id: 'f-wide',
            // A legacy row that named NO group: `unscoped` is spelled out by the projection so a pane never
            // infers it from an empty array, and R3 resolves it against every group of this Story.
            title: 'the Overview never says who the keeper is lying for',
            cost: 'major',
            // T3 — and deliberately NO `kind` key: this is the row raised before the field existed, the case
            // every findings surface must render as an Issue rather than blank, `—` or a crash.
            state: 'unconfirmed',
            seen_count: 1,
            group_refs: [],
            unscoped: true,
            targeted: [...allIds],
            resolved: [],
            missing: [...allIds],
            resolved_all: false
        },
        {
            id: 'f-minor',
            // A note, not a blocker: it costs the group an `open`, never a `blocking` (U4's badges).
            title: 'the promise restates the premise in other words',
            cost: 'minor',
            // T3 — the PROPOSAL of the set, and the fixture's comment already gives it away: the Critic is not
            // claiming a contradiction, it is asking for the repetition to go. A word-change claim is exactly
            // what `proposal` exists for (§4.10), it owns `minor` on the cost ladder, and the group pane's row
            // has to say so in front of the cost — otherwise the Author reads three blockers and one preference
            // in the same voice and approves all four.
            kind: 'proposal',
            state: 'approved',
            seen_count: 1,
            group_refs: ['grp-promise'],
            unscoped: false,
            targeted: ['grp-promise'],
            resolved: [],
            missing: ['grp-promise'],
            resolved_all: false
        },
        {
            id: 'f-fixed',
            // Archived out: a `fixed` row is in no active list, so it must appear in NO pane and NO badge (U5).
            title: 'the lighthouse was a different colour in the first draft',
            cost: 'major',
            state: 'fixed',
            seen_count: 2,
            group_refs: ['grp-premise'],
            unscoped: false,
            targeted: ['grp-premise'],
            resolved: ['grp-premise'],
            missing: [],
            resolved_all: true
        }
    ];

    const tasks: PhraseTaskRow[] = [
        {
            id: 't-theme',
            title: 'rewrite Theme to answer the promise it borrows',
            state: 'claimed',
            owner_role: 'writer',
            attempts: 1,
            finding_ref: 'f-cross'
        },
        {
            id: 't-ending',
            title: 'write the Ending group',
            state: 'open',
            owner_role: 'writer',
            attempts: 0,
            finding_ref: null
        },
        {
            id: 't-tone',
            title: 'set the tone the premise implies',
            state: 'done',
            owner_role: 'writer',
            attempts: 1,
            finding_ref: null
        }
    ];

    const open = findings.filter((finding) => ['unconfirmed', 'confirmed', 'approved'].includes(finding.state));
    const blocking = open.filter((finding) => finding.cost === 'critical' || finding.cost === 'major');

    return {
        story_id: 's1',
        mode: 'groups',
        phrase_id: 'ph-1',
        revision: 3,
        overview: groups
            .filter((row) => row.content.length > 0)
            .map((row) => row.content)
            .join('\n\n'),
        groups,
        findings,
        tasks,
        review: {
            mode: 'groups',
            // CATALOG KEYS, not ids (R1) — the panes convert them to titles for the Author (U6).
            unwritten_groups: ['ending'],
            written_groups: groups.filter((row) => row.revision > 0).length,
            vector: Object.fromEntries(groups.map((row) => [row.id, row.revision])),
            vector_hash: 'vh-3',
            review_seats: 3,
            reviews_on_current_vector: 3,
            deep_reviews_on_current_vector: 1,
            open_findings: open.length,
            blocking_findings: blocking.length,
            open_tasks: tasks.filter((task) => task.state !== 'done').length,
            mirror: {
                summary_id: 'sum-1',
                in_sync: true,
                locked: false,
                fields: ['premise', 'promise', 'theme', 'tone']
            }
        },
        // D-67 — the reviewed block for the mid-review book, and it is `pending` because the book IS: Ending
        // has no text at all, and every group is named by an unresolved ISSUE row (the critical `f-cross` on
        // promise/theme, and the unscoped `f-wide` major, which R3 resolves against ALL FIVE groups), so no
        // group is selectable and the selection is partial.
        //
        // WHY NO SCORES HERE EITHER. The reviewed scores join on `reviewed.vector_hash`, and a PARTIAL
        // selection has a hash no Reader row carries (the seat only ever claims a complete one) — so the strip
        // prints selections and gaps and no numbers. The LIVE rows keep their D-65 trend rows (`vh-2`/`vh-3`),
        // which is what the group pane and the rail read; the two lists are different reads of different text,
        // and the Summary tab is not allowed to confuse them.
        reviewed: {
            state: 'pending',
            complete: false,
            // A partial selection still names the groups it HAS — this one has none.
            vector: {},
            vector_hash: 'vh-partial',
            overview: '',
            groups: groups.map((row) => ({
                id: row.id,
                key: row.key,
                selected_revision: null,
                selected_id: null,
                clean_run_ref: null,
                latest_revision: row.revision,
                superseded: false,
                // Every group of this book is inside an open issue's scope: `f-wide` is UNSCOPED, which R3
                // resolves to the whole Overview, so it names all five.
                issues_open: true,
                gap: row.revision === 0 ? 'unwritten' : 'no_clean_revision',
                scores: []
            })),
            chosen: null,
            stale: false,
            // The two ISSUE rows, with the catalog KEYS each one scopes to (`f-minor` is a proposal and
            // `f-fixed` is archived, so neither holds a clean verdict back).
            blocking_issues: [
                {
                    id: 'f-cross',
                    title: 'the promise names a cost the premise never sets up',
                    cost: 'critical',
                    group_keys: ['promise', 'theme']
                },
                {
                    id: 'f-wide',
                    title: 'the Overview never says who the keeper is lying for',
                    cost: 'major',
                    group_keys: definitions.map((definition) => definition.key)
                }
            ],
            // Theme is mid-rewrite (`writer_busy`), which is the state the choose refuses on.
            writer_busy: true
        },
        ...overrides
    };
}

/**
 * The whole view the story panes render. `phrase` opts the book INTO the group workspace: the phrase read and
 * `story.summary_mode` are one fact on the wire (`projections.ts` echoes the mode), so passing rows without the
 * mode would render a pane the server can never produce.
 */
export function fixtureView(
    options: {
        completion?: CompletionPreview | null;
        phrase?: PhraseView;
        /**
         * S2 (2026-11-29) - the rail's TREE rows. Absent means the instance read has not landed, which is the state the
         * rail renders as its kind-level fallback; `[]` is a landed answer that says the book holds no rows, and a test
         * that means one of the two says so here rather than hoping the pane guesses right.
         */
        phraseInstances?: PhraseInstanceRow[] | null;
        /** S2 - the instance `?phrase=` focuses. Absent means the server's default row of each kind. */
        activePhraseId?: string | null;
        /** R2 — opts the Story into the Editor-locking Setting (see `fixtureStory`). */
        editorGroupLocking?: boolean;
        /**
         * U4 (2026-11-29) — the Story-level claims the panes list, in place of `fixtureFindings()`. A U4 test needs
         * rows that name an INSTANCE (`fixtureInstanceFindings()`), and the frame has to carry them the same way the
         * story route does — as `view.findings` — rather than reaching into the built view afterwards.
         */
        findings?: Finding[];
    } = {}
): StoryViewData {
    const base = fixtureViewBase(options);

    // S2 (2026-11-29) — THE INSTANCE OVERRIDES ARE NOT GATED ON `phrase`. An instance test wants a frame that carries
    // ROWS and a FOCUS, and it has no reason to hand in a group payload to get them, so the two slots ride on the
    // base for EVERY path — `fixturePhraseView` delegates here too, so a phrase-frame test can branch the rail as well.
    const framed: StoryViewData = {
        ...base,
        ...(options.findings === undefined ? {} : { findings: options.findings }),
        ...(options.phraseInstances === undefined ? {} : { phraseInstances: options.phraseInstances }),
        ...(options.activePhraseId === undefined ? {} : { activePhraseId: options.activePhraseId })
    };

    if (options.phrase === undefined) {
        return framed;
    }

    return {
        ...framed,
        story: { ...framed.story, summary_mode: 'groups' },
        phrase: options.phrase
    };
}

/**
 * S2 (2026-11-29) - A BOOK THAT HAS BRANCHED: two Summary instances, each with a Plotlines child of its own.
 *
 * THIS IS THE FRAME EVERY INSTANCE-RULE TEST WANTS, because it is the shape the fixed rail got wrong. The Author's
 * words: "There could be Summary 1, Summary 2, and then from Summary 1, Summary 2, users can sample out Plotline 1,
 * Plotline 2." So:
 *   - `Summary 2` is a SECOND instance of the same kind, signed off in the negative - an open row the desk may not
 *     mark reviewed just because its sibling is;
 *   - `Plotlines 3` hangs off `Summary 2`, NOT off the first Summary, which is the lineage edge (`parent_phrase_id`)
 *     the rail draws and the picker reads;
 *   - the labels are the projection's strings, so a rail test that renders `Phrase 2` fails here rather than passing
 *     off a desk-built name.
 *
 * Built FROM `PHRASE_INSTANCE_ROWS` rather than beside it: one copy of the wire shape, and a contract field added once
 * reaches both.
 */
export function fixturePhraseInstances(): PhraseInstanceRow[] {
    const [summaryOne] = PHRASE_INSTANCE_ROWS;

    return [
        // The shared list's THIRD Plotlines row is dropped on purpose: the branch added below re-uses its id
        // (`ph_plotlines_3`) with a different parent, and two rows with one id would give the rail two React keys
        // and the tests two rows to tell apart. `PHRASE_INSTANCE_ROWS` stays untouched for the desk-wide default.
        ...PHRASE_INSTANCE_ROWS.slice(0, 3),
        {
            ...summaryOne,
            id: 'ph_summary_2',
            instance: 2,
            label: 'Summary 2',
            // Open, not signed off: its groups are still moving, so it is not yet a Seed a downstream phrase may take.
            signed_off: false,
            signed_off_at: null,
            signed_off_by: null
        },
        {
            ...PHRASE_INSTANCE_ROWS[1],
            id: 'ph_plotlines_3',
            instance: 3,
            label: 'Plotlines 3',
            // THE EDGE UNDER TEST: this child's parent is the SECOND Summary, so the rail nests it under `Summary 2`
            // and the picker offers `Summary 2` only where a compiled result exists to seed from (it does not yet).
            parent_phrase_id: 'ph_summary_2',
            seed_from_vector_hash: '9f8e7d6c5b4a3f21'
        }
    ];
}

/** B4 (2026-12-02) — ONE clean compiled version, deterministic so a test can assert the option text verbatim. */
export function fixtureCleanVersion(overrides: Partial<PhraseCleanVersion> = {}): PhraseCleanVersion {
    return {
        vector_hash: 'vhash_clean_2',
        label: 'Premise v2 · Promise v1',
        created_at: NOW,
        scored: true,
        issues_open: false,
        chosen: true,
        selectable: true,
        text: '## Premise\nThe clean compiled text of the version.',
        preview: '## Premise\nThe clean compiled text of the version.',
        ...overrides
    };
}

/**
 * B4 — the versions one source phrase hands on, newest first (the route's order). The default list has TWO versions,
 * so a test can prove the second select names a SPECIFIC one and the Start sends its hash; a case that wants the
 * "No clean version yet" state passes `[]` explicitly.
 */
export function fixturePhraseVersions(
    phraseId = 'ph_summary_1',
    versions: PhraseCleanVersion[] = [
        fixtureCleanVersion(),
        fixtureCleanVersion({
            vector_hash: 'vhash_clean_1',
            label: 'Premise v1 · Promise v1',
            chosen: false,
            text: '## Premise\nThe earlier clean compiled text.',
            preview: '## Premise\nThe earlier clean compiled text.'
        })
    ]
): PhraseVersionsResult {
    return { phrase_id: phraseId, versions };
}

function fixtureViewBase(
    options: { completion?: CompletionPreview | null; editorGroupLocking?: boolean } = {}
): StoryViewData {
    return {
        story: fixtureStory(options.editorGroupLocking === true),
        summary: fixtureSummary(),
        plotlines: fixturePlotlines(),
        chapters: fixtureChapters(),
        // T2 (2026-11-28) — no `cast` slice: the `GET /stories/:id` payload stopped carrying it when the
        // collection was retired. The people, places and things a pane lists now come from
        // `fixtureKnowledgeEntries()` / `fixtureKnowledgeFrame()`, which belong to the workspace rather than to
        // this book, so a test passes that frame to the pane or the shell rather than reading it off the view.
        ledger: fixtureLedger(),
        goal: fixtureGoal(),
        ideas: fixtureIdeas(),
        revisions: fixtureRevisions(),
        // U-13 / §6.2a: the drafts' verdicts ride with the view so the comparison pane can show the
        // judgement per draft instead of a bare ref list.
        verdicts: fixtureVerdicts(),
        findings: fixtureFindings(),
        proposals: fixtureProposals(),
        runs: fixtureRuns(),
        // The shell resolves the assignment ids into records (see `StoryViewData`).
        templates: fixtureTemplates().filter((template) => template.id === 't-chapters'),
        cost_distribution: fixtureCostDistribution(),
        vocabulary: fixtureVocabulary(),
        completion_preview: options.completion ?? null,
        // U-1a: the stalled screen's "what the crews tried" list. Two rounds, oldest first, and the
        // second one's numbers are deliberately the SAME as the first — that flat pair is what makes
        // the stall, so the fixture shows the case the pane exists for.
        level_history: [
            {
                round: 6,
                at: ago(90),
                phase: 'chapters',
                levels: { summary: '4/4', plotlines: '6/6', chapters: '4/6', whole: '2/5' },
                fingerprint_closed: ['fp-c4-no-change'],
                fingerprint_reopened: [],
                findings_confirmed_new: ['fp-c2-voice'],
                flat_streak: 0,
                trend: 'improving',
                runs_closed: 11
            },
            {
                round: 7,
                at: ago(30),
                phase: 'chapters',
                levels: { summary: '4/4', plotlines: '6/6', chapters: '4/6', whole: '2/5' },
                fingerprint_closed: [],
                fingerprint_reopened: ['fp-c4-no-change'],
                findings_confirmed_new: [],
                flat_streak: 2,
                trend: 'flat',
                runs_closed: 13
            }
        ],
        digest: {
            id: 'd-7',
            rev: 7,
            created_at: ago(20),
            updated_at: ago(20),
            story_id: 's1',
            body: 'Derived from the Summary at rev 9 and the plotlines at rev 3. Nothing has contradicted them.',
            stale: false,
            current: true,
            journal_seq: 41
        }
    };
}

/**
 * Recording action stub: every key of `StoryActions` exists, and `calls` holds the exact argument
 * list of every call, in call order. Tests assert `calls.backtrack` deep-equals
 * `[['s1', 'summary']]` — the route arguments the click produced, not a boolean.
 */
export function fixtureActions() {
    const calls: Record<string, unknown[][]> = {};
    const record =
        (name: string) =>
        (...args: unknown[]): void => {
            (calls[name] ??= []).push(args);
        };

    const actions: Required<StoryActions> = {
        stop: record('stop'),
        // R1 (2026-12-02) — the workspace hard delete, now a Settings verb. Recorded like every other verb so the
        // Settings pane's confirm asserts the exact story id (`calls.deleteStory === [['s1']]`) rather than a
        // boolean, and so the "nothing before the confirming click" pin has a recorder to read.
        deleteStory: record('deleteStory'),
        // T4 (2026-11-30) — the per-piece lifecycle verbs, recorded like every other verb. A lifecycle test asserts
        // the exact row id or knowledge category the press produced (`stopPhrase: [['s1', 'ph_summary_2']]`).
        stopPhrase: record('stopPhrase'),
        resumePhrase: record('resumePhrase'),
        // B4 (2026-12-02) — the per-instance sign-off/delete and the Seed picker's version read. Recorded like every
        // other verb: a test asserts the exact row id the press produced, and `loadPhraseVersions` RESOLVES (the
        // select renders its answer), with the default list coming from `fixturePhraseVersions` so the two start
        // surfaces can be driven without every case restating a version row.
        // The two write verbs ANSWER the store's nullable contract; a UI fixture does not model the refreshed row, so
        // it records the press and answers `null` (the same shape a refusal has) — the pane never reads the value.
        signOffPhrase: async (storyId: string, phraseId: string) => {
            (calls.signOffPhrase ??= []).push([storyId, phraseId]);

            return null;
        },
        deletePhraseInstance: async (storyId: string, phraseId: string) => {
            (calls.deletePhraseInstance ??= []).push([storyId, phraseId]);

            return null;
        },
        loadPhraseVersions: async (storyId: string, phraseId: string) => {
            (calls.loadPhraseVersions ??= []).push([storyId, phraseId]);

            return fixturePhraseVersions(phraseId);
        },
        stopKnowledge: record('stopKnowledge'),
        resumeKnowledge: record('resumeKnowledge'),
        // T11 — the entry DELETE. Recorded like the shelf holds so a pane test asserts the exact
        // `(storyId, kind, entryId, rev)` the Confirm press produced. It RESOLVES as the store does on
        // success: a refusal is the test's own replacement (a rejected promise or an `{ok:false}` result),
        // and a stub that always succeeded while the pane expected a sentence would hide that branch.
        deleteKnowledge: async (
            storyId: string,
            kind: WorkspaceKnowledgeCategory,
            entryId: string,
            rev?: number
        ) => {
            (calls.deleteKnowledge ??= []).push([storyId, kind, entryId, ...(rev === undefined ? [] : [rev])]);

            return { ok: true as const, deleted: entryId };
        },
        lockPhase: record('lockPhase'),
        backtrack: record('backtrack'),
        editSection: record('editSection'),
        unapproveChapter: record('unapproveChapter'),
        // U-10b — the chapter-scale approval (the server approves each finding as its own commit).
        approveChapterFindings: record('approveChapterFindings'),
        // T4 (AC1) — the per-finding verdict pair, recorded like every other verb so a test on a phrase pane's
        // Approve/Discard asserts `[['s1', 'f1', 'approved by the Author']]` — the exact store call the button
        // produced — rather than a "was called" boolean.
        approveFinding: record('approveFinding'),
        discardFinding: record('discardFinding'),
        acceptProposal: record('acceptProposal'),
        rejectProposal: record('rejectProposal'),
        undo: record('undo'),
        selectIdea: record('selectIdea'),
        discardIdea: record('discardIdea'),
        deferIdea: record('deferIdea'),
        acceptCompletion: record('acceptCompletion'),
        patchGoal: record('patchGoal'),
        setChapterBar: record('setChapterBar'),
        setAutoApprove: record('setAutoApprove'),
        setSummaryReview: record('setSummaryReview'),
        requestSummaryRevision: record('requestSummaryRevision'),
        assignTemplates: record('assignTemplates'),
        createTemplate: record('createTemplate'),
        patchTemplate: record('patchTemplate'),
        killRun: record('killRun'),
        requestAssistant: record('requestAssistant'),
        selectRevision: record('selectRevision'),
        // U-13a — the merge request the Author raises from the comparison pane (D-23).
        mergeRevisions: record('mergeRevisions'),
        // L-23 — the stalled screen's directive exit (U-1a).
        sendDirective: record('sendDirective'),
        // R6 / R2 — the Author's rewrite of ONE Summary group. Recorded like every other verb, so a test asserts
        // the exact `(storyId, groupId, {content, note})` the pane's Send produced — the UUID, never an index.
        revisePhraseGroup: record('revisePhraseGroup'),
        // D-68 — the whole-Summary choose. It is on the stub for the same reason every verb is: a pane's
        // click has to land in `calls` so the test asserts the ARGUMENTS (`[['s1']]`), not a boolean.
        chooseReviewedSummary: record('chooseReviewedSummary'),
        // R1 — the group lock verbs, recorded for the same reason: the pane's confirm click has to produce
        // `calls.lockPhraseGroup === [['s1', 'grp-premise']]`, which is the UUID-addressed route call the
        // server actually takes. `setEditorGroupLocking` is the Author's Setting write, and the pair
        // `(storyId, enabled)` is what the Settings switch has to send.
        lockPhraseGroup: record('lockPhraseGroup'),
        unlockPhraseGroup: record('unlockPhraseGroup'),
        setEditorGroupLocking: record('setEditorGroupLocking'),
        // T-W4 — Phrase ②'s three verbs, recorded for the same reason: a test asserts the exact arguments the
        // control produced (`setPlotlinesMode: [['s1','groups']]`, `startPhrase: [['s1','plotlines',{source:'compiled'}]]`,
        // `revisePhraseEntry: [['s1','grp-chapter-1',{plotpoints:{…}}]]`) rather than a "was called" boolean.
        setPlotlinesMode: record('setPlotlinesMode'),
        // SEED-ONE-PRESS (2026-11-30) — the composed Seed verb (premise PATCH + Start), recorded like every other
        // verb so a leaf test asserts the exact body the one press produced.
        submitPhraseSeed: record('submitPhraseSeed'),
        startPhrase: record('startPhrase'),
        revisePhraseEntry: record('revisePhraseEntry'),
        // R7 — the Seed proofread, on the stub for the same reason every verb is: a click on "Ask the Editor to
        // proofread this" has to land in `calls` with the exact `(storyId, key, seed)` the card sent, because the
        // draft riding in the query IS the claim under test. Unlike the others it also has to RESOLVE — the card
        // renders its proposal area from the returned value. The default answer is the neutral one, "nothing to
        // fix": it cannot invent a rewrite nobody asked for, and `changed:false` leaves the Author's text as the
        // one the next Start press would copy. A test that wants a proposal, a guard refusal, or a route failure
        // replaces this member with its own function.
        requestSeedCleanup: async (storyId: string, phraseKey: string, seed: string): Promise<SeedCleanupProposal> => {
            (calls.requestSeedCleanup ??= []).push([storyId, phraseKey, seed]);

            return { ok: true, source_hash: seedHashOf(seed), text: seed, changed: false };
        },
        // T2 (2026-11-28) — the WORKSPACE knowledge request. Recorded like every other verb, so a test asserts the
        // exact body the form sent (`[['{kind:"locations",subject:"…",brief:"…"}']]` — the PRESS: kind, subject and
        // the optional brief, with the workspace added later by the shell binding), and it RESOLVES, because the
        // pane's confirmation line and its cleared fields are driven by the record the route answers. The answer is
        // the REQUEST in its `pending` state — never an entry: research lands the entry on the next
        // `GET /knowledge`, and a stub that invented one here would let a test assert an entry the desk never read.
        requestKnowledge: async (input: KnowledgeRequestPress): Promise<WorkspaceKnowledgeRequest> => {
            (calls.requestKnowledge ??= []).push([input]);

            // R3 — a press may omit the shelf; the fixture resolves it exactly as the store does, and refuses an
            // ambiguous question rather than choosing a shelf for the test. A row needs a kind, so there is no
            // honest `undefined` to return.
            const kind =
                input.kind ??
                knowledgeKindFromQuestion(`${input.subject ?? ''} ${input.brief ?? ''}`.trim());

            if (kind === undefined) {
                throw new Error(
                    'a knowledge request has to name a shelf — choose Characters, Locations, Items, or Skills'
                );
            }

            return {
                id: 'kreq_new',
                rev: 1,
                created_at: NOW,
                updated_at: NOW,
                kind,
                subject: input.subject,
                ...(input.target_id === undefined ? {} : { target_id: input.target_id }),
                ...(input.brief === undefined ? {} : { brief: input.brief }),
                // T4 (AC0) — the field is `status`, and there is no `requested_by`: the frozen contract's row
                // carries no requester field, and the desk must not invent one.
                status: 'pending',
                // T19 — the canonical row requires `origin` and both projected flags. This stub does not model
                // WHICH book the route would pick, so it carries a literal `null` story_id (a legal canonical
                // value) and OMITS `work_item_ref`, because no sweep has armed a queue row.
                origin: 'author',
                story_id: null,
                entry_missing: false,
                target_missing: false
            };
        }
    };

    return { actions, calls };
}
