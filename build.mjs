// Gera dist/index.html: um único arquivo com CSS e JS embutidos (funciona offline e como artefato).
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const watch = process.argv.includes('--watch');
const dev = process.argv.includes('--dev');

async function bundle() {
  const r = await esbuild.build({
    entryPoints: ['src/main.js'], bundle: true, minify: !dev, format: 'iife',
    target: ['es2020'], write: false, legalComments: 'none', charset: 'utf8',
  });
  const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const css = readFileSync('src/style.css', 'utf8');
  const html = readFileSync('src/index.html', 'utf8')
    .replace('/*CSS*/', () => css)
    .replace('/*JS*/', () => js);
  mkdirSync('dist', { recursive: true });
  writeFileSync('dist/index.html', html);
  console.log('dist/index.html', (html.length / 1024).toFixed(0) + ' KB');
}

if (watch) {
  const ctx = await esbuild.context({ entryPoints: ['src/main.js'], bundle: true, write: false, plugins: [{ name: 'rebuild', setup(b) { b.onEnd(() => bundle().catch(e => console.error(e))); } }] });
  await ctx.watch();
} else {
  await bundle();
}
