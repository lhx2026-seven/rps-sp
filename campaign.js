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
    const selection = new FormData(scenarioSetup);
    const url = new URL(window.location.href);
    url.search = new URLSearchParams(selection).toString();
    url.hash = "";

    resizeObserver?.disconnect();
    const frame = document.createElement("iframe");
    frame.title = "闖關模式";
    frame.addEventListener("load", () => {
      if (scenarioGame.firstElementChild !== frame) return;
      const content = frame.contentDocument?.querySelector(".container");
      if (!content) return;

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
    scenarioGame.classList.remove("hidden");
  });
}

function createCampaignLevels(levelCount) {
  const local = DEFAULT_PARTICIPANT_AVATARS.filter(avatar => !getInternationalParticipantIdentity(avatar));
  const international = DEFAULT_PARTICIPANT_AVATARS.filter(getInternationalParticipantIdentity);
  const firstWinRate = Math.floor(Math.random() * 11);
  const levels = Array.from({ length: levelCount }, (_, index) => {
    const pool = index === levelCount - 1 ? international : local;
    const opponentCount = index >= 5 ? 2 : 1;
    const opponents = Array.from({ length: opponentCount }, () => ({
      avatar: pool.splice(Math.floor(Math.random() * pool.length), 1)[0],
      winRate: firstWinRate + index * 8 + (index ? Math.floor(Math.random() * 5) : 0)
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
  const cast = [{name: "我", avatar: "", age: "", controlled: true, winRate: 33}, ...opponents];
  participants = cast.map((participant, position) => ({
    id: position + 1,
    participantKey: createParticipantKey(),
    ...participant,
    controlled: !!participant.controlled,
    initialEquipment: getInitialEquipmentForAvatar(participant.avatar),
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

function renderCampaignOutcome() {
  if (!activeCampaign) return;
  const { levels, index } = activeCampaign;
  const result = document.getElementById("roundEndMessage");
  const cleared = !participants[0].eliminated;
  const finished = cleared && index === levels.length - 1;
  result.appendChild(element("p", finished ? "全部通關！" : cleared ? "本關通過！" : "本關挑戰失敗。"));
  if (finished) return;

  const next = element("button", cleared ? "下一關" : "重試本關");
  next.type = "button";
  next.addEventListener("click", () => startCampaignLevel(levels, cleared ? index + 1 : index));
  result.appendChild(next);
}
