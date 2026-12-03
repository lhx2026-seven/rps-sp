const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../commander.js'),'utf8');
const ctx=vm.createContext({commanderPlayerWinRate:58});
vm.runInContext(source.slice(source.indexOf('function getCommanderHandWinRates('),source.indexOf('function playCommander(')),ctx);
const rates=s=>JSON.parse(JSON.stringify(ctx.getCommanderHandWinRates(s)));
const near=(actual,left)=>{assert.ok(Math.abs(actual.left-left)<1e-10);assert.ok(Math.abs(actual.right-(100-left))<1e-10);};
const state=(left='player',phase='first')=>({phase,records:[],duel:{left,hands:[]}});
test('both sides adjust 17 percentage points from baseline without stacking',()=>{
 const s=state();assert.deepEqual(rates(s),{left:80,right:20});
 s.duel.hands=[{loser:1}];assert.deepEqual(rates(s),{left:63,right:37});
 s.duel.hands.push({loser:1});assert.deepEqual(rates(s),{left:63,right:37});
 s.duel.hands.push({loser:0});assert.deepEqual(rates(s),{left:97,right:3});
});
test('computer duels also use adjusted team probabilities',()=>{
 const s=state('ally','first-team');near(rates(s),100*4/7);
 s.duel.hands=[{loser:1,rival:'a'}];s.duel.right='b';near(rates(s),100*4/7-17);
 s.duel.hands=[{loser:0}];near(rates(s),100*4/7+17);
});
test('first battle carries team history across representatives; new stages reset',()=>{
 const s=state('ally','first-team');s.records=[{phase:'first',hands:[{loser:1}]}];
 near(rates(s),100*4/7-17);
 for(const phase of ['second','playoff','honor']){s.phase=phase;near(rates(s),100*4/7);}
});
