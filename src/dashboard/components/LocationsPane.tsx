// The KNOWLEDGE section's Locations subdirectory (T2, 2026-11-28) — new, and deliberately shaped exactly
// like Characters so the four sheets cannot drift apart.
//
// WHAT A LOCATION IS HERE: whatever the Author or the Editor asked the workspace to know. It is not a
// verified place — an invented city, a house that exists once in one chapter, and a real harbour written
// as fiction all get the same row. The kind says which sheet the subject belongs on, never whether it is
// true, and the pane never filters the rows by the open Story because the rows are shared across Stories.
//
// WHY THIS FILE IS THIS SMALL. The entries, the Editor directive and the requests list all come from
// `knowledge-pane.tsx`, which is where the four subdirectories' parity is actually guaranteed (the
// user's rule: "keep things consistent"). This file owns one decision: the category.
import type { WorkspaceKnowledgeFrame } from '../api';
import type { StorySelection } from './story-nav';
import type { StoryActions } from './story-contract';
import { KnowledgePane } from './knowledge-pane';

export interface LocationsPaneProps {
    /** The workspace knowledge frame — `entries: null`/absent means the read has not landed. */
    knowledge?: WorkspaceKnowledgeFrame;
    actions: StoryActions;
    /** The open Story, for the directive footer only; the entries themselves belong to no Story. */
    storyId?: string;
    /** The rail's selected entry, when the Author clicked one place. */
    selectedRef?: string;
    /** The workspace id an export names (the wire's `story_id`); defaults to {@link storyId}. */
    workspaceId?: string;
    /** The rail's navigation verb, so links/backlinks/request rows can move the desk. */
    onSelect?: (selection: StorySelection) => void;
}

export function LocationsPane({
    knowledge,
    actions,
    storyId,
    workspaceId,
    selectedRef,
    onSelect
}: LocationsPaneProps) {
    return (
        <KnowledgePane
            category="locations"
            knowledge={knowledge}
            actions={actions}
            storyId={storyId}
            workspaceId={workspaceId}
            selectedRef={selectedRef}
            onSelect={onSelect}
        />
    );
}

export default LocationsPane;
