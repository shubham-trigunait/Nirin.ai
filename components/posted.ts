'use client';
/** What was shared or unshared since the app was opened. Going back shows a page as it was before, so screens ask here first. */
const now = new Map<number, boolean>();
let stale = false;
export const mark = (id: number, shared: boolean) => { now.set(id, shared); stale = true; };
/** Something was saved or removed: the Library is out of date. */
export const changed = () => { stale = true; };
export const isPosted = (id: number, was: boolean) => now.get(id) ?? was;
/** True once after a change, for the screen that should then ask the server again. */
export const outdated = () => { const was = stale; stale = false; return was; };
