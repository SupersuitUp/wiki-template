// Every path a generated intake skill names must exist in the generated wiki (wiki-template#1).
// The source-grounded skill told agents to keep `SOURCES.md` current and to honor
// `docs/how-to-update.md`, and neither existed in a fresh wiki, so the citation contract rested on
// a bibliography nobody had made. This generates both skills in a copy of the template and checks
// every repo path either one names.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, basename } from 'node:path'

const TEMPLATE = join(import.meta.dirname, '..')
const SKIP_TOP = new Set(['.git', 'node_modules', 'build', '.docusaurus'])

// Paths the intake engine itself creates while it runs, never at generation time.
const MADE_AT_RUN_TIME = [/^sources-raw\//, /^\.ingest\//, /^docs\/sources\//, /^diagrams\/preview\//]

function generated(mode) {
  const dir = mkdtempSync(join(tmpdir(), `wiki-intake-${mode}-`))
  cpSync(TEMPLATE, dir, { recursive: true, filter: (src) => !SKIP_TOP.has(basename(src)) || src === TEMPLATE })
  const cfgPath = join(dir, 'wiki.config.json')
  const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))
  writeFileSync(cfgPath, JSON.stringify({ ...cfg, intake_mode: mode, projectName: 'example-wiki', url: 'https://example.wiki' }, null, 2))
  execFileSync('bash', [join(dir, 'scripts', 'init-intake-skill.sh')], { cwd: dir, encoding: 'utf8' })
  return { dir, skill: readFileSync(join(dir, 'static', 'skills', 'example-intake', 'SKILL.md'), 'utf8') }
}

/** The repo-relative paths a skill names in backticks: a file with an extension, or a folder ending in "/". */
export function namedPaths(md) {
  const out = new Set()
  for (const m of md.matchAll(/`([^`\s]+)`/g)) {
    const p = m[1]
    if (/^(https?:|\/|!|\*|-)/.test(p) || p.includes('<') || p.includes('{')) continue
    if (/^[\w.-]+(\/[\w.-]+)*\.[a-z]{1,5}$/i.test(p) || /^[\w.-]+(\/[\w.-]+)*\/$/.test(p)) out.add(p)
  }
  return [...out]
}

for (const mode of ['source-grounded', 'authored-canon']) {
  test(`${mode}: every path the generated intake skill names exists in the generated wiki`, () => {
    const { dir, skill } = generated(mode)
    const paths = namedPaths(skill).filter((p) => !MADE_AT_RUN_TIME.some((re) => re.test(p)))
    assert.ok(paths.length > 0, 'the skill names no paths at all, so this test would prove nothing')
    const missing = paths.filter((p) => !existsSync(join(dir, p)))
    assert.deepEqual(missing, [], `the ${mode} skill names paths a fresh wiki does not have`)
  })
}

test('source-grounded generation leaves a starter SOURCES.md, and never overwrites one', () => {
  const { dir } = generated('source-grounded')
  assert.match(readFileSync(join(dir, 'SOURCES.md'), 'utf8'), /^# Sources/m)
  writeFileSync(join(dir, 'SOURCES.md'), '# Sources\n\n| a real row |\n')
  execFileSync('bash', [join(dir, 'scripts', 'init-intake-skill.sh')], { cwd: dir, encoding: 'utf8' })
  assert.match(readFileSync(join(dir, 'SOURCES.md'), 'utf8'), /a real row/)
})
