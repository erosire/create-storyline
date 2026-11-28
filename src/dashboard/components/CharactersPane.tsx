// The KNOWLEDGE section's Characters subdirectory — the sheet the crew builds from the Summary, now
// stored as WORKSPACE knowledge instead of a per-Story cast.
//
// WHAT MOVED, AND WHAT DID NOT. Through T-W4 this pane rendered `view.cast`: one sheet per book, with its
// own "the cast the STORY is written against" framing. T2 (2026-11-28) unifies that sheet into the
// workspace's Characters knowledge — one entry per person, shared by every Story, still there after a
// Story is deleted — so the pane's rows come from `GET /knowledge` (the frame the shell hands it) and its
// per-story framing is gone. What survived is the panel key (`{panel:'characters'}`), the rail row, the
// pane's tests, and the rule the pane was always built on: it may ASK (an Editor directive, a Researcher
// request) and it never edits a row itself.
//
// WHY THIS FILE IS THREE LINES OF LOGIC. The pane body, the entry card, the request form and the requests
// list are shared with Locations and Items (`knowledge-pane.tsx`), so the three subdirectories cannot grow
// three different sets of affordances. This file carries the CATEGORY and nothing else; the words for it
// are in the shared copy table.
import type { WorkspaceKnowledgeFrame } from '../api';
import type { StoryActions } from './story-contract';
import { KnowledgePane } from './knowledge-pane';

export interface CharactersPaneProps {
    /** The workspace knowledge frame — `entries: null`/absent means the read has not landed. */
    knowledge?: WorkspaceKnowledgeFrame;
    actions: StoryActions;
    /** The open Story, for the directive footer only; the entries themselves belong to no Story. */
    storyId?: string;
    /** The rail's selected entry, when the Author clicked one name. */
    selectedRef?: string;
}

export function CharactersPane({ knowledge, actions, storyId, selectedRef }: CharactersPaneProps) {
    return (
        <KnowledgePane category="characters" knowledge={knowledge} actions={actions} storyId={storyId} selectedRef={selectedRef} />
    );
}

export default CharactersPane;
