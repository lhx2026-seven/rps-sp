const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../commander.js'),'utf8');
const ctx=vm.createContext({});
vm.runInContext(source.slice(source.indexOf('function getCommanderEncouragement('),source.indexOf('function renderCommander(')),ctx);
const ending=(phase,game,leftWon,honor)=>ctx.getCommanderEncouragement({phase,gameResults:game?[{game,leftWon}]:[],records:honor===undefined?[]:[{phase:'honor',leftWon:honor}]});
test('exact first and second battle encouragement text',()=>{
 assert.equal(ending('first-reward',1,true),'成功晉級，對手獲得懲罰。');
 assert.equal(ending('second-setup',1,true),'成功晉級，對手獲得懲罰。');
 assert.equal(ending('finished',1,false),'可惜...無緣晉級。');
 assert.equal(ending('honor-setup',2,true),'恭喜征服海內外。');
 assert.equal(ending('finished',2,false),'可惜...兵敗第二戰。');
});
test('honor outcome replaces second battle ending',()=>{
 assert.equal(ending('finished',2,true,true),'和隊友共享勝利的甜美果實！');
 assert.equal(ending('finished',2,true,false),'一路征戰，辛苦了，應該不是一無所獲吧？');
});
test('no premature result during battles or undecided playoffs',()=>{
 for(const phase of ['first','first-order','first-team','second','playoff-setup','playoff','honor'])assert.equal(ending(phase,2,true),'');
 assert.equal(ending('finished',2,null),'');
 assert.equal(ending('finished',0,null),'');
});
