// Prints every text of the app as a Markdown table, for the person who reads the Spanish (ADR 0011 point 20):
//   node scripts/messages-table.mjs > table.md
// Where a text shows, the English and the Spanish. Those about deleting, replacing, sharing and privacy come first.
// Exported so that tests/messages.test.mjs and src/app/i18n/es.spec.ts can check the texts, and e2e/spanish.spec.ts knows
// which words are English.
import { EN } from '../src/app/i18n/en.ts';
import { ES } from '../src/app/i18n/es.ts';

/** As in src/app/i18n/messages.ts, which node can't load. */
const LIMITS = { list: 2400, label: 40, options: 24, weight: 10, name: 40, wheels: 10 };

const each = (group, names, ...rows) => names.map((name) => [`${group}.${name}`, rows]);

/**
 * What each text with a changing part is shown with. Its first row shows every value; the others show its other forms. A
 * text that takes the limits needs a row too.
 */
export const VALUES = Object.fromEntries([
  ['percent', [[50]]],
  ['weighted', [['pizza', 3]]],
  ...each('addErrors', Object.keys(EN.addErrors), [LIMITS]),
  ...each('wheelsErrors', Object.keys(EN.wheelsErrors), [LIMITS]),
  [
    'stage.wheel',
    [
      [
        [
          { label: 'pizza', weight: 3 },
          { label: 'sushi', weight: 4 },
        ],
      ],
      [[{ label: 'pizza', weight: 1 }]],
    ],
  ],
  ['bar.willAdd', [[['pizza', 'sushi']]]],
  ['bar.addedOne', [['pizza']]],
  ['bar.addedSeveral', [[3]]],
  ['bar.pasteTooLong', [[LIMITS]]],
  ['options.weight', [[3]]],
  ...each(
    'options',
    [
      ...['editNamed', 'pauseNamed', 'resumeNamed', 'moveUpNamed', 'moveDownNamed', 'removeNamed'],
      ...['willSave', 'pausedNamed', 'resumedNamed', 'removed'],
      ...['starterNamed', 'starterLoaded', 'starterAlready'],
    ],
    ['pizza'],
  ),
  [
    'options.saved',
    [
      ['pizza', 3],
      ['pizza', 1],
    ],
  ],
  ['options.moved', [['pizza', 2, 6]]],
  ...each('share', ['codeHint', 'copied', 'codeShown'], [true], [false]),
  [
    'offer.odds',
    [
      [3, 60],
      [1, 0],
    ],
  ],
  ['offer.refused', [['(…)']]],
  ...each(
    'wheels',
    [
      ...['renameNamed', 'loadNamed', 'editNamed', 'moveUpNamed', 'moveDownNamed', 'deleteNamed'],
      ...['willSave', 'willReplace', 'willRename', 'deleted', 'restored'],
    ],
    ['Ana'],
  ),
  ...each('wheels', ['saved', 'replaced', 'loaded'], ['Ana', true], ['Ana', false]),
  [
    'wheels.loadedMode',
    [
      ['Ana', true, true],
      ['Ana', false, false],
    ],
  ],
  ['wheels.renamed', [['Ana', 'Leo']]],
  ['wheels.moved', [['Ana', 2, 6]]],
  ...each('wheels', ['modeBack', 'optionsAndModeBack'], [true], [false]),
  [
    'files.saving',
    [
      [3, 'a.json', true],
      [1, 'a.json', false],
    ],
  ],
  ...each('files', ['hiddenName', 'hiddenLabel', 'add', 'replace', 'unchanged'], ['Ana']),
  ['files.refused', [['(…)']]],
  ['files.weight', [[3]]],
  ['files.imported', [[{ added: 2, replaced: 3 }], [null]]],
  ['files.tooMany', [[LIMITS]]],
  ...each('draws', ['drawAll', 'drawSome', 'short', 'makeSome', 'fewerTeams', 'team'], [3]),
  ...each('draws', ['drawn', 'drawnTeams'], [2, 3, 6]),
  ['draws.place', [[2, 'pizza']]],
  ['draws.members', [[2, ['pizza', 'sushi']]]],
  ['draws.teamsAsText', [[[['pizza'], ['sushi']]]]],
  ['results.times', [[3], [1]]],
  [
    'results.note',
    [
      [3, 100],
      [1, 100],
    ],
  ],
  ['update.news', [['(…)']]],
]);

/** Where the texts of each group show. */
const WHERE = {
  samples: 'Options on a first start',
  starters: 'Starter wheels',
  addErrors: 'Under the option bar or an option being edited, when refused',
  wheelsErrors: 'Under the name of a wheel, when refused',
  portableErrors: 'After "couldn\'t be opened" or "couldn\'t import"',
  framed: "Inside another site's frame",
  topbar: 'Top bar',
  stage: 'The wheel and its controls',
  footer: 'Foot of the page',
  saveWarning: 'Warning above the options',
  bar: 'Option bar',
  options: 'Options panel',
  share: 'Link and QR code',
  offer: 'Question about a wheel from a link',
  wheels: 'Saved wheels',
  files: 'Wheel files',
  draws: 'Draws and teams',
  results: 'Recent results',
  update: 'Prompt about a new version',
  help: 'Shortcuts help',
};

/** About deleting, replacing, sharing and privacy: a wrong word here misleads (ADR 0011). A group, or one text. */
const FIRST = [
  ...['footer', 'saveWarning', 'share', 'offer', 'files', 'portableErrors'],
  ...['options.eliminate', 'options.removeNamed', 'options.removed', 'options.clear'],
  ...['options.cleared', 'options.back', 'options.starterLoaded', 'draws.note'],
  ...['wheels.replace', 'wheels.deleteNamed', 'wheels.willReplace', 'wheels.replaced'],
  ...['wheels.deleted', 'wheels.restored', 'wheels.optionsBack'],
  ...['wheels.optionsAndModeBack', 'wheels.loaded', 'wheels.loadedMode', 'wheels.unreadable'],
  'help.shortcuts.saveWheel',
  ...['wheelsErrors.full', 'wheelsErrors.exists', 'wheelsErrors.storage'],
  ...['results.clear', 'results.cleared', 'results.back', 'update.kept', 'update.notKept'],
];

/** Every text of a catalogue, or the function for it, by its path. */
export function leaves(value, path = '') {
  if (typeof value !== 'object') return [[path, value]];
  return Object.entries(value).flatMap(([key, child]) =>
    leaves(child, path === '' ? key : `${path}.${key}`),
  );
}

/** One row for each text, and for each form of one with a changing part. */
export function textRows() {
  const spanish = new Map(leaves(ES));
  const rows = leaves(EN).flatMap(([path, english]) => {
    const group = path.split('.')[0];
    const about = { path, where: WHERE[group] ?? 'Several places' };
    const translated = spanish.get(path);
    if (typeof english === 'string') return [{ ...about, en: english, es: translated }];
    return VALUES[path].map((values) => ({
      ...about,
      en: english(...values),
      es: translated(...values),
    }));
  });
  // A key without words, such as "?", and a place that is left out need no reader.
  const read = rows.filter(({ en }) => /\p{L}/u.test(en));
  const isFirst = ({ path }) =>
    FIRST.some((start) => path === start || path.startsWith(`${start}.`));
  return [...read.filter(isFirst), ...read.filter((row) => !isFirst(row))];
}

// Not by import.meta.url, as in the other scripts: Playwright loads this file as CommonJS.
if (process.argv[1]?.endsWith('messages-table.mjs')) {
  const cell = (text) => text.replaceAll('|', '\\|').replaceAll('\n', '<br>');
  console.log('| # | Where | English | Spanish | Name in the code |\n|---|---|---|---|---|');
  textRows().forEach(({ path, where, en, es }, i) => {
    console.log(`| ${i + 1} | ${where} | ${cell(en)} | ${cell(es)} | \`${path}\` |`);
  });
}
