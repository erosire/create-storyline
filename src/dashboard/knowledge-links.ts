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
import type { WorkspaceKnowledgeCategory, WorkspaceKnowledgeEntry, WorkspaceKnowledgeLink } from '../types';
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
    characters: ['want', 'need', 'arc', 'voice', 'state_now', 'traits', 'gender', 'relationships', 'aliases'],
    locations: ['what_happens', 'how_it_reads', 'forbids', 'geography', 'hours', 'access'],
    items: ['what_it_is', 'held_by', 'can', 'cannot', 'provenance', 'condition'],
    skills: ['ability', 'trained_by', 'limits', 'cost', 'proficiency']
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
