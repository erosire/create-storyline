// T11 — KNOWLEDGE EDGES, RESOLVED BY EXACT ADDRESS.
//
// A link on a workspace Knowledge entry is `{relation, target_kind, target_id}` (types.ts).
// THE PAIR IS THE ADDRESS. Names are not unique across shelves and are not even unique inside one
// shelf (two characters can share a name), so resolving a link by `name` is how a click lands on the
// wrong row. These helpers are the ONE place the desk turns a pair into a row, and every surface —
// the pane's links, the backlink list, the request list — reads them. (Dangling-edge reporting is
// NOT here: T15 removed the dead duplicate and left the single tested implementation in
// `knowledge-export.ts:exportDanglingLinks`, which owns its source-scope rule.)
//
// BACKLINKS ARE DERIVED, NEVER PERSISTED. The wire stores an edge once, on the source row. Scanning
// the loaded frame for `links` that name the current entry is the inverse relation; a client that
// also wrote backlinks onto the target would double every edge and go stale the moment the source
// was deleted. The scan is deterministic: all four shelves in the wire's order, each shelf in its
// creation order (`story-nav.knowledgeEntries`).
//
// UNREAD IS NOT MISSING. While `entries === null` the desk has not fetched the frame, so a target it
// cannot see is UNKNOWN, not absent. The `unread` state exists exactly so a link is never painted
// "unavailable" before the read landed.
import type {
    WorkspaceKnowledgeCategory,
    WorkspaceKnowledgeEntry,
    WorkspaceKnowledgeField,
    WorkspaceKnowledgeLink
} from '../types';
import { WORKSPACE_KNOWLEDGE_CATEGORIES } from '../types';
import type { WorkspaceKnowledgeFrame } from './api';
import { knowledgeEntries } from './components/story-nav';

/** The frame gate, repeated locally so this module does not depend on a component's helper. */
function frameLanded(knowledge: WorkspaceKnowledgeFrame | undefined): boolean {
    return knowledge !== undefined && knowledge.entries !== null && knowledge.entries !== undefined;
}

/** What the loaded frame says about one link's target. */
export type KnowledgeTargetState = 'resolved' | 'missing' | 'unread';

/** The answer to "can this exact address be opened right now?" — the entry only when `resolved`. */
export interface KnowledgeTargetResolution {
    state: KnowledgeTargetState;
    entry?: WorkspaceKnowledgeEntry;
}

/**
 * Resolve ONE exact `(target_kind, target_id)` pair against the loaded frame.
 *
 * `unread` is returned before any lookup: an unfetched frame cannot prove a target missing, and the
 * caller must render that as "not read yet" rather than as an unavailable row. `missing` is only
 * ever a landed answer, and it is keyed by the exact pair — a same-named row of another kind, or the
 * same id on another shelf, is a different address and is never a fallback.
 */
export function resolveKnowledgeTarget(
    knowledge: WorkspaceKnowledgeFrame | undefined,
    targetKind: WorkspaceKnowledgeCategory,
    targetId: string
): KnowledgeTargetResolution {
    if (!frameLanded(knowledge)) return { state: 'unread' };

    const entry = knowledgeEntries(knowledge, targetKind).find((candidate) => candidate.id === targetId);

    return entry === undefined ? { state: 'missing' } : { state: 'resolved', entry };
}

/** A derived incoming edge: the row that links here, and the relation it wrote. */
export interface KnowledgeBacklink {
    source: WorkspaceKnowledgeEntry;
    relation: string;
}

/**
 * Every edge in the loaded frame whose `(target_kind, target_id)` is EXACTLY this entry's address.
 *
 * The target's own kind is part of the comparison, so a skill and a character that share both a name
 * and an id are still two rows (the id collision is the server's to prevent; the desk does not guess
 * across shelves). The result is empty for an unread frame: "no backlinks" is a claim about the
 * frame, and an unread desk has not made it. Duplicate edges are preserved rather than collapsed —
 * two relations from one row are two facts the Author wrote.
 */
export function knowledgeBacklinks(
    knowledge: WorkspaceKnowledgeFrame | undefined,
    entry: WorkspaceKnowledgeEntry
): KnowledgeBacklink[] {
    if (!frameLanded(knowledge)) return [];

    const backlinks: KnowledgeBacklink[] = [];

    for (const kind of WORKSPACE_KNOWLEDGE_CATEGORIES) {
        for (const source of knowledgeEntries(knowledge, kind)) {
            for (const link of Array.isArray(source.links) ? source.links : []) {
                if (link.target_kind === entry.kind && link.target_id === entry.id) {
                    backlinks.push({ source, relation: link.relation });
                }
            }
        }
    }

    return backlinks;
}

/**
 * The human-readable word for a wire relation or field key: underscores/hyphens become spaces and
 * the first letter is capitalized. This is a presentation rule only; the wire key is never rewritten
 * on an export, and a caller that needs the original still reads `link.relation` / `field.key`.
 */
export function humanizeKnowledgeKey(key: string): string {
    const words = key.replace(/[_-]+/g, ' ').trim();

    if (words.length === 0) return key;

    return words.charAt(0).toUpperCase() + words.slice(1);
}

// ---------------------------------------------------------------------------
// R1/R2 (2026-12-01) — THE PRESET CATEGORIES THE AUTHOR'S DESK IS BUILT AROUND
//
// A PRESET IS GUIDANCE, NEVER A GATE. The user's brief for Characters names six categories that must be
// filled in — Description (short), Appearance, Temperament, Goal, Voice (speech patterns + a dozen sample
// dialogue lines) and Chronology — and Locations name four (Description, Geography, Chronology,
// Population, the last scale-dependent) plus the related fields a place benefits from. The desk's answer is
// ORDERING and a quiet hint, not a refusal: a short entry saves exactly as it did before. The table below is
// the ONE copy of those keys and their human labels, read by `FIELD_ORDER` (display order), the missing
// notice and the empty-state hint.
//
// NO `references` FIELD. The user's rule is that a character/location entry must be fully self-contained:
// provenance still travels in `sources` and the export, but there is no preset that asks the Author to list
// references inside the entry itself, so none is invented here.
//
// OPTIONAL IS A READING HINT, NOT A SECOND CLASS OF FIELD. The canonical presets come first and optional
// related fields follow; `missingPresetFields` reports only the canonical ones by default, so a card is not
// nagged about `aliases` or `economy` it never needed.
// ---------------------------------------------------------------------------

/** One preset field: its wire key, the label the desk prints, and the guidance the Author needs. */
export interface KnowledgePresetField {
    /** The wire key as the desk expects it (lowercase snake_case); matching is case-insensitive. */
    key: string;
    /** The human label; canonical over `humanizeKnowledgeKey` so the intended word survives. */
    label: string;
    /** One short guidance clause, printed only in the empty state. */
    hint?: string;
    /** True for the related fields that follow the canonical set (never reported as missing by default). */
    optional?: boolean;
}

/** Characters, in the product's required-by-guidance order; optional related fields follow. */
const CHARACTER_PRESETS: readonly KnowledgePresetField[] = [
    { key: 'description', label: 'Description', hint: 'short — who they are at a glance' },
    { key: 'appearance', label: 'Appearance', hint: 'full — what they look like' },
    { key: 'temperament', label: 'Temperament', hint: 'full — how they behave under pressure' },
    { key: 'goal', label: 'Goal', hint: 'what they are driving at' },
    { key: 'voice', label: 'Voice', hint: 'speech patterns plus a dozen sample lines' },
    { key: 'chronology', label: 'Chronology', hint: 'timeline — how they change across the book' },
    { key: 'current_state', label: 'Current state', optional: true },
    { key: 'relationships', label: 'Relationships', optional: true },
    { key: 'aliases', label: 'Aliases', optional: true }
];

/** Locations, in the product's required-by-guidance order; optional related fields follow. */
const LOCATION_PRESETS: readonly KnowledgePresetField[] = [
    { key: 'description', label: 'Description', hint: 'what the place is' },
    { key: 'geography', label: 'Geography', hint: 'where it sits and how it is laid out' },
    { key: 'chronology', label: 'Chronology', hint: 'timeline — how the place changes' },
    { key: 'population', label: 'Population', hint: 'scale-dependent — who is there' },
    { key: 'atmosphere', label: 'Atmosphere', optional: true },
    { key: 'inhabitants', label: 'Inhabitants', optional: true },
    { key: 'notable_sites', label: 'Notable sites', optional: true },
    { key: 'access', label: 'Access', optional: true },
    { key: 'dangers', label: 'Dangers', optional: true },
    { key: 'rules', label: 'Rules', optional: true },
    { key: 'economy', label: 'Economy', optional: true }
];

/**
 * The preset table per shelf. Items and Skills have no presets: an object and an ability are whatever the
 * Author recorded, and their reading order is the legacy `FIELD_ORDER` below.
 */
export const KNOWLEDGE_PRESETS: Partial<Record<WorkspaceKnowledgeCategory, readonly KnowledgePresetField[]>> = {
    characters: CHARACTER_PRESETS,
    locations: LOCATION_PRESETS
};

/** The shelf's presets in canonical order; `[]` for a shelf (or a forward-compatible kind) without any. */
export function knowledgePresetsFor(kind: WorkspaceKnowledgeCategory): readonly KnowledgePresetField[] {
    return KNOWLEDGE_PRESETS[kind] ?? [];
}

/**
 * The preset's human label for a wire field key, matched case-insensitively (`Description` and
 * `description` are the same preset). `undefined` for a key that is not a preset, so the caller can fall
 * back to {@link humanizeKnowledgeKey} without losing the generic display rule.
 */
export function presetFieldLabel(kind: WorkspaceKnowledgeCategory, key: string): string | undefined {
    const normalized = String(key).trim().toLowerCase();

    return knowledgePresetsFor(kind).find((preset) => preset.key === normalized)?.label;
}

/** The number of sample-dialogue lines the guidance aims for; the server's hard maximum is {@link DIALOGUE_SAMPLE_SLOTS}. */
export const KNOWLEDGE_DIALOGUE_SAMPLE_TARGET = 12;

/** How the missing-preset report is scoped; the default reports only the canonical presets. */
export interface MissingPresetOptions {
    /** Include the optional related fields (`current_state`, `aliases`, `economy`, ...) in the report. */
    includeOptional?: boolean;
}

/**
 * The canonical presets an entry does NOT carry, in preset order.
 *
 * THE MATCH IS BY KEY, CASE-INSENSITIVELY, and duplicates in the wire array still count as present: the
 * question is "did the Author record this category", not "how many rows did the wire send". Items, Skills
 * and any kind without presets return `[]` — the desk has nothing to guide there. A row from an older build
 * that spells a key differently still loses nothing: the missing report is a hint, and no field is dropped.
 */
export function missingPresetFields(
    entry: WorkspaceKnowledgeEntry,
    options: MissingPresetOptions = {}
): KnowledgePresetField[] {
    const presets = knowledgePresetsFor(entry.kind);

    if (presets.length === 0) return [];

    const present = new Set(
        (Array.isArray(entry.fields) ? entry.fields : []).map((field) => String(field.key).trim().toLowerCase())
    );

    return presets.filter((preset) => {
        if (preset.optional === true && options.includeOptional !== true) return false;

        return !present.has(preset.key.toLowerCase());
    });
}

/**
 * Whether an entry's card prints its citations inline.
 *
 * Characters and Locations hide them (R3): their entries must read as self-contained prose, and an inline
 * citation under every sentence breaks that reading. The provenance is NOT lost — it stays on the field in
 * storage and in every export (`knowledge-export.exportFields`), and the dialogue block's sourced/derived
 * evidence word still prints. Items and Skills keep the inline lists: their provenance is the point of the row.
 */
export function showsInlineSources(kind: WorkspaceKnowledgeCategory): boolean {
    return kind !== 'characters' && kind !== 'locations';
}

/**
 * Legacy field keys per shelf, in the order the desk has always shown them.
 *
 * These follow the presets in {@link FIELD_ORDER}. They are kept as a separate table (rather than folded
 * into the presets) because they are NOT guidance: an old entry that carries `want`/`need`/`arc` still reads
 * naturally after the canonical categories, and the missing notice never reports a legacy key.
 */
const LEGACY_FIELD_ORDER: Record<WorkspaceKnowledgeCategory, readonly string[]> = {
    characters: ['want', 'need', 'arc', 'voice', 'state_now', 'traits', 'gender', 'relationships', 'aliases'],
    locations: ['what_happens', 'how_it_reads', 'forbids', 'geography', 'hours', 'access'],
    items: ['what_it_is', 'held_by', 'can', 'cannot', 'provenance', 'condition'],
    skills: ['ability', 'trained_by', 'limits', 'cost', 'proficiency']
};

/**
 * One shelf's display keys: canonical presets first, then the legacy keys, deduped.
 *
 * Dedupe matters because a key can be BOTH (`voice`, `relationships`, `aliases`, `geography`, `access`):
 * storing it twice would rank it twice. The preset's position wins — it is the product's reading order —
 * and the `Set` keeps only the first occurrence.
 */
function fieldOrderFor(kind: WorkspaceKnowledgeCategory): readonly string[] {
    const presetKeys = knowledgePresetsFor(kind).map((preset) => preset.key);

    return [...new Set([...presetKeys, ...(LEGACY_FIELD_ORDER[kind] ?? [])])];
}

/**
 * The canonical field keys per shelf, in the order the desk shows them.
 *
 * WHY A TABLE AND NOT "WHATEVER ORDER THE SERVER SENT". The wire's `fields` array is already an
 * order, and the desk preserves it as the fallback. But a researcher-written row can arrive with keys
 * in any order, and two frames of the same entry would then read differently. This table pins the
 * product's reading order for the keys the desk knows; any other key follows alphabetically. It is
 * data, not a type: an unknown field kind must render rather than fail, so no key is ever dropped.
 */
const FIELD_ORDER: Record<WorkspaceKnowledgeCategory, readonly string[]> = {
    characters: fieldOrderFor('characters'),
    locations: fieldOrderFor('locations'),
    items: fieldOrderFor('items'),
    skills: fieldOrderFor('skills')
};

/**
 * One entry's fields in the desk's deterministic order.
 *
 * Known keys first, in {@link FIELD_ORDER}; unknown keys after them by key (locale-independent
 * `localeCompare` with a plain `<` tie-break). Duplicate keys are kept in their wire order beside
 * each other: a duplicate is a server row the desk must not silently merge. The sort is stable in
 * modern JS, so equal keys preserve the wire's order.
 */
export function orderedKnowledgeFields(
    entry: WorkspaceKnowledgeEntry
): WorkspaceKnowledgeEntry['fields'] {
    const canonical = FIELD_ORDER[entry.kind] ?? [];
    const rank = (key: string): number => {
        const index = canonical.indexOf(key);

        return index === -1 ? canonical.length : index;
    };

    // The wire requires `fields`, but a mixed server can still answer a row written by an older
    // build. An absent list is "no fields recorded", not a crash inside a sort.
    const fields = Array.isArray(entry.fields) ? entry.fields : [];

    return [...fields].sort((left, right) => {
        const byRank = rank(left.key) - rank(right.key);

        if (byRank !== 0) return byRank;

        if (left.key === right.key) return 0;

        return left.key < right.key ? -1 : 1;
    });
}

/** Re-export the wire link type for callers that build cards from a link alone (no second import). */
export type KnowledgeLinkRow = WorkspaceKnowledgeLink;

// ---------------------------------------------------------------------------
// T6 (2026-12-01) — THE SAMPLE DIALOGUE FIELDS
//
// THE CONTRACT AGREED WITH THE WIRE WAVE IS THE EXISTING `fields` ARRAY, no schema change: `dialogue_sample_1`,
// `dialogue_sample_2`, ... are ordinary fields whose values are strings, and `voice` is an ordinary field beside them. The
// desk therefore reads them here — one parser, one sort — rather than letting the card decide what a sample is. The
// SERVER's convention is the authority: `packages/underload/storyline/src/server/knowledge/dialogue-fields.ts` names the
// slots and compares keys case-insensitively. A key past the last slot is NOT a sample (it stays a normal field, because
// promoting a key the loop never reads would invent a second contract), and `Voice` resolves to the same field the server
// reads.
//
// R5 (2026-12-01) — THE SERVER'S MAXIMUM IS NOW 24 SLOTS (raised from 3 for the "dozen sample dialogue" brief). The desk
// matches the maximum so a character with a dozen-plus lines is fully shown, not silently cut off at three. The GUIDANCE
// target stays 12 (`KNOWLEDGE_DIALOGUE_SAMPLE_TARGET`): the server's maximum is a ceiling, not an ask.
// ---------------------------------------------------------------------------

/** The number of sample slots the server's convention defines (`dialogue_sample_1..24`). */
export const DIALOGUE_SAMPLE_SLOTS = 24;

/**
 * The suffix of a `dialogue_sample_<n>` key, when the suffix is one of the AGREED SLOTS (`1..24`);
 * `undefined` otherwise.
 *
 * THE SERVER'S CONVENTION IS THE CONTRACT (`packages/underload/storyline/src/server/knowledge/dialogue-fields.ts`):
 * `DIALOGUE_SAMPLE_KEYS` lists the slots, and its `isDialogueSampleKey` compares case-insensitively. So
 * `Dialogue_Sample_2` IS a sample, while `dialogue_sample_25` is NOT — the runtime would leave it to the generic field
 * list, and a desk that promoted it to a special sample line would render UI the loop never reads. That is the
 * second-schema mistake this parser exists to avoid.
 */
export function dialogueSampleNumber(key: string): number | undefined {
    // EXACT SLOT SPELLINGS, case-insensitively — the same comparison the server's `isDialogueSampleKey` makes
    // against `DIALOGUE_SAMPLE_KEYS`. A numeric parse would accept `dialogue_sample_01` (or `_0001`), which the
    // server's exact list does NOT, and the desk would then promote a field the loop treats as ordinary data.
    const normalized = String(key).trim().toLowerCase();

    for (let index = 1; index <= DIALOGUE_SAMPLE_SLOTS; index += 1) {
        if (normalized === `dialogue_sample_${index}`) return index;
    }

    return undefined;
}

/** True for the sample fields the dialogue block owns (and the generic field list must not repeat). */
export function isDialogueSampleKey(key: string): boolean {
    return dialogueSampleNumber(key) !== undefined;
}

/** One sample line: the wire field it came from, the number its key spells, and where it sat in the wire array. */
export interface KnowledgeDialogueSample {
    field: WorkspaceKnowledgeField;
    /** The N in `dialogue_sample_N` — the number the block prints, never the list position. */
    index: number;
    /**
     * The field's ORIGINAL position in `entry.fields` (0-based).
     *
     * React keys and test ids use this, not `index`: a row can carry `dialogue_sample_1` twice (two wire fields with
     * one key), and two lines numbered 1 must still be two identifiable DOM nodes. The display number stays `index`.
     */
    position: number;
}

/**
 * The entry's dialogue samples in NUMERIC order, ties in wire order.
 *
 * The wire order is preserved for duplicate keys (`dialogue_sample_1` twice) because a duplicate is a server row the
 * desk must not silently merge — the same rule `orderedKnowledgeFields` applies to ordinary fields. An absent or
 * non-array `fields` is "no samples", not a crash: a mixed server can answer a row from an older build.
 */
export function dialogueSampleFields(entry: WorkspaceKnowledgeEntry): KnowledgeDialogueSample[] {
    const fields = Array.isArray(entry.fields) ? entry.fields : [];
    const samples: KnowledgeDialogueSample[] = [];

    fields.forEach((field, position) => {
        const index = dialogueSampleNumber(field.key);

        if (index === undefined) return;

        samples.push({ field, index, position });
    });

    // `Array.prototype.sort` is stable in every runtime this desk targets (ES2019+), so equal indexes keep the wire's
    // order and a refetch cannot reshuffle two samples that share a key.
    return samples.sort((left, right) => left.index - right.index);
}

/**
 * The entry's `voice` field, when it carries one — the STYLE the samples are written in.
 *
 * THE LOOKUP IS CASE-INSENSITIVE, matching the server: `dialogue-fields.ts` lowercases every key before it resolves
 * `CHARACTER_VOICE_FIELD` in both the Story-directory renderer and the prompt compiler, so `Voice` is the same field
 * the loop reads. It is deliberately NOT folded into {@link dialogueSampleFields}: voice is not a line and has no
 * number. It prints inside the dialogue block only when samples exist (the block's whole job is "this is how they
 * talk"), and a voice-only character from before the samples keeps it as an ordinary field.
 */
export function dialogueVoiceField(entry: WorkspaceKnowledgeEntry): WorkspaceKnowledgeField | undefined {
    const fields = Array.isArray(entry.fields) ? entry.fields : [];

    return fields.find((field) => String(field.key).trim().toLowerCase() === 'voice');
}
