// §10.2 U-10 / U-12 — the home desk.
//
// WORKSPACE (2026-11-29) — THE DESK KEEPS ITS TWO TABS, AND THE GATE MOVES OUT OF THEM. The upgrade's first rule is
// that the Author creates a Workspace before anything happens INSIDE one: no workspace, no Seed, no phrase, no
// knowledge. That gate is not enforced by hiding the other tab — the queue is the desk's only cross-workspace
// surface, the one list that aggregates every book at once — so it stays reachable from a closed workspace (the
// finding approvals, escalations and tool-gap requests it carries are still owed whatever book they came from).
// It is NOT a place to answer an Idea any more: the idea row is gone from this screen and from the server's queue
// at the same time (`AuthorQueue.tsx`, `server/api/projections.ts:queueItems`), so no surface on the desk points at
// a tray. The gate is instead enforced by the rest of the
// desk: with no workspace open there is no phrase rail, no Knowledge section and no Settings destination, so the
// create form is the only act with somewhere to put its answer. What the upgrade did here is rename the tab and the
// form under it: the press makes a WORKSPACE, not a Story.
//
// THE CREATE TAB is the entry point, and it asks for ONE thing: the workspace's NAME (T7 / C1 — the form used to
// collect a Seed and a chapter count too; the Seed belongs to a phrase and now arrives on that phrase's own Seed pane,
// and the count is a wire field the surfaces that bind a phase can still send). The directive bar
// at the foot of the content is the prompt path — one sentence can open a workspace and send it to that workspace's
// Editor, which queues the work and can ask a question through `requestAuthor` (P7) — the question lands in Requests.
//
// WHY TABS RATHER THAN TWO STACKED PANELS: the queue is a list of decisions, the create form is a draft the Author
// is writing. Showing both at once made the home screen read as one long dashboard; the tabs keep the front page
// one job at a time.

import { useDashboard } from '../state';
import { AuthorQueue } from './AuthorQueue';
import { NewStoryForm } from './NewStoryForm';

/** The home desk's tab. The shell owns it because the input bar sits outside the scroll area. */
export type HomeTab = 'requests' | 'create';

export interface HomeDeskProps {
    tab: HomeTab;
    onTab: (tab: HomeTab) => void;
}

export function HomeDesk({ tab, onTab }: HomeDeskProps) {
    const { queue } = useDashboard();
    const requestStories = new Set(queue.map((item) => item.story_id)).size;

    return (
        <section className="home" data-testid="home-desk">
            {/* THE TAB LIST, always two: the desk's own header row. `home-desk-headline`/`home-desk-hint` retired
                with the single-tab desk — the tab names below carry the same words. */}
            <div className="home__tabs" role="tablist" aria-label="Dashboard">
                <button
                    type="button"
                    className="home__tab"
                    role="tab"
                    id="home-tab-requests"
                    aria-selected={tab === 'requests'}
                    aria-controls="home-panel-requests"
                    data-active={tab === 'requests' ? 'true' : 'false'}
                    onClick={() => onTab('requests')}
                >
                    Requests
                    {requestStories > 0 ? <span className="home__tab-count">{requestStories}</span> : null}
                </button>
                <button
                    type="button"
                    className="home__tab"
                    role="tab"
                    id="home-tab-create"
                    aria-selected={tab === 'create'}
                    aria-controls="home-panel-create"
                    data-active={tab === 'create' ? 'true' : 'false'}
                    onClick={() => onTab('create')}
                >
                    Create New Workspace
                </button>
            </div>
            {/* THE GATE, IN ONE LINE. The desk keeps both tabs (see the header), so the upgrade's rule is stated
                rather than enforced by hiding a panel: everything to the right of this screen — the phrase rail, the
                Knowledge section, Settings — belongs to a workspace, and there is none until this form answers. */}
            <p className="home__hint" data-testid="home-desk-hint">
                Everything on this desk belongs to a workspace: its Seed, its phrases, its knowledge. Create one and
                the rest of the desk opens around it.
            </p>

            {tab === 'requests' ? (
                <div
                    className="home__panel"
                    role="tabpanel"
                    id="home-panel-requests"
                    aria-labelledby="home-tab-requests"
                    data-testid="home-requests"
                >
                    <AuthorQueue />
                </div>
            ) : (
                <div
                    className="home__panel home__panel--create"
                    role="tabpanel"
                    id="home-panel-create"
                    aria-labelledby="home-tab-create"
                    data-testid="home-create"
                >
                    <NewStoryForm />
                </div>
            )}
        </section>
    );
}

export default HomeDesk;
