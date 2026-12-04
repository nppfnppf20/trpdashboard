// The summary length (brief or detailed), shared by the "also write a summary?" popup and the summary view, and
// remembered in this browser.
import { writable } from 'svelte/store';

const KEY = 'trp.workbook.summaryStyle';
const clean = s => (s === 'detailed' ? 'detailed' : 'brief');

export const summaryStyle = writable(clean(typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null));

export function setSummaryStyle(s) {
  summaryStyle.set(clean(s));
  try { localStorage.setItem(KEY, clean(s)); } catch { /* remembering the choice is optional */ }
}
