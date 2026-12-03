// Vite configuration for the Storyline UI (this package is the dashboard only;
// the server is the separate `@underload/storyline` package/repository). Modelled
// on distribution/chat-assistant/vite.config.ts — the repo's only other
// dashboard+harness app — with the mount contract and the dev port/proxy swapped
// for this package's decisions.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { formatBuildStamp } from './src/dashboard/build-stamp.ts';

// Build identity for the topbar brand: the date and time this UI was built,
// formatted MM.DD.HHMMSS. Composed ONCE per build because the stamp names the
// artifact that was produced — a clock read in the browser would show the
// visitor's time instead. A plain global define — not `import.meta.env` —
// because vitest's runtime rewrites `import.meta.env` access and silently
// swallows env-scoped defines during test runs, whereas esbuild substitutes a
// plain identifier identically in the vite build, the dev server, and vitest.
const APP_BUILD_STAMP = formatBuildStamp(new Date());

// The dev proxy target: the @underload/service GATEWAY (port 5000), not a
// private harness listener like chat-assistant's :5181. Storyline reaches its
// harness through a gateway endpoint module mounted at `/v1/storyline`, so the
// browser dev server has to front the gateway. Overridable for a developer who
// runs the gateway elsewhere.
const DEV_API_TARGET = process.env.STORYLINE_DEV_TARGET ?? 'http://127.0.0.1:5000';

export default defineConfig({
    plugins: [react()],
    // Pin the build stamp into the bundle (see the APP_BUILD_STAMP note above) —
    // mirrored by the define in vitest.config.ts so tests resolve the same
    // global the shipped UI renders.
    define: {
        __APP_BUILD_STAMP__: JSON.stringify(APP_BUILD_STAMP)
    },
    // Relative assets keep the build servable from any path, including a host
    // that mounts the UI under a prefix (e.g. served behind the gateway).
    base: './',
    server: {
        // 4510 — this package's UI dev port (4500 is chat-assistant's).
        port: 4510,
        // THE DEV PROXY: `/v1/storyline` is the one root the UI dials, so
        // proxying it makes `yarn dev` on :4510 same-origin with the gateway on
        // :5000. REST and the SSE feed (`GET /v1/storyline/stream`) share that
        // origin; the dashboard has no second transport and never dials a
        // harness socket or the model provider directly.
        proxy: {
            '/v1/storyline': {
                target: DEV_API_TARGET,
                changeOrigin: true
            }
        },
        // Never watch the repo-root scratch directory (see AGENTS.md "Scratch
        // Space"): chokidar holding files under Temp/ while a harness run
        // persists a turn surfaces as sporadic EPERM failures on Windows.
        watch: {
            ignored: ['**/Temp/**']
        }
    },
    build: {
        outDir: 'dist'
    }
});
