// No text that a person can see or hear is written outside the catalogue, src/app/i18n/ (ADR 0011).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  Interpolation,
  LiteralPrimitive,
  TemplateLiteralElement,
  TmplAstIcu,
  TmplAstText,
  TmplAstTextAttribute,
  parseTemplate,
} from '@angular/compiler';
import ts from 'typescript';

const app = fileURLToPath(new URL('../src/app/', import.meta.url));
const LETTER = /\p{L}/u;

/**
 * Attributes whose fixed value is a name for the browser, which nobody sees or hears. In any other one it is a text, also in
 * a component's own input.
 */
const NAME_ATTRIBUTES = new Set([
  ...[
    'id',
    'class',
    'type',
    'role',
    'lang',
    'for',
    'scope',
    'accept',
    'autocomplete',
    'spellcheck',
  ],
  ...['enterkeyhint', 'target', 'rel'],
  ...['aria-describedby', 'aria-hidden', 'aria-labelledby', 'aria-live'],
  ...['d', 'dominant-baseline', 'shape-rendering', 'text-anchor'],
]);

/** Fixed words in a template. A binding's own names, such as `t().save`, are not text; its strings are. */
function textsInTemplate(source, name = 'template.html') {
  const { nodes, errors } = parseTemplate(source, name);
  assert.equal(errors, null, `${name} can't be read: ${errors?.join('\n')}`);
  const found = [];
  const seen = new Set();
  // Every object the parser made, whatever its kind, so that a new kind of block isn't passed over.
  const visit = (node) => {
    if (typeof node !== 'object' || node === null || seen.has(node)) return;
    seen.add(node);
    if (node instanceof TmplAstText) found.push(node.value);
    else if (node instanceof TmplAstIcu) found.push(node.sourceSpan.toString());
    else if (node instanceof TmplAstTextAttribute) {
      if (!NAME_ATTRIBUTES.has(node.name)) found.push(node.value);
    } else if (node instanceof Interpolation) found.push(...node.strings);
    else if (node instanceof LiteralPrimitive) found.push(String(node.value ?? ''));
    else if (node instanceof TemplateLiteralElement) found.push(node.text);
    for (const [key, value] of Object.entries(node)) {
      if (!/span$/i.test(key)) visit(value);
    }
  };
  visit(nodes);
  return found.map((text) => text.trim()).filter((text) => LETTER.test(text));
}

const COMPARES = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
]);

const called = (node) => (ts.isCallExpression(node) ? node.expression.getText() : '');

/**
 * Never shown: a module's address, a type, a property's name, something that is only compared with, the name of an element
 * in the template, or a pattern.
 */
function isCode(node) {
  const { parent } = node;
  return (
    /^viewChild(ren)?(\.required)?$/.test(called(parent)) ||
    ts.findAncestor(
      node,
      (up) =>
        (ts.isNewExpression(up) && up.expression.getText() === 'RegExp') ||
        // Without a backslash it is no pattern, only a text.
        (ts.isTaggedTemplateExpression(up) &&
          up.tag.getText() === 'String.raw' &&
          up.template.getText().includes('\\')),
    ) ||
    ts.isImportDeclaration(parent) ||
    ts.isExportDeclaration(parent) ||
    ts.isLiteralTypeNode(parent) ||
    ts.isTemplateLiteralTypeNode(parent) ||
    ts.isTemplateLiteralTypeSpan(parent) ||
    (ts.isElementAccessExpression(parent) && parent.argumentExpression === node) ||
    ('name' in parent && parent.name === node) ||
    ts.isCaseClause(parent) ||
    (ts.isBinaryExpression(parent) && COMPARES.has(parent.operatorToken.kind))
  );
}

/** Fixed words in TypeScript: every string, and every fixed piece of a template string. */
function textsInCode(source, name = 'code.ts') {
  const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true);
  const found = [];
  const add = (text) => {
    if (LETTER.test(text)) found.push(text.trim());
  };
  const component = (property) => {
    const key = property.name.text;
    const value = property.initializer;
    if (key === 'selector' || key === 'templateUrl') return;
    if (key === 'template') found.push(...textsInTemplate(value.text, name));
    else if (key === 'host') {
      for (const { name: attribute, initializer } of value.properties) {
        // A bound one holds an expression, a fixed one its value.
        if (/^[[(]/.test(attribute.text)) found.push(...textsInCode(initializer.text, name));
        else if (!NAME_ATTRIBUTES.has(attribute.text)) add(initializer.text);
      }
    } else visit(value);
  };
  const visit = (node) => {
    if (ts.isDecorator(node) && node.expression.expression.getText() === 'Component') {
      node.expression.arguments[0].properties.forEach(component);
      return;
    }
    if (
      (ts.isStringLiteralLike(node) ||
        ts.isTemplateHead(node) ||
        ts.isTemplateMiddleOrTemplateTail(node)) &&
      !isCode(node)
    ) {
      add(node.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

const files = readdirSync(app, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.(ts|html)$/.test(entry.name))
  .map((entry) => relative(app, join(entry.parentPath, entry.name)).split(sep).join('/'))
  .filter((file) => !/^(i18n|testing)\/|\.spec\.ts$/.test(file));

/** Strings with a letter in them that nobody sees, by file and by reason. An entry that isn't needed any more fails. */
const NOT_TEXT = {
  'app.config.ts': { 'when Angular registers the worker': ['registerWhenStable:30000'] },
  'app.ts': { 'values of settings': ['system', 'dark', 'light', 'classic'] },
  'board/board.html': { 'the value of a choice': ['system'] },
  'board/board.ts': {
    'values of settings': [
      ...['system', 'light', 'dark'],
      ...['classic', 'ocean', 'forest'],
      ...['none', 'short', 'normal', 'long'],
    ],
    selectors: [
      'input, textarea, select, button, a[href], [contenteditable]',
      'input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=reset], [type=file]),',
      'textarea, select, [contenteditable]',
      'button, .option-edit input, .spin-extra',
      ...['button', 'label', ':disabled', '[hidden]'],
    ],
  },
  'command-bar/command-bar.ts': { 'names in browser APIs': ['text/plain', 'end'] },
  'confetti/confetti.ts': { 'units in CSS': ['px', 'deg'] },
  'domain/language.ts': { 'tags of languages': ['en', 'es'] },
  'domain/options.ts': {
    'a Unicode form': ['NFC'],
    'what is typed before a weight, in every language': ['x'],
    'codes of errors': [
      ...['empty', 'input-too-long', 'label-too-long', 'duplicate', 'too-many'],
      ...['weight-range', 'several', 'missing'],
    ],
  },
  'domain/portable.ts': {
    'the format of files and links': ['#wheel=', 'wheels.json', 'wheelofmisfortune', 'utf-8'],
    'codes of errors': [
      ...['too-large', 'damaged', 'not-a-wheel', 'newer-version', 'broken-rule'],
      ...['hidden-name', 'hidden-label', 'no-options'],
    ],
  },
  'domain/qr.ts': { 'an SVG path': ['M', 'h', 'v1h-', 'z'] },
  'domain/saved-wheel.ts': {
    'codes of errors': ['empty-name', 'name-too-long', 'no-options', 'full'],
  },
  'domain/settings.ts': { 'values of settings': ['system', 'normal', 'classic'] },
  'domain/starters.ts': { 'ids of the starter wheels': ['dinner', 'chores', 'yes-no'] },
  'domain/wheel-geometry.ts': { 'an SVG path': ['M 0 -', 'A', 'Z', 'M 0 0 L'] },
  'draws/draws.html': { 'the value of a choice': ['all'] },
  'options/option-list.html': { 'the start of an id': ['wom-paused-'] },
  'options/option-list.ts': { 'the name of an attribute': ['aria-label'] },
  'platform/platform.ts': {
    'names in browser APIs': [
      ...['(prefers-reduced-motion: reduce)', '(prefers-color-scheme: dark)'],
      ...['change', 'hashchange', 'fullscreenchange', 'application/json', 'a', 'utf-8'],
    ],
    'codes of errors': ['too-large', 'unreadable'],
    'names for Angular': ['wom.platform', 'root'],
  },
  'platform/service-worker-script.ts': {
    'a file, and the name of a policy': ['ngsw-worker.js', 'wom-service-worker'],
  },
  'results/results.ts': { 'how Intl writes a date': ['numeric', '2-digit', 'short'] },
  'saved-wheels/saved-wheels.html': { 'the start of an id': ['wom-wheel-mode-'] },
  'saved-wheels/saved-wheels.store.ts': {
    'a name for Angular': ['root'],
    'codes of errors': ['spinning', 'storage', 'exists', 'missing', 'full'],
    'codes of actions': [
      ...['saved', 'replaced', 'loaded', 'deleted', 'renamed', 'moved', 'imported'],
      ...['load-undone', 'restored', 'import-undone'],
      ...['replace', 'load', 'delete', 'import'],
    ],
  },
  'saved-wheels/saved-wheels.ts': {
    'codes of errors': ['too-large', 'damaged', 'exists'],
    'which text to show': ['add', 'replace'],
    'the name of an attribute': ['aria-label'],
  },
  'settings/settings.store.ts': { 'a name for Angular': ['root'] },
  'storage/old-keys.ts': {
    'samples as they were stored, to compare with': [
      ...['Do the dishes', 'Take out the trash', 'Fold the laundry'],
      ...['Walk the dog', 'Clean the bathroom', 'Buy the snacks'],
      ...['Lavar los platos', 'Sacar la basura', 'Doblar la ropa'],
      ...['Pasear al perro', 'Limpiar el baño', 'Comprar los snacks'],
    ],
  },
  'storage/persisted-state.ts': {
    'storage keys': ['wheelofmisfortune:v2', 'wheelofmisfortune:v1'],
  },
  'storage/results-storage.ts': { 'a storage key': ['wheelofmisfortune:results:v1'] },
  'storage/settings-storage.ts': { 'a storage key': ['wheelofmisfortune:settings:v1'] },
  'storage/wheels-storage.ts': {
    'storage keys': ['wheelofmisfortune:wheels:v2', 'wheelofmisfortune:wheels:v1'],
  },
  'update-prompt/update-prompt.ts': { 'which text to show': ['kept', 'notKept'] },
  'wheel/wheel.store.ts': {
    'a name for Angular': ['root'],
    'codes of errors and of saving': ['unreadable', 'failed', 'ok', 'spinning'],
    'how Intl compares names': ['accent'],
  },
  'wheel/wheel.ts': { 'an SVG transform': ['rotate(', 'deg)'] },
};

test('every text in the app is in the catalogue', () => {
  // Enough of both kinds that a wrong path can't make this pass by reading nothing.
  for (const type of ['.html', '.ts']) {
    assert.ok(files.filter((file) => file.endsWith(type)).length > 10, `few ${type} files found`);
  }
  const used = {};
  for (const file of files) {
    const source = readFileSync(join(app, file), 'utf8');
    const texts = file.endsWith('.html')
      ? textsInTemplate(source, file)
      : textsInCode(source, file);
    const known = new Set(Object.values(NOT_TEXT[file] ?? {}).flat());
    for (const text of texts) {
      assert.ok(known.has(text), `${file} has the text "${text}": move it to src/app/i18n/`);
      (used[file] ??= new Set()).add(text);
    }
  }
  for (const [file, reasons] of Object.entries(NOT_TEXT)) {
    for (const text of Object.values(reasons).flat()) {
      assert.ok(used[file]?.has(text), `"${text}" is listed for ${file}, which doesn't have it`);
    }
  }
});

const planted = (kind, find, cases) => {
  for (const [source, ...texts] of cases) {
    test(`a planted text in ${kind} is found: ${source}`, () => {
      assert.deepEqual(find(source), texts);
    });
  }
};

planted('a template', textsInTemplate, [
  ['<p>Spin</p>', 'Spin'],
  ['<p>(weight {{ n }})</p>', '(weight'],
  ['<p>{{ n }} wheels</p>', 'wheels'],
  ['<p>{{ on ? "on" : "off" }}</p>', 'on', 'off'],
  ['<p>{{ `${n} wheels` }}</p>', 'wheels'],
  ['<p>¿Ñ?</p>', '¿Ñ?'],
  ['<kbd>x</kbd>', 'x'],
  ['<svg><title>Wheel</title></svg>', 'Wheel'],
  ['@if (a) { <b>Yes</b> } @else { No }', 'Yes', 'No'],
  ['@for (a of b; track a) { {{ a }} } @empty { None }', 'None'],
  ['@switch (a) { @case (1) { One } @default { Other } }', 'One', 'Other'],
  ['@let word = "Save";', 'Save'],
  ['<ng-template><i>Later</i></ng-template>', 'Later'],
  ['<button aria-label="Close"></button>', 'Close'],
  ['<a title="Help"></a>', 'Help'],
  ['<input placeholder="pizza" />', 'pizza'],
  ['<img alt="A wheel" />', 'A wheel'],
  ['<a title="Help {{ n }}"></a>', 'Help'],
  [`<a [title]="'Help'"></a>`, 'Help'],
  [`<a [attr.aria-label]="'Edit ' + name"></a>`, 'Edit'],
  [`<a (click)="say('Saved')"></a>`, 'Saved'],
  ['<input type="submit" value="Save it" />', 'Save it'],
  ['<b aria-braillelabel="Save"></b>', 'Save'],
  ['<wom-card heading="Hi" />', 'Hi'],
  // Not text: names, numbers and signs.
  ['<p id="a" lang="en" class="b" role="status">{{ t().save }} {{ n }} / {{ max }} ×</p>'],
]);

planted('TypeScript', textsInCode, [
  ['say(`(weight ${n})`);', '(weight'],
  ['say(`${n} wheels`);', 'wheels'],
  ['say(`a ${n} b ${n} c`);', 'a', 'b', 'c'],
  ["const word = on ? 'on' : 'off';", 'on', 'off'],
  ["const chance = low ? 'under 1%' : '';", 'under 1%'],
  ['const word = `Saved`;', 'Saved'],
  ["const labels = { ok: 'Fine' };", 'Fine'],
  ["const labels = ['Yes', 'No'];", 'Yes', 'No'],
  ["text += ' You can undo this.';", 'You can undo this.'],
  ["class A { word = 'Hi'; }", 'Hi'],
  ["function f(word = 'Hi') {}", 'Hi'],
  ['@Component({ template: "<p>Hi</p>" }) class A {}', 'Hi'],
  ["@Component({ host: { 'aria-label': 'Hi' } }) class A {}", 'Hi'],
  ["@Component({ host: { 'aria-braillelabel': 'Hi' } }) class A {}", 'Hi'],
  ['const word = String.raw`Hi`;', 'Hi'],
  [`@Component({ host: { '[title]': "'Hi'" } }) class A {}`, 'Hi'],
  // Not text: addresses, types, names, what is only compared with, patterns and numbers.
  ["import { a } from 'b'; export { c } from 'd';"],
  ["type A = 'b' | `c${string}`; let d: 'e';"],
  ["const a = { 'b-c': 1 }; a['b-c'];"],
  ["if (a === 'b' || a !== 'c') { switch (a) { case 'd': } }"],
  ["const a = viewChild.required<A>('b'); const c = viewChildren('d');"],
  ['const a = new RegExp(String.raw`\\p{L}${b}c`, "gu");'],
  [
    "@Component({ selector: 'a', templateUrl: 'b', host: { class: 'c', '[d]': 'e()' } }) class A {}",
  ],
  ['const a = `${b}: ${c}%`;'],
]);
