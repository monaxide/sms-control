// node test.js
const assert = require('node:assert');
const L = require('./logic.js');

const registry = [{ name: 'A', functions: ['f1', 'f2', 'f3'] }, { name: 'B', functions: ['f9'] }];
assert.equal(L.findDuplicates(['f1', 'f2', 'f4'], registry).length, 1); // 2 из 3 = 67% ≥ 60%
assert.equal(L.findDuplicates(['f1', 'f4'], registry).length, 0); // 50% < 60%
assert.equal(L.findDuplicates([], registry).length, 0);

// пн 16.11 → пн 23.11 = 5 рабочих дней, выходные не считаются
assert.equal(L.businessDays('2026-11-16', '2026-11-23'), 5);

const base = { budgetPlan: 100, budgetForecast: 100, plannedEnd: '2027-01-31', forecastEnd: '2027-01-31', updatedAt: '2026-11-20' };
const today = '2026-11-30';
assert.equal(L.projectStatus(base, today).code, 'ok');
assert.deepEqual(L.projectStatus({ ...base, budgetForecast: 110 }, today).flags, []); // ровно 10% — ещё не перерасход
assert.deepEqual(L.projectStatus({ ...base, budgetForecast: 111 }, today).flags, ['overrun']);
assert.deepEqual(L.projectStatus({ ...base, forecastEnd: '2027-02-01' }, today).flags, ['late']);
assert.equal(L.projectStatus({ ...base, updatedAt: '2026-10-01', budgetForecast: 200 }, today).code, 'nodata');

const launched = { launchedAt: '2025-11-01', effect: { target: 90, fact: 71, better: 'max' } };
assert.equal(L.effectStatus(launched, today), 'failed');
assert.equal(L.effectStatus({ ...launched, effect: { target: 5, fact: 4, better: 'min' } }, today), 'confirmed');
assert.equal(L.effectStatus({ ...launched, effect: { target: 5, fact: null } }, today), 'nodata');
assert.equal(L.effectStatus({ ...launched, launchedAt: '2026-06-01' }, today), 'pending');

assert.equal(L.signalState({ signal: { date: '2026-11-17' } }, today), 'escalated');
assert.equal(L.signalState({ signal: { date: '2026-11-27' } }, today), 'waiting');
assert.equal(L.signalState({ signal: { date: '2026-11-17', reactedAt: '2026-11-18' } }, today), 'reacted');

console.log('ok');
