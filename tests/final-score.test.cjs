const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const path = require('node:path');
const filename = path.resolve(__dirname, '../src/lib/final-score.ts');
const subject = new Module(filename, module);
subject._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, filename);
const { finalScoreResult } = subject.exports;
const match = { id: 1, team_a_id: 10, team_b_id: 20, sport_type: 'football' };

test('final score determines the winner and marks statistics as unrecorded', () => {
  assert.deepEqual(finalScoreResult(match, 1, 3, null), {
    match_id: 1, team_a_score: 1, team_b_score: 3, winner_id: 20,
    status: 'played', statistics_not_recorded: true, penalty_score: null,
  });
});
test('group football allows a scoreless draw without inventing player statistics', () => {
  assert.equal(finalScoreResult({ ...match, group_id: 4 }, 0, 0, null).winner_id, null);
});
test('knockout football requires decisive penalties for any tied score', () => {
  assert.throws(() => finalScoreResult(match, 2, 2, null), /penalty/);
  assert.throws(() => finalScoreResult(match, 0, 0, { team_a: 3, team_b: 3 }), /penalty/);
  assert.equal(finalScoreResult(match, 2, 2, { team_a: 5, team_b: 4 }).winner_id, 10);
});
test('untied results discard stale penalty inputs', () => {
  assert.equal(finalScoreResult(match, 2, 1, { team_a: 5, team_b: 4 }).penalty_score, null);
});
test('basketball requires a winner and validates final scores', () => {
  const basketball = { ...match, sport_type: 'basketball' };
  assert.equal(finalScoreResult(basketball, 54, 61, null).winner_id, 20);
  assert.throws(() => finalScoreResult(basketball, 10, 10, null), /tied/);
  for (const score of [-1, 1.5, NaN, Infinity, '2', null]) {
    assert.throws(() => finalScoreResult(basketball, score, 10, null), /whole numbers/);
  }
});
test('volleyball records sets won without requiring set-by-set points', () => {
  const volleyball = { ...match, sport_type: 'volleyball' };
  assert.equal(finalScoreResult(volleyball, 2, 1, null).winner_id, 10);
  assert.equal(finalScoreResult(volleyball, 0, 2, null).winner_id, 20);
  assert.equal(finalScoreResult(volleyball, 3, 2, null).winner_id, 10);
  assert.throws(() => finalScoreResult(volleyball, 2, 2, null), /tied/);
});
