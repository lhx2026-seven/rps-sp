const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../domination.js'),'utf8');
const ctx=vm.createContext({dominationRounds:5,campaignSummaryNumber:n=>['','一','二','三','四','五'][n],getDominationResult:h=>h.result});
vm.runInContext(source.slice(source.indexOf('function getDominationRoundResults('),source.indexOf('function renderDomination(')),ctx);
const person=(name,results,quit=false)=>({name,quit,hands:results.map(result=>({result}))});
test('keeps completed rounds, lists newly stripped opponents, hides partial rounds',()=>{
 const roster=[person('甲',['win','win','win','loss']),person('乙',['win','win','win'])];
 assert.deepEqual(Array.from(ctx.getDominationRoundResults(roster)),['第一輪，2勝0敗','第二輪，2勝0敗','第三輪，2勝0敗（甲、乙全裸）']);
 roster[1].hands.push({result:'win'});
 assert.equal(ctx.getDominationRoundResults(roster)[3],'第四輪，1勝1敗');
});
test('withdrawals are excluded from later rounds without losing past results',()=>{
 const roster=[person('甲',['win','win','win'],true),person('乙',['loss','loss','loss','win'])];
 assert.equal(ctx.getDominationRoundResults(roster)[2],'第三輪，1勝1敗（甲全裸）');
 assert.equal(ctx.getDominationRoundResults(roster)[3],'第四輪，1勝0敗');
 assert.deepEqual(Array.from(ctx.getDominationRoundResults([])),[]);
});
