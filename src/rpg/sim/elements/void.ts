// Void's mechanics: a STUB. Owner: the Void owner, who writes `export const ELEMENT = defineElement({...})` here
// from the core's primitives and triggers (concept/docs/next/ELEMENTS_BUILD.md, "How to build an element"; the
// worked example is ./poison.ts). While it is null, Void is listed but cannot be chosen (its data is a stub too).
import type { ElementImpl } from './core';

export const ELEMENT: ElementImpl | null = null;
