// R3 (2026-12-01) — WHICH SHELF DOES A GENERAL KNOWLEDGE QUESTION BELONG TO?
//
// The Author can ask a question from the cross-kind Research Requests destination, where no shelf is open. The
// wire still requires a shelf (`KnowledgeRequestInput.kind`), so the desk has to answer the one question the
// server cannot: is the subject a character, a location, an item, or a skill? This module is that answer, and it
// is deliberately the only place the desk guesses about a shelf.
//
// RULES, so the guess stays honest:
//   - It is PURE and DETERMINISTIC: the same question always resolves to the same shelf, with no store, model,
//     locale or clock involved.
//   - It resolves ONLY when exactly one distinct shelf is named. Zero cues or cues from two shelves answer
//     `undefined`; the store then refuses the press and asks the Author to choose. There is no fallback and no
//     priority order, because a wrong shelf would file the answer where nobody asked for it.
//   - Cues match WHOLE WORDS OR PHRASES, case-insensitively, so `character` matches `Character's` and
//     `CHARACTER`, while `characterization`, `personality`, `skillset` and `superpower` match nothing. A cue
//     table that matched substrings would classify prose about characterization as a request for a person.
//   - The table is intentionally small and maintainable. It covers the four shelves' ordinary nouns and a few
//     common synonyms; it does not try to be a taxonomy, and adding a cue is a one-line change below.
import { WORKSPACE_KNOWLEDGE_CATEGORIES, type WorkspaceKnowledgeCategory } from '../types';

/**
 * The cue table: for each wire shelf, the words a question can use to name it. Every cue is lower-case because
 * the matcher lower-cases the question first; multi-word cues are allowed and are matched as one phrase.
 *
 * WHY THESE CUES. The four shelves' own words are the floor (`character`, `location`, `item`, `skill`), and the
 * synonyms are the words an Author actually types in a question ("who is", "where is", "object", "ability").
 * Cues that are overwhelmingly verbs in this context are left out (`cast` as in "cast a spell") because a
 * false conflict would refuse a question the Author meant plainly.
 */
const KNOWLEDGE_KIND_CUES: Record<WorkspaceKnowledgeCategory, readonly string[]> = {
    characters: [
        'character',
        'characters',
        'person',
        'persons',
        'people',
        'protagonist',
        'antagonist',
        'hero',
        'heroine',
        'villain',
        'ally',
        'mentor',
        'sidekick',
        'npc',
        'npcs',
        'who is',
        "who's"
    ],
    locations: [
        'location',
        'locations',
        'place',
        'places',
        'city',
        'cities',
        'town',
        'towns',
        'village',
        'villages',
        'region',
        'regions',
        'country',
        'countries',
        'kingdom',
        'kingdoms',
        'realm',
        'realms',
        'world',
        'worlds',
        'island',
        'islands',
        'road',
        'roads',
        'street',
        'streets',
        'building',
        'buildings',
        'geography',
        'setting',
        'settings',
        'map',
        'maps',
        'where is',
        "where's"
    ],
    items: [
        'item',
        'items',
        'object',
        'objects',
        'artifact',
        'artifacts',
        'artefact',
        'artefacts',
        'weapon',
        'weapons',
        'sword',
        'swords',
        'blade',
        'blades',
        'relic',
        'relics',
        'tool',
        'tools',
        'potion',
        'potions',
        'inventory',
        'equipment',
        'gear'
    ],
    skills: [
        'skill',
        'skills',
        'ability',
        'abilities',
        'power',
        'powers',
        'spell',
        'spells',
        'technique',
        'techniques',
        'talent',
        'talents',
        'proficiency',
        'proficiencies',
        'capability',
        'capabilities'
    ]
};

/** Escape a cue so it is matched literally even if a later cue contains a regex-significant character. */
const escapeCue = (cue: string): string => cue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Compile one whole-word/phrase matcher. The boundary is a NON-ALPHANUMERIC character (or the string's edge), not
 * `\b`: apostrophes, punctuation and whitespace all end a word, while letters and digits continue it. The leading
 * group is consumed, so a cue at the start of the string still matches even though there is no character before it.
 */
const cuePattern = (cue: string): RegExp => new RegExp(`(^|[^a-z0-9])${escapeCue(cue)}(?=$|[^a-z0-9])`);

/**
 * Precompile the patterns once per shelf. `WORKSPACE_KNOWLEDGE_CATEGORIES` is the wire's list, so a shelf the
 * this build knows cannot silently lack a matcher; a future category added to the wire needs a cue row here before
 * it can ever be inferred (until then the store refuses rather than guessing).
 */
const KNOWLEDGE_KIND_PATTERNS: readonly (readonly [WorkspaceKnowledgeCategory, readonly RegExp[]])[] =
    WORKSPACE_KNOWLEDGE_CATEGORIES.map((kind) => [kind, (KNOWLEDGE_KIND_CUES[kind] ?? []).map(cuePattern)] as const);

/**
 * Resolve a free-text knowledge question to the ONE shelf it names, or `undefined` when that is not knowable.
 *
 * The caller uses this only when no explicit shelf was chosen: an Author who picked a shelf keeps it, and the
 * store never lets inference overrule an explicit kind. Curly apostrophes are folded to straight ones so
 * "Who’s the keeper?" and "Who's the keeper?" are the same question.
 */
export function knowledgeKindFromQuestion(question: string): WorkspaceKnowledgeCategory | undefined {
    // Fold case and typographic apostrophes, and collapse runs of whitespace so a phrase cue ("who is", "where is")
    // still matches a question with a double space or a newline in it.
    const text = question
        .toLowerCase()
        .replace(/[’‘]/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
    const named = KNOWLEDGE_KIND_PATTERNS.filter(([, patterns]) => patterns.some((pattern) => pattern.test(text)));

    // EXACTLY ONE DISTINCT SHELF OR NOTHING. Several cues for the same shelf are one answer; cues for two shelves
    // ("which character found the sword?") are a genuine ambiguity, and the caller must ask the Author to choose.
    return named.length === 1 ? named[0]![0] : undefined;
}
