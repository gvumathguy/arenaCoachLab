// Regenerates docs/BRAIN_LOG.md from src/core/brain/entries.ts. Run: npm run brain-log
import { writeFileSync } from 'node:fs'
import { BRAIN_ENTRIES } from '../src/core/brain/entries.ts'
import { renderMarkdown } from '../src/core/brain/brainLog.ts'

writeFileSync(new URL('../docs/BRAIN_LOG.md', import.meta.url), renderMarkdown(BRAIN_ENTRIES))
console.log(`docs/BRAIN_LOG.md: ${BRAIN_ENTRIES.length} entries`)
