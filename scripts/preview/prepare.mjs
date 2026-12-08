import {cp, copyFile, mkdir, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));
const readGit = (...args) => execFileSync('git', args, {cwd: root, encoding: 'utf8'}).trim();
const commit = readGit('rev-parse', 'HEAD');
const local = process.argv.includes('--local');
const branch = process.env.GITHUB_REF_NAME || readGit('branch', '--show-current');
if (!local && branch !== 'phase-06.4-frontend-rebuild') throw Error(`Preview is restricted to the review branch (${branch})`);
if (!local && process.env.GITHUB_SHA && commit !== process.env.GITHUB_SHA) throw Error('Preview checkout SHA mismatch');

const out = join(root, 'dist', 'review-worker');
await mkdir(out, {recursive: true});
for (const [source, target] of [
  ['scripts/preview/worker.mjs', 'worker.mjs'],
  ['dist/server/index.js', 'radar-build.mjs'],
  ['scripts/local-fixture.mjs', 'preview-fixture.mjs'],
]) await copyFile(join(root, source), join(out, target));
await cp(join(root, 'drizzle'), join(out, 'drizzle'), {recursive: true});

const binding = {
  binding: 'PREVIEW_DB',
  database_name: 'opensource-radar-design-review-fixture',
  database_id: local ? '00000000-0000-4000-8000-000000000042' : '6eb91e25-b73c-4139-ad14-6c000c48aee0',
  migrations_dir: 'drizzle',
};
const settings = {vars: {REVIEW_COMMIT: commit}, d1_databases: [binding]};
const config = {
  name: 'opensource-radar-design-review', main: 'worker.mjs', compatibility_date: '2025-01-01',
  workers_dev: !local, preview_urls: !local, send_metrics: false,
  ...settings, previews: settings,
};
await writeFile(join(out, local ? 'wrangler.local.json' : 'wrangler.preview.json'), JSON.stringify(config, null, 2));
console.log(`Prepared review Worker for ${commit}`);
