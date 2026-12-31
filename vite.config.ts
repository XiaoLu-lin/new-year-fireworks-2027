import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

const engineFiles = ['fireworks/shell-types.js', 'fireworks/Stage.js', 'fireworks/MyMath.js', 'fireworks/nian-renderer.js', 'newyear/sound.js', 'newyear/fireworks.js'];
const engineVersion = createHash('sha256');
for (const file of engineFiles) engineVersion.update(readFileSync(join('public', file)));

function compressDirectory(directory: string): void {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    if (entry.isDirectory()) compressDirectory(file);
    else if (/\.(?:js|css|html|svg|json)$/.test(entry.name)) {
      const original = readFileSync(file);
      for (const [extension, encoded] of [['br', brotliCompressSync(original)], ['gz', gzipSync(original)]] as const) {
        if (encoded.length < original.length) writeFileSync(`${file}.${extension}`, encoded);
      }
    }
  }
}

export default defineConfig({
  plugins: [react(), {
    name: 'precompress-static-assets',
    writeBundle(options) {
      const directory = options.dir || 'dist';
      // 仅清理生成的发布目录；备用组件、原始素材和版权声明保留在源码中。
      for (const unused of ['images', 'newyear/bg-lake.jpg', 'newyear/style.css', 'fireworks/script.js', 'fireworks/fscreen.js', 'fonts/huawen-hupo.ttf', 'fonts/cinzel.woff2', 'fonts/space-grotesk-500.woff2', 'fonts/space-grotesk-700.woff2']) {
        rmSync(join(directory, unused), { recursive: true, force: true });
      }
      compressDirectory(directory);
    },
  }],
  define: { __ENGINE_VERSION__: JSON.stringify(engineVersion.digest('hex').slice(0, 12)) },
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:8788',
    },
  },
  build: {
    target: 'es2020',
  },
});
