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
test('first battle settlement stays ahead of newly added international cast', () => {
 const state = { phase:'second-setup', duel:null, teammates:['a','b'], allies:['player','a','b'], rivals:['x','y'], international:['i','j'], settlements:[{phase:'first-reward',id:'x',revealed:true}], records:[] };
 const ctx = vm.createContext({ commanderStagePhase:'first-penalty', commanderStageKey:'a|b|x|y', commanderStage:undefined, operationList:{before(){}}, getCommanderPerson:(s,id)=>({id}), renderStage:({cast})=>{assert.deepEqual(Array.from(cast,p=>p.id),['a','b','x','i','j']);return {nextElementSibling:null,querySelector(){throw Error('cast checked');}};} });
 vm.runInContext(source.slice(source.indexOf('function isCommanderHonorStage('),source.indexOf('function getCommanderSummaryLines(')),ctx);
 assert.throws(()=>ctx.renderCommanderStage(state),/cast checked/);
});
test('honor stage retains eliminated opponents from both battles in existing order', () => {
 const state = { phase:'honor-setup', duel:null, teammates:['a','b','c'], allies:['player','a','c'], opponents:['x'], international:['i','j'], rivals:['i','j'], settlements:[], records:[] };
 const people = new Map(['a','b','c','x','i','j'].map(id=>[id,{id,equipment:['x','i'].includes(id)?[]:['top']}]));
 const ctx = vm.createContext({commanderStagePhase:'second',commanderStageKey:'a|c|x|i|j',commanderStage:undefined,operationList:{before(){}},getCommanderPerson:(s,id)=>people.get(id),renderStage:({cast})=>{assert.deepEqual(Array.from(cast,p=>p.id),['a','c','x','i','b']);return {nextElementSibling:null,querySelector(){throw Error('cast checked');}};}});
 vm.runInContext(source.slice(source.indexOf('function isCommanderHonorStage('),source.indexOf('function getCommanderSummaryLines(')),ctx);
 assert.throws(()=>ctx.renderCommanderStage(state),/cast checked/);
});
