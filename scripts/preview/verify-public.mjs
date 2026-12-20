import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';

const base = new URL(process.env.RADAR_REVIEW_URL).origin;
const expected = process.env.RADAR_REVIEW_COMMIT ?? process.env.GITHUB_SHA;
assert.match(expected ?? '', /^[0-9a-f]{40}$/);
let deployed;
for (let attempt = 0; attempt < 14; attempt++) {
  const response = await fetch(`${base}/`, {signal:AbortSignal.timeout(5000)}).catch(() => null);
  if (response?.ok && response.headers.get('x-radar-review-commit') === expected) {
    deployed = expected;
    break;
  }
  await response?.body?.cancel();
  await wait(2500);
}
assert.equal(deployed, expected, 'Preview did not serve the expected commit');
for (const path of ['/dashboard', '/database', '/operations', '/watchlist', '/api/dashboard', '/api/runs', '/api/database', '/api/backup', '/mcp']) {
  assert.equal((await fetch(base + path)).status, 404, path);
}
assert.equal((await fetch(base + '/api/write', {method:'POST'})).status, 405);
const projects = await (await fetch(base + '/api/projects')).json();
assert.ok(projects.items.length > 0 && projects.items.every(project => project.repo.startsWith('radar-local-fixtures/')));
assert.equal((await fetch(base+'/overview')).status,200);
const overview=await (await fetch(base+'/api/overview')).json();
assert.equal(overview.counts.projects,projects.total);
assert.ok(overview.reports.length>0 && overview.reports.every(report=>report.id.startsWith('radar-local-report-')&&!Object.hasOwn(report,'body')));
console.log(JSON.stringify({url:base,commit:deployed,publicRead:true,adminAndBackupBlocked:true,writeBlocked:true}));
