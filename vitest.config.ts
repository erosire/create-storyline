// Vitest configuration uses happy-dom because the package ships a React dashboard.
// Mirrors distribution/chat-assistant/vitest.config.ts.
import { defineConfig } from 'vitest/config';
import { formatBuildStamp } from './src/dashboard/build-stamp.ts';
import { fileURLToPath } from 'node:url';

// Mirror vite.config.ts's `__APP_BUILD_STAMP__` define so tests resolve the same
// global the shipped bundle renders. The value is the test run's clock; no test
// depends on it beyond the format. A plain global define, not
// `import.meta.env`, because vitest's runtime materializes `import.meta.env` and
// swallows env-scoped defines in test runs.
const APP_BUILD_STAMP = formatBuildStamp(new Date());

// Keep test discovery scoped to this package. `passWithNoTests` is what keeps
// `yarn workspace @erosire/create-storyline test` green at scaffold time, before
// T1/T2 have added any spec files.
export default defineConfig({
    define: {
        __APP_BUILD_STAMP__: JSON.stringify(APP_BUILD_STAMP)
    },
    test: {
        setupFiles: [fileURLToPath(new URL('../../../vitest.setup.ts', import.meta.url))],
        environment: 'happy-dom',
        globals: true,
        include: ['src/**/*.{test,spec}.{ts,tsx}'],
        passWithNoTests: true,
        // Harness-backed suites (lane runs, streaming) routinely exceed vitest's
        // default ceilings (5s test / 10s hook) under a parallel turbo run; a
        // timed-out test also leaves its in-flight stream running and poisons the
        // next test in the file. Both get explicit headroom up front.
        testTimeout: 60_000,
        hookTimeout: 60_000
    }
});
