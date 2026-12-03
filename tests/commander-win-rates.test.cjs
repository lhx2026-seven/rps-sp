const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../commander.js'),'utf8');
const ctx=vm.createContext({commanderPlayerWinRate:58});
vm.runInContext(source.slice(source.indexOf('function getCommanderHandWinRates('),source.indexOf('function playCommander(')),ctx);
const rates=s=>JSON.parse(JSON.stringify(ctx.getCommanderHandWinRates(s)));
const state=(left='player',phase='first')=>({phase,records:[],duel:{left,hands:[]}});
test('both sides adjust 17 percentage points from baseline without stacking',()=>{
 const s=state();assert.deepEqual(rates(s),{left:58,right:42});
 s.duel.hands=[{loser:1}];assert.deepEqual(rates(s),{left:41,right:59});
 s.duel.hands.push({loser:1});assert.deepEqual(rates(s),{left:41,right:59});
 s.duel.hands.push({loser:0});assert.deepEqual(rates(s),{left:75,right:25});
});
test('computer duels also use adjusted team probabilities',()=>{
 const s=state('ally','first-team');assert.deepEqual(rates(s),{left:50,right:50});
 s.duel.hands=[{loser:1,rival:'a'}];s.duel.right='b';assert.deepEqual(rates(s),{left:33,right:67});
 s.duel.hands=[{loser:0}];assert.deepEqual(rates(s),{left:67,right:33});
});
test('first battle carries team history across representatives; new stages reset',()=>{
 const s=state('ally','first-team');s.records=[{phase:'first',hands:[{loser:1}]}];
 assert.deepEqual(rates(s),{left:33,right:67});
 for(const phase of ['second','playoff','honor']){s.phase=phase;assert.deepEqual(rates(s),{left:50,right:50});}
});
