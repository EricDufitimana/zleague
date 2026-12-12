const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');

function load(relative, mocks = {}) {
  const filename = path.resolve(__dirname, relative);
  const subject = new Module(filename, module);
  subject.require = name => mocks[name] || require(name);
  subject._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText, filename);
  return subject.exports;
}
const finalScore = load('../src/lib/final-score.ts');
const groupStage = load('../src/lib/group-stage.ts');
const match = { id: 1, team_a_id: 10, team_b_id: 20, sport_type: 'football', status: 'scheduled' };
function endpoint({ count = 0, checkError = null, finalized = false } = {}) {
  const writes = [];
  const db = { from(table) {
    let update;
    const result = () => table.endsWith('_scores') ? { count, error: checkError }
      : table === 'predictions' ? { data: [], error: null }
      : { data: table === 'tournament_groups' ? { finalized } : { ...match, ...(finalized ? { group_id: 3 } : {}), ...update }, error: null };
    return {
      select() { return this; }, eq() { return this; },
      update(value) { update = value; writes.push(value); return this; },
      single() { return Promise.resolve(result()); },
      then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject); },
    };
  } };
  const route = load('../src/app/api/matches/route.ts', {
    'next/server': { NextResponse: { json: (body, init) => ({ body, status: init?.status || 200 }) } },
    '@supabase/supabase-js': { createClient: () => db },
    '@/lib/match-write-guard': { requireScoreAdmin: async () => {} },
    '@/lib/final-score': finalScore, '@/lib/group-stage': groupStage,
  });
  return { writes, patch: body => route.PATCH({ json: async () => body }) };
}
test('API saves a final score with its missing-statistics flag', async () => {
  const api = endpoint();
  const response = await api.patch(finalScore.finalScoreResult(match, 2, 1, null));
  assert.equal(response.status, 200);
  assert.equal(api.writes[0].statistics_not_recorded, true);
  assert.equal(api.writes[0].winner_id, 10);
});
test('API refuses to hide existing statistics', async () => {
  const api = endpoint({ count: 2 });
  assert.equal((await api.patch(finalScore.finalScoreResult(match, 2, 1, null))).status, 409);
  assert.equal(api.writes.length, 0);
});
test('API does not save if existing statistics cannot be checked', async () => {
  const api = endpoint({ checkError: { message: 'Unavailable' } });
  assert.equal((await api.patch(finalScore.finalScoreResult(match, 2, 1, null))).status, 500);
  assert.equal(api.writes.length, 0);
});
test('API preserves the lock on finalized group results', async () => {
  const api = endpoint({ finalized: true });
  assert.equal((await api.patch(finalScore.finalScoreResult(match, 2, 1, null))).status, 409);
  assert.equal(api.writes.length, 0);
});
test('API rejects final scores that disagree with the winner', async () => {
  const api = endpoint();
  assert.equal((await api.patch({ ...finalScore.finalScoreResult(match, 2, 1, null), winner_id: 20 })).status, 400);
  assert.equal(api.writes.length, 0);
});
