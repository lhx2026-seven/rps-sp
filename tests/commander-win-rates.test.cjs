const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../commander.js'),'utf8');
const ctx=vm.createContext({commanderPlayerWinRate:58});
vm.runInContext(source.slice(source.indexOf('function getCommanderHandWinRates('),source.indexOf('function playCommander(')),ctx);
const rates=s=>JSON.parse(JSON.stringify(ctx.getCommanderHandWinRates(s)));
const near=(actual,left)=>{assert.ok(Math.abs(actual.left-left)<1e-10);assert.ok(Math.abs(actual.right-(100-left))<1e-10);};
const state=(left='player',phase='first')=>({phase,records:[],duel:{left,hands:[]}});
test('player has fixed eight percentage point advantage over normal in every stage',()=>{
 for(const phase of ['first','first-team','second','playoff','honor']){
  const s=state('player',phase);assert.deepEqual(rates(s),{left:58,right:42});
  for(const loser of [0,1]){s.duel.hands.push({loser});assert.deepEqual(rates(s),{left:58,right:42});}
 }
});
test('teammates have four-sevenths probability in battles one and two regardless of history',()=>{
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
