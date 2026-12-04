const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../commander.js'), 'utf8');
test('honor settlement keeps the same cast order and existing stage', () => {
 const people = new Map(['player', 'a', 'b', 'c', 'd', 'x'].map(id => [id, { id }]));
 const state = { phase: 'honor', duel: { right: 'b' }, teammates: ['a', 'b', 'c', 'd'], allies: ['player', 'a', 'c', 'd'], rivals: ['x'], people, settlements: [], records: [] };
 let builds = 0;
 const stage = { nextElementSibling: null, querySelector() { throw new Error('cast checked'); } };
 const ctx = vm.createContext({ commanderStagePhase: 'honor', commanderStageKey: undefined, commanderStage: undefined, operationList: { before() {} }, getCommanderPerson: (s, id) => s.people.get(id), renderStage: ({cast}) => { builds++; assert.deepEqual(Array.from(cast, p => p.id), ['a', 'b', 'c', 'd']); return stage; } });
 vm.runInContext(source.slice(source.indexOf('function isCommanderHonorStage('), source.indexOf('function getCommanderSummaryLines(')), ctx);
 assert.throws(() => ctx.renderCommanderStage(state), /cast checked/);
 state.phase = 'finished'; state.duel = null; state.records.push({ phase: 'honor', right: 'b' }); state.settlements.push({ phase: 'honor', id: 'b' });
 assert.throws(() => ctx.renderCommanderStage(state), /cast checked/);
 state.settlements[0].revealed = true;
 assert.throws(() => ctx.renderCommanderStage(state), /cast checked/);
 assert.equal(builds, 1);
});
