// Barrel for the dashboard (W9-W13). Only the shell's own surface is re-exported: W10/W11's
// components (StoryView, CrewPanel, TemplatesPanel, and their panes) are separate waves with
// their own files, and a barrel that names them before they land breaks every consumer of
// this one. `api.ts` and `state.ts` are the cross-wave contract — T9 imports exactly these two.
export * from './api';
export * from './shell-binding';
export * from './state';
export { AuthorQueue } from './components/AuthorQueue';
export { DirectiveBar } from './components/DirectiveBar';
export { HomeDesk } from './components/HomeDesk';
export { AgentsPanel } from './components/AgentsPanel';
export { StoryOutline } from './components/StoryOutline';
export { NewStoryForm } from './components/NewStoryForm';
// WORKSPACE CREATE (2026-11-30) — the name-only create dialog. It ships with `StoriesPanel` (the panel that opens it),
// and it is exported for the same reason the form beside it is: the shell's create surface, and the tests' handle on it.
export { NewWorkspaceDialog } from './components/NewWorkspaceDialog';
export { StoriesPanel, pendingTone, sortStories, storyRank, waitSentence } from './components/StoriesPanel';
export { StorylineApp } from './StorylineApp';
export { TopBar } from './components/TopBar';
