// Every number measured in this visit, kept in memory only (nothing is stored, nothing leaves the page by itself),
// for the sections to show and for "Copy my results". Owner: PAGE.
import { signal } from '@preact/signals';

export interface Result {
  /** Section and line, e.g. 'Measured: one combination'. */
  title: string;
  /** Plain lines, each one number with its words. */
  lines: string[];
  /** The settings it ran with. */
  settings: string;
  /** Local time it finished. */
  at: string;
}

/** By key (a measurement run again replaces its earlier result). */
export const results = signal<Record<string, Result>>({});

export function record(key: string, title: string, settings: string, lines: string[]): void {
  const at = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  results.value = { ...results.value, [key]: { title, lines, settings, at } };
}
