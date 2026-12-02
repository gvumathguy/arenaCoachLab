import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // Agents work in their own repo copies under .claude/worktrees; their tests aren't this tree's.
    exclude: [...configDefaults.exclude, '.claude/**'],
  },
})
