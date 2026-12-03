const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({campaignSummaryNumber:n=>['','一','二','三','四'][n],fistName:f=>({rock:'石頭',paper:'布'})[f]});
const source=fs.readFileSync(path.join(__dirname,'../commander.js'),'utf8');
vm.runInContext(source.slice(source.indexOf('function getCommanderSummaryLines('),source.indexOf('function renderCommanderSummary(')),ctx);
const fixture=()=>({people:new Map([['player',{name:'我'}],['ally',{name:'林小姐'}],['rival',{name:'陳小姐'}]]),records:[],settlements:[],gameResults:[{game:1}]});
const record=(phase,left='player',right='rival',leftWon=true)=>({phase,left,right,leftWon,wins:leftWon?[4,0]:[0,4],hands:[{left:'rock',rival:right,loser:leftWon?1:0,removed:['內褲'],stripped:true}]});
test('first battle uses teammate labels, actual rotating rival, and match-count team result',()=>{
 const s=fixture();s.records=[record('first'),record('first-team','ally','rival',false)];s.settlements=[{phase:'first-reward',id:'rival'}];
 const text=ctx.getCommanderSummaryLines(s).join('\n');
 assert.ok(text.includes('第一戰第1場｜我4勝0敗'));
 assert.ok(text.includes('第一把，我出石頭贏陳小姐，陳小姐脫內褲全裸'));
 assert.ok(text.includes('第一戰第2場｜林小姐(隊友)0勝4敗'));
 assert.ok(text.includes('林小姐(隊友)出石頭輸陳小姐(對方)，林小姐脫內褲全裸'));
 assert.ok(text.includes('本隊1勝1敗，對方陳小姐被插入。'));
 s.settlements=[];assert.ok(ctx.getCommanderSummaryLines(s).includes('本隊1勝1敗。'));
});
test('second battle numbering, playoffs, and conditional honor penalty',()=>{
 const s=fixture();s.records=[record('second'),record('second','ally'),record('playoff'),record('honor','player','ally')];
 let text=ctx.getCommanderSummaryLines(s).join('\n');
 assert.ok(text.includes('第二戰第1場，我vs陳小姐｜4勝0敗'));
 assert.ok(text.includes('第二戰第2場，林小姐(我方)vs陳小姐(對方)｜4勝0敗'));
 assert.ok(text.includes('第二戰加賽，我vs陳小姐｜4勝0敗'));
 assert.ok(text.includes('榮譽戰，我vs林小姐｜4勝0敗'));assert.equal(text.includes('被中出'),false);
 s.settlements=[{phase:'honor',id:'ally'}];text=ctx.getCommanderSummaryLines(s).join('\n');assert.ok(text.includes('林小姐脫內褲全裸，被中出'));
});
