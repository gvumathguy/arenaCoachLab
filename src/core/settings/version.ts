/**
 * The version shown in Settings › About, from the build id (vite.config.ts: the build's time in
 * ISO form, the same id as version.json). Shown in UTC so everyone reads the same label.
 */
export function versionLabel(buildId: string | undefined): string {
  if (!buildId) return 'dev'
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(buildId)
  return m ? `${m[1]}.${m[2]}.${m[3]} (build ${m[4]}:${m[5]} UTC)` : buildId
}
