import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';

const root = resolve(__dirname, '../../..');
const stylesheets = ['packages/web/src/index.css', 'packages/web/src/App.css'];

test('every referenced CSS design token is defined', () => {
  const css = stylesheets.map((path) => readFileSync(resolve(root, path), 'utf8')).join('\n');
  const definitions = new Set(
    Array.from(css.matchAll(/^\s*(--[\w-]+)\s*:/gm), (match) => match[1])
  );
  const references = new Set(Array.from(css.matchAll(/var\(\s*(--[\w-]+)/g), (match) => match[1]));

  expect(
    Array.from(references)
      .filter((token) => !definitions.has(token))
      .sort()
  ).toEqual([]);
});
