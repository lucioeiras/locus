/**
 * Renders the Keyline tab icons to PNGs for the native tab bar (NativeTabs
 * takes image sources, not React components). Output: assets/images/tabs/
 * `<name>.png`, `@2x`, `@3x` for the stroke (default) and `-fill` (selected)
 * drawings, black on transparent so iOS can tint them as template images.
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

for (const name of ICONS) {
  for (const [variant, path] of [
    ['', 'icons'],
    ['-fill', 'fill/icons'],
  ]) {
    const Icon = await load(path, name);
    const svg = renderToStaticMarkup(createElement(Icon, { size: 24, color: '#000000' }))
      .replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
      .replaceAll('currentColor', '#000000');
    for (const scale of [1, 2, 3]) {
      const png = new Resvg(svg, { fitTo: { mode: 'width', value: POINT_SIZE * scale } })
        .render()
        .asPng();
      const suffix = scale === 1 ? '' : `@${scale}x`;
      writeFileSync(join(OUT_DIR, `${name}${variant}${suffix}.png`), png);
    }
  }
}

console.log(`Wrote ${ICONS.length * 2 * 3} tab icons to ${OUT_DIR}`);
