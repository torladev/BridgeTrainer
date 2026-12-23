import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { type Plugin, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/** Lager sw.js med liste over alle filene i bygget, så appen virker uten nett. */
function offline(): Plugin {
  let out = '';
  return {
    name: 'offline',
    apply: 'build',
    configResolved(c) {
      out = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => join(f.parentPath, f.name).slice(out.length + 1).replaceAll('\\', '/'))
        .filter((f) => f !== 'sw.js' && !f.endsWith('.woff')) // alle nettlesere med service worker leser woff2
        .sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(out, f)));
      const sw = readFileSync(resolve(__dirname, 'src/sw.js'), 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('/* __FILES__ */ []', JSON.stringify(files));
      writeFileSync(join(out, 'sw.js'), sw);
    },
  };
}

// base './' gjør at appen virker både lokalt og på GitHub Pages (under /BridgeTrainer/).
export default defineConfig({
  base: './',
  plugins: [react(), offline()],
});
