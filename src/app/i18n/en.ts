import type { LanguagePreference } from '../domain/language';
import type { AddError, WheelOption } from '../domain/options';
import type { PortableError } from '../domain/portable';
import type { WheelsError } from '../domain/saved-wheel';
import type { Palette, SpinLength, ThemePreference } from '../domain/settings';
import type { StarterTexts } from '../domain/starters';

/*
 * Every text a person can see or hear, in English (ADR 0011). A text with a changing part is a function that returns the
 * whole sentence. Only types are imported, so that node --test can load this file; limits are passed in.
 */

/** The numbers that the error texts name. */
export interface Limits {
  /** Characters the option bar takes at once. */
  readonly list: number;
  /** Characters in an option. */
  readonly label: number;
  readonly options: number;
  readonly weight: number;
  /** Characters in a wheel's name. */
  readonly name: number;
  readonly wheels: number;
}

type ErrorTexts<E extends string> = Readonly<Record<E, (limits: Limits) => string>>;

const quoted = (names: readonly string[]) => names.map((name) => `"${name}"`).join(', ');
const onOff = (on: boolean) => (on ? 'on' : 'off');

export const EN = {
  /** The same in every language. */
  name: 'Wheel of Misfortune',

  undo: 'Undo',
  save: 'Save',
  cancel: 'Cancel',
  edit: 'Edit',
  moveUp: 'Move up',
  moveDown: 'Move down',
  /** Under a field whose text is still what is stored. */
  enterSaves: 'Enter saves, Esc cancels.',
  percent: (value: number) => `${String(value)}%`,
  /** An option with a weight other than 1. */
  weighted: (label: string, weight: number) => `${label} (weight ${String(weight)})`,

  /** The options of a first start. A sample that was ever released stays in storage/old-keys.ts for good. */
  samples: [
    'Do the dishes',
    'Take out the trash',
    'Fold the laundry',
    'Walk the dog',
    'Clean the bathroom',
    'Buy the snacks',
  ],

  starters: {
    dinner: { name: 'Dinner', options: ['Pizza', 'Tacos', 'Sushi', 'Pasta', 'Curry', 'Stir-fry'] },
    chores: {
      name: 'Chores',
      options: ['Dishes', 'Laundry', 'Vacuuming', 'Bins', 'Cooking', 'Bathroom'],
    },
    'yes-no': { name: 'Yes or no', options: ['Yes', 'No'] },
  } satisfies StarterTexts,

  addErrors: {
    empty: () => 'Type an option first.',
    'input-too-long': ({ list }: Limits) =>
      `That's too much text at once (${String(list)} characters at most).`,
    'label-too-long': ({ label }: Limits) =>
      `Each option can be ${String(label)} characters at most.`,
    duplicate: () => 'That option is already on the wheel.',
    'too-many': ({ options }: Limits) => `The wheel holds ${String(options)} options at most.`,
    spinning: () => 'Wait for the wheel to stop.',
    'weight-range': ({ weight }: Limits) =>
      `A weight goes from 1 to ${String(weight)}. To keep the number in the name, add x1 after it.`,
    several: () => "Change one option at a time: a name can't have a comma.",
    missing: () => 'That option is no longer on the wheel.',
  } satisfies ErrorTexts<AddError>,

  wheelsErrors: {
    'empty-name': () => 'Type a name first.',
    'name-too-long': ({ name }: Limits) => `A name can be ${String(name)} characters at most.`,
    'no-options': () => 'Add an option to the wheel before saving it.',
    full: ({ wheels }: Limits) =>
      `You can keep ${String(wheels)} wheels at most. Delete one first.`,
    exists: () => 'A wheel with that name is already saved. Nothing was changed.',
    missing: () => 'That wheel is no longer saved.',
    spinning: () => 'Wait for the wheel to stop.',
    storage: () => "Nothing was changed: this browser's storage is blocked or full.",
  } satisfies ErrorTexts<WheelsError>,

  portableErrors: {
    'too-large': 'Too big to be a wheel. Nothing was changed.',
    damaged: "Damaged or cut short, so it can't be read. Nothing was changed.",
    'not-a-wheel': "This isn't a Wheel of Misfortune wheel. Nothing was changed.",
    'newer-version':
      'Made by a newer version of the app. Reload this page, then try again. Nothing was changed.',
    'broken-rule':
      'A wheel in it breaks a rule, such as a repeated name, too many options or a hidden character. Nothing was changed.',
  } satisfies Readonly<Record<PortableError, string>>,

  /** Inside another site's frame. */
  framed: {
    notice: "The wheel is switched off inside another site's frame.",
    open: 'Open Wheel of Misfortune in its own tab',
  },

  topbar: {
    tagline: 'Let fate decide who does it.',
    theme: 'Theme',
    themes: { system: 'System', light: 'Light', dark: 'Dark' } satisfies Record<
      ThemePreference,
      string
    >,
    palette: 'Colours',
    palettes: { classic: 'Classic', ocean: 'Ocean', forest: 'Forest' } satisfies Record<
      Palette,
      string
    >,
    language: 'Language',
    /** A language's own name is never translated. */
    languages: { system: 'System', en: 'English', es: 'Español' } satisfies Record<
      LanguagePreference,
      string
    >,
    help: 'Keyboard shortcuts',
    helpHint: 'Keyboard shortcuts (?)',
  },

  stage: {
    title: 'The wheel',
    emptyWheel: 'Empty wheel',
    wheel: (options: readonly Pick<WheelOption, 'label' | 'weight'>[]) =>
      `Wheel with ${String(options.length)} ${options.length === 1 ? 'option' : 'options'}: ${options
        .map(({ label, weight }) => (weight === 1 ? label : `${label} \u00d7${String(weight)}`))
        .join(', ')}`,
    spin: 'Spin',
    spinning: 'Spinning…',
    controls: 'Spin controls',
    /** Around the name of the key. */
    hint: { before: 'Or press ', key: 'Space', after: '.' },
    skip: 'Skip',
    /** The result follows, in an element of its own. */
    chosen: 'Fate has chosen:',
    tooFewActive: "Spinning needs two options that aren't paused. Resume or add some.",
    tooFew: 'Add at least two options to spin.',
    spinLength: 'Spin length',
    spinLengths: { none: 'None', short: 'Short', normal: 'Normal', long: 'Long' } satisfies Record<
      SpinLength,
      string
    >,
    effects: 'Sound and confetti',
    sound: 'Sound',
    volume: 'Volume',
    confetti: 'Confetti',
    present: 'Presenter view',
    leavePresenter: 'Leave presenter view',
  },

  footer: 'Works offline. Nothing leaves this device unless you share it.',

  saveWarning: {
    unreadable:
      "Your saved options can't be read, so changes here aren't kept. Reload the page to try again.",
    failed: "Changes can't be saved: this browser's storage is blocked or full.",
  },

  bar: {
    label: 'Add options',
    placeholder: 'pizza, tacos, sushi',
    add: 'Add',
    /** Around the key "/". */
    hint: {
      before:
        'Separate several with commas, or paste one per line. End one with x2 to make it twice as likely. ',
      after: ' jumps here from anywhere.',
    },
    willAdd: (options: readonly string[]) => `Press Enter to add ${options.join(', ')}.`,
    addedOne: (option: string) => `Added ${option}.`,
    addedSeveral: (count: number) => `Added ${String(count)} options.`,
    pasteTooLong: ({ list }: Limits) =>
      `That's too much text at once (${String(list)} characters at most). Nothing was pasted.`,
  },

  options: {
    title: 'Options',
    eliminate: 'Misfortune mode: remove the winner after each spin',
    empty: 'No options yet.',
    paused: 'Paused',
    weight: (weight: number) => `weight ${String(weight)}`,
    pause: 'Pause',
    resume: 'Resume',
    editNamed: (label: string) => `Edit ${label}`,
    pauseNamed: (label: string) => `Pause ${label}`,
    resumeNamed: (label: string) => `Resume ${label}`,
    moveUpNamed: (label: string) => `Move up ${label}`,
    moveDownNamed: (label: string) => `Move down ${label}`,
    removeNamed: (label: string) => `Remove ${label}`,
    sort: 'Sort A to Z',
    shuffle: 'Shuffle',
    clear: 'Clear all',
    willSave: (option: string) => `Press Enter to save ${option}.`,
    saved: (label: string, weight: number) =>
      weight === 1 ? `Saved "${label}".` : `Saved "${label}" (weight ${String(weight)}).`,
    pausedNamed: (label: string) => `Paused "${label}".`,
    resumedNamed: (label: string) => `Resumed "${label}".`,
    moved: (label: string, position: number, of: number) =>
      `Moved "${label}" to position ${String(position)} of ${String(of)}.`,
    removed: (label: string) => `Removed "${label}". You can undo this.`,
    cleared: 'Cleared all options. You can undo this.',
    back: 'Your earlier options are back.',
    sorted: 'Sorted A to Z. You can undo this.',
    alreadySorted: 'Already sorted.',
    shuffled: 'Shuffled the options. You can undo this.',
    shuffledSame: 'The shuffle kept the same order.',
    starters: 'Starter wheels',
    starterNamed: (name: string) => `${name} starter wheel`,
    starterLoaded: (name: string) => `Loaded the "${name}" starter wheel. You can undo this.`,
    starterAlready: (name: string) => `The "${name}" starter wheel is already loaded.`,
  },

  share: {
    copy: 'Copy link to this wheel',
    showCode: 'Show QR code',
    hideCode: 'Hide QR code',
    note: 'Anyone with the link or the code can read the options.',
    address: 'Link to this wheel',
    code: 'QR code for the link to this wheel',
    codeHint: (leftOut: boolean) =>
      `Scan it with another device to open this wheel.${leftOut ? ' Paused options are left out.' : ''}`,
    copied: (leftOut: boolean) => `Link copied.${leftOut ? ' Paused options are left out.' : ''}`,
    copyRefused: "This browser didn't allow copying. Copy the link below.",
    codeShown: (leftOut: boolean) =>
      `QR code shown.${leftOut ? ' Paused options are left out.' : ''}`,
    codeTooBig: 'This wheel is too big for a QR code. Copy the link instead.',
    noOptions: "Add an option that isn't paused, then copy the link.",
    hidden:
      'An option has a hidden character or nothing to see, so no link was made. Edit or remove it, then try again.',
  },

  /** A wheel from a link. */
  offer: {
    title: 'Someone shared a wheel with you',
    question:
      'Use it in place of your current options? You can undo that, and your saved wheels stay as they are.',
    /** The percentage is 0 for less than one. */
    odds: (weight: number, percent: number) =>
      `(weight ${String(weight)}, ${percent === 0 ? 'under 1%' : `${String(percent)}%`} chance)`,
    use: 'Use this wheel',
    keep: 'Keep mine',
    used: 'Now using the wheel from the link. You can undo this.',
    kept: 'Kept your wheel.',
    refused: (reason: string) => `That link couldn't be opened. ${reason}`,
  },

  wheels: {
    title: 'Saved wheels',
    name: 'Save this wheel as',
    replace: 'Replace',
    load: 'Load',
    saveName: 'Save name',
    modeOn: 'Misfortune mode on',
    empty: 'No saved wheels yet.',
    unreadable: "Saved wheels can't be read: this browser's storage is blocked.",
    renameNamed: (name: string) => `New name for ${name}`,
    loadNamed: (name: string) => `Load ${name}`,
    editNamed: (name: string) => `Edit saved wheel ${name}`,
    moveUpNamed: (name: string) => `Move up saved wheel ${name}`,
    moveDownNamed: (name: string) => `Move down saved wheel ${name}`,
    deleteNamed: (name: string) => `Delete saved wheel ${name}`,
    willSave: (name: string) => `Press Enter to save the wheel as "${name}".`,
    willReplace: (name: string) => `Press Enter to replace the saved wheel "${name}".`,
    willRename: (name: string) => `Press Enter to rename it to "${name}".`,
    saved: (name: string, misfortune: boolean) =>
      `Saved "${name}"${misfortune ? ', with misfortune mode on' : ''}.`,
    replaced: (name: string, misfortune: boolean) =>
      `Replaced "${name}"${misfortune ? ', with misfortune mode on' : ''}. You can undo this.`,
    loaded: (name: string, undoable: boolean) =>
      `Loaded "${name}".${undoable ? ' You can undo this.' : ''}`,
    loadedMode: (name: string, misfortune: boolean, undoable: boolean) =>
      `Loaded "${name}". Misfortune mode is now ${onOff(misfortune)}.${undoable ? ' You can undo this.' : ''}`,
    deleted: (name: string) => `Deleted "${name}". You can undo this.`,
    restored: (name: string) => `Restored "${name}".`,
    renamed: (from: string, to: string) => `Renamed "${from}" to "${to}".`,
    moved: (name: string, position: number, of: number) =>
      `Moved "${name}" to position ${String(position)} of ${String(of)}.`,
    optionsBack: 'Your earlier options are back.',
    modeBack: (misfortune: boolean) => `Misfortune mode is ${onOff(misfortune)} again.`,
    optionsAndModeBack: (misfortune: boolean) =>
      `Your earlier options are back. Misfortune mode is ${onOff(misfortune)} again.`,
  },

  files: {
    title: 'Wheel files',
    export: 'Export wheels',
    choose: 'Import from a file',
    saving: (wheels: number, file: string, someMisfortune: boolean) =>
      `Saving ${wheels === 1 ? '1 wheel' : `${String(wheels)} wheels`} to "${file}". Anyone who has the file can read it.${someMisfortune ? " Misfortune mode isn't part of the file." : ''}`,
    notSaved: "This browser couldn't save the file.",
    hiddenName: (name: string) =>
      `The name of "${name}" has a hidden character, so nothing was exported. Choose Edit on that wheel, type its name again, save it, then export.`,
    hiddenLabel: (name: string) =>
      `"${name}" has an option with a hidden character or nothing to see, so nothing was exported. Load that wheel, edit or remove the option, save it again, then export.`,
    nothingToExport: 'Save a wheel first, then export.',
    unreadableExport: "Your saved wheels can't be read, so nothing was exported.",
    reading: 'Reading the file…',
    refused: (reason: string) => `Couldn't import that file. ${reason}`,
    question: 'Import these wheels?',
    add: (name: string) => `Add "${name}"`,
    replace: (name: string) => `Replace "${name}"`,
    weight: (weight: number) => `(weight ${String(weight)})`,
    paused: '(paused)',
    unchanged: (name: string) => `"${name}" is already saved as it is.`,
    import: 'Import',
    /** Null when a failed read left them unknown. */
    imported: (counts: { readonly added: number; readonly replaced: number } | null) =>
      counts === null
        ? 'You can undo this.'
        : `Imported: ${String(counts.added)} added, ${String(counts.replaced)} replaced. You can undo this.`,
    undone: 'Import undone. Your saved wheels are as they were.',
    notUndone:
      "Your saved wheels have changed since the import, so it can't be undone. Nothing was changed.",
    changed: 'Your saved wheels changed, so nothing was imported. Check this new preview.',
    cancelled: 'Nothing was imported.',
    tooMany: ({ wheels }: Limits) =>
      `That would make more than ${String(wheels)} saved wheels. Delete some first. Nothing was changed.`,
    unreadableImport: "Your saved wheels can't be read, so nothing was imported.",
    nothingNew: 'Every wheel in that file is already saved. Nothing was changed.',
  },

  draws: {
    title: 'Draws and teams',
    note: 'Paused options are left out, and nothing is removed or saved.',
    tooFewActive: "Drawing needs two options that aren't paused. Resume or add some.",
    tooFew: 'Add at least two options to draw from.',
    waiting: 'You can draw once the wheel has stopped.',
    count: 'How many to draw',
    all: 'All, in order',
    draw: 'Draw',
    drawAll: (total: number) => `Put all ${String(total)} in order`,
    drawSome: (count: number) => `Draw ${String(count)}`,
    weights: 'Weights count: a heavier option is more likely to come out early.',
    short: (total: number) =>
      `There are only ${String(total)} options to draw from now, so all of them will be.`,
    teamCount: 'How many teams',
    make: 'Make teams',
    makeSome: (teams: number) => `Make ${String(teams)} teams`,
    teamWeights: 'Teams ignore weights. Their sizes differ by one at most.',
    fewerTeams: (total: number) =>
      `There are only ${String(total)} options now, so there will be ${String(total)} teams.`,
    drawn: (number: number, count: number, of: number) =>
      `Draw ${String(number)}: ${String(count)} of ${String(of)} options.`,
    drawnTeams: (number: number, teams: number, of: number) =>
      `Draw ${String(number)}: ${String(teams)} teams from ${String(of)} options.`,
    /** Read out, one for each name in the order drawn. */
    place: (place: number, label: string) => `${String(place)}, "${label}".`,
    /** Read out, one for each team. */
    members: (team: number, labels: readonly string[]) =>
      `Team ${String(team)}: ${quoted(labels)}.`,
    outdated: 'The options have changed since this draw. Draw again to use the current ones.',
    teams: 'Teams',
    team: (team: number) => `Team ${String(team)}`,
    order: 'Drawn, in order',
    copy: 'Copy result',
    /** Labels hold no commas, so a team reads as one line. */
    teamsAsText: (teams: readonly (readonly string[])[]) =>
      teams.map((team, i) => `Team ${String(i + 1)}: ${team.join(', ')}`).join('\n'),
    copied: 'Result copied.',
    copyRefused: "This browser didn't allow copying. Copy the text below.",
    byHand: 'Result of this draw',
  },

  results: {
    title: 'Recent results',
    showFewer: 'Show fewer results',
    showAll: 'Show all results',
    counts: 'How often',
    /** Read out after the name. */
    times: (count: number) => `, ${String(count)} ${count === 1 ? 'time' : 'times'}`,
    note: (count: number, max: number) =>
      `Counted over the ${String(count)} ${count === 1 ? 'spin' : 'spins'} kept here, ${String(max)} at most.`,
    newest: 'Newest first',
    empty: 'No spins yet.',
    clear: 'Clear history',
    cleared: 'Cleared recent results. You can undo this.',
    back: 'Your recent results are back.',
  },

  update: {
    title: 'A new version is ready',
    news: (warning: string) => `A new version of Wheel of Misfortune is ready. ${warning}`,
    /** What a reload would cost, which depends on whether this browser is keeping anything. */
    kept: 'Reloading loses Undo, anything typed or open, and any draw or teams on screen. What this browser has saved stays.',
    notKept:
      "Your changes aren't being saved, so reloading loses them, along with Undo and anything typed or open.",
    waiting: 'You can reload once the wheel has stopped.',
    failed: "This browser didn't reload. Reload the page yourself.",
    reload: 'Reload now',
    later: 'Later',
  },

  help: {
    title: 'Keyboard shortcuts',
    close: 'Close',
    key: 'Key',
    action: 'What it does',
    /** In the order shown. "where" is '' for anywhere that doesn't take typed text. README's table is the same. */
    shortcuts: {
      help: { key: '?', where: '', action: 'Show these shortcuts' },
      bar: { key: '/', where: '', action: 'Focus the option bar' },
      spin: { key: 'Space', where: 'outside fields and buttons', action: 'Spin' },
      add: { key: 'Enter', where: 'in the bar', action: 'Add the option(s)' },
      clear: { key: 'Esc', where: 'in the bar', action: 'Clear the bar' },
      saveOption: { key: 'Enter', where: 'editing an option', action: 'Save the change' },
      cancelOption: { key: 'Esc', where: 'editing an option', action: 'Cancel the change' },
      saveWheel: { key: 'Enter', where: 'in the name field', action: 'Save or replace' },
      clearName: { key: 'Esc', where: 'in the name field', action: 'Clear the name' },
      saveName: { key: 'Enter', where: 'renaming a saved wheel', action: 'Save the new name' },
      cancelName: { key: 'Esc', where: 'renaming a saved wheel', action: 'Cancel the rename' },
      cancelImport: { key: 'Esc', where: 'in the import preview', action: 'Cancel the import' },
      leaveView: { key: 'Esc', where: 'in the presenter view', action: 'Leave the view' },
      closeHelp: { key: 'Esc', where: 'in this list', action: 'Close it' },
    },
  },
};

/** What every language has: the samples, the starter wheels and a text for each error included. */
export type Messages = typeof EN;
