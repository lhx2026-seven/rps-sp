const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../commander.js'), 'utf8');
const ctx = vm.createContext({ getCommanderPerson: (state, id) => state.people.get(id) });
vm.runInContext(source.slice(source.indexOf('function getCommanderStageContext('), source.indexOf('function renderCommanderStage(')), ctx);
function state(left, right, phase = 'first-team') {
 const allies = ['player', 'a', 'b', 'c'];
 const rivals = ['d', 'e', 'f', 'g'];
 const people = new Map([...allies, ...rivals].map(id => [id, { equipment: ['上衣'] }]));
 for (const id of [...allies.slice(0, left), ...rivals.slice(0, right)]) people.get(id).equipment = [];
 return { phase, allies, rivals, people };
}
test('first game context triggers only when at least three rivals are stripped', () => {
 for (const [left, right] of [[0, 0], [2, 2], [3, 0], [4, 1], [4, 2]]) {
  assert.equal(ctx.getCommanderStageContext(state(left, right)), '');
 }
 for (const [left, right] of [[0, 3], [2, 3], [4, 4]]) {
  assert.equal(ctx.getCommanderStageContext(state(left, right)), '如果男生率隊獲勝，要從敗隊挑一位女生來幹。');
 }
});
test('context is restricted to first game phases', () => {
 for (const phase of ['first', 'first-order', 'first-team']) assert.ok(ctx.getCommanderStageContext(state(0, 3, phase)));
 for (const phase of ['first-reward', 'second-setup', 'second', 'honor', 'finished']) assert.equal(ctx.getCommanderStageContext(state(3, 3, phase)), '');
});
