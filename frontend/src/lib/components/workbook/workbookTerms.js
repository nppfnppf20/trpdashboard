// @ts-nocheck
// What the workbook's first table is called. A PM project calls it the stage gate; a standard project calls it
// subject. That wording is the only difference between the modes, so it is kept here and read by the workbook
// components, the flags and the exports. The chosen mode is remembered in the browser per project (no database change).

import { writable } from 'svelte/store';

// Discharge conditions is planned: it shows in the switch but cannot be chosen yet.
export const WORKBOOK_MODES = [
  { id: 'pm', label: 'PM project' },
  { id: 'discharge', label: 'Discharge conditions', soon: true },
  { id: 'standard', label: 'Standard project' },
];

const PM = {
  tab: 'Stage gate',            // tab and sheet name
  tabLower: 'stage gate',
  One: 'Gate question',         // column heading, form label
  one: 'gate question',
  many: 'gate questions',
  ref: 'Gate ref',
  refs: 'Gate refs',
  refOne: 'gate ref',
  refMany: 'gate refs',
  add: 'Add gate question',
  level: n => `Stage Gate ${n}`,        // line under the page title
  levelField: n => `Stage Gate ${n}`,   // the locked field in the add form
};

const STANDARD = {
  tab: 'Subject',
  tabLower: 'subject',
  One: 'Subject',
  one: 'subject',
  many: 'subjects',
  ref: 'Subject ref',
  refs: 'Subject refs',
  refOne: 'subject ref',
  refMany: 'subject refs',
  add: 'Add subject',
  level: () => '',
  levelField: () => 'Standard project',
};

const BY_MODE = { pm: PM, standard: STANDARD };

export const terms = writable(STANDARD);

/** The wording for a mode, without changing what is on screen. */
export const termsFor = mode => BY_MODE[mode] || STANDARD;

export const isChoosable = mode => BY_MODE[mode] != null;

/** Switch the wording. An unknown or not-yet-available mode falls back to the standard wording. */
export function setWorkbookMode(mode) {
  terms.set(BY_MODE[mode] || STANDARD);
}

const KEY = id => `trp.workbook.mode.${id}`;

/** The mode last chosen for this project in this browser, or 'standard'. */
export function loadWorkbookMode(projectId) {
  try {
    const m = localStorage.getItem(KEY(projectId));
    return isChoosable(m) ? String(m) : 'standard';
  } catch {
    return 'standard';
  }
}

export function saveWorkbookMode(projectId, mode) {
  try { localStorage.setItem(KEY(projectId), mode); } catch { /* the choice just is not remembered */ }
}
