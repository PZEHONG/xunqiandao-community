import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const require = createRequire(import.meta.url);
const pdfRoot = dirname(require.resolve('pdfjs-dist/package.json'));
const resourceFolders = ['cmaps', 'standard_fonts', 'wasm', 'iccs'];

function pdfAssets(): Plugin {
  return {
    name: 'local-pdf-assets',
    configureServer(server) {
      server.middlewares.use('/next/pdf-assets', (request, response, next) => {
        const match = /^\/(cmaps|standard_fonts|wasm|iccs)\/([\w.-]+)$/.exec(request.url ?? '');
        if (!match || match[2] === '.' || match[2] === '..') return next();
        const file = join(pdfRoot, match[1], match[2]);
        if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return next();
        if (file.endsWith('.wasm')) response.setHeader('Content-Type', 'application/wasm');
        if (file.endsWith('.js')) response.setHeader('Content-Type', 'text/javascript');
        createReadStream(file).pipe(response);
      });
    },
    generateBundle() {
      for (const folder of resourceFolders) {
        for (const file of readdirSync(join(pdfRoot, folder))) {
          this.emitFile({ type: 'asset', fileName: 'pdf-assets/' + folder + '/' + file, source: readFileSync(join(pdfRoot, folder, file)) });
        }
      }
      this.emitFile({ type: 'asset', fileName: 'pdf-assets/LICENSE', source: readFileSync(join(pdfRoot, 'LICENSE')) });
      this.emitFile({ type: 'asset', fileName: 'pdf-assets/pdf-lib-LICENSE.md', source: readFileSync(require.resolve('pdf-lib/LICENSE.md')) });
    },
  };
}

export default defineConfig({
  base: '/next/', plugins: [react(), pdfAssets()],
  build: {
    outDir: fileURLToPath(new URL('../web/static/berry/', import.meta.url)),
    emptyOutDir: true,
  },
  server: { proxy: Object.fromEntries(['/api', '/_AMapService', '/terms', '/privacy'].map(path => [path, { target: 'http://127.0.0.1:8080' }])) },
});
