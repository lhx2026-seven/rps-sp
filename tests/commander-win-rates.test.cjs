const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../commander.js'),'utf8');
const ctx=vm.createContext({commanderPlayerWinRate:58});
vm.runInContext(source.slice(source.indexOf('function getCommanderHandWinRates('),source.indexOf('function playCommander(')),ctx);
const rates=s=>JSON.parse(JSON.stringify(ctx.getCommanderHandWinRates(s)));
const near=(actual,left)=>{assert.ok(Math.abs(actual.left-left)<1e-10);assert.ok(Math.abs(actual.right-(100-left))<1e-10);};
const state=(left='player',phase='first')=>({phase,records:[],duel:{left,hands:[]}});
test('player baseline stays 58 percent when first hand is lost or not yet decided',()=>{
 for(const phase of ['first','first-team','second','playoff','honor']){
  const s=state('player',phase);assert.deepEqual(rates(s),{left:58,right:42});
  for(const loser of [0,1]){s.duel.hands.push({loser});assert.deepEqual(rates(s),{left:58,right:42});}
 }
});
test('teammate baseline is four sevenths when this match opens with a loss',()=>{
 for(const phase of ['first','first-team','second']){
  const s=state('ally',phase);near(rates(s),100*4/7);
  s.records=[{phase:'first',hands:[{loser:1}]}];s.duel.hands=[{loser:0},{loser:1}];near(rates(s),100*4/7);
  assert.ok(Math.abs(7*rates(s).left/100-4)<1e-10);
 }
});
test('teammate bonus does not apply to honor or other stages',()=>{
 for(const phase of ['honor','playoff'])near(rates(state('ally',phase)),50);
 // Actual honor matchup is player vs teammate: only the player's 8-point advantage remains.
 assert.deepEqual(rates(state('player','honor')),{left:58,right:42});
});

test('first decisive win adds 7.14 points for the rest of this match, without stacking',()=>{
 for(const phase of ['first','first-team','second'])for(const id of ['player','ally']){
  const s=state(id,phase),base=id==='player'?58:100*4/7;
  s.duel.hands=[{loser:1}];near(rates(s),base+7.14);
  s.duel.hands.push({loser:0},{loser:1});near(rates(s),base+7.14);
  s.records.push({...s.duel,phase});s.duel={left:id,hands:[]};near(rates(s),base);
 }
});
test('opening loss never grants bonus even after later wins; playoffs and honor excluded',()=>{
 const s=state();s.duel.hands=[{loser:0},{loser:1},{loser:1}];near(rates(s),58);
 for(const phase of ['playoff','honor']){s.phase=phase;s.duel.hands=[{loser:1}];near(rates(s),58);}
});
