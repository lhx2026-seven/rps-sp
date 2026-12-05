const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../game.js'), 'utf8');
function fixture(active) {
 const jobs = [], prepared = [];
 const ctx = vm.createContext({ scenarioGameActive: active, gameEffectQueue: [], gameEffectScheduled: false,
 queueMicrotask: job => jobs.push(job), prepareCampaignExposureReply: (person, kind) => () => prepared.push(kind),
 isOnStage: () => false, getParticipantDisplayName: p => p.name, playNextGameEffect() {} });
 vm.runInContext(source.slice(source.indexOf('function queueGameEffect('), source.indexOf('function playNextGameEffect(')), ctx);
 return { ctx, jobs, prepared };
}
test('all four scenario effects skip overlays while preserving completion callbacks', () => {
 const { ctx, jobs, prepared } = fixture(true);
 for (const kind of ['upperExposure', 'lowerExposure', 'stripped']) ctx.queueGameEffect(kind, '', {});
 let completed = 0;
 ctx.queueGameEffect('penalty', '', {}, () => completed++);
 assert.equal(ctx.gameEffectQueue.length, 0);
 assert.equal(ctx.gameEffectScheduled, false);
 assert.equal(completed, 0);
 jobs.forEach(job => job());
 assert.deepEqual(prepared, ['upperExposure', 'lowerExposure', 'stripped']);
 assert.equal(completed, 1);
});
test('ordinary mode continues to queue all four overlays', () => {
 const { ctx } = fixture(false);
 for (const kind of ['upperExposure', 'lowerExposure', 'stripped', 'penalty']) ctx.queueGameEffect(kind, '', {name:'test'});
 assert.equal(ctx.gameEffectQueue.length, 4);
 assert.equal(ctx.gameEffectScheduled, true);
});
