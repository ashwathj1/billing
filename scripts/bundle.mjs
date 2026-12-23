import { build } from 'esbuild'
import { buildKey } from './issuer.mjs'
const issuer = process.argv.includes('--protected') ? buildKey() : ''
await build({
  define: { __ISSUER_PUBLIC_KEY__: JSON.stringify(issuer) },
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
