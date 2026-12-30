const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const game = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const domination = fs.readFileSync(path.join(root, 'domination.js'), 'utf8');
const ctx = vm.createContext({});
vm.runInContext(game.slice(game.indexOf('const EQUIPMENT_TYPES ='), game.indexOf('function createRandomParticipantAvatars(')), ctx);
vm.runInContext(domination.slice(domination.indexOf('const dominationHiddenCast ='), domination.indexOf('let dominationState;')) + domination.slice(domination.indexOf('function getDominationAvatars('), domination.indexOf('function startDomination(')), ctx);
test('four hidden international characters have matching assets, clothing, origins and adult ages', () => {
 const local = Array.from(ctx.getDominationAvatars('local'));
 const international = Array.from(ctx.getDominationAvatars('international'));
 for (let i = 1; i <= 4; i++) {
  const avatar = `assets/avatar/hidden/profile/avatar-cn${i}.webp`;
  assert.ok(!local.includes(avatar));
  assert.ok(international.includes(avatar));
  assert.ok(fs.existsSync(path.join(root, avatar)));
  assert.ok(fs.existsSync(path.join(root, avatar.replace('/profile/', '/fullbody/'))));
  assert.equal(ctx.getDominationHiddenIdentity(avatar).country, ['東北','上海','新疆','香港'][i-1]);
  assert.deepEqual(Array.from(ctx.getInitialEquipmentForAvatar(avatar)), [null, ['洋裝','胸罩','內褲'], ['上衣','褲子','胸罩','內褲'], ['上衣','裙子','胸罩','內褲'], ['上衣','褲子','胸罩','內褲']][i]);
  for (let j = 0; j < 50; j++) {
   const age = ctx.createRandomParticipantAge(avatar);
   assert.ok(age >= 22 && age <= 30);
  }
 }
 for (const code of ['fr','in','ru','mx']) assert.ok(international.includes(`assets/avatar/hidden/profile/avatar-${code}.webp`));
 assert.equal(vm.runInContext('DEFAULT_PARTICIPANT_AVATARS.length',ctx),68);
});

test('CN surnames are drawn at creation rather than bound to an avatar', () => {
 const names = vm.createContext({});
 vm.runInContext(game.slice(game.indexOf('const EQUIPMENT_TYPES ='), game.indexOf('const EQUIPMENT_BLOCKERS =')), names);
 for (let i = 1; i <= 4; i++) {
  const avatar = `assets/avatar/hidden/profile/avatar-cn${i}.webp`;
  for (const [roll, surname] of [[0,'王'],[0.25,'張'],[0.5,'劉'],[0.999,'陳']]) {
   vm.runInContext(`Math.random = () => ${roll}`, names);
   assert.equal(names.createRandomParticipantNames(1, [avatar])[0], surname + '小姐');
  }
  assert.equal(ctx.getDominationHiddenIdentity(avatar).name, undefined);
 }
});
