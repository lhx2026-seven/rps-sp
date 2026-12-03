const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../commander.js'),'utf8');
const ctx=vm.createContext({});
vm.runInContext(source.slice(source.indexOf('function getCommanderStageRecords('),source.indexOf('function renderCommanderStage(')),ctx);
test('counts each actual participant across completed matches and rotating rivals',()=>{
 const s={records:[{left:'player',hands:[{rival:'a',loser:1},{rival:'b',loser:0}]}],duel:{left:'ally',hands:[{rival:'a',loser:0}]}};
 const read=id=>JSON.parse(JSON.stringify(ctx.getCommanderStageRecords(s).get(id)));
 assert.deepEqual(read('player'),{wins:1,losses:1});
 assert.deepEqual(read('a'),{wins:1,losses:1});
 assert.deepEqual(read('b'),{wins:1,losses:0});
 assert.deepEqual(read('ally'),{wins:0,losses:1});
 s.records.push(s.duel);s.duel=null;
 assert.deepEqual(read('a'),{wins:1,losses:1});
});
test('new games and unplayed participants have no counted results',()=>{
 assert.equal(ctx.getCommanderStageRecords({records:[],duel:{left:'player',hands:[]}}).size,0);
});
