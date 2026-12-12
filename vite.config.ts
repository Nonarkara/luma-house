import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { readFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'

/**
 * Cloudflare Pages `_headers` rules, parsed once so the preview server
 * serves exactly what production serves — including the path rules, which
 * are where the caching decisions live.
 */
interface HeaderRule {
  path: string
  headers: Record<string, string>
}

function parseHeaderRules(raw: string): HeaderRule[] {
  const rules: HeaderRule[] = []
  let current: HeaderRule | null = null
  for (const line of raw.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    if (!line.startsWith('  ')) {
      current = { path: trimmed, headers: {} }
      rules.push(current)
      continue
    }
    if (!current) throw new Error('Header line before any path rule')
    const colon = line.indexOf(':')
    if (colon < 1) throw new Error('Invalid production header')
    current.headers[line.slice(0, colon).trim()] = line.slice(colon + 1).trim()
  }
  return rules
}

const headerRules = parseHeaderRules(readFileSync(new URL('./public/_headers', import.meta.url), 'utf8'))

const globalRule = headerRules.find(rule => rule.path === '/*')
if (!globalRule) throw new Error('Preview expects one global /* header rule')
if (!globalRule.headers['Content-Security-Policy']) throw new Error('Production CSP is missing')
// Hashed filenames can never change under the same name, so they must be
// cached immutably or every release re-downloads the app for everyone.
const assetsRule = headerRules.find(rule => rule.path === '/assets/*')
if (!assetsRule?.headers['Cache-Control']?.includes('immutable')) {
  throw new Error('Hashed assets must be served with an immutable Cache-Control')
}

function matches(pattern: string, url: string): boolean {
  const path = url.split('?')[0]
  const expression = new RegExp('^' + pattern.split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$')
  return expression.test(path)
}

/**
 * The commit the bundle came from. The page carries it, so "which code is
 * live?" is answered by the site itself rather than by comparing bundle
 * hashes — and the release gate can verify a deployment by reading one meta
 * tag instead of guessing which asset is current.
 */
function buildStamp(): string | null {
  const fromEnv = process.env.DESIGNON_BUILD_SHA?.trim()
  if (fromEnv) return fromEnv
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return null
  }
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'build-stamp',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          const stamp = buildStamp()
          if (!stamp) return html
          return html.replace('</head>', `    <meta name="designon-build" content="${stamp}" />\n  </head>`)
        },
      },
    },
    {
      name: 'offline-core',
      apply: 'build',
      generateBundle(_options, bundle) {
        const files = new Set<string>()
        const entry = Object.values(bundle).find(file => file.type === 'chunk' && file.isEntry && file.name === 'main')
        if (!entry) throw new Error('Offline build is missing the studio entry.')
        const include = (name: string) => {
          if (files.has(name)) return
          const file = bundle[name]
          if (!file || file.type !== 'chunk') return
          files.add(name)
          for (const imported of [...file.imports, ...file.dynamicImports]) include(imported)
        }
        include(entry.fileName)
        for (const name of Object.keys(bundle)) {
          if (/\.(css|woff2?)$/.test(name)) files.add(name)
        }
        for (const name of readdirSync(new URL('./public/brand/', import.meta.url))) files.add(`brand/${name}`)
        files.add('manifest.webmanifest')
        files.add('icon.svg')
        const list = JSON.stringify(Array.from(files).sort())
        const template = readFileSync(new URL('./public/sw.js', import.meta.url), 'utf8')
        const stamp = buildStamp() ?? ''
        const version = createHash('sha256').update(template).update(list).update(stamp).digest('hex').slice(0, 16)
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: template
          .replace("const VERSION = 'dev'", `const VERSION = '${version}'`)
          .replace('const CORE_ASSETS = []', `const CORE_ASSETS = ${list}`)
          .replace("const BUILD_SHA = ''", `const BUILD_SHA = ${JSON.stringify(stamp)}`)
          .replace("const ENTRY = ''", `const ENTRY = ${JSON.stringify(entry.fileName)}`) })
      },
    },
    {
      name: 'production-headers',
      configurePreviewServer(server) {
        server.middlewares.use((request, response, next) => {
          for (const rule of headerRules) {
            if (!matches(rule.path, request.url ?? '')) continue
            for (const [name, value] of Object.entries(rule.headers)) response.setHeader(name, value)
          }
          next()
        })
      },
    },
  ],
  base: './',
  build: {
    rollupOptions: {
      input: { main: 'index.html', selftest: 'selftest.html' },
    },
  },
  test: {
    // Stale branch checkouts live here; they are not part of this codebase.
    // Playwright specs live in `e2e/` and run via `npm run test:e2e`, not vitest.
    exclude: ['**/node_modules/**', '**/.worktrees/**', 'e2e/**'],
  },
})
