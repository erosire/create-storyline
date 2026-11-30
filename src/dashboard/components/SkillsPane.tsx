// The KNOWLEDGE section's Skills subdirectory (T11) — the ABILITIES shelf, built on exactly the same
// parts as Characters, Locations and Items.
//
// WHAT A SKILL IS HERE: an ability the books turn on, real or invented — reading a sealed index,
// ringing a tide bell true, surviving a crossing. It is deliberately NOT an Item: Items are PHYSICAL
// OBJECTS (a bell, a citation, a key), and a shelf that mixed the technique with the object would
// make both harder to find while writing. The pane's copy says so in both directions.
//
// WHY THIS FILE IS THIS SMALL. Everything the Author can do here lives in `knowledge-pane.tsx` (the
// structured cards, links, export, two-step delete and requests list; the Researcher request is the
// shell bar's), so the fourth shelf is a category in the wire mirror plus a copy row — not a fourth
// pane to keep in sync.
import type { WorkspaceKnowledgeFrame } from '../api';
import type { StorySelection } from './story-nav';
import type { StoryActions } from './story-contract';
import { KnowledgePane } from './knowledge-pane';

export interface SkillsPaneProps {
    /** The workspace knowledge frame — `entries: null`/absent means the read has not landed. */
    knowledge?: WorkspaceKnowledgeFrame;
    actions: StoryActions;
    /** The open Story, for the directive footer only; the entries themselves belong to no Story. */
    storyId?: string;
    /** The workspace id an export names (the wire's `story_id`); defaults to {@link storyId}. */
    workspaceId?: string;
    /** The rail's selected entry, when the Author clicked one skill. */
    selectedRef?: string;
    /** The rail's navigation verb, so links/backlinks/request rows can move the desk. */
    onSelect?: (selection: StorySelection) => void;
}

export function SkillsPane({ knowledge, actions, storyId, workspaceId, selectedRef, onSelect }: SkillsPaneProps) {
    return (
        <KnowledgePane
            category="skills"
            knowledge={knowledge}
            actions={actions}
            storyId={storyId}
            workspaceId={workspaceId}
            selectedRef={selectedRef}
            onSelect={onSelect}
        />
    );
}

export default SkillsPane;
