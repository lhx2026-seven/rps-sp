const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../commander.js'),'utf8');
const ctx=vm.createContext({commanderEligiblePlayoff:s=>['i'],getCommanderPerson:()=>({equipment:[]})});
vm.runInContext(source.slice(source.indexOf('function isCommanderHonorStage('),source.indexOf('function renderCommanderStage(')),ctx);
const state=()=>({phase:'second',teammates:['a','b','c'],opponents:['x','y'],international:['i','j'],rivals:['j','i'],duel:{left:'player',right:'j'},schedule:[['a','i']],records:[],gameResults:[]});
test('second battle and honor have explicit group order independent of previous rendering',()=>{
 const s=state();
 assert.deepEqual(Array.from(ctx.getCommanderStageIds(s)),['a','b','c','j','i','x','y']);
 s.phase='second-setup';assert.deepEqual(Array.from(ctx.getCommanderStageIds(s)),['a','b','c','i','j','x','y']);
 s.phase='honor-setup';assert.deepEqual(Array.from(ctx.getCommanderStageIds(s)),['a','b','c','x','y','j','i']);
 s.phase='honor';s.duel={left:'player',right:'b'};assert.deepEqual(Array.from(ctx.getCommanderStageIds(s)),['a','b','c','x','y','j','i']);
 s.phase='finished';s.records=[{phase:'honor'}];assert.deepEqual(Array.from(ctx.getCommanderStageIds(s)),['a','b','c','x','y','j','i']);
});
test('rest excludes current players, scheduled players and eligible selection candidates',()=>{
 const s=state();
 assert.equal(ctx.isCommanderResting(s,'j'),false);
 assert.equal(ctx.isCommanderResting(s,'a'),false);
 assert.equal(ctx.isCommanderResting(s,'x'),true);
 assert.equal(ctx.isCommanderResting(s,'b'),true);
 s.phase='second-setup';s.duel=null;s.schedule=[];
 for(const id of ['a','b','c','i','j'])assert.equal(ctx.isCommanderResting(s,id),false);
 assert.equal(ctx.isCommanderResting(s,'x'),true);
 s.phase='playoff-setup';assert.equal(ctx.isCommanderResting(s,'i'),false);assert.equal(ctx.isCommanderResting(s,'j'),true);
 s.phase='honor-setup';assert.equal(ctx.isCommanderResting(s,'b'),false);assert.equal(ctx.isCommanderResting(s,'j'),true);
 s.phase='honor';s.duel={left:'player',right:'b'};assert.equal(ctx.isCommanderResting(s,'b'),false);assert.equal(ctx.isCommanderResting(s,'a'),true);
 s.phase='finished';s.duel=null;assert.equal(ctx.isCommanderResting(s,'b'),true);
});
