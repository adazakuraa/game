import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// dive/lab（試作）のビルド。出力は lab/dist → scripts/make-artifact.mjs で lab/play.html（1 ファイル）にまとめる。
// 実行時に読むもの（plates/・../flora/・../fish/）は play.html からの相対パスで、GitHub Pages ではリポジトリのファイルがそのまま届く。
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  server: { fs: { allow: ['..'] } },
  build: { outDir: 'dist', emptyOutDir: true, sourcemap: false, chunkSizeWarningLimit: 2000, assetsInlineLimit: 100000000 },
});
