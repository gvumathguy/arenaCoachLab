import { defineConfig } from 'vitest/config'

// The backend's tests against the local Firebase emulators (docs/BACKEND.md).
// Run through `npm run test:emulator`, which starts the emulators on the demo
// project first. Their files end in `.emu.ts`, so `npm test` never picks them up.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/core/services/backend/emulator/**/*.emu.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
})
