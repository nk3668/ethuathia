import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const TOWN = join(import.meta.dirname, '..', '..', 'src', 'ui', 'town');
const read = (file: string) => readFileSync(join(TOWN, file), 'utf8');

describe('UpgradeTree.module.css', () => {
  it('has no rule that its two importers leave unused', () => {
    const css = read('UpgradeTree.module.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const source = read('UpgradeTree.tsx') + read('NodeFacts.tsx');
    // Selectors only, so a decimal in a declaration ("0.75em") is not read as a class.
    const selectors = [...css.matchAll(/([^{}]+)\{/g)].map((m) => m[1]).join(' ');
    const defined = new Set([...selectors.matchAll(/\.([A-Za-z_][\w-]*)/g)].map((m) => m[1]));
    const used = new Set([...source.matchAll(/\bstyles\.(\w+)/g)].map((m) => m[1]));

    // A computed lookup (styles[x]) would hide a use from this check.
    expect(source).not.toMatch(/\bstyles\[/);
    expect([...defined].filter((name) => !used.has(name))).toEqual([]);
  });
});
