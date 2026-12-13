// The skills drawer's sizes, for code that must make room for it (the board's lift under the drawer) without
// importing the drawer itself. No imports, no styles: safe for the renderer and for tests.

/** The drawer's height in CSS px while it is open (its tabs, its content and its edges). It sits directly on top
 *  of the dock (the tower's card), so its top edge is at: screen height - dock height - DRAWER_PX. */
export const DRAWER_PX = 280;
/** How long the drawer takes to slide up or down, in ms. */
export const DRAWER_MS = 220;
