/**
 * Renders the Keyline tab icons to PNGs for the native tab bar (NativeTabs
 * takes image sources, not React components). Output: assets/images/tabs/
 * `<name>.png`, `@2x`, `@3x` for the stroke (idle) drawing, `-dark` for the
 * idle drawing in the dark theme, and `-fill` / `-fill-dark` (selected,
 * light/dark theme) drawings.
 *
 * Run with: bun scripts/generate-tab-icons.mjs
 */
import { Resvg } from '@resvg/resvg-js';
import { plugin } from 'bun';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Keyline's RN components draw with react-native-svg; map them to plain SVG tags.
plugin({
  name: 'react-native-svg-to-dom',
  setup(build) {
    build.module('react-native-svg', () => ({
      loader: 'object',
      exports: {
        default: 'svg',
        Svg: 'svg',
        Path: 'path',
        Circle: 'circle',
        Rect: 'rect',
        G: 'g',
        Line: 'line',
        Polyline: 'polyline',
        Polygon: 'polygon',
        Ellipse: 'ellipse',
      },
    }));
  },
});

const ICONS = ['grid-squares', 'folder', 'rotate-ccw', 'circle-user'];
/** Point size of the tab icon; rendered at 1x, 2x and 3x. */
const POINT_SIZE = 26;
const OUT_DIR = join(import.meta.dir, '..', 'assets', 'images', 'tabs');

function pascal(name) {
  return name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
}

async function load(path, name) {
  const mod = await import(`@keyline-icons/react-native/${path}/${name}`);
  return mod[pascal(name)];
}

mkdirSync(OUT_DIR, { recursive: true });

/**
 * iOS 26's Liquid Glass tab bar ignores the idle tint of template images, so the
 * icons are pre-colored and drawn as `original`: idle is the theme's gray7
 * (zinc-500 light, #8a8a93 dark), selected is gray13 (zinc-950 light, white dark).
 */
const VARIANTS = [
  { suffix: '', path: 'icons', color: '#71717a', strokeWidth: 1.5 },
  { suffix: '-dark', path: 'icons', color: '#8a8a93', strokeWidth: 1.5 },
  { suffix: '-fill', path: 'fill/icons', color: '#09090b' },
  { suffix: '-fill-dark', path: 'fill/icons', color: '#ffffff' },
];

for (const name of ICONS) {
  for (const { suffix, path, color, strokeWidth } of VARIANTS) {
    const Icon = await load(path, name);
    const props = strokeWidth ? { size: 24, color, strokeWidth } : { size: 24, color };
    const svg = renderToStaticMarkup(createElement(Icon, props))
      .replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
      .replaceAll('currentColor', color);
    for (const scale of [1, 2, 3]) {
      const png = new Resvg(svg, { fitTo: { mode: 'width', value: POINT_SIZE * scale } })
        .render()
        .asPng();
      const scaleSuffix = scale === 1 ? '' : `@${scale}x`;
      writeFileSync(join(OUT_DIR, `${name}${suffix}${scaleSuffix}.png`), png);
    }
  }
}

console.log(`Wrote ${ICONS.length * VARIANTS.length * 3} tab icons to ${OUT_DIR}`);
