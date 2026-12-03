const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../commander.js'), 'utf8');
const ctx = vm.createContext({});
vm.runInContext(source.slice(source.indexOf('function updateCommanderHandResponses('), source.indexOf('function getCommanderStageReply(')), ctx);
const hand = (rival, loser) => ({ rival, loser });
const state = (hands, records = [], phase = 'first-team') => ({ phase, records,
 duel: { left: 'ally', right: hands.at(-1).rival, hands }, responses: new Map() });
test('personal first loss and first losing streak follow appearances across rotating rivals', () => {
 const s = state([hand('a', 0)]);
 ctx.updateCommanderHandResponses(s);
 assert.equal(s.responses.get('ally'), 'firstLoss');
 s.duel.hands.push(hand('b', 0)); s.duel.right = 'b';
 ctx.updateCommanderHandResponses(s);
 assert.equal(s.responses.get('ally'), 'firstStreak');
 assert.equal(s.responses.has('b'), false);
 s.duel.hands.push(hand('b', 0));
 ctx.updateCommanderHandResponses(s);
 assert.equal(s.responses.has('ally'), false);
 s.duel.hands.push(hand('b', 1));
 ctx.updateCommanderHandResponses(s);
 assert.equal(s.responses.get('b'), 'firstLoss');
});
test('first battle records carry personal history into teammate turns; second battle starts fresh', () => {
 const records = [{phase:'first',left:'player',hands:[hand('rival',1)]}];
 const s = state([hand('rival',1)], records);
 ctx.updateCommanderHandResponses(s);
 assert.equal(s.responses.get('rival'), 'firstStreak');
 s.phase='second';ctx.updateCommanderHandResponses(s);
 assert.equal(s.responses.get('rival'), 'firstLoss');
});
test('inactive characters retain event responses while active winners clear theirs', () => {
 const s = state([hand('a',1)]);
 s.responses.set('inactive','stripped');s.responses.set('ally','upperExposure');
 ctx.updateCommanderHandResponses(s);
 assert.equal(s.responses.get('inactive'),'stripped');
 assert.equal(s.responses.has('ally'),false);
});
