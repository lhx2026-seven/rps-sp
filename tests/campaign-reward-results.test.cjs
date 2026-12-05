const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../campaign.js'),'utf8');
test('reward hands use shared result data for ties, wins and losses without recording ties',()=>{
 let result='tie';const shown=[];
 const reward={locked:true,selected:[0,1],duels:[]};
 const ctx=vm.createContext({activeCampaign:{levels:[[{name:'A',winRate:50}],[{name:'B',winRate:50}]],reward},participants:[{id:7,name:'我',winRate:50}],computerFistAgainst:()=> 'paper',calculateNormalResults:()=>({1:result}),renderCampaignReward:detail=>shown.push(detail)});
 vm.runInContext(source.slice(source.indexOf('function playCampaignRewardDuel('),source.indexOf('function campaignSummaryNumber(')),ctx);
 ctx.playCampaignRewardDuel('rock');assert.equal(reward.duels.length,0);
 result='win';ctx.playCampaignRewardDuel('scissors');
 result='loss';ctx.playCampaignRewardDuel('rock');
 assert.deepEqual(reward.duels,['win','loss']);
 assert.deepEqual(shown.map(d=>d.number),[1,2,3]);
 assert.deepEqual(shown.map(d=>d.cast[1].name),['A','A','B']);
 for(const detail of shown){assert.equal(detail.cast[0].id,'player');assert.equal(detail.cast[1].id,'opponent');assert.equal(detail.throws.opponent,'paper');}
 ctx.playCampaignRewardDuel('rock');assert.equal(shown.length,3);
});
