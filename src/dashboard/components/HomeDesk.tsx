// §10.2 U-10 / U-12 — the home desk.
//
// THE DESK IS THE REQUESTS QUEUE. It is the one cross-workspace surface: a workspace the Author closed can still be
// waiting on a finding approval, an escalation or a tool-gap request, so those rows stay reachable with no workspace
// open. It is NOT a place to answer an Idea any more: the idea row is gone from this screen and from the server's queue
// at the same time (`AuthorQueue.tsx`, `server/api/projections.ts:queueItems`), so no surface on the desk points at a
// tray.
//
// THERE IS NO CREATE TAB. Creating a workspace lives beside the Workspaces list (`+ New workspace`, which opens
// `NewWorkspaceDialog`) and on the directive bar at the foot of the content column; a second create surface as a tab
// on this desk duplicated that one act.

import { useDashboard } from '../state';
import { AuthorQueue } from './AuthorQueue';

export function HomeDesk() {
    const { queue } = useDashboard();
    const requestStories = new Set(queue.map((item) => item.story_id)).size;

    return (
        <section className="home" data-testid="home-desk">
            {/* THE TAB LIST, with the one destination this desk still owns. The Requests tab keeps its address and
                its row count; the create tab was removed, and the create itself lives beside the Workspaces list. */}
            <div className="home__tabs" role="tablist" aria-label="Dashboard">
                <button
                    type="button"
                    className="home__tab"
                    role="tab"
                    id="home-tab-requests"
                    aria-selected="true"
                    aria-controls="home-panel-requests"
                    data-active="true"
                >
                    Requests
                    {requestStories > 0 ? <span className="home__tab-count">{requestStories}</span> : null}
                </button>
            </div>
            {/* THE GATE, IN ONE LINE. Everything to the right of this screen — the phrase rail, the Knowledge section,
                Settings — belongs to a workspace, and there is none until the Author names one. */}
            <p className="home__hint" data-testid="home-desk-hint">
                Everything on this desk belongs to a workspace: its Seed, its phrases, its knowledge. Create one and
                the rest of the desk opens around it.
            </p>

            <div
                className="home__panel"
                role="tabpanel"
                id="home-panel-requests"
                aria-labelledby="home-tab-requests"
                data-testid="home-requests"
            >
                <AuthorQueue />
            </div>
        </section>
    );
}

export default HomeDesk;
