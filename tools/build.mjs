// Bundles src/ into one self-contained HTML file that opens with a double click.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2021', write: false });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'), html = readFileSync('index.html', 'utf8').replace(/<!--BUNDLE-->[\s\S]*<!--\/BUNDLE-->/, () => `<script>${js}</script>`);
mkdirSync('dist', { recursive: true }); writeFileSync('dist/fourth-and-pixel.html', html); console.log('dist/fourth-and-pixel.html', (html.length / 1024).toFixed(0) + ' KB');
