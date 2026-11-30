// The KNOWLEDGE section's Items subdirectory (T2, 2026-11-28) — the third sheet, built on exactly the
// same parts as Characters and Locations.
//
// WHAT AN ITEM IS HERE: an object the books turn on, real or invented — a citation that can be forged
// once, a bell that answers at the wrong tide, a key someone keeps. Like the other two kinds it is a
// WORKSPACE row: readable from every Story, kept when one is deleted, and written by the crew or the
// Researcher rather than by this pane.
//
// WHY THIS FILE IS THIS SMALL. Everything the Author can do here lives in `knowledge-pane.tsx` (the entry
// cards, the Editor directive, the requests list; the Researcher request is the shell bar's), so a fourth
// kind the server adds is a category in the wire mirror plus a copy row — not a fourth pane to keep in sync.
import type { WorkspaceKnowledgeFrame } from '../api';
import type { StorySelection } from './story-nav';
import type { StoryActions } from './story-contract';
import { KnowledgePane } from './knowledge-pane';

export interface ItemsPaneProps {
    /** The workspace knowledge frame — `entries: null`/absent means the read has not landed. */
    knowledge?: WorkspaceKnowledgeFrame;
    actions: StoryActions;
    /** The open Story, for the directive footer only; the entries themselves belong to no Story. */
    storyId?: string;
    /** The rail's selected entry, when the Author clicked one object. */
    selectedRef?: string;
    /** The workspace id an export names (the wire's `story_id`); defaults to {@link storyId}. */
    workspaceId?: string;
    /** The rail's navigation verb, so links/backlinks/request rows can move the desk. */
    onSelect?: (selection: StorySelection) => void;
}

export function ItemsPane({
    knowledge,
    actions,
    storyId,
    workspaceId,
    selectedRef,
    onSelect
}: ItemsPaneProps) {
    return (
        <KnowledgePane
            category="items"
            knowledge={knowledge}
            actions={actions}
            storyId={storyId}
            workspaceId={workspaceId}
            selectedRef={selectedRef}
            onSelect={onSelect}
        />
    );
}

export default ItemsPane;
