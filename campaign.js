const campaignScenario = "campaign";
const campaignParameters = new URLSearchParams(window.location.search);
const campaignLevelCount = Number(campaignParameters.get("levels"));
let activeCampaign;

if (campaignParameters.get("scenario") === campaignScenario &&
    Number.isInteger(campaignLevelCount) && campaignLevelCount >= 5 && campaignLevelCount <= 9) {
  scenarioGameActive = true;
  document.body.classList.add("scenario-game");
  const levels = createCampaignLevels(campaignLevelCount);
  startCampaignLevel(levels, 0);
} else {
  initScenarioMenu();
}

function initScenarioMenu() {
  const toggle = document.getElementById("gameModeToggle");
  const title = document.getElementById("gameSettingsHeading");
  const customSetup = document.getElementById("customSetup");
  const scenarioSetup = document.getElementById("scenarioSetup");
  const scenarioGame = document.getElementById("scenarioGame");
  const levelSelect = document.getElementById("campaignLevelCount");
  const exportButton = document.getElementById("exportCampaignBtn");
  const importInput = document.getElementById("importCampaignInput");
  const status = document.getElementById("campaignStorageStatus");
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
    openCampaign(Number(levelSelect.value));
  });

  exportButton.addEventListener("click", () => {
    const state = scenarioGame.firstElementChild?.contentWindow?.exportCampaignState?.();
    if (!state) {
      status.textContent = "請等這一把結算後再匯出。";
      return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
    const link = element("a");
    link.href = url;
    link.download = "闖關模式.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = "已匯出闖關紀錄。";
  });

  document.getElementById("importCampaignBtn").addEventListener("click", () => importInput.click());
  importInput.addEventListener("change", async () => {
    const file = importInput.files[0];
    importInput.value = "";
    if (!file) return;
    try {
      const state = JSON.parse(await file.text());
      validateCampaignState(state);
      levelSelect.value = String(state.levels.length);
      openCampaign(state.levels.length, state);
    } catch {
      status.textContent = "無法匯入。請選擇闖關模式匯出的 JSON。";
    }
  });

  function openCampaign(levelCount, saved) {
    const url = new URL(window.location.href);
    url.search = new URLSearchParams({scenario: campaignScenario, levels: levelCount}).toString();
    url.hash = "";
    exportButton.disabled = true;
    status.textContent = "";

    resizeObserver?.disconnect();
    const frame = document.createElement("iframe");
    frame.title = "闖關模式";
    frame.addEventListener("load", () => {
      if (scenarioGame.firstElementChild !== frame) return;
      const content = frame.contentDocument?.querySelector(".container");
      if (!content || !frame.contentWindow.exportCampaignState?.()) {
        status.textContent = "無法載入闖關模式。";
        return;
      }
      if (saved) {
        frame.contentWindow.restoreCampaignState(saved);
        status.textContent = "已匯入闖關紀錄。";
      }
      exportButton.disabled = false;

      const resize = () => {
        const height = Math.ceil(content.getBoundingClientRect().height);
        if (height > 0) frame.style.height = `${height}px`;
      };
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(content);
      resize();
    }, { once: true });
    frame.src = url.href;
    scenarioGame.replaceChildren(frame);
    scenarioGame.classList.toggle("hidden", !document.body.classList.contains("scenario-menu"));
  }
}

function createCampaignLevels(levelCount) {
  const local = DEFAULT_PARTICIPANT_AVATARS.filter(avatar => !getInternationalParticipantIdentity(avatar));
  const international = DEFAULT_PARTICIPANT_AVATARS.filter(getInternationalParticipantIdentity);
  const firstWinRate = 1 + Math.floor(Math.random() * 9);
  const levels = Array.from({ length: levelCount }, (_, index) => {
    const pool = index === levelCount - 1 ? international : local;
    const opponentCount = index >= 5 ? 2 : 1;
    const winRate = Math.round(firstWinRate * Math.sqrt(index + 1));
    const opponents = Array.from({ length: opponentCount }, () => ({
      avatar: pool.splice(Math.floor(Math.random() * pool.length), 1)[0],
      winRate
    }));
    return opponents;
  });
  const opponents = levels.flat();
  const names = createRandomParticipantNames(opponents.length, opponents.map(opponent => opponent.avatar));
  opponents.forEach((opponent, index) => {
    opponent.name = names[index];
    opponent.age = createRandomParticipantAge(opponent.avatar);
  });
  return levels;
}

function startCampaignLevel(levels, index) {
  const opponents = levels[index];
  const cast = [{name: "我", avatar: "", age: "", winRate: 33}, ...opponents];
  participants = cast.map((participant, position) => ({
    id: position + 1,
    participantKey: createParticipantKey(),
    name: participant.name,
    avatar: participant.avatar,
    age: participant.age,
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
  activeCampaign = { levels, index };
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
  return {
    version: 1,
    scenario: campaignScenario,
    ...activeCampaign,
    participants,
    roundNumber,
    roundHistory,
    playerThrows,
    zenraHandBefore: gameConfig.zenraHandBefore
  };
}

function validateCampaignState(state) {
  const count = state?.levels?.length;
  if (state?.version !== 1 || state.scenario !== campaignScenario ||
      !Array.isArray(state.levels) || count < 5 || count > 9 ||
      !Number.isInteger(state.index) || state.index < 0 || state.index >= count ||
      !Number.isInteger(state.roundNumber) || state.roundNumber < 0 ||
      !Array.isArray(state.roundHistory) || state.roundHistory.length !== state.roundNumber ||
      state.roundHistory.some(entry => !entry || typeof entry !== "object" ||
        !entry.throws || !entry.results || !Array.isArray(entry.equipmentDiscards))) {
    throw Error("Invalid campaign save");
  }

  const used = new Set();
  state.levels.forEach((opponents, index) => {
    if (!Array.isArray(opponents) || opponents.length !== (index >= 5 ? 2 : 1)) {
      throw Error("Invalid campaign roster");
    }
    for (const opponent of opponents) {
      if (!opponent || !DEFAULT_PARTICIPANT_AVATARS.includes(opponent.avatar) ||
          used.has(opponent.avatar) ||
          !!getInternationalParticipantIdentity(opponent.avatar) !== (index === count - 1) ||
          typeof opponent.name !== "string" || !Number.isInteger(opponent.age) ||
          opponent.age < 18 || opponent.age > 120 || !Number.isFinite(opponent.winRate) ||
          opponent.winRate < 0 || opponent.winRate > 100) {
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
}

function restoreCampaignState(state) {
  const levels = state.levels.map(opponents => opponents.map(opponent => ({
    ...opponent, winRate: Math.round(opponent.winRate)
  })));
  startCampaignLevel(levels, state.index);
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
  const { levels, index } = activeCampaign;
  const result = document.getElementById("roundEndMessage");
  const cleared = participants[0].equipment.length > 0;
  const finished = cleared && index === levels.length - 1;
  result.appendChild(element("p", finished ? "全部通關！" : cleared ? "本關通過！" : "你已歸零，闖關結束。"));
  if (!cleared || finished) return;

  const next = element("button", "下一關");
  next.type = "button";
  next.addEventListener("click", () => startCampaignLevel(levels, index + 1));
  result.appendChild(next);
}
