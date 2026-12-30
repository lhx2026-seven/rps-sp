const campaignScenario = "campaign";
const avatar33Origins = Object.freeze(["台北", "台南", "美國", "澳洲", "巴西", "南非"]);
const campaignAssetVersion = new URL(document.currentScript.src).searchParams.get("v");
const campaignMilestones = [5, 10, 15, 20];
const campaignRewardPenalty = "插入";
const campaignOriginWeights = new Map([
  ["台北", 38], ["高雄", 10], ["桃園", 8],
  ["基隆", 7.5], ["台中", 7.5], ["台南", 7.5],
  ["新竹", 4], ["彰化", 4],
  ["宜蘭", 2], ["雲林", 2], ["嘉義", 2], ["屏東", 2],
  ["苗栗", 1], ["南投", 1], ["花蓮", 0.75], ["台東", 0.75],
  ["澎湖", 0.5], ["金門", 0.5], ["馬祖", 0.5], ["美國", 0.5]
]);
const campaignInternationalResponses = new Map([
  ["日本", { lang: "ja", text: "無理無理、絶対無理！" }],
  ["韓國", { lang: "ko", text: "어? 내가 잘못 들었나?" }],
  ["越南", { lang: "vi", text: "Chơi lớn vậy thật à?" }],
  ["美國", { lang: "en", text: "What!? No way!" }]
]);
function getCampaignInternationalResponse(opponent) {
  return campaignInternationalResponses.get(getInternationalParticipantIdentity(opponent.avatar)?.country);
}

const campaignOpeningRepliesYounger = [
  "來都來了",
  "獎金聽說很高，拚一個",
  "不管啦！不試試怎知道不行",
  "姐妹都說好玩，應該沒事",
  "我才不會那麼倒楣呢",
  "聽說玩這個很舒壓",
  "規則看起來也還好啊",
  "朋友說她上次也玩過",
  "要勇敢冒險，才會有勝利的人生啊",
  "拿到獎金就去買包包！",
  "大家看起來有點嚴肅...",
  "應該不會真的那樣吧？",
  "聽說拿到獎金當下，一切都值得了",
  "感覺有點刺激",
  "反正又不一定會輸",
  "報名的說明感覺很厲害",
  "看到很好玩又有錢賺就來了",
  "看起來沒有很可怕...是吧",
  "很信任的朋友介紹，所以我有信心",
  "只要不要全輸，聽說就不會怎樣",
  "姐妹推薦的，總不會坑我吧"
];

const campaignOpeningRepliesOlder = [
  "都這把年紀了，沒有膽小的本錢",
  "真的很需要這筆錢",
  "平常壓力夠大了，玩玩也好",
  "我同事來過，說很讚",
  "這個月卡費就靠今天了",
  "對，我就不信邪",
  "什麼場面我沒見過",
  "聽說可以認識可愛的小男生就來了",
  "有朋友說來了不會後悔",
  "會怕就不會報名了",
  "偶爾放縱一下也無妨",
  "老實說，獎金真的很誘人",
  "就當是來轉換心情",
  "老娘心理素質很強的",
  "不要被熟人知道就好了",
  "當社畜也沒有比較輕鬆",
  "我朋友玩過的說，刺激好玩",
  "真那麼衰的話，當下海一天吧",
  "唉，誰叫我最近手頭緊",
  "就當是做了一件瘋狂的事"
];

const campaignStageReplies = {
  openingAdvantage: ["我這樣，應該不會輸吧！"],
  openingDisadvantage: ["可是，我沒有穿很多件，不要太狠"],
  firstLoss: ["呃...為什麼", "可惡！居然..."],
  firstStreak: ["怎麼會這樣？", "很開心嘛"],
  firstLastItem: ["不會吧!?我就要沒了嗎", "等一下，再輸就沒了耶", "下一把讓我一下嘛"],
  caughtAtLastItem: ["太扯了，你運氣也太好", "不對啊，剛才不是都你輸嗎"],
  upperExposure: [
    "我的沒有很大...",
    "我會害差",
    "變態！",
    "不要看啦",
    "轉過去喔",
    "煩耶！",
    "看什麼!?沒看過你媽的是不是？",
    "你自己也有奶頭啊",
    "沒事，只是胸部而已",
    "老娘沒在怕的"
  ],
  lowerExposure: [
    "我的不好看啦...",
    "我會害差",
    "色狼！",
    "走開啦！變態",
    "再看把你眼睛挖出來！",
    "你可以不要看著我硬嗎？",
    "把你下面壓下去啦！",
    "很色耶",
    "我要怎麼回去面對家人啦",
    "算了，就當做善事吧"
  ],
  rewardSelected: [
    "為什麼是我！",
    "拜託，可以不要選我嗎",
    "輸了...真的要那個嗎",
    "這把贏了就沒事了吧"
  ],
  stripped: [
    "現在腦袋一片空白",
    "超羞恥的",
    "等一下衣服會還我吧？",
    "好希望這是在做夢",
    "變態",
    "我身材不好啊",
    "看屁啦",
    "我真的沒想到會輸成這樣",
    "怎樣，不知道老娘這麼美是不是",
    "以後怎麼做人啦"
  ],
  rewardDefeat: [
    "我放棄了，要就快點吧",
    "早知道今天不要來...",
    "我媽知道的話會殺了我",
    "那個...至少會戴套吧？"
  ]
};

const campaignParameters = new URLSearchParams(window.location.search);
const campaignLevelCount = Number(campaignParameters.get("levels"));
let activeCampaign;
const readyCampaignExposureReplies = new Map();

if (campaignParameters.get("scenario") === commanderScenario) {
  const frame = window.frameElement;
  if (!frame?.hasAttribute("data-restore-save")) startCommander();
  frame?.dispatchEvent(new Event("campaign-ready"));
} else if (campaignParameters.get("scenario") === dominationScenario) {
  const frame = window.frameElement;
  if (!frame?.hasAttribute("data-restore-save")) startDomination();
  frame?.dispatchEvent(new Event("campaign-ready"));
} else if (campaignParameters.get("scenario") === campaignScenario &&
    (campaignMilestones.includes(campaignLevelCount) ||
      (campaignParameters.has("restore") && isLegacyCampaignCount(campaignLevelCount)))) {
  scenarioGameActive = true;
  document.body.classList.add("scenario-game");
  const frame = window.frameElement;
  if (!frame?.hasAttribute("data-restore-save")) {
    const levels = createCampaignLevels(campaignMilestones.includes(campaignLevelCount) ? campaignLevelCount : 5);
    startCampaignLevel(levels, 0);
  }
  frame?.dispatchEvent(new Event("campaign-ready"));
} else {
  initScenarioMenu();
}

function initScenarioMenu() {
  const toggle = document.getElementById("gameModeToggle");
  const title = document.getElementById("gameSettingsHeading");
  const customSetup = document.getElementById("customSetup");
  const scenarioSetup = document.getElementById("scenarioSetup");
  const scenarioGame = document.getElementById("scenarioGame");
  const selection = document.getElementById("scenarioSelection");
  const levelSelect = document.getElementById("campaignLevelCount");
  const levelLabel = document.getElementById("campaignLevelLabel");
  function updateScenarioFields() {
    levelSelect.hidden = levelLabel.hidden = selection.value !== campaignScenario;
    levelSelect.disabled = levelSelect.hidden;
  }
  selection.addEventListener("change", updateScenarioFields);
  updateScenarioFields();
  const exportButton = document.getElementById("exportCampaignBtn");
  const importInput = document.getElementById("importCampaignInput");
  const status = document.getElementById("campaignStorageStatus");
  const modes = {
    [campaignScenario]: {
      name: "闖關", version: campaignAssetVersion, validate: validateCampaignState,
      exportMethod: "exportCampaignState", restoreMethod: "restoreCampaignState"
    },
    [commanderScenario]: {
      name: "統帥", version: commanderAssetVersion, validate: validateCommanderState,
      exportMethod: "exportCommanderState", restoreMethod: "restoreCommanderState"
    },
    [dominationScenario]: {
      name: "制霸", version: dominationAssetVersion, validate: validateDominationState,
      exportMethod: "exportDominationState", restoreMethod: "restoreDominationState"
    }
  };
  let resizeObserver;

  toggle.addEventListener("click", () => {
    const showScenarios = document.body.classList.toggle("scenario-menu");
    toggle.textContent = showScenarios ? "自訂" : "劇本";
    title.textContent = showScenarios ? "劇本選單" : "遊戲初始回合設定";
    scenarioSetup.classList.toggle("hidden", !showScenarios);
    customSetup.classList.toggle("hidden", showScenarios);
    scenarioGame.classList.toggle("hidden", !showScenarios || !scenarioGame.firstElementChild);
  });

  scenarioSetup.addEventListener("submit", event => {
    event.preventDefault();
    if (scenarioGame.firstElementChild &&
        !window.confirm("目前已有劇本。開啟新劇本會取代目前進度，確定要繼續嗎？")) return;
    openScenario(selection.value, Number(levelSelect.value));
  });

  exportButton.addEventListener("click", () => {
    const frame = scenarioGame.firstElementChild;
    const state = frame?.contentWindow?.[frame.dataset.exportMethod]?.();
    if (!state) {
      status.textContent = "請等這一把結算後再匯出。";
      return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
    const link = element("a");
    link.href = url;
    const modeName = (Object.hasOwn(modes, state.scenario) ? modes[state.scenario] : modes[campaignScenario]).name;
    link.download = `${modeName}模式.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = `已匯出${modeName}紀錄。`;
  });

  document.getElementById("importCampaignBtn").addEventListener("click", () => importInput.click());
  importInput.addEventListener("change", async () => {
    const file = importInput.files[0];
    importInput.value = "";
    if (!file) return;
    try {
      const state = JSON.parse(await file.text(), avatarSaveReviver);
      const scenario = Object.hasOwn(modes, state?.scenario) ? state.scenario : campaignScenario;
      modes[scenario].validate(state);
      selection.value = scenario;
      const levelCount = scenario === campaignScenario ? state.levels.length : null;
      if (campaignMilestones.includes(levelCount)) levelSelect.value = String(levelCount);
      openScenario(scenario, levelCount, state);
      updateScenarioFields();
    } catch {
      status.textContent = "無法匯入。請選擇劇本模式匯出的 JSON。";
    }
  });

  function openScenario(scenario, levelCount, saved) {
    const { name: modeName, version, exportMethod, restoreMethod } = modes[scenario];
    const url = new URL(window.location.href);
    url.searchParams.set("scenario", scenario);
    for (const mode of Object.keys(modes)) url.searchParams.delete(`${mode}Version`);
    url.searchParams.set(`${scenario}Version`, version);
    if (scenario === campaignScenario) url.searchParams.set("levels", levelCount);
    else url.searchParams.delete("levels");
    if (saved) {
      url.searchParams.set("restore", "1");
    } else {
      url.searchParams.delete("restore");
    }
    url.hash = "";
    exportButton.disabled = true;
    status.textContent = saved ? `正在匯入${modeName}紀錄…` : "正在載入劇本…";

    resizeObserver?.disconnect();
    const frame = document.createElement("iframe");
    frame.title = `${modeName}模式`;
    frame.dataset.exportMethod = exportMethod;
    frame.toggleAttribute("data-restore-save", !!saved);
    frame.style.height = "0px";
    let connected = false;

    const connect = () => {
      if (connected || scenarioGame.firstElementChild !== frame) return;
      const content = frame.contentDocument?.querySelector(".container");
      if (!content || typeof frame.contentWindow[frame.dataset.exportMethod] !== "function") {
        status.textContent = `無法載入${modeName}模式。`;
        return;
      }

      connected = true;
      if (saved) {
        try {
          frame.contentWindow[restoreMethod](saved);
        } catch {
          status.textContent = `無法匯入${modeName}紀錄。`;
          return;
        }
      }

      const resize = () => {
        const height = Math.ceil(content.getBoundingClientRect().height);
        if (height > 0 && frame.style.height !== `${height}px`) frame.style.height = `${height}px`;
      };
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(content);
      resize();
      exportButton.disabled = false;
      status.textContent = saved ? `已匯入${modeName}紀錄。` : "";
    };
    frame.addEventListener("campaign-ready", connect, { once: true });
    frame.addEventListener("load", connect, { once: true });
    frame.src = url.href;
    scenarioGame.replaceChildren(frame);
    scenarioGame.classList.toggle("hidden", !document.body.classList.contains("scenario-menu"));
  }
}


function isAvatar33(avatar) {
  return avatar === "assets/avatar/regular/profile/avatar-33.webp";
}

function drawCampaignOrigin(avatar) {
  const special = isAvatar33(avatar)
    ? { domestic: ["台北", "台南"], overseas: ["美國", "澳洲", "巴西", "南非"] }
    : avatar === "assets/avatar/regular/profile/avatar-04.webp"
      ? { domestic: ["台北", "桃園", "台中", "台南", "高雄"], overseas: ["美國", "加拿大", "香港"] }
      : avatar === "assets/avatar/regular/profile/avatar-10.webp"
        ? { domestic: ["台北", "桃園", "台中", "台南", "高雄"], overseas: ["越南", "泰國", "菲律賓", "印尼"] }
        : avatar === "assets/avatar/regular/profile/avatar-49.webp"
          ? { domestic: ["台北", "桃園", "台中", "台南", "高雄"], overseas: ["日本", "香港"] }
          : avatar === "assets/avatar/regular/profile/avatar-50.webp"
            ? { domestic: ["台北", "桃園", "台中", "台南", "高雄"], overseas: ["日本", "韓國", "馬來西亞"] }
            : ["assets/avatar/regular/profile/avatar-73.webp", "assets/avatar/regular/profile/avatar-74.webp"].includes(avatar)
              ? { domestic: [...campaignOriginWeights.keys()].filter(origin => origin !== "美國"),
                  taipeiWeight: 30,
                  overseas: avatar.endsWith("avatar-73.webp") ? ["新加坡", "馬來西亞", "香港"] : ["新加坡", "馬來西亞"] }
              : null;
  let weights = campaignOriginWeights;
  if (special) {
    const domestic = special.domestic.map(origin => [origin, origin === "台北" && special.taipeiWeight !== undefined
      ? special.taipeiWeight : campaignOriginWeights.get(origin)]);
    const remaining = 100 - domestic.reduce((sum, [, weight]) => sum + weight, 0);
    weights = new Map([...domestic, ...special.overseas.map(origin => [origin, remaining / special.overseas.length])]);
  }
  let roll = Math.random() * [...weights.values()].reduce((sum, weight) => sum + weight, 0);
  for (const [origin, weight] of weights) {
    if (roll < weight) return origin;
    roll -= weight;
  }
}

function createCampaignLevels(levelCount) {
  const local = DEFAULT_PARTICIPANT_AVATARS.filter(avatar => !getInternationalParticipantIdentity(avatar));
  const international = DEFAULT_PARTICIPANT_AVATARS.filter(getInternationalParticipantIdentity);
  const firstWinRate = 1 + Math.floor(Math.random() * 9);
  const levels = Array.from({ length: levelCount }, (_, index) => {
    const pool = campaignMilestones.includes(index + 1) ? international : local;
    const winRate = Math.round(firstWinRate * Math.sqrt(index + 1));
    return [{avatar: pool.splice(Math.floor(Math.random() * pool.length), 1)[0], winRate}];
  });
  const opponents = levels.flat();
  const names = createRandomParticipantNames(opponents.length, opponents.map(opponent => opponent.avatar));
  opponents.forEach((opponent, index) => {
    opponent.name = names[index];
    opponent.age = createRandomParticipantAge(opponent.avatar);
    if (!getInternationalParticipantIdentity(opponent.avatar)) {
      opponent.origin = drawCampaignOrigin(opponent.avatar);
      opponent.responseChoices = sampleCampaignStageReplies(opponent.avatar);
    }
  });
  return levels;
}

function isLegacyCampaignCount(count) {
  return Number.isInteger(count) && count >= 5 && count <= 9;
}

function startCampaignLevel(levels, index, version = 2, completedLevels = []) {
  const opponents = levels[index];
  const cast = [{name: "我", avatar: "", age: "", winRate: 33}, ...opponents];
  participants = cast.map((participant, position) => ({
    id: position + 1,
    participantKey: createParticipantKey(),
    name: participant.name,
    avatar: participant.avatar,
    age: participant.age,
    origin: participant.origin,
    responseChoices: participant.responseChoices,
    winRate: participant.winRate,
    controlled: position === 0,
    initialEquipment: position === 0 ? ["外套", "上衣", "褲子", "內褲"]
      : getInitialEquipmentForAvatar(participant.avatar),
    teamId: null,
    wins: 0,
    losses: 0,
    ties: 0,
    roundLosses: 0,
    roundStartStats: { wins: 0, losses: 0, ties: 0 },
    eliminated: false
  }));

  gameConfig = {
    theme: "闖關模式",
    equipmentDiscardMode: "manual",
    equipmentRule: "normal",
    eliminationMode: "equipment",
    equipmentEliminationUnit: "person",
    emptyEquipmentLimit: opponents.length,
    eliminationPenalty: "",
    teamMode: false,
    saveResults: false
  };
  activeCampaign = { version, levels, index, completedLevels };
  readyCampaignExposureReplies.clear();
  document.body.classList.remove("campaign-reward");
  playerThrows = {};
  roundNumber = 0;
  roundHistory = [];
  tournamentRoundNumber = 1;
  tournamentRounds = [];
  currentEquipmentDiscards = [];

  document.getElementById("operationHeading").textContent = `闖關模式 · 第 ${index + 1}／${levels.length} 關`;
  resultList.replaceChildren();
  resultPanel.classList.add("hidden");
  operationPanel.classList.remove("hidden");
  renderOperationPanel();
}

function exportCampaignState() {
  if (!activeCampaign || roundBusy) return null;
  const { version, levels, index, completedLevels, reward } = activeCampaign;
  return {
    scenario: campaignScenario,
    version,
    levels: levels.map(opponents => opponents.map(({ name, avatar, age, origin, winRate }) =>
      ({ name, avatar, age, origin, winRate }))),
    index,
    completedLevels,
    reward: reward ? getCampaignRewardProgress(reward) : undefined,
    participants: participants.map(({ responseChoices, ...person }) => person),
    roundNumber,
    roundHistory,
    playerThrows,
    zenraHandBefore: gameConfig.zenraHandBefore
  };
}

function validateCampaignState(state) {
  const count = state?.levels?.length;
  const legacy = state?.version === 1;
  const validCount = legacy ? isLegacyCampaignCount(count) : campaignMilestones.includes(count);
  if ((!legacy && state?.version !== 2) || state.scenario !== campaignScenario ||
      !Array.isArray(state.levels) || !validCount ||
      !Number.isInteger(state.index) || state.index < 0 || state.index >= count ||
      !Number.isInteger(state.roundNumber) || state.roundNumber < 0 ||
      !Array.isArray(state.roundHistory) || state.roundHistory.length !== state.roundNumber ||
      state.roundHistory.some(entry => !entry || typeof entry !== "object" ||
        !entry.throws || !entry.results || !Array.isArray(entry.equipmentDiscards))) {
    throw Error("Invalid campaign save");
  }

  const used = new Set();
  state.levels.forEach((opponents, index) => {
    const expectedOpponents = legacy && index >= 5 ? 2 : 1;
    const international = legacy ? index === count - 1 : campaignMilestones.includes(index + 1);
    if (!Array.isArray(opponents) || opponents.length !== expectedOpponents) {
      throw Error("Invalid campaign roster");
    }
    for (const opponent of opponents) {
      if (!opponent || !DEFAULT_PARTICIPANT_AVATARS.includes(opponent.avatar) ||
          used.has(opponent.avatar) ||
          !!getInternationalParticipantIdentity(opponent.avatar) !== international ||
          typeof opponent.name !== "string" || !Number.isInteger(opponent.age) ||
          opponent.age < 18 || opponent.age > 120 || !Number.isFinite(opponent.winRate) ||
          opponent.winRate < 0 || opponent.winRate > 100 ||
          (opponent.origin !== undefined && (international || (!campaignOriginWeights.has(opponent.origin) &&
            !(isAvatar33(opponent.avatar) && avatar33Origins.includes(opponent.origin)) &&
            !(opponent.avatar === "assets/avatar/regular/profile/avatar-04.webp" && ["香港", "加拿大"].includes(opponent.origin)) &&
            !(opponent.avatar === "assets/avatar/regular/profile/avatar-10.webp" && ["越南", "泰國", "菲律賓", "印尼"].includes(opponent.origin)) &&
            !(opponent.avatar === "assets/avatar/regular/profile/avatar-49.webp" && ["日本", "香港"].includes(opponent.origin)) &&
            !(opponent.avatar === "assets/avatar/regular/profile/avatar-50.webp" && ["日本", "韓國", "馬來西亞"].includes(opponent.origin)) &&
            !(opponent.avatar === "assets/avatar/regular/profile/avatar-73.webp" && ["新加坡", "馬來西亞", "香港"].includes(opponent.origin)) &&
            !(opponent.avatar === "assets/avatar/regular/profile/avatar-74.webp" && ["新加坡", "馬來西亞"].includes(opponent.origin)))))) {
        throw Error("Invalid campaign opponent");
      }
      used.add(opponent.avatar);
    }
  });

  if (!Array.isArray(state.participants) ||
      state.participants.length !== state.levels[state.index].length + 1 ||
      state.participants.some(person => !person || !Array.isArray(person.equipment) ||
        person.equipment.some(item => !EQUIPMENT_TYPES.includes(item)) ||
        !Array.isArray(person.equipmentHistory) ||
        person.equipmentHistory.some(record => !record || typeof record !== "object") ||
        ["wins", "losses", "ties", "roundLosses"].some(key => !Number.isInteger(person[key]) || person[key] < 0))) {
    throw Error("Invalid campaign participants");
  }
  if (state.completedLevels !== undefined &&
      (!Array.isArray(state.completedLevels) || state.completedLevels.length > state.index + 1 ||
        state.completedLevels.some(level => level !== null && (!level ||
          ["hands", "wins", "losses", "ties", "remaining"].some(key =>
            !Number.isInteger(level[key]) || level[key] < 0) ||
          (level.handSummaryLines !== undefined &&
            (!Array.isArray(level.handSummaryLines) || level.handSummaryLines.some(line => typeof line !== "string"))) ||
          (level.summaryLines !== undefined &&
            (!Array.isArray(level.summaryLines) || level.summaryLines.some(line => typeof line !== "string"))))))) {
    throw Error("Invalid campaign level summary");
  }
  if (state.reward !== undefined) {
    if (legacy || state.index !== count - 1 || !state.participants[0].equipment.length ||
        state.participants.slice(1).some(person => person.equipment.length > 0)) {
      throw Error("Campaign reward stage is not unlocked");
    }
    validateCampaignReward(state.reward, count);
  }
}

function restoreCampaignState(state) {
  const levels = state.levels.map(opponents => opponents.map(({ name, avatar, age, origin, winRate }) => {
    const restored = { name, avatar, age, origin, winRate: Math.round(winRate) };
    if (!getInternationalParticipantIdentity(restored.avatar)) {
      restored.origin ??= drawCampaignOrigin(restored.avatar);
      restored.responseChoices = sampleCampaignStageReplies(restored.avatar);
    }
    return restored;
  }));
  startCampaignLevel(levels, state.index, state.version, state.completedLevels);
  participants.forEach((person, index) => {
    const saved = state.participants[index];
    if (index === 0 && Array.isArray(saved.initialEquipment) &&
        saved.initialEquipment.every(item => EQUIPMENT_TYPES.includes(item))) {
      person.initialEquipment = saved.initialEquipment;
    }
    for (const key of ["equipment", "equipmentHistory", "pendingEquipmentLoss", "pendingEquipmentDiscards",
      "eliminated", "wins", "losses", "ties", "roundLosses"]) {
      person[key] = saved[key];
    }
    ensureEquipment(person);
  });
  roundNumber = state.roundNumber;
  roundHistory = state.roundHistory;
  for (const person of participants) {
    const fist = state.playerThrows?.[person.id];
    if (["rock", "paper", "scissors"].includes(fist)) playerThrows[person.id] = fist;
  }
  if (Array.isArray(state.zenraHandBefore)) gameConfig.zenraHandBefore = state.zenraHandBefore;

  if (state.reward) {
    recordCampaignLevel();
    activeCampaign.reward = getCampaignRewardProgress(state.reward);
    renderCampaignReward();
    return;
  }

  const lastHand = roundHistory[roundHistory.length - 1];
  if (lastHand) {
    renderNormalResults(participants.filter(person => lastHand.throws[person.id]),
      lastHand.throws, lastHand.results, []);
    lastHand.equipmentDiscards.forEach(appendEquipmentDiscardMessage);
  }
  renderOperationPanel();
  checkGameEnd();
}

function renderCampaignOutcome() {
  if (!activeCampaign) return;
  const { levels, index, version, completedLevels } = activeCampaign;
  const cleared = participants[0].equipment.length > 0;
  const finished = cleared && index === levels.length - 1;
  if (cleared) recordCampaignLevel();
  if (finished && version === 2) {
    activeCampaign.reward = { selected: [], locked: false, duels: [], revealed: [] };
    renderCampaignReward();
    return;
  }

  const result = document.getElementById("roundEndMessage");
  result.appendChild(element("p", finished ? "全部通關！" : cleared ? "恭喜" : `可惜，第${index + 1}關止步`));
  if (!cleared || finished) return;

  const next = element("button", "下一關");
  next.type = "button";
  next.addEventListener("click", () => startCampaignLevel(levels, index + 1, version, completedLevels));
  result.appendChild(next);
}


function recordCampaignLevel() {
  const player = participants[0];
  activeCampaign.completedLevels[activeCampaign.index] = {
    hands: roundNumber,
    wins: player.wins,
    losses: player.losses,
    ties: player.ties,
    remaining: player.equipment.length,
    handSummaryLines: getCampaignHandSummary(roundHistory, player.id, participants),
    summaryLines: participants.flatMap(person =>
      getRoundParticipantSummaryLines({ gameConfig, roundHistory }, person))
  };
}

function getCampaignRewardProgress({ selected, locked, duels, revealed, duelThrows }) {
  return { selected, locked, duels, revealed, duelThrows };
}

function validateCampaignReward(reward, count) {
  const quota = count / 5;
  if (!reward || typeof reward.locked !== "boolean" ||
      !Array.isArray(reward.selected) || reward.selected.length > quota ||
      new Set(reward.selected).size !== reward.selected.length ||
      reward.selected.some(index => !Number.isInteger(index) || index < 0 || index >= count) ||
      !Array.isArray(reward.duels) || reward.duels.length > reward.selected.length ||
      reward.duels.some(result => result !== "win" && result !== "loss") ||
      !Array.isArray(reward.revealed) || new Set(reward.revealed).size !== reward.revealed.length ||
      reward.revealed.some(index => reward.duels[reward.selected.indexOf(index)] !== "win") ||
      (reward.locked ? reward.selected.length !== quota : reward.duels.length > 0) ||
      (reward.revealed.length && reward.duels.length !== quota) ||
      (reward.duelThrows !== undefined && (!Array.isArray(reward.duelThrows) ||
        reward.duelThrows.length !== reward.duels.length ||
        reward.duelThrows.some(hand => hand !== null && (!hand ||
          !["rock", "paper", "scissors"].includes(hand.player) ||
          !["rock", "paper", "scissors"].includes(hand.opponent)))))) {
    throw Error("Invalid campaign reward state");
  }
}

function getCampaignRewardEnding(wins, opponents) {
  if (wins === 0) return "闖關結束。也太慘，最後關頭飲恨...";
  if (opponents === 1) return "恭喜破關！開心嗎？";
  return wins === opponents ? "恭喜破關。希望這是個美好的回憶！" : "恭喜破關。開心嗎？";
}

function renderCampaignReward(message = "") {
  const { levels, reward } = activeCampaign;
  const quota = levels.length / 5;
  const finished = reward.duels.length === quota;
  const penalizedNames = reward.selected
    .filter((_, duel) => reward.duels[duel] === "win")
    .map(index => levels[index][0].name);
  const rewardComplete = finished && reward.revealed.length === penalizedNames.length;
  const current = reward.locked && !finished ? reward.selected[reward.duels.length] : -1;
  document.body.classList.add("campaign-reward");
  document.getElementById("operationHeading").textContent = "闖關模式 · 獎懲關";
  resultPanel.classList.add("hidden");
  operationList.replaceChildren();

  const controls = element("div", undefined, "campaign-reward__controls");
  let updateSelection;
  if (!reward.locked) {
    const progress = element("p");
    controls.append(element("p", "恭喜闖關成功，獲得獎勵機會！"), progress);
    const confirm = element("button", "確定對手");
    confirm.type = "button";
    updateSelection = () => {
      const selected = reward.selected.length;
      const isFull = selected === quota;
      progress.textContent = `選擇 ${quota}名對手（已選 ${selected}名）`;
      confirm.disabled = !isFull;
      document.querySelectorAll("#participantStage .campaign-reward__select input").forEach(checkbox => {
        checkbox.disabled = isFull && !checkbox.checked;
        const response = checkbox.closest(".participant-stage__status").querySelector(".campaign-stage__response");
        if (response) response.hidden = !checkbox.checked;
      });
    };
    confirm.addEventListener("click", () => {
      reward.locked = true;
      renderCampaignReward();
    });
    controls.appendChild(confirm);
  } else if (!finished) {
    const opponent = levels[current][0];
    controls.appendChild(element("p", `第 ${reward.duels.length + 1}／${quota} 場 · 對手：${getParticipantDisplayName(opponent)}`));
    const throws = element("div", undefined, "throw-buttons");
    for (const fist of ["rock", "paper", "scissors"]) {
      throws.appendChild(createThrowButton(fist, () => playCampaignRewardDuel(fist)));
    }
    controls.appendChild(throws);
  } else {
    controls.appendChild(element("p", rewardComplete
      ? getCampaignRewardEnding(penalizedNames.length, quota)
      : `恭喜，${penalizedNames.join("、")}將接受處罰`));
    if (rewardComplete) controls.appendChild(renderCampaignSummary());
  }
  if (message) renderScenarioHandResults(message);
  operationList.appendChild(controls);

  renderCampaignRewardStage({ levels, reward, current, finished, updateSelection });
  updateSelection?.();
}

function renderCampaignRewardStage({ levels, reward, current, finished, updateSelection }) {
  const cast = levels.map(([opponent], index) => ({ ...opponent, id: index + 1 }));
  const stage = renderStage({ cast, renderStatus, actionRow: true });
  const description = stage.querySelector(".participant-stage__description");
  description.textContent = "被選中的人必須要贏這把，輸了的話，就要被幹";
  description.hidden = false;
  if (stage.nextElementSibling !== operationList) operationList.before(stage);

  const track = stage.querySelector(".participant-stage__track");
  if (current >= 0) {
    const figure = track.children[current];
    track.scrollLeft = figure.offsetLeft - (track.clientWidth - figure.clientWidth) / 2;
  }

  function renderStatus(status, opponent, actions) {
    const index = opponent.id - 1;
    const duel = reward.selected.indexOf(index);
    const nativeResponse = getCampaignInternationalResponse(opponent);
    const selectionReply = nativeResponse?.text ?? campaignStageReplies.rewardSelected[opponent.responseChoices?.rewardSelected];
    if (!reward.locked) {
      const label = element("label", undefined, "campaign-reward__select");
      const checkbox = element("input");
      checkbox.type = "checkbox";
      checkbox.checked = duel >= 0;
      checkbox.addEventListener("change", () => {
        reward.selected = checkbox.checked ? [...reward.selected, index]
          : reward.selected.filter(selected => selected !== index);
        updateSelection();
      });
      label.append(checkbox, document.createTextNode(` 選擇${opponent.name}`));
      status.appendChild(label);
      if (selectionReply) status.appendChild(createCampaignStageResponse(selectionReply, nativeResponse?.lang));
    } else if (index === current) {
      if (selectionReply) status.appendChild(createCampaignStageResponse(selectionReply, nativeResponse?.lang));
    } else if (reward.duels[duel] === "win") {
      if (reward.revealed.includes(index)) {
        actions.appendChild(element("span", campaignRewardPenalty, "participant-stage__penalty-text"));
      } else {
        const penalty = element("button", "罰", "button-discard");
        penalty.type = "button";
        penalty.disabled = !finished;
        penalty.setAttribute("aria-label", `${opponent.name}：罰`);
        penalty.addEventListener("click", () => {
          reward.revealed.push(index);
          queueGameEffect("penalty", campaignRewardPenalty, opponent);
          renderCampaignReward();
        });
        actions.appendChild(penalty);
        if (!getInternationalParticipantIdentity(opponent.avatar)) {
          const reply = campaignStageReplies.rewardDefeat[opponent.responseChoices?.rewardDefeat];
          if (reply) status.appendChild(createCampaignStageResponse(reply));
        }
      }
    }
  }
}


function getCampaignOpeningReplies(avatar) {
  if (/^assets\/avatar\/hidden\/profile\/avatar-cn[1-4]\.webp$/.test(avatar || "")) return campaignOpeningRepliesYounger;
  const number = Number(avatar?.match(/(?:^|\/)avatar-(\d{2})\.webp$/)?.[1]);
  if ((number >= 1 && number <= 16) || (number >= 25 && number <= 40)) return campaignOpeningRepliesYounger;
  if ((number >= 49 && number <= 64) || (number >= 73 && number <= 88)) return campaignOpeningRepliesOlder;
  return [];
}

function sampleCampaignStageReplies(avatar) {
  const choices = Object.entries(campaignStageReplies).map(([situation, replies]) =>
    [situation, Math.floor(Math.random() * replies.length)]);
  const openingReplies = getCampaignOpeningReplies(avatar);
  if (openingReplies.length) choices.push(["opening", Math.floor(Math.random() * openingReplies.length)]);
  return Object.fromEntries(choices);
}

function prepareCampaignExposureReply(participant, situation) {
  const campaign = activeCampaign;
  if (!campaign || campaign.reward || participant.controlled ||
      getInternationalParticipantIdentity(participant.avatar)) return;

  const round = roundNumber;
  return () => {
    if (activeCampaign !== campaign || campaign.reward || roundNumber !== round) return;
    readyCampaignExposureReplies.set(participant.id, { round, situation });
    updateStageStatus();
  };
}

function getCampaignStageResponse(opponent) {
  if (!opponent?.responseChoices || opponent.controlled ||
      getInternationalParticipantIdentity(opponent.avatar)) return "";

  const exposure = readyCampaignExposureReplies.get(opponent.id);
  const exposureReady = exposure?.round === roundNumber && participants[0].equipment.length > 0 &&
    (exposure.situation === "stripped" ? opponent.equipment.length === 0
      : !opponent.eliminated && opponent.equipment.length > 0);
  const situation = exposureReady ? exposure.situation :
    getCampaignStageSituation(opponent, participants[0], roundHistory);
  const situationalReply = campaignStageReplies[situation]?.[opponent.responseChoices[situation]];
  const openingReply = roundNumber === 0
    ? getCampaignOpeningReplies(opponent.avatar)[opponent.responseChoices.opening] : undefined;
  return [openingReply, situationalReply].filter(Boolean).join("...");
}

function getCampaignStageSituation(opponent, player, history) {
  const opponentItems = new Set(opponent.initialEquipment);
  const playerItems = new Set(player.initialEquipment);
  if (!history.length) {
    const difference = opponentItems.size - playerItems.size;
    if (difference >= 2) return "openingAdvantage";
    if (difference <= -2) return "openingDisadvantage";
    return "";
  }

  let firstDefeat = false;
  let firstStreak = false;
  let firstAtLastItem;
  let opponentStreak = 0;
  let playerStreak = 0;
  let situation = "";
  const opponentId = String(opponent.id);
  const playerId = String(player.id);

  for (const hand of history) {
    situation = "";
    const opponentResult = hand.results?.[opponentId];
    const playerResult = hand.results?.[playerId];
    if (!firstDefeat && (opponentResult === "loss" || playerResult === "loss")) {
      firstDefeat = true;
      if (opponentResult === "loss" && playerResult !== "loss") situation = "firstLoss";
    }

    if (opponentResult === "loss") opponentStreak++;
    if (opponentResult === "win") opponentStreak = 0;
    if (playerResult === "loss") playerStreak++;
    if (playerResult === "win") playerStreak = 0;
    if (!firstStreak && (opponentStreak >= 2 || playerStreak >= 2)) {
      firstStreak = true;
      if (opponentStreak >= 2 && playerStreak < 2) situation = "firstStreak";
    }

    for (const discard of hand.equipmentDiscards || []) {
      const id = String(discard.participantId);
      const items = id === opponentId ? opponentItems : id === playerId ? playerItems : null;
      if (!items?.delete(discard.equipment) || items.size !== 1) continue;
      if (firstAtLastItem === undefined) {
        firstAtLastItem = id;
        if (id === opponentId) situation = "firstLastItem";
      } else if (id === opponentId && firstAtLastItem === playerId && playerItems.size === 1) {
        situation = "caughtAtLastItem";
      }
    }
  }
  return situation;
}

function createCampaignStageResponse(text, lang) {
  const response = element("div", text, "campaign-stage__response");
  if (lang) response.lang = lang;
  response.setAttribute("role", "status");
  return response;
}

function playCampaignRewardDuel(fist) {
  const { levels, reward } = activeCampaign;
  const index = reward.selected[reward.duels.length];
  if (!reward.locked || index === undefined) return;
  const opponent = levels[index][0];
  const opponentFist = computerFistAgainst(fist, opponent.winRate, participants[0].winRate);
  const outcomes = calculateNormalResults([{id: 1}, {id: 2}], {1: fist, 2: opponentFist});
  const result = outcomes[1];
  const detail = {
    cast: [{ ...participants[0], id: "player", name: "我" }, { ...opponent, id: "opponent" }],
    throws: { player: fist, opponent: opponentFist },
    number: (reward.displayHandNumber = (reward.displayHandNumber ?? reward.duels.length) + 1)
  };
  if (result === "tie") {
    renderCampaignReward(detail);
    return;
  }
  reward.duelThrows ||= Array(reward.duels.length).fill(null);
  reward.duelThrows.push({ player: fist, opponent: opponentFist });
  reward.duels.push(result);
  renderCampaignReward(detail);
}


function campaignSummaryNumber(number) {
  const digits = "零一二三四五六七八九";
  if (number < 10) return digits[number];
  if (number < 100) return `${number >= 20 ? digits[Math.floor(number / 10)] : ""}十${number % 10 ? digits[number % 10] : ""}`;
  return String(number);
}

function getCampaignHandSummary(history, playerId, roster = []) {
  const remaining = new Map(roster.map(person => [String(person.id), new Set(person.initialEquipment)]));
  let wins = 0, losses = 0;
  const lines = [];
  for (const hand of history) {
    const result = hand.results?.[playerId];
    if (result !== "win" && result !== "loss") continue;
    if (result === "win") wins++; else losses++;
    const fist = hand.throws?.[playerId];
    const parts = [`第${campaignSummaryNumber(wins + losses)}把`,
      `我出${fist ? fistName(fist) + fistEmoji(fist) : "拳未記錄"}${result === "win" ? "贏" : "輸"}`];
    const byPerson = new Map();
    const stripped = new Set();
    for (const discard of hand.equipmentDiscards || []) {
      const name = String(discard.participantId) === String(playerId) ? "我" : discard.participantName || "對手";
      if (!byPerson.has(name)) byPerson.set(name, []);
      byPerson.get(name).push(discard.equipment);
      const equipment = remaining.get(String(discard.participantId));
      if (equipment?.delete(discard.equipment) && equipment.size === 0) stripped.add(name);
    }
    for (const [name, items] of byPerson) parts.push(`${name}脫${items.join("、")}${stripped.has(name) ? "全裸" : ""}`);
    parts.push(`我${wins}勝${losses}敗`);
    lines.push(parts.join("，"));
  }
  return lines;
}

function getCampaignSummaryLines({ levels, completedLevels, reward }) {
  const lines = [];
  levels.forEach((opponents, index) => {
    if (lines.length) lines.push("");
    lines.push(`第${campaignSummaryNumber(index + 1)}關｜vs ${opponents.map(person => person.name).join("、")}`);
    const stats = completedLevels[index];
    // Older saves retain their recorded detail; missing throws are never invented.
    lines.push(...(stats?.handSummaryLines ?? stats?.summaryLines ?? []));
  });
  reward.selected.forEach((index, duel) => {
    const opponent = levels[index][0];
    const won = reward.duels[duel] === "win";
    const hand = reward.duelThrows?.[duel];
    const fist = hand ? `出${fistName(hand.player)}${fistEmoji(hand.player)}` : "";
    lines.push("", `獎懲關｜vs ${opponent.name}`, `我${fist}${won ? "贏" : "輸"}${won ? `，${campaignRewardPenalty}${opponent.name}` : ""}`);
  });
  return lines;
}

function renderCampaignSummary() {
  const section = element("details", undefined, "campaign-summary");
  section.append(element("summary", "總結比賽"), element("pre", getCampaignSummaryLines(activeCampaign).join("\n")));
  return section;
}
