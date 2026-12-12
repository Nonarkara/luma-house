import { describe, expect, it } from 'vitest'
import { releaseDecision, stampFromHtml, stampMatches } from './release-gate.mjs'

const sha = '6b9b2719c1de0f0a8f0a2b3c4d5e6f708192a3b4'
const ready = { dirty: false, remoteSha: sha, ciStatus: 'success', sha, builtSha: sha }

describe('the release gate', () => {
  it('lets a clean, pushed, green commit through', () => {
    const decision = releaseDecision(ready)
    expect(decision.ok).toBe(true)
    expect(decision.blockers).toEqual([])
  })

  it('refuses a dirty tree', () => {
    const decision = releaseDecision({ ...ready, dirty: true })
    expect(decision.ok).toBe(false)
    expect(decision.blockers.join(' ')).toContain('uncommitted')
  })

  it.each([null, 'f'.repeat(40)])('refuses missing or mismatched remote main (%s)', (remoteSha) => {
    // The CI run that passed was for a different commit, so the gate says
    // nothing about this one.
    const decision = releaseDecision({ ...ready, remoteSha })
    expect(decision.ok).toBe(false)
    expect(decision.blockers.join(' ')).toContain('current remote main')
  })

  it('refuses a failed, cancelled, unfinished or missing CI run', () => {
    for (const status of ['failure', 'cancelled', 'in_progress', 'queued', null]) {
      const decision = releaseDecision({ ...ready, ciStatus: status })
      expect(decision.ok, `a ${status} run must not open the gate`).toBe(false)
      expect(decision.blockers.length).toBeGreaterThan(0)
    }
  })

  it('names every blocker at once, so one run tells the whole story', () => {
    const decision = releaseDecision({ ...ready, dirty: true, remoteSha: null, ciStatus: 'failure' })
    expect(decision.blockers).toHaveLength(3)
  })

  it.each([null, undefined, '', sha.slice(0, 7), sha.slice(0, 39) + '5'])('refuses a missing, shortened or stale build stamp (%s)', (builtSha) => {
    const decision = releaseDecision({ ...ready, builtSha })
    expect(decision.ok).toBe(false)
    expect(decision.blockers.join(' ')).toContain('index.html')
  })
})

describe('the commit stamp', () => {
  const html = (sha) => `<!doctype html><html><head><meta name="designon-build" content="${sha}" /></head><body></body></html>`

  it('reads the commit out of a served page', () => {
    expect(stampFromHtml(html('6b9b2719c1de0f0a8f0a2b3c4d5e6f708192a3b4'))).toBe('6b9b2719c1de0f0a8f0a2b3c4d5e6f708192a3b4')
  })

  it('finds no stamp in a page that carries none', () => {
    expect(stampFromHtml('<!doctype html><html><head></head></html>')).toBeNull()
    expect(stampFromHtml('')).toBeNull()
    expect(stampFromHtml(undefined)).toBeNull()
  })

  it('requires both stamps to match in full', () => {
    const sha = '6b9b2719c1de0f0a8f0a2b3c4d5e6f708192a3b4'
    expect(stampMatches(html(sha), sha)).toBe(true)
    expect(stampMatches(html(sha), sha.slice(0, 7))).toBe(false)
    expect(stampMatches(html(sha.slice(0, 7)), sha)).toBe(false)
    expect(stampMatches(html(sha.slice(0, -1) + '0'), sha)).toBe(false)
  })

  it('refuses a page serving a different commit', () => {
    const served = '63f0661055a9b62de680541d3824179d0754873a'
    const deployed = '6b9b2719c1de0f0a8f0a2b3c4d5e6f708192a3b4'
    expect(stampMatches(html(served), deployed)).toBe(false)
    expect(stampMatches('<html></html>', deployed)).toBe(false)
  })
})
