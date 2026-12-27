const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const campaign = fs.readFileSync(path.join(root, 'campaign.js'), 'utf8');
const ctx = vm.createContext({});
vm.runInContext(source.slice(source.indexOf('const EQUIPMENT_TYPES ='), source.indexOf('function createRandomParticipantAvatars(')), ctx);
vm.runInContext(campaign.slice(campaign.indexOf('const campaignOpeningRepliesYounger ='), campaign.indexOf('const campaignOpeningRepliesOlder =')) + campaign.slice(campaign.indexOf('const campaignOpeningRepliesOlder ='), campaign.indexOf('\n];', campaign.indexOf('const campaignOpeningRepliesOlder =')) + 3), ctx);
vm.runInContext(campaign.slice(campaign.indexOf('function getCampaignOpeningReplies('), campaign.indexOf('function sampleCampaignStageReplies(')), ctx);
const ids = Array.from({length: 64}, (_, i) => 1 + Math.floor(i / 16) * 24 + i % 16);
const avatar = id => `assets/avatar/regular/profile/avatar-${String(id).padStart(2, '0')}.webp`;
test('numbered roster contains exactly the four new ranges with matching assets and equipment', () => {
 const roster = Array.from(vm.runInContext('DEFAULT_PARTICIPANT_AVATARS', ctx));
 assert.equal(roster.length, 68);
 assert.deepEqual(roster.slice(0, 64), ids.map(avatar));
 for (const id of ids) {
  const image = avatar(id);
  assert.ok(fs.existsSync(path.join(root, image)));
  assert.ok(fs.existsSync(path.join(root, image.replace('/profile/', '/fullbody/'))));
  assert.ok(ctx.getInitialEquipmentForAvatar(image).length >= 3);
  const minimum = 18 + Math.floor((id - 1) / 24) * 7;
  for (let i = 0; i < 30; i++) {
   const age = ctx.createRandomParticipantAge(image);
   assert.ok(age >= minimum && age <= minimum + 6);
  }
  assert.ok(ctx.getCampaignOpeningReplies(image).length > 0);
 }
 for (const id of [17,24,41,48,65,72,89]) {
  assert.equal(ctx.createRandomParticipantAge(avatar(id)), '');
  assert.deepEqual(Array.from(ctx.getCampaignOpeningReplies(avatar(id))), []);
 }
});

test('camisole avatar has no jacket and hidden Russian dress stays one garment', () => {
 assert.deepEqual(Array.from(ctx.getInitialEquipmentForAvatar(avatar(7))), ['上衣', '裙子', '胸罩', '內褲']);
 assert.deepEqual(Array.from(ctx.getInitialEquipmentForAvatar('assets/avatar/hidden/profile/avatar-ru.webp')), ['洋裝', '胸罩', '內褲']);
});

test('swapped avatars keep their character clothing and special origin together', () => {
 assert.deepEqual(Array.from(ctx.getInitialEquipmentForAvatar(avatar(33))), ['上衣', '裙子', '胸罩', '內褲']);
 assert.deepEqual(Array.from(ctx.getInitialEquipmentForAvatar(avatar(12))), ['外套', '上衣', '褲子', '胸罩', '內褲']);
 assert.deepEqual(Array.from(ctx.getInitialEquipmentForAvatar(avatar(37))), ['上衣', '褲子', '胸罩', '內褲']);
 const origins = vm.createContext({});
 vm.runInContext(
  campaign.slice(campaign.indexOf('const avatar33Origins ='), campaign.indexOf('const campaignAssetVersion =')) +
  campaign.slice(campaign.indexOf('const campaignOriginWeights ='), campaign.indexOf('const campaignInternationalResponses =')) +
  campaign.slice(campaign.indexOf('function isAvatar33('), campaign.indexOf('function createCampaignLevels(')), origins);
 for (const [roll, expected] of [[0, '台北'], [0.4, '台南'], [0.5, '美國'], [0.6, '澳洲'], [0.75, '巴西'], [0.9, '南非']]) {
  vm.runInContext(`Math.random = () => ${roll}`, origins);
  assert.equal(origins.drawCampaignOrigin(avatar(33)), expected);
 }
 vm.runInContext('Math.random = () => 0.5', origins);
 assert.equal(origins.drawCampaignOrigin(avatar(37)), '桃園');
});


test('French hidden character wears the pictured coat, top, skirt and tights', () => {
 assert.deepEqual(Array.from(ctx.getInitialEquipmentForAvatar('assets/avatar/hidden/profile/avatar-fr.webp')), ['外套', '上衣', '裙子', '褲襪', '胸罩', '內褲']);
 const domination = fs.readFileSync(path.join(root, 'domination.js'), 'utf8');
 const identity = vm.createContext({});
 vm.runInContext(domination.slice(domination.indexOf('const dominationHiddenCast ='), domination.indexOf('function getDominationAvatars(')), identity);
 assert.equal(vm.runInContext('dominationHiddenCast.fr.name', identity), '貝納小姐');
});


test('avatar 04 preserves selected domestic probabilities and evenly splits the remainder', () => {
 const origins = vm.createContext({});
 vm.runInContext(
  campaign.slice(campaign.indexOf('const avatar33Origins ='), campaign.indexOf('const campaignAssetVersion =')) +
  campaign.slice(campaign.indexOf('const campaignOriginWeights ='), campaign.indexOf('const campaignInternationalResponses =')) +
  campaign.slice(campaign.indexOf('function isAvatar33('), campaign.indexOf('function createCampaignLevels(')), origins);
 for (const [roll, expected] of [[0, '台北'], [0.4, '桃園'], [0.5, '台中'], [0.55, '台南'], [0.65, '高雄'], [0.75, '美國'], [0.85, '加拿大'], [0.95, '香港']]) {
  vm.runInContext(`Math.random = () => ${roll}`, origins);
  assert.equal(origins.drawCampaignOrigin(avatar(4)), expected);
 }
 vm.runInContext('Math.random = () => 0.99999', origins);
 assert.equal(origins.drawCampaignOrigin(avatar(12)), '美國');
 assert.equal(origins.drawCampaignOrigin(avatar(14)), '美國');
 assert.equal(origins.drawCampaignOrigin(avatar(33)), '南非');
});


test('04 and 14 initial clothing follows the exchanged characters', () => {
 assert.deepEqual(Array.from(ctx.getInitialEquipmentForAvatar(avatar(4))), ['上衣', '裙子', '胸罩', '內褲']);
 assert.deepEqual(Array.from(ctx.getInitialEquipmentForAvatar(avatar(14))), ['外套', '上衣', '裙子', '胸罩', '內褲']);
});


test('54 sleeveless dress and 58 patchwork dress are single garments', () => {
 for (const id of [54, 58]) {
  assert.deepEqual(Array.from(ctx.getInitialEquipmentForAvatar(avatar(id))), ['洋裝', '胸罩', '內褲']);
 }
});


test('Indian hidden character starts with a jacket', () => {
 assert.deepEqual(Array.from(ctx.getInitialEquipmentForAvatar('assets/avatar/hidden/profile/avatar-in.webp')), ['外套', '上衣', '裙子', '胸罩', '內褲']);
});

test('regular roster matches its directory and excludes hidden characters', () => {
 const roster = Array.from(vm.runInContext('DEFAULT_PARTICIPANT_AVATARS', ctx));
 const files = fs.readdirSync(path.join(root, 'assets/avatar/regular/profile'))
  .filter(file => /^avatar-.*\.webp$/.test(file)).map(file => 'assets/avatar/regular/profile/' + file);
 assert.deepEqual([...roster].sort(), files.sort());
 const random = vm.createContext({});
 vm.runInContext(source.slice(source.indexOf('const EQUIPMENT_TYPES ='), source.indexOf('const PARTICIPANT_SURNAMES =')), random);
 for (let i = 0; i < 20; i++) {
  const selected = Array.from(random.createRandomParticipantAvatars(68));
  assert.equal(selected.length, 68);
  assert.equal(new Set(selected).size, 68);
  assert.ok(selected.every(avatar => avatar.startsWith('assets/avatar/regular/profile/')));
 }
});

test('old ordinary and scenario saves migrate portrait and full-body paths', () => {
 const old = {avatar: 'assets/profile/avatar-04.webp',
  hidden: {avatar: 'assets/hidden/profile/avatar-in.webp', stageImage: 'assets/hidden/fullbody/avatar-in.webp'},
  fullbody: 'assets/fullbody/avatar-04.webp', upload: 'data:image/png;base64,abc'};
 const migrated = JSON.parse(JSON.stringify(old), ctx.avatarSaveReviver);
 assert.equal(migrated.avatar, 'assets/avatar/regular/profile/avatar-04.webp');
 assert.equal(migrated.hidden.avatar, 'assets/avatar/hidden/profile/avatar-in.webp');
 assert.equal(migrated.hidden.stageImage, 'assets/avatar/hidden/fullbody/avatar-in.webp');
 assert.equal(migrated.fullbody, 'assets/avatar/regular/fullbody/avatar-04.webp');
 assert.equal(migrated.upload, old.upload);
 assert.equal(ctx.normalizeImportedAvatar('assets/avatars/avatar-04.webp'), migrated.avatar);
});

test('hidden bikini characters keep age bands, metadata and exclusion from ordinary draws', () => {
 const hidden = vm.createContext({});
 vm.runInContext(source.slice(source.indexOf('const EQUIPMENT_TYPES ='), source.indexOf('const PARTICIPANT_SURNAMES =')), hidden);
 const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/avatar/hidden/manifest.json'), 'utf8'));
 for (const [id, minAge, cup] of [[24, 18, 'C'], [48, 25, 'B'], [72, 32, 'D'], [96, 39, 'C']]) {
  const image = `assets/avatar/hidden/profile/avatar-${id}.webp`;
  const entry = manifest.characters.find(character => character.id === `avatar-${id}`);
  assert.equal(entry.minAge, minAge);
  assert.equal(entry.maxAge, minAge + 6);
  assert.equal(entry.cupSize, cup);
  assert.ok(fs.existsSync(path.join(root, image)));
  assert.ok(fs.existsSync(path.join(root, image.replace('/profile/', '/fullbody/'))));
  assert.deepEqual(Array.from(hidden.getInitialEquipmentForAvatar(image)), ['胸罩', '內褲']);
  vm.runInContext('Math.random = () => 0', hidden);
  assert.equal(hidden.createRandomParticipantAge(image), minAge);
  vm.runInContext('Math.random = () => 0.999999', hidden);
  assert.equal(hidden.createRandomParticipantAge(image), minAge + 6);
 }
 const pool = Array.from(hidden.createRandomParticipantAvatars(100));
 assert.equal(pool.length, 68);
 assert.ok(pool.every(image => image.startsWith('assets/avatar/regular/profile/')));
});

test('special origin pools retain exact domestic percentages and split all remaining weight', () => {
 const origins = vm.createContext({});
 vm.runInContext(
  campaign.slice(campaign.indexOf('const avatar33Origins ='), campaign.indexOf('const campaignAssetVersion =')) +
  campaign.slice(campaign.indexOf('const campaignOriginWeights ='), campaign.indexOf('const campaignInternationalResponses =')) +
  campaign.slice(campaign.indexOf('function isAvatar33('), campaign.indexOf('function createCampaignLevels(')), origins);
 for (const [id, expected] of [
  [33, {'台北':1520, '台南':300, '美國':545, '澳洲':545, '巴西':545, '南非':545}],
  [4, {'台北':1520, '桃園':320, '台中':300, '台南':300, '高雄':400, '美國':387, '加拿大':386, '香港':387}]
 ]) {
  const counts = {};
  for (let i = 0; i < 4000; i++) {
   vm.runInContext('Math.random = () => ' + ((i + 0.5) / 4000), origins);
   const origin = origins.drawCampaignOrigin(avatar(id));
   counts[origin] = (counts[origin] || 0) + 1;
  }
  assert.deepEqual(counts, expected);
 }
});

test('avatar 10 retains selected domestic percentages and splits 29 percent across four countries', () => {
 const origins = vm.createContext({});
 vm.runInContext(
  campaign.slice(campaign.indexOf('const campaignOriginWeights ='), campaign.indexOf('const campaignInternationalResponses =')) +
  campaign.slice(campaign.indexOf('function isAvatar33('), campaign.indexOf('function createCampaignLevels(')), origins);
 const counts = {};
 for (let i = 0; i < 4000; i++) {
  vm.runInContext('Math.random = () => ' + ((i + 0.5) / 4000), origins);
  const origin = origins.drawCampaignOrigin(avatar(10));
  counts[origin] = (counts[origin] || 0) + 1;
 }
 assert.deepEqual(counts, {'台北':1520, '桃園':320, '台中':300, '台南':300, '高雄':400, '越南':290, '泰國':290, '菲律賓':290, '印尼':290});
});

test('avatar 49 keeps five domestic percentages and splits remaining probability between Japan and Hong Kong', () => {
 const origins = vm.createContext({});
 vm.runInContext(
  campaign.slice(campaign.indexOf('const campaignOriginWeights ='), campaign.indexOf('const campaignInternationalResponses =')) +
  campaign.slice(campaign.indexOf('function isAvatar33('), campaign.indexOf('function createCampaignLevels(')), origins);
 const counts = {};
 for (let i = 0; i < 4000; i++) {
  vm.runInContext('Math.random = () => ' + ((i + 0.5) / 4000), origins);
  const origin = origins.drawCampaignOrigin(avatar(49));
  counts[origin] = (counts[origin] || 0) + 1;
 }
 assert.deepEqual(counts, {'台北':1520, '桃園':320, '台中':300, '台南':300, '高雄':400, '日本':580, '香港':580});
});

test('avatars 50, 73 and 74 preserve requested domestic percentages and evenly split the remainder', () => {
 const origins = vm.createContext({});
 vm.runInContext(
  campaign.slice(campaign.indexOf('const campaignOriginWeights ='), campaign.indexOf('const campaignInternationalResponses =')) +
  campaign.slice(campaign.indexOf('function isAvatar33('), campaign.indexOf('function createCampaignLevels(')), origins);
 const expected = {"50":{"台北":4560,"桃園":960,"台中":900,"台南":900,"高雄":1200,"日本":1160,"韓國":1160,"馬來西亞":1160},"73":{"台北":3600,"高雄":1200,"桃園":960,"基隆":900,"台中":900,"台南":900,"新竹":480,"彰化":480,"宜蘭":240,"雲林":240,"嘉義":240,"屏東":240,"苗栗":120,"南投":120,"花蓮":90,"台東":90,"澎湖":60,"金門":60,"馬祖":60,"新加坡":340,"馬來西亞":340,"香港":340},"74":{"台北":3600,"高雄":1200,"桃園":960,"基隆":900,"台中":900,"台南":900,"新竹":480,"彰化":480,"宜蘭":240,"雲林":240,"嘉義":240,"屏東":240,"苗栗":120,"南投":120,"花蓮":90,"台東":90,"澎湖":60,"金門":60,"馬祖":60,"新加坡":510,"馬來西亞":510}};
 for (const id of [50, 73, 74]) {
  const counts = {};
  for (let i = 0; i < 12000; i++) {
   vm.runInContext('Math.random = () => ' + ((i + 0.5) / 12000), origins);
   const origin = origins.drawCampaignOrigin(avatar(id));
   counts[origin] = (counts[origin] || 0) + 1;
  }
  assert.deepEqual(counts, expected[id]);
 }
});
