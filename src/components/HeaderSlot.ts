import { createContext, type ReactNode } from 'react'

/**
 * What a page header shows at its right when the page gives no `actions` of
 * its own. The app shell fills it (with Sync, for the player's own pages);
 * outside the shell, and on a shared public profile, it is empty.
 */
export const HeaderSlot = createContext<ReactNode>(null)
