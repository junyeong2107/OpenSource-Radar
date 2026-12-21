import assert from 'node:assert/strict';
import {appendFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';

const base = new URL(process.env.RADAR_REVIEW_URL).origin;
const expected = process.env.RADAR_REVIEW_COMMIT ?? process.env.GITHUB_SHA;
assert.match(expected ?? '', /^[0-9a-f]{40}$/);
const readOnly = process.env.RADAR_REVIEW_READ_ONLY === '1';
let deployed;
let lastCommit;
for (let attempt = 0; attempt < (readOnly ? 1 : 14); attempt++) {
  const response = await fetch(`${base}/`, {signal:AbortSignal.timeout(5000)}).catch(() => null);
  lastCommit = response?.headers.get('x-radar-review-commit');
  if (response?.ok && lastCommit === expected) {
    await response.body?.cancel();
    deployed = expected;
    break;
  }
  await response?.body?.cancel();
  if (readOnly) {
    assert.ok(response?.ok && /^[0-9a-f]{40}$/.test(lastCommit ?? ''), 'Preview did not return a verifiable commit');
    const message = `Preview read-only verification skipped: expected ${expected}, served ${lastCommit}.`;
    console.log(message);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, message + '\n');
    process.exit(0);
  }
  await wait(2500);
}
assert.equal(deployed, expected, 'Preview did not serve the expected commit');
async function checked(path, options) {
  const url = new URL(path, base);
  url.searchParams.set('_radar_review_commit', expected);
  let served;
  for (let attempt = 0; attempt < 8; attempt++) {
    const response = await fetch(url, {...options, signal:AbortSignal.timeout(8000)});
    served = response.headers.get('x-radar-review-commit');
    if (served === expected) return response;
    await response.body?.cancel();
    if (attempt < 7) await wait(2000);
  }
  assert.equal(served, expected, path);
}
await Promise.all(['/dashboard', '/database', '/operations', '/watchlist', '/api/dashboard', '/api/runs', '/api/database', '/api/backup', '/mcp'].map(async path => {
  const response = await checked(path);
  assert.equal(response.status, 404, path);
  await response.body?.cancel();
}));
if (!readOnly) assert.equal((await checked('/api/write', {method:'POST'})).status, 405);
const projects = await (await checked('/api/projects')).json();
assert.ok(projects.items.length > 0 && projects.items.every(project => project.repo.startsWith('radar-local-fixtures/')));
assert.equal((await checked('/overview')).status,200);
const overview=await (await checked('/api/overview')).json();
assert.equal(overview.counts.projects,projects.total);
assert.ok(overview.reports.length>0 && overview.reports.every(report=>report.id.startsWith('radar-local-report-')&&!Object.hasOwn(report,'body')));
console.log(JSON.stringify({url:base,commit:deployed,publicRead:true,adminAndBackupBlocked:true,writeBlocked:readOnly ? null : true}));
