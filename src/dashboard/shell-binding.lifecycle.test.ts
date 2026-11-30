// T4 / PER-PIECE LIFECYCLE (2026-11-30) — the tolerant action bindings.
//
// `StoryActions`/`ShellActions` accept the pinned `(storyId, id)` call and the desk's local `(id)` call, with the
// shell's Story filled in. The scoped lifecycle verbs must land on the same store method either way, and they must be
// distinct from the retired aggregate `resume`.
import { describe, expect, it } from 'vitest';

import type { ApiClient } from './api';
import { shellActions } from './shell-binding';
import { fakeHarness, storyRow } from './testing/shell-fakes';

/** The call list of one mocked client method, as plain argument tuples. */
function callsOf(client: ApiClient, method: keyof ApiClient): unknown[][] {
    return (client[method] as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

describe('shellActions — scoped lifecycle bindings (T4)', () => {
    it('routes pinned and local phrase calls to the row id and the shell’s Story', async () => {
        const { client, store } = fakeHarness([storyRow('s1')]);
        const actions = shellActions(store, 's1');

        await actions.stopPhrase?.('s1', 'ph_summary_2');
        await actions.resumePhrase?.('ph_summary_1');

        expect(callsOf(client, 'stopPhrase')).toEqual([['s1', 'ph_summary_2']]);
        expect(callsOf(client, 'resumePhrase')).toEqual([['s1', 'ph_summary_1']]);
        // The aggregate verb is not in the binding table any more.
        expect('resume' in actions).toBe(false);
    });

    it('routes pinned and local knowledge calls to the shelf category and the shell’s Story', async () => {
        const { client, store } = fakeHarness([storyRow('s1')]);
        const actions = shellActions(store, 's1');

        await actions.stopKnowledge?.('s1', 'locations');
        await actions.resumeKnowledge?.('items');

        expect(callsOf(client, 'stopKnowledge')).toEqual([['s1', 'locations']]);
        expect(callsOf(client, 'resumeKnowledge')).toEqual([['s1', 'items']]);
    });
});
