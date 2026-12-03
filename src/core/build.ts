/**
 * The build this app came from, baked in by vite.config.ts (scripts/buildTarget.ts). Constants:
 * never read from the URL, storage or the environment at runtime. Tests run without the
 * defines, so they get the Lab's build (backend off); a test of the production build mocks
 * this module.
 */
declare const __LAB_PRODUCTION__: boolean | undefined
declare const __LAB_BACKEND__: boolean | undefined

/** The build that replaces the live app (`SITE_TARGET=production`): no Lab-only UI. */
export const PRODUCTION: boolean = typeof __LAB_PRODUCTION__ !== 'undefined' && __LAB_PRODUCTION__ === true
/** The real backend is on (`LAB_BACKEND=on`): the live project in a production build, the emulators otherwise. */
export const BACKEND_ON: boolean = typeof __LAB_BACKEND__ !== 'undefined' && __LAB_BACKEND__ === true
