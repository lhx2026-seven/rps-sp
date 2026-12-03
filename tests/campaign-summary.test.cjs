const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../campaign.js'),'utf8');
const ctx=vm.createContext({fistName:f=>({rock:'石頭',paper:'布',scissors:'剪刀'})[f],fistEmoji:f=>({rock:'✊',paper:'✋',scissors:'✌️'})[f],campaignRewardPenalty:'插入'});
vm.runInContext(source.slice(source.indexOf('function campaignSummaryNumber('),source.indexOf('function renderCampaignSummary(')),ctx);
const plain=x=>JSON.parse(JSON.stringify(x));
test('per-hand format includes player fist, loser clothes and running level score, excluding ties',()=>{
 const history=[{results:{1:'win'},throws:{1:'rock'},equipmentDiscards:[{participantId:2,participantName:'陳小姐',equipment:'外套'}]},
 {results:{1:'tie'},throws:{1:'rock'}},
 {results:{1:'loss'},throws:{1:'paper'},equipmentDiscards:[{participantId:1,participantName:'我',equipment:'上衣'}]}];
 assert.deepEqual(plain(ctx.getCampaignHandSummary(history,1)),['第一把，我出石頭✊贏，陳小姐脫外套，我1勝0敗','第二把，我出布✋輸，我脫上衣，我1勝1敗']);
});
test('reward loss has no penalty suffix; reward win names the target',()=>{
 const lines=plain(ctx.getCampaignSummaryLines({levels:[[{name:'陳小姐'}],[{name:'林小姐'}]],completedLevels:[{handSummaryLines:['逐把紀錄']},{}],reward:{selected:[0,1],duels:['win','loss'],duelThrows:[{player:'rock'},{player:'paper'}]}}));
 assert.ok(lines.includes('第一關｜vs 陳小姐'));assert.ok(lines.includes('獎懲關｜vs 陳小姐'));
 assert.ok(lines.includes('我出石頭✊贏，插入陳小姐'));assert.ok(lines.includes('我出布✋輸'));
 assert.equal(lines.filter(s=>s.includes('插入')).length,1);
});
test('Chinese numbering and old save fallback',()=>{
 assert.equal(ctx.campaignSummaryNumber(10),'十');assert.equal(ctx.campaignSummaryNumber(20),'二十');
 const lines=plain(ctx.getCampaignSummaryLines({levels:[[{name:'陳小姐'}]],completedLevels:[{summaryLines:['原有紀錄']}],reward:{selected:[]}}));assert.ok(lines.includes('原有紀錄'));
});
test('only the hand removing the last garment adds full undress text',()=>{
 const roster=[{id:1,initialEquipment:['上衣']},{id:2,initialEquipment:['外套','上衣','胸罩','內褲']}];
 const history=['外套','上衣','胸罩','內褲'].map(equipment=>({results:{1:'win'},throws:{1:'rock'},equipmentDiscards:[{participantId:2,participantName:'陳小姐',equipment}]}));
 const lines=plain(ctx.getCampaignHandSummary(history,1,roster));
 assert.equal(lines[3],'第四把，我出石頭✊贏，陳小姐脫內褲全裸，我4勝0敗');
 assert.equal(lines.slice(0,3).some(line=>line.includes('全裸')),false);
 history.push({results:{1:'loss'},throws:{1:'paper'},equipmentDiscards:[{participantId:1,equipment:'上衣'}]});
 assert.equal(plain(ctx.getCampaignHandSummary(history,1,roster))[4],'第五把，我出布✋輸，我脫上衣全裸，我4勝1敗');
});
