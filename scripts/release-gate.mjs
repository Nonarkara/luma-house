#!/usr/bin/env node
// Deploy the tested Pages artifact for the current main commit to Cloudflare.
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const WORKFLOW = 'deploy.yml'
const PRODUCTION = process.env.DESIGNON_PRODUCTION_URL ?? 'https://designon.nonarkara.org/'
const WRANGLER = resolve(ROOT, 'workers/concept-render/node_modules/.bin/wrangler')
const VERIFY_TIMEOUT_MS = Number(process.env.DESIGNON_VERIFY_TIMEOUT_MS ?? 120_000)

/**
 * Whether a release may go ahead.
 *
 * @param {{ dirty: boolean, remoteSha: string | null, ciStatus: string | null, sha: string, builtSha: string | null }} state
 *   `dirty` — the working tree has changes that are not committed.
 *   `remoteSha` — the current commit on remote main.
 *   `ciStatus` — the CI run for HEAD: 'success', 'failure', 'queued',
 *   'in_progress', 'cancelled', or null when there is no run for it.
 */
export function releaseDecision({ dirty, remoteSha, ciStatus, sha, builtSha }) {
  const blockers = []
  if (dirty) blockers.push('the working tree has uncommitted changes')
  if (!remoteSha || remoteSha !== sha) blockers.push('HEAD differs from the current remote main')
  if (ciStatus === null) blockers.push('no CI run found for HEAD — push it and wait for the gate')
  else if (ciStatus === 'failure') blockers.push('the CI run for HEAD failed')
  else if (ciStatus === 'cancelled') blockers.push('the CI run for HEAD was cancelled')
  else if (ciStatus !== 'success') blockers.push(`the CI run for HEAD is ${ciStatus}, not finished`)
  if (!sha || !/^[0-9a-f]{40}$/.test(sha) || builtSha !== sha) {
    blockers.push('The CI artifact index.html does not carry the full HEAD commit')
  }
  return { ok: blockers.length === 0, blockers }
}

/** The commit stamp the built page carries. */
export function stampFromHtml(html) {
  const match = /<meta\s+name="designon-build"\s+content="([0-9a-f]{7,40})"/.exec(html ?? '')
  return match ? match[1] : null
}

/** Whether a served page carries the commit we deployed. */
export function stampMatches(html, expected) {
  return /^[0-9a-f]{40}$/.test(expected ?? '') && stampFromHtml(html) === expected
}

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', timeout: 30_000 }).trim()
}

function remoteMain() {
  return git('ls-remote', '--exit-code', 'origin', 'refs/heads/main').split(/\s+/)[0]
}

function latestPushRun(sha) {
  const runs = JSON.parse(execFileSync('gh', ['run', 'list', '--workflow', WORKFLOW,
    '--commit', sha, '--branch', 'main', '--event', 'push',
    '--json', 'databaseId,headSha,headBranch,event,status,conclusion', '--limit', '5'],
  { cwd: ROOT, encoding: 'utf8', timeout: 30_000 }))
  return runs.find(run => run.headSha === sha && run.headBranch === 'main' && run.event === 'push')
}

function fetchHtml(url) {
  const result = spawnSync('curl', ['-fsS', '--max-time', '20', url], { encoding: 'utf8' })
  if (result.status !== 0) return null
  return result.stdout
}

async function waitForStamp(expected) {
  const deadline = Date.now() + VERIFY_TIMEOUT_MS
  let seen = null
  while (Date.now() < deadline) {
    const html = fetchHtml(PRODUCTION)
    seen = stampFromHtml(html ?? '')
    if (stampMatches(html ?? '', expected)) return { ok: true, seen }
    await new Promise(resolve => setTimeout(resolve, 5000))
  }
  return { ok: false, seen }
}

async function main() {
  if (process.argv.length > 2) throw new Error('The release gate takes no arguments.')
  const sha = git('rev-parse', 'HEAD')
  const dirty = git('status', '--porcelain').length > 0
  const remoteSha = remoteMain()
  const run = latestPushRun(sha)
  const ciStatus = run ? run.status === 'completed' ? run.conclusion : run.status : null

  if (dirty || remoteSha !== sha || ciStatus !== 'success') {
    throw new Error(releaseDecision({ dirty, remoteSha, ciStatus, sha, builtSha: sha }).blockers.join('\n'))
  }

  const download = mkdtempSync(join(tmpdir(), 'designon-artifact-'))
  try {
    execFileSync('gh', ['run', 'download', String(run.databaseId), '--name', 'github-pages', '--dir', download],
      { cwd: ROOT, stdio: 'inherit', timeout: 120_000 })
    const artifact = join(download, 'site')
    mkdirSync(artifact)
    execFileSync('tar', ['-xf', join(download, 'artifact.tar'), '-C', artifact], { stdio: 'inherit' })
    const builtSha = stampFromHtml(readFileSync(join(artifact, 'index.html'), 'utf8'))
    const decision = releaseDecision({ dirty: git('status', '--porcelain').length > 0,
      remoteSha: remoteMain(), ciStatus, sha, builtSha })
    if (!decision.ok) throw new Error(decision.blockers.join('\n'))

    console.log(`Deploying artifact from run ${run.databaseId} at ${sha}`)
    const deploy = spawnSync(WRANGLER, ['pages', 'deploy', artifact, '--project-name=luma-house', '--branch=main',
      `--commit-hash=${sha}`], { cwd: ROOT, stdio: 'inherit' })
    if (deploy.status !== 0) throw new Error('Cloudflare Pages upload failed.')
  } finally {
    rmSync(download, { recursive: true, force: true })
  }

  console.log(`\nverifying ${PRODUCTION} serves ${sha.slice(0, 7)}…`)
  const result = await waitForStamp(sha)
  if (!result.ok) {
    console.error(`\nthe deploy finished, but ${PRODUCTION} is not serving ${sha.slice(0, 7)}.`)
    console.error(result.seen ? `  the page reports commit ${result.seen}.` : '  the page carries no commit stamp at all.')
    console.error('the deployment may still be propagating, or it may have failed silently. Check before telling anyone it shipped.')
    process.exit(1)
  }
  console.log(`  the site is serving ${sha.slice(0, 7)} — verified.`)
}

const invokedDirectly = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url
if (invokedDirectly) {
  main().catch(error => {
    console.error(error)
    process.exit(1)
  })
}
