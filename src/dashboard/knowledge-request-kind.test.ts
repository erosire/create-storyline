// R3 (2026-12-01) — the question→shelf contract, pinned as a table so every cue and every refusal is visible.
//
// This resolver is the desk's only guess about a shelf. A regression here files a character question under Items
// or, worse, silently defaults a general question to a shelf the Author never chose. The table therefore covers:
// each shelf at least once, case and punctuation, smart apostrophes, whole-word boundaries (no `characterization`,
// `personality`, `skillset`, `superpower`, `allocation`), no-cue refusals, and conflicting shelves.
import { describe, expect, it } from 'vitest';

import { knowledgeKindFromQuestion } from './knowledge-request-kind';
import type { WorkspaceKnowledgeCategory } from '../types';

describe('knowledgeKindFromQuestion — one confident shelf or nothing', () => {
    const cases: ReadonlyArray<readonly [string, WorkspaceKnowledgeCategory | undefined]> = [
        // Every shelf, through its own word and through an ordinary synonym.
        ['Who is Hale, the archivist?', 'characters'],
        ['Who   is Hale?', 'characters'],
        ['Describe the protagonist.', 'characters'],
        ['Tell me about this person.', 'characters'],
        ['WHAT DOES THE CHARACTER NEED?', 'characters'],
        ['Which characters live in the archive?', 'characters'],
        ['Who’s the keeper of the stacks?', 'characters'],

        ['Where is the drowned city?', 'locations'],
        ['What is this place called?', 'locations'],
        ['Describe the northern kingdom.', 'locations'],
        ['LOCATION-based question', 'locations'],
        ['Which towns sit on the salt road?', 'locations'],
        ['Where does the salt road lead?', 'locations'],

        ['What is the tide bell, as an object?', 'items'],
        ['Describe the ancient sword.', 'items'],
        ['Which item carries the mark?', 'items'],
        ['Tell me about the artifact, please.', 'items'],
        ['What does the weapon weigh?', 'items'],

        ['What ability lets her breathe underwater?', 'skills'],
        ['Explain the spell.', 'skills'],
        ['Which skills does she have?', 'skills'],
        ['Describe the family talent.', 'skills'],
        ['What powers the ritual grants?', 'skills'],

        // Several cues for the SAME shelf are one answer, not a conflict.
        ['Which location is the place where the city stands?', 'locations'],

        // NO CUE — the desk must ask the Author to choose, not fall back to a shelf.
        ['', undefined],
        ['   ', undefined],
        ['Tell me about the flood year.', undefined],

        // WHOLE-WORD BOUNDARIES — substrings inside another word are not cues.
        ['A characterization of the archive.', undefined],
        ['Her personality is guarded.', undefined],
        ['That skillset is rare.', undefined],
        ['The superpower is rare.', undefined],
        ['The allocation of seats.', undefined],
        ['The townsfolk remember.', undefined],

        // CONFLICTING SHELVES — a character's sword can be either shelf, so the resolver refuses rather than
        // silently picking one.
        ['Which character found the sword?', undefined],
        ['Where is the item kept?', undefined],
        ['Who is the item keeper?', undefined]
    ];

    it.each(cases)('resolves %j to %j', (question, expected) => {
        expect(knowledgeKindFromQuestion(question)).toBe(expected);
    });
});
