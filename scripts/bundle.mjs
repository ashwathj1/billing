import { build } from 'esbuild'
await build({
  entryPoints: { main: 'src/main/index.ts', preload: 'src/preload/index.ts' },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['better-sqlite3', 'electron', 'exceljs', 'bcryptjs'],
  outdir: 'out',
  outExtension: { '.js': '.cjs' },
})
await build({
  entryPoints: { phone: 'src/mobile/phone.tsx' },
  bundle: true,
  minify: true,
  platform: 'browser',
  jsx: 'automatic',
  target: 'es2020',
  outdir: 'out/phone',
})
