export interface Shortcut {
  readonly key: string;
  /** Where the key has this meaning; '' for anywhere that doesn't take typed text. */
  readonly where: string;
  readonly action: string;
}

/** Every shortcut the app has, as the help lists them. tests/shortcuts.test.mjs keeps README's table the same. */
export const SHORTCUTS: readonly Shortcut[] = [
  { key: '?', where: '', action: 'Show these shortcuts' },
  { key: '/', where: '', action: 'Focus the option bar' },
  { key: 'Space', where: 'outside fields and buttons', action: 'Spin' },
  { key: 'Enter', where: 'in the bar', action: 'Add the option(s)' },
  { key: 'Esc', where: 'in the bar', action: 'Clear the bar' },
  { key: 'Enter', where: 'editing an option', action: 'Save the change' },
  { key: 'Esc', where: 'editing an option', action: 'Cancel the change' },
  { key: 'Enter', where: 'in the name field', action: 'Save or replace' },
  { key: 'Esc', where: 'in the name field', action: 'Clear the name' },
  { key: 'Enter', where: 'renaming a saved wheel', action: 'Save the new name' },
  { key: 'Esc', where: 'renaming a saved wheel', action: 'Cancel the rename' },
  { key: 'Esc', where: 'in the import preview', action: 'Cancel the import' },
  { key: 'Esc', where: 'in the presenter view', action: 'Leave the view' },
  { key: 'Esc', where: 'in this list', action: 'Close it' },
];
