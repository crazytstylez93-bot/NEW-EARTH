// Builds dist/index.html: bundles src/main.js with esbuild and inlines it with the CSS into src/index.html.
// Usage: node build.mjs [--watch] [--minify] [--out path]   (default out: dist/index.html)
import * as esbuild from 'esbuild';
import fs from 'fs';

const watch = process.argv.includes('--watch');
const minify = process.argv.includes('--minify');
const oi = process.argv.indexOf('--out');
const OUT = oi > 0 ? process.argv[oi + 1] : 'dist/index.html';

function assemble(js) {
  const tpl = fs.readFileSync('src/index.html', 'utf8');
  const css = fs.readFileSync('src/style.css', 'utf8');
  // Function replacers: the bundle may contain "$&" and similar sequences.
  const out = tpl.replace('/*CSS*/', () => css).replace('/*APP*/', () => js.replace(/<\/script/gi, '<\\/script'));
  fs.mkdirSync(OUT.replace(/[^/]*$/, '') || '.', { recursive: true });
  fs.writeFileSync(OUT, out);
  console.log(`${OUT} ${(out.length / 1024).toFixed(0)} KB`);
}

const options = {
  entryPoints: ['src/main.js'], bundle: true, format: 'iife', target: 'es2020', write: false,
  minify, legalComments: 'none', logLevel: 'warning',
};

if (watch) {
  const ctx = await esbuild.context({
    ...options,
    plugins: [{ name: 'assemble', setup(b) { b.onEnd(r => { if (!r.errors.length) assemble(r.outputFiles[0].text); }); } }],
  });
  await ctx.watch();
  console.log('watching src/ …');
} else {
  const r = await esbuild.build(options);
  assemble(r.outputFiles[0].text);
}
