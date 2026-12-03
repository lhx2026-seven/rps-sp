const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../commander.js'), 'utf8');
const ctx = vm.createContext({});
vm.runInContext(source.slice(source.indexOf('function updateCommanderHandResponses('), source.indexOf('function getCommanderStageReply(')), ctx);
test('a new hand clears active responses without adding loss or streak responses', () => {
 const s = {duel:{left:'ally',right:'rival'},responses:new Map([
  ['ally','upperExposure'],['rival','stripped'],['inactive','lowerExposure']
 ])};
 ctx.updateCommanderHandResponses(s);
 assert.equal(s.responses.has('ally'),false);
 assert.equal(s.responses.has('rival'),false);
 assert.equal(s.responses.get('inactive'),'lowerExposure');
 ctx.updateCommanderHandResponses(s);
 assert.equal(s.responses.size,1);
});
