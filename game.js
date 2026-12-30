// ============================================================
// 共用統計表
// ============================================================

function renderStatsTable(
  items,
  isParticipant,
  withTeam = false
) {
  const table = element("table");
  const head = element("thead");

  const headings = [
    isParticipant ? "參賽者" : "隊伍"
  ];

  if (withTeam) headings.push("隊伍");

  headings.push("勝", "敗", "平", "實際勝率");

  if (isParticipant) {
    headings.push("衣物數量", "剩餘衣物");
  }

  headings.push("紀錄", "結果");

  const header = element("tr");

  headings.forEach(value => {
    header.appendChild(element("th", value));
  });

  head.appendChild(header);

  const body = element("tbody");

  items.forEach(item => {
    if (isParticipant) {
      ensureEquipment(item);
    }

    const row = element("tr");

    if (item.eliminated) {
      row.style.color = "red";
    }

    const cells = [isParticipant ? getParticipantDisplayName(item) : item.name];

    if (withTeam) {
      cells.push(
        teams.find(team => team.id === item.teamId)?.name ||
        ""
      );
    }

    cells.push(
      item.wins,
      item.losses,
      item.ties,
      calculateActualWinRate(item)
    );

    if (isParticipant) {
      const discardOrder = Array.isArray(item.equipmentHistory)
        ? item.equipmentHistory
            .map(record => record.equipment)
            .filter(Boolean)
        : [];

      cells.push(
        `${item.equipment.length}/${item.initialEquipment.length}`,
        [
          item.equipment.join("、") || "無",
          `(脫衣順序：${discardOrder.join("、") || "無"})`
        ]
      );
    }

    const statusLines = [];

    if (item.eliminated) {
      statusLines.push("淘汰");
    }

    if (isParticipant && !item.equipment.length) {
      statusLines.push(
        isHeadcountFrozen(item) ? "脫光全裸" : "脫光全裸"
      );
    }


    const penalty =
      typeof gameConfig.eliminationPenalty === "string"
        ? gameConfig.eliminationPenalty.trim()
        : "";

    if (item.eliminated && penalty) {
      statusLines.push(penalty);
    }

    if (
      isParticipant &&
      item.pendingEquipmentLoss &&
      item.equipment.length > 0
    ) {
      statusLines.push("剩餘衣物");
    }

    cells.push(
      getThrowHistoryText(item, isParticipant),
      statusLines
    );

    cells.forEach(value => {
      const cell = element("td", "");

      if (Array.isArray(value)) {
        value.forEach((line, index) => {
          if (index > 0) {
            cell.appendChild(document.createElement("br"));
          }

          cell.appendChild(document.createTextNode(line));
        });
      } else {
        cell.textContent = String(value ?? "");
      }

      row.appendChild(cell);
    });

    body.appendChild(row);
  });

  table.append(head, body);
  const scroll = element("div", undefined, "stats-table-scroll");
  scroll.tabIndex = 0;
  scroll.setAttribute("role", "region");
  scroll.setAttribute("aria-label", "統計表，可左右捲動");
  scroll.appendChild(table);
  statsList.appendChild(scroll);
}

function getThrowHistoryText(item, isParticipant) {
  const hands = [];

  roundHistory.forEach(record => {
    if (record.mode === "normal") {
      if (!isParticipant) return;

      const fist = record.throws?.[item.id];
      const result = record.results?.[item.id];

      if (fist && result) {
        hands.push(fistEmoji(fist));
      }

      return;
    }

    if (record.mode !== "team") return;

    let historyKey;

    if (isParticipant) {
      const representativeId =
        record.representatives?.[`team-${item.teamId}`];

      if (Number(representativeId) !== Number(item.id)) {
        return;
      }

      historyKey = item.teamId;
    } else {
      historyKey = item.id;
    }

    const fist = record.throws?.[historyKey];
    const result = record.results?.[historyKey];

    if (fist && result) {
      hands.push(fistEmoji(fist));
    }
  });

  return hands.join(" ");
}

// ============================================================
// 共用交叉推算：沿用 Final Beta 計算方式
// ============================================================

function generateCrossThrows(items, manual) {
  const throws = {};

  items
    .filter(item => item.controlled)
    .forEach(item => {
      throws[item.id] = manual[item.id];
    });

  const computers =
    items.filter(item => !item.controlled);

  if (!computers.length) {
    return throws;
  }

  const controlledRate = item => scenarioGameActive ? item.winRate : 50;

  if (items.length === 2) {
    const [first, second] = items;

    if (first.controlled) {
      throws[second.id] = computerFistAgainst(
        throws[first.id],
        second.winRate,
        controlledRate(first)
      );
    } else if (second.controlled) {
      throws[first.id] = computerFistAgainst(
        throws[second.id],
        first.winRate,
        controlledRate(second)
      );
    } else {
      throws[first.id] = randomFist();

      throws[second.id] = computerFistAgainst(
        throws[first.id],
        second.winRate,
        first.winRate
      );
    }

    return throws;
  }

  const reference =
    items.find(item => item.controlled) || items[0];

  if (!reference.controlled) {
    throws[reference.id] = randomFist();
  }

  const referenceRate = reference.controlled
    ? controlledRate(reference)
    : normalizeConfiguredWinRate(reference.winRate);

  computers.forEach(item => {
    if (item.id !== reference.id) {
      throws[item.id] = computerFistAgainst(
        throws[reference.id],
        item.winRate,
        referenceRate
      );
    }
  });

  return throws;
}

// ============================================================
// 全域資料
// ============================================================

let participants = [];
let teams = [];

let gameConfig = {
  theme: "",
  saveResults: false,
  teamMode: false,
  teamEquipmentSolidarity: true,
  equipmentRule: "normal",
  eliminationMode: "none",
  lossLimit: 1,
  eliminationPenalty: ""
};

let scenarioGameActive = false;
let playerThrows = {};
let teamRepresentatives = {};
let roundNumber = 0;
let roundHistory = [];
let tournamentFrozen = false;
let saveDirectoryHandle = null;
let saveFileName = "";
let tournamentRoundNumber = 1;
let tournamentRounds = [];

// ============================================================
// HTML 元件
// ============================================================

const gameThemeInput =
  document.getElementById("gameTheme");

const saveResultsInput =
  document.getElementById("saveResults");

const playerCountInput =
  document.getElementById("playerCount");

const teamModeInput =
  document.getElementById("teamMode");

const teamSettings =
  document.getElementById("teamSettings");

const teamCountInput =
  document.getElementById("teamCount");

const teamEquipmentSolidarityInput =
  document.getElementById("teamEquipmentSolidarity");

const equipmentRuleInput =
  document.getElementById("equipmentRule");

const eliminationModeInput =
  document.getElementById("eliminationMode");

const lossLimitBox =
  document.getElementById("lossLimitBox");

const lossLimitInput =
  document.getElementById("lossLimit");

const emptyEquipmentLimitBox =
  document.getElementById("emptyEquipmentLimitBox");

const emptyEquipmentLimitInput =
  document.getElementById("emptyEquipmentLimit");

const penaltyBox =
  document.getElementById("penaltyBox");

const eliminationPenaltyInput =
  document.getElementById("eliminationPenalty");

const createGameBtn =
  document.getElementById("createGameBtn");

const participantSettingsPanel =
  document.getElementById("participantSettingsPanel");

const participantList =
  document.getElementById("participantList");

const teamControlPanel =
  document.getElementById("teamControlPanel");

const teamControlList =
  document.getElementById("teamControlList");

const operationPanel =
  document.getElementById("operationPanel");

const operationList =
  document.getElementById("operationList");

const resultPanel =
  document.getElementById("resultPanel");

const resultList =
  document.getElementById("resultList");

const statsPanel =
  document.getElementById("statsPanel");

const statsList =
  document.getElementById("statsList");

const roundManagementPanel =
  document.getElementById("roundManagementPanel");

const createNextRoundBtn =
  document.getElementById("createNextRoundBtn");

const roundTabs =
  document.getElementById("roundTabs");

const nextRoundSettingsPanel =
  document.getElementById("nextRoundSettingsPanel");

const nextRoundNameInput =
  document.getElementById("nextRoundName");

const createNewParticipantsInput =
  document.getElementById("createNewParticipants");

const importExistingParticipantsInput =
  document.getElementById("importExistingParticipants");

const newParticipantSettings =
  document.getElementById("newParticipantSettings");

const inheritParticipantSettings =
  document.getElementById("inheritParticipantSettings");

const sourceRoundList =
  document.getElementById("sourceRoundList");

const addSourceRoundBtn =
  document.getElementById("addSourceRoundBtn");

const inheritStatsInput =
  document.getElementById("inheritStats");

const nextPlayerCountInput =
  document.getElementById("nextPlayerCount");

const nextTeamModeInput =
  document.getElementById("nextTeamMode");

const nextTeamSettings =
  document.getElementById("nextTeamSettings");

const nextTeamCountInput =
  document.getElementById("nextTeamCount");

const nextTeamEquipmentSolidarityInput =
  document.getElementById("nextTeamEquipmentSolidarity");

const nextEquipmentRuleInput =
  document.getElementById("nextEquipmentRule");

const nextEliminationModeInput =
  document.getElementById("nextEliminationMode");

const nextLossLimitBox =
  document.getElementById("nextLossLimitBox");

const nextLossLimitInput =
  document.getElementById("nextLossLimit");

const nextEmptyEquipmentLimitBox =
  document.getElementById("nextEmptyEquipmentLimitBox");

const nextEmptyEquipmentLimitInput =
  document.getElementById("nextEmptyEquipmentLimit");

const nextPenaltyBox =
  document.getElementById("nextPenaltyBox");

const nextEliminationPenaltyInput =
  document.getElementById("nextEliminationPenalty");

const confirmNextRoundBtn =
  document.getElementById("confirmNextRoundBtn");

let storageControlPanel = null;
let storageStatus = null;
let chooseFolderBtn = null;
let importJsonBtn = null;
let importJsonInput = null;

// ============================================================
// 初始事件
// ============================================================

for (const prefix of ["", "next"]) {
  for (const name of ["teamMode", "teamEquipmentSolidarity", "lossEliminationUnit", "equipmentEliminationUnit"]) {
    const id = prefix ? prefix + name[0].toUpperCase() + name.slice(1) : name;
    document.getElementById(id).addEventListener("change", () => updateEliminationUnitAvailability(prefix));
  }
  updateEliminationUnitAvailability(prefix);
}

updateEliminationSettingsVisibility();
setEquipmentEliminationOptionLabel(eliminationModeInput);
setEquipmentEliminationOptionLabel(nextEliminationModeInput);
createStorageControls();

document
  .getElementById("freezeTournamentSummaryBtn")
  ?.addEventListener("click", freezeAndSummarizeTournament);

teamModeInput.addEventListener("change", function () {
  teamSettings.classList.toggle(
    "hidden",
    !teamModeInput.checked
  );

  if (participants.length > 0) {
    gameConfig.teamMode = teamModeInput.checked;

    renderParticipantSettings();
    renderTeamControls();
    renderOperationPanel();
    renderStats();
    saveCurrentTournamentRoundSnapshot();
    void saveGameState({ snapshotSaved: true });
  }
});

eliminationModeInput.addEventListener(
  "change",
  updateEliminationSettingsVisibility
);

createGameBtn.addEventListener("click", function () {
  createGame();
});

if (createNextRoundBtn) {
  createNextRoundBtn.addEventListener(
    "click",
    openNextTournamentRoundSettings
  );
}

if (confirmNextRoundBtn) {
  confirmNextRoundBtn.addEventListener(
    "click",
    createNextTournamentRound
  );
}

if (addSourceRoundBtn) {
  addSourceRoundBtn.addEventListener("click", function () {
    addSourceRoundSelector();
  });
}

if (nextTeamModeInput) {
  nextTeamModeInput.addEventListener(
    "change",
    updateNextTeamSettingsVisibility
  );
}

if (teamEquipmentSolidarityInput) {
  teamEquipmentSolidarityInput.addEventListener(
    "change",
    function () {
      if (blockPendingEquipment()) {
        teamEquipmentSolidarityInput.checked =
          gameConfig.teamEquipmentSolidarity !== false;
        return;
      }

      gameConfig.teamEquipmentSolidarity =
        teamEquipmentSolidarityInput.checked;

      saveCurrentTournamentRoundSnapshot();
      void saveGameState({ snapshotSaved: true });
    }
  );
}

if (equipmentRuleInput) {
  equipmentRuleInput.addEventListener(
    "change",
    function () {
      if (blockPendingEquipment()) {
        equipmentRuleInput.value =
          gameConfig.equipmentRule || "normal";
        return;
      }

      gameConfig.equipmentRule =
        equipmentRuleInput.value === "unlimited"
          ? "unlimited"
          : "normal";

      saveCurrentTournamentRoundSnapshot();
      void saveGameState({ snapshotSaved: true });
    }
  );
}

if (nextEliminationModeInput) {
  nextEliminationModeInput.addEventListener(
    "change",
    updateNextEliminationSettingsVisibility
  );
}

[
  createNewParticipantsInput,
  importExistingParticipantsInput
].forEach(function (input) {
  if (input) {
    input.addEventListener(
      "change",
      updateParticipantSourceMode
    );
  }
});

function updateEliminationSettingsVisibility() {
  const lossEnabled =
    eliminationModeInput.value === "loss";

  const equipmentEnabled =
    eliminationModeInput.value === "equipment";

  if (lossLimitBox) {
    lossLimitBox.classList.toggle("hidden", !lossEnabled);
  }

  if (penaltyBox) {
    penaltyBox.classList.toggle("hidden", !lossEnabled && !equipmentEnabled);
  }

  if (emptyEquipmentLimitBox) {
    emptyEquipmentLimitBox.classList.toggle("hidden", !equipmentEnabled);
  }

  if (nextEliminationModeInput) {
    updateNextEliminationSettingsVisibility();
  }
}

function setEquipmentEliminationOptionLabel(select) {
  if (!select?.options) return;

  const equipmentOption = Array.from(select.options).find(
    option => option.value === "equipment"
  );

  if (equipmentOption) {
    equipmentOption.textContent = "ZENRA淘汰制";
  }
}

// Elimination units are independent of the equipment-discard unit.
function usesTeamElimination(kind) {
  const key = kind === "loss" ? "lossEliminationUnit" : "equipmentEliminationUnit";
  // Old records used team losses and individual ZENRA headcounts.
  if (!["person", "team"].includes(gameConfig[key])) return kind === "loss" && gameConfig.teamMode;
  return gameConfig.teamMode && gameConfig.teamEquipmentSolidarity !== false && gameConfig[key] === "team";
}

function lossEliminationReached() {
  const competitors = usesTeamElimination("loss") ? teams : participants;
  return competitors.some(item => Number(usesTeamElimination("loss") ? item.losses : item.roundLosses) >= Number(gameConfig.lossLimit));
}

function getStrippedTeamIds() {
  return new Set(teams.filter(team => {
    const members = participants.filter(person => person.teamId === team.id);
    return members.length > 0 && members.every(person =>
      Array.isArray(person.equipment) && person.equipment.length === 0);
  }).map(team => team.id));
}

function equipmentEliminationReached() {
  const count = usesTeamElimination("equipment") ? getStrippedTeamIds().size :
    participants.filter(person => Array.isArray(person.equipment) && person.equipment.length === 0).length;
  return count >= readPositiveInteger({ value: gameConfig.emptyEquipmentLimit });
}

function readEliminationUnit(kind, prefix = "") {
  const name = kind + "EliminationUnit";
  const id = prefix ? prefix + name[0].toUpperCase() + name.slice(1) : name;
  const selected = document.querySelector("#" + id + " input:checked");
  return selected && !selected.disabled ? selected.value : "person";
}

function updateEliminationUnitAvailability(prefix = "") {
  const id = name => prefix ? prefix + name[0].toUpperCase() + name.slice(1) : name;
  const allowed = document.getElementById(id("teamMode"))?.checked &&
    document.getElementById(id("teamEquipmentSolidarity"))?.checked;
  for (const kind of ["loss", "equipment"]) {
    const group = document.getElementById(id(kind + "EliminationUnit"));
    const team = group.querySelector('input[value="team"]');
    team.disabled = !allowed;
    if (!allowed && team.checked) group.querySelector('input[value="person"]').checked = true;
  }
}

function restoreEliminationUnitControls(prefix = "") {
  const id = name => prefix ? prefix + name[0].toUpperCase() + name.slice(1) : name;
  const lossUnit = gameConfig.lossEliminationUnit || (gameConfig.teamMode ? "team" : "person");
  const equipmentUnit = gameConfig.equipmentEliminationUnit || "person";
  for (const [kind, unit] of [["loss", lossUnit], ["equipment", equipmentUnit]]) {
    const group = document.getElementById(id(kind + "EliminationUnit"));
    group.querySelector('input[value="' + (unit === "team" ? "team" : "person") + '"]').checked = true;
  }
  updateEliminationUnitAvailability(prefix);
}

function readPositiveInteger(input, fallback = 1) {
  const parsed = parseInt(input?.value, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
}

function normalizeRoundLossCounters() {
  participants.forEach(participant => {
    const roundResults = getParticipantRoundResults(participant);
    const hasRecordedResult = roundHistory.some(record => {
      if (record.mode === "normal") {
        return Object.prototype.hasOwnProperty.call(
          record.results || {},
          participant.id
        );
      }

      if (record.mode === "team") {
        return Object.values(record.representatives || {}).some(
          participantId => Number(participantId) === Number(participant.id)
        );
      }

      return false;
    });

    // 本回合歷史是淘汰敗場的來源；避免匯入舊 JSON 時沿用過期的計數器。
    if (hasRecordedResult) {
      participant.roundLosses = roundResults.losses;
    } else if (!Number.isFinite(Number(participant.roundLosses))) {
      participant.roundLosses = roundResults.losses;
    } else {
      participant.roundLosses = Math.max(
        0,
        Math.floor(Number(participant.roundLosses))
      );
    }

    if (!participant.roundStartStats || typeof participant.roundStartStats !== "object") {
      participant.roundStartStats = {
        wins: Math.max(0, (Number(participant.wins) || 0) - roundResults.wins),
        losses: Math.max(0, (Number(participant.losses) || 0) - roundResults.losses),
        ties: Math.max(0, (Number(participant.ties) || 0) - roundResults.ties)
      };
    }
  });
}

function getParticipantRoundResults(participant) {
  const totals = { wins: 0, losses: 0, ties: 0 };
  roundHistory.forEach(record => {
    if (record.zenraPlayoff) return;
    let result = null;
    if (record.mode === "normal") {
      result = record.results?.[participant.id];
    } else if (
      record.mode === "team" &&
      Number(record.representatives?.[`team-${participant.teamId}`]) === Number(participant.id)
    ) {
      result = record.results?.[participant.teamId];
    }
    if (result === "win") totals.wins++;
    else if (result === "loss") totals.losses++;
    else if (result === "tie") totals.ties++;
  });
  return totals;
}

// ============================================================
// JSON 儲存與匯入控制
// ============================================================

function createStorageControls() {
  if (!saveResultsInput) return;

  storageControlPanel = element("div", undefined, "json-storage");
  const buttons = element("div", undefined, "json-storage__buttons");

  chooseFolderBtn = document.createElement("button");
  chooseFolderBtn.type = "button";
  chooseFolderBtn.textContent = "選擇遊戲紀錄資料夾";

  chooseFolderBtn.addEventListener("click", function () {
    chooseSaveDirectory();
  });

  const exportJsonBtn = document.createElement("button");
  exportJsonBtn.type = "button";
  exportJsonBtn.textContent = "匯出 JSON 到檔案";

  exportJsonBtn.addEventListener("click", function () {
    exportGameStateToFile();
  });

  importJsonBtn = document.createElement("button");
  importJsonBtn.type = "button";
  importJsonBtn.textContent = "匯入 JSON 紀錄";

  importJsonInput = document.createElement("input");
  importJsonInput.type = "file";
  importJsonInput.accept = ".json,application/json";
  importJsonInput.style.display = "none";

  importJsonBtn.addEventListener("click", function () {
    importJsonInput.click();
  });

  importJsonInput.addEventListener("change", function (event) {
    importGameData(event);
  });

  storageStatus = element("div", undefined, "small json-storage__status");

  if (window.showDirectoryPicker) {
    storageStatus.textContent = "尚未選擇遊戲紀錄資料夾。";
  } else {
    chooseFolderBtn.style.display = "none";
    storageStatus.textContent =
      "iPhone/iPad：匯出後請在分享選單選「儲存到檔案」。";
  }

  buttons.append(chooseFolderBtn, exportJsonBtn, importJsonBtn);
  storageControlPanel.append(buttons, importJsonInput, storageStatus);

  const parent = saveResultsInput.closest(".setting-item");

  if (parent) {
    parent.appendChild(storageControlPanel);
  }
}

async function exportGameStateToFile() {
  if (participants.length === 0) {
    alert("請先建立目前的遊戲。");
    return;
  }

  saveCurrentTournamentRoundSnapshot();

  const data = {
    version: "gamma",
    savedAt: new Date().toISOString(),
    gameConfig: copyObject(gameConfig),
    participants: copyObject(participants),
    teams: copyObject(teams),
    roundNumber: roundNumber,
    roundHistory: copyObject(roundHistory),
    tournamentRoundNumber: tournamentRoundNumber,
    tournamentRounds: copyObject(tournamentRounds)
  };

  if (!saveFileName) {
    saveFileName = createJsonFileName();
  }

  const filename = saveFileName;
  const json = JSON.stringify(data, null, 2);
  const file = new File(
    [json],
    filename,
    { type: "application/json" }
  );

  if (
    navigator.share &&
    navigator.canShare &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        files: [file],
        title: "遊戲紀錄 JSON"
      });

      if (storageStatus) {
        storageStatus.textContent =
          "已開啟分享選單，請選擇「儲存到檔案」。";
        storageStatus.style.color = "green";
      }

      return;
    } catch (error) {
      if (error.name === "AbortError") {
        return;
      }
    }
  }

  const blob = new Blob(
    [json],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(function () {
    URL.revokeObjectURL(url);
  }, 1000);

  if (storageStatus) {
    storageStatus.textContent =
      "JSON 已匯出；請確認瀏覽器下載的檔案。";
    storageStatus.style.color = "green";
  }
}

async function chooseSaveDirectory() {
  if (!window.showDirectoryPicker) {
    alert(
      "目前瀏覽器不支援直接將 JSON 儲存到指定資料夾。\n\n" +
      "請使用最新版 Google Chrome 或 Microsoft Edge。"
    );

    return false;
  }

  try {
    const handle = await window.showDirectoryPicker({
      mode: "readwrite"
    });

    saveDirectoryHandle = handle;

    if (storageStatus) {
      storageStatus.textContent =
        `目前儲存位置：${handle.name}`;

      storageStatus.style.color = "green";
    }

    if (gameConfig.saveResults) {
      await saveGameState();
    }

    return true;
  } catch (error) {
    if (error.name !== "AbortError") {
      console.error("選擇資料夾失敗：", error);
      alert("無法選擇資料夾。");
    }

    return false;
  }
}

// ============================================================
// 建立遊戲
// ============================================================

async function createGame() {
  if (tournamentFrozen) return;

  if (blockPendingEquipment()) return;

  const playerCount =
    parseInt(playerCountInput.value, 10);

  if (
    Number.isNaN(playerCount) ||
    playerCount < 2 ||
    playerCount > 64
  ) {
    alert("參賽人數必須為 2～64 人。");
    return;
  }

  const useTeamMode = teamModeInput.checked;
  let teamCount = 0;

  if (useTeamMode) {
    teamCount = parseInt(teamCountInput.value, 10);

    if (
      Number.isNaN(teamCount) ||
      teamCount < 2 ||
      teamCount > 32
    ) {
      alert("隊伍數必須為 2～32 隊。");
      return;
    }

    if (teamCount > playerCount) {
      alert("隊伍數不能大於參賽人數。");
      return;
    }
  }

  let lossLimit =
    parseInt(lossLimitInput.value, 10);

  if (Number.isNaN(lossLimit) || lossLimit < 1) {
    lossLimit = 1;
  }

  gameConfig = {
    equipmentDiscardMode:
      document.querySelector(
        'input[name="initialEquipmentDiscardMode"]:checked'
      )?.value || "manual",

    theme: gameThemeInput.value.trim(),
    saveResults: saveResultsInput.checked,
    teamMode: useTeamMode,
    teamEquipmentSolidarity:
      teamEquipmentSolidarityInput?.checked !== false,
    equipmentRule:
      equipmentRuleInput?.value === "unlimited"
        ? "unlimited"
        : "normal",
    eliminationMode: eliminationModeInput.value,
    lossLimit: lossLimit,
    lossEliminationUnit: readEliminationUnit("loss"),
    equipmentEliminationUnit: readEliminationUnit("equipment"),
    emptyEquipmentLimit: readPositiveInteger(emptyEquipmentLimitInput),
    eliminationPenalty:
      eliminationPenaltyInput.value.trim()
  };

  participants = [];
const randomAvatars = createRandomParticipantAvatars(playerCount);
const randomNames = createRandomParticipantNames(playerCount, randomAvatars);

  for (let i = 0; i < playerCount; i++) {
    participants.push({
      id: i + 1,
      participantKey: createParticipantKey(),
      name: randomNames[i],
      avatar: randomAvatars[i],
      initialEquipment: getInitialEquipmentForAvatar(randomAvatars[i]),
      age: createRandomParticipantAge(randomAvatars[i]),
      teamId: null,
      controlled: false,
      winRate: 33,
      wins: 0,
      losses: 0,
      ties: 0,
      roundLosses: 0,
      roundStartStats: { wins: 0, losses: 0, ties: 0 },
      eliminated: false
    });
  }

  teams = [];

  if (useTeamMode) {
    for (let i = 0; i < teamCount; i++) {
      teams.push({
        id: i + 1,
        name: `第 ${i + 1} 隊`,
        controlled: false,
        wins: 0,
        losses: 0,
        ties: 0,
        roundLosses: 0,
        eliminated: false
      });
    }

    participants.forEach(function (participant) {
      participant.teamId = teams[0].id;
    });
  }

  playerThrows = {};
  teamRepresentatives = {};
  roundNumber = 0;
  roundHistory = [];
  tournamentFrozen = false;
  document.getElementById("frozenSummaryPanel")?.classList.add("hidden");
  document.getElementById("tournamentSummaryControl")?.classList.add("hidden");
  tournamentRoundNumber = 1;
  tournamentRounds = [];
  saveFileName = createJsonFileName();

  participantSettingsPanel.classList.remove("hidden");
  operationPanel.classList.remove("hidden");
  resultPanel.classList.add("hidden");
  statsPanel.classList.remove("hidden");

  if (useTeamMode) {
    teamControlPanel.classList.remove("hidden");
  } else {
    teamControlPanel.classList.add("hidden");
  }

  renderParticipantSettings();
  renderTeamControls();
  renderOperationPanel();
  renderStats();

  saveCurrentTournamentRoundSnapshot();
  renderTournamentRoundTabs();

  if (roundManagementPanel) {
    roundManagementPanel.classList.remove("hidden");
  }

  if (nextRoundSettingsPanel) {
    nextRoundSettingsPanel.classList.add("hidden");
  }

  resultList.innerHTML = "";

if (gameConfig.saveResults) {
  if (saveDirectoryHandle) {
    await saveGameState();
  } else if (window.showDirectoryPicker) {
    const selected = await chooseSaveDirectory();

    if (!selected) {
      alert(
        "未選擇遊戲紀錄資料夾，本次遊戲不會自動儲存。"
      );
    }
  } else if (storageStatus) {
    storageStatus.textContent =
      "儲存請按「匯出 JSON 到檔案」。";
  }
}

  alert("遊戲建立完成。");
}

// ============================================================// 個別參賽者設定
// ============================================================

function renderParticipantSettings() {
  if (scenarioGameActive) return;
  participantList.innerHTML = "";

  gameConfig.equipmentDiscardMode =
    gameConfig.equipmentDiscardMode === "computer"
      ? "computer"
      : "manual";

  document
    .querySelectorAll(
  'input[name="initialEquipmentDiscardMode"], input[name="nextEquipmentDiscardMode"]'
)
    .forEach(input => {
      input.checked =
        input.value === gameConfig.equipmentDiscardMode;
    });

  const apply =
    document.getElementById("applyEquipmentToAllBtn");

  if (apply) {
    apply.disabled =
      roundNumber > 0 || hasPendingEquipment();
  }

  participants.forEach(participant => {
    ensureEquipment(participant);

    const card = element(
      "div",
      undefined,
      "participant-card" +
      (participant.eliminated ? " eliminated" : "")
    );

    const top =
      element("div", undefined, "participant-top");

    const avatar =
      element("img", undefined, "avatar");

    avatar.src =
      participant.avatar ||
      createDefaultAvatar(participant.name);

    avatar.alt = getParticipantDisplayName(participant);

    const info =
      element("div", undefined, "participant-info");

    info.appendChild(
      element("div", getParticipantDisplayName(participant), "participant-name")
    );

    info.appendChild(
      element(
        "div",
        participant.eliminated
          ? getEliminationStatusText(participant)
          : `勝 ${participant.wins}／敗 ${participant.losses}／平 ${participant.ties}`,
        "small"
      )
    );

    const avatarTools = element("div", undefined, "participant-avatar-tools");
    avatarTools.appendChild(avatar);
    top.append(avatarTools, info);
    card.appendChild(top);

    const controls =
      element("div", undefined, "participant-controls");

    function field(title, input) {
      const label = element("label");

      label.append(
        document.createTextNode(title),
        element("br"),
        input
      );

      controls.appendChild(label);
    }

    const name = element("input");
    name.type = "text";
    name.value = participant.name;

    name.addEventListener("input", () => {
      participant.name = name.value;
    });

    name.addEventListener("change", () => {
      participant.name = name.value;

      renderParticipantSettings();
      renderOperationPanel();
      renderTeamControls();
      renderStats();
    });

    field("姓名", name);

    const age = element("input");
    age.type = "number";
    age.min = "18";
    age.max = "120";
    age.step = "1";
    age.value = normalizeParticipantAge(participant.age);
    age.placeholder = "可留空";
    age.className = "participant-age-input";
    age.addEventListener("input", () => {
      participant.age = normalizeParticipantAge(age.value);
      info.querySelector(".participant-name").textContent = getParticipantDisplayName(participant);
      renderOperationPanel();
      renderTeamControls();
      renderStats();
    });
    age.addEventListener("change", async () => {
      participant.age = normalizeParticipantAge(age.value);
      age.value = participant.age;
      saveCurrentTournamentRoundSnapshot();
      await saveGameState({ snapshotSaved: true });
    });
    field("年紀", age);


    const controlled = element("input");
    controlled.type = "checkbox";
    controlled.checked = participant.controlled;

    controlled.addEventListener("change", () => {
      participant.controlled = controlled.checked;
      delete playerThrows[participant.id];

      renderParticipantSettings();
      renderOperationPanel();
    });

    field("玩家控制", controlled);

    const rate = element("input");
    rate.type = "number";
    rate.min = "0";
    rate.max = "100";
    rate.step = "1";
    rate.value = participant.winRate;
    rate.disabled = participant.controlled;

    rate.addEventListener("change", () => {
      participant.winRate =
        normalizeConfiguredWinRate(rate.value);

      rate.value = participant.winRate;
    });

    field("電腦勝率（%）", rate);

    if (gameConfig.teamMode) {
      const select = element("select");

      teams.forEach(team => {
        const option = element("option", team.name);
        option.value = team.id;
        select.appendChild(option);
      });

      select.value = participant.teamId;

      select.addEventListener("change", () => {
        participant.teamId = Number(select.value);

        renderTeamControls();
        renderOperationPanel();
        renderStats();
      });

      field("隊伍", select);
    }

    const file = element("input");
    file.type = "file";
    file.accept = "image/*";

    file.addEventListener("change", () => {
      if (!file.files[0]) return;

      const reader = new FileReader();

      reader.onload = async event => {
        try {
          const avatar = await editParticipantAvatar(event.target.result, participant.name);
          if (!avatar) return;
          participant.avatar = avatar.avatar;
          participant.stageImage = avatar.stageImage;
          participant.onStage = avatar.onStage;
          renderParticipantSettings();
          renderOperationPanel();
          renderTeamControls();
          saveCurrentTournamentRoundSnapshot();
          await saveGameState({ snapshotSaved: true });
        } catch (error) {
          alert(error.message || "無法處理頭貼，請重新選擇圖片。");
        } finally {
          file.value = "";
        }
      };
      reader.onerror = () => {
        file.value = "";
        alert("無法讀取圖片，請重新選擇檔案。");
      };

      reader.readAsDataURL(file.files[0]);
    });

    file.hidden = true;
    const urlControls = element("div", undefined, "avatar-url-controls");
    const avatarUrl = element("input");
    avatarUrl.type = "url";
    avatarUrl.placeholder = "https://example.com/avatar.jpg";
    avatarUrl.setAttribute("aria-label", "頭像圖片網址");
    avatarUrl.value = /^https?:\/\//i.test(participant.avatar || "")
      ? participant.avatar : "";
    const urlStageLabel = element("label", undefined, "avatar-url-stage checkbox-setting");
    const urlStageToggle = element("input");
    urlStageToggle.type = "checkbox";
    urlStageToggle.checked = participant.onStage === true;
    urlStageLabel.append(urlStageToggle, document.createTextNode("on stage（在舞台顯示原圖）"));
    const applyUrl = element("button", "使用網址");
    applyUrl.type = "button";
    const urlStatus = element("span", "", "small");
    urlStatus.setAttribute("role", "status");
    async function applyAvatarUrl() {
      if (applyUrl.disabled) return;
      let url;
      try {
        url = new URL(avatarUrl.value.trim());
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
          throw new Error("invalid URL");
        }
      } catch {
        urlStatus.textContent = "請輸入有效的 HTTP／HTTPS 圖片網址。";
        avatarUrl.focus();
        return;
      }
      applyUrl.disabled = true;
      avatarUrl.disabled = true;
      urlStageToggle.disabled = true;
      urlStatus.textContent = "正在載入圖片…";
      try {
        await new Promise((resolve, reject) => {
          const image = new Image();
          const timer = setTimeout(() => finish(new Error("圖片載入逾時，請確認網址或稍後再試。")), 15000);
          function finish(error) {
            clearTimeout(timer);
            image.onload = image.onerror = null;
            if (error) reject(error);
            else resolve();
          }
          image.onload = () => finish(image.naturalWidth ? null : new Error("網址未提供有效圖片。"));
          image.onerror = () => finish(new Error("無法載入圖片，請使用可公開存取的圖片直連網址。"));
          image.src = url.href;
        });
        participant.avatar = url.href;
        participant.stageImage = urlStageToggle.checked ? url.href : "";
        participant.onStage = urlStageToggle.checked;
        renderParticipantSettings();
        renderOperationPanel();
        renderTeamControls();
        saveCurrentTournamentRoundSnapshot();
        await saveGameState({ snapshotSaved: true });
      } catch (error) {
        urlStatus.textContent = error.message || "無法載入圖片，請確認網址。";
      } finally {
        applyUrl.disabled = false;
        avatarUrl.disabled = false;
        urlStageToggle.disabled = false;
      }
    }
    applyUrl.addEventListener("click", applyAvatarUrl);
    avatarUrl.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        void applyAvatarUrl();
      }
    });
    urlControls.append(avatarUrl, applyUrl, urlStageLabel, urlStatus);
    const sourcePicker = element("details", undefined, "avatar-source-picker");
    const sourceSummary = element("summary", "選擇圖片");
    const sourceOptions = element("div", undefined, "avatar-source-options");
    const uploadOption = element("button", "上傳檔案");
    uploadOption.type = "button";
    uploadOption.addEventListener("click", () => {
      sourcePicker.open = false;
      file.click();
    });
    const urlOption = element("button", "連結網址");
    urlOption.type = "button";
    urlOption.setAttribute("aria-expanded", "false");
    urlOption.setAttribute("aria-controls", `avatar-url-${participant.id}`);
    urlControls.id = `avatar-url-${participant.id}`;
    urlControls.classList.add("hidden");
    urlOption.addEventListener("click", () => {
      const expanded = urlControls.classList.toggle("hidden") === false;
      urlOption.setAttribute("aria-expanded", String(expanded));
      if (expanded) avatarUrl.focus();
    });
    sourcePicker.addEventListener("keydown", event => {
      if (event.key === "Escape") {
        sourcePicker.open = false;
        sourceSummary.focus();
      }
    });
    sourceOptions.append(uploadOption, urlOption, urlControls);
    sourcePicker.append(sourceSummary, sourceOptions);
    const avatarField = element("div", undefined, "avatar-source-field");
    avatarField.append(file, sourcePicker);
    avatarTools.appendChild(avatarField);

    card.appendChild(controls);
    renderEquipmentSettings(participant, card);
    participantList.appendChild(card);
  });
}

// ============================================================
// 分隊設定
// ============================================================

// Crop uploaded images once, so every avatar view uses the same centered face.
function editParticipantAvatar(source, name) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onerror = () => reject(new Error("無法讀取圖片，請選擇有效的圖片檔案。"));
    image.onload = () => {
      const size = 320;
      const baseScale = Math.max(size / image.naturalWidth, size / image.naturalHeight);
      let zoom = 1;
      let offsetX = 0;
      let offsetY = 0;
      let drag = null;
      const dialog = document.createElement("dialog");
      dialog.className = "avatar-editor";
      const title = document.createElement("h2");
      title.id = "avatar-editor-title";
      title.textContent = `調整 ${name} 的頭貼`;
      dialog.setAttribute("aria-labelledby", title.id);
      const help = document.createElement("p");
      help.textContent = "拖曳圖片或使用滑桿調整位置，讓臉對準中央十字。圓圈內是圓形頭貼顯示範圍。";
      const preview = document.createElement("div");
      preview.className = "avatar-editor__preview";
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      canvas.setAttribute("aria-label", "頭貼裁切預覽，可拖曳調整位置");
      const guide = document.createElement("div");
      guide.className = "avatar-editor__guide";
      guide.setAttribute("aria-hidden", "true");
      preview.append(canvas, guide);
      const context = canvas.getContext("2d");
      const sliders = [];
      function addSlider(labelText, min, max, step, value, update) {
        const label = document.createElement("label");
        label.textContent = labelText;
        const input = document.createElement("input");
        input.type = "range";
        input.min = min;
        input.max = max;
        input.step = step;
        input.value = value;
        input.addEventListener("input", () => {
          update(Number(input.value));
          draw();
        });
        label.appendChild(input);
        sliders.push(label);
        return input;
      }
      const zoomInput = addSlider("縮放", 1, 4, 0.01, 1, value => { zoom = value; });
      const xInput = addSlider("左右位置", -size, size, 0.1, 0, value => { offsetX = value; });
      const yInput = addSlider("上下位置", -size, size, 0.1, 0, value => { offsetY = value; });
      function draw() {
        const width = image.naturalWidth * baseScale * zoom;
        const height = image.naturalHeight * baseScale * zoom;
        const maxX = Math.max(0, (width - size) / 2);
        const maxY = Math.max(0, (height - size) / 2);
        offsetX = Math.max(-maxX, Math.min(maxX, offsetX));
        offsetY = Math.max(-maxY, Math.min(maxY, offsetY));
        xInput.min = -maxX;
        xInput.max = maxX;
        xInput.value = offsetX;
        xInput.disabled = maxX < 0.1;
        yInput.min = -maxY;
        yInput.max = maxY;
        yInput.value = offsetY;
        yInput.disabled = maxY < 0.1;
        context.clearRect(0, 0, size, size);
        context.drawImage(image, (size - width) / 2 + offsetX, (size - height) / 2 + offsetY, width, height);
      }
      canvas.addEventListener("pointerdown", event => {
        if (event.button !== 0 || drag) return;
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, offsetX, offsetY };
        canvas.setPointerCapture(event.pointerId);
      });
      canvas.addEventListener("pointermove", event => {
        if (!drag || event.pointerId !== drag.id) return;
        const factor = size / canvas.getBoundingClientRect().width;
        offsetX = drag.offsetX + (event.clientX - drag.x) * factor;
        offsetY = drag.offsetY + (event.clientY - drag.y) * factor;
        draw();
      });
      canvas.addEventListener("lostpointercapture", () => { drag = null; });
      canvas.addEventListener("pointerup", () => { drag = null; });
      canvas.addEventListener("pointercancel", () => { drag = null; });
      const stageLabel = document.createElement("label");
      stageLabel.className = "checkbox-setting";
      const stageToggle = document.createElement("input");
      stageToggle.type = "checkbox";
      stageLabel.append(stageToggle, document.createTextNode("on stage（在舞台顯示原圖）"));
      const actions = document.createElement("div");
      actions.className = "avatar-editor__actions";
      function button(text, action) {
        const node = document.createElement("button");
        node.type = "button";
        node.textContent = text;
        node.addEventListener("click", action);
        actions.appendChild(node);
      }
      function finish(result) {
        dialog.close();
        dialog.remove();
        resolve(result);
      }
      button("重設", () => {
        zoom = 1;
        zoomInput.value = 1;
        offsetX = offsetY = 0;
        draw();
      });
      button("取消", () => finish(null));
      button("確認頭貼", () => {
        const output = document.createElement("canvas");
        output.width = output.height = 512;
        output.getContext("2d").drawImage(canvas, 0, 0, 512, 512);
        const stageCanvas = document.createElement("canvas");
        const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
        stageCanvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        stageCanvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        stageCanvas.getContext("2d").drawImage(image, 0, 0, stageCanvas.width, stageCanvas.height);
        finish({ avatar: output.toDataURL("image/png"), onStage: stageToggle.checked,
          stageImage: stageCanvas.toDataURL("image/webp", 0.9) });
      });
      dialog.addEventListener("cancel", event => {
        event.preventDefault();
        finish(null);
      });
      dialog.append(title, help, preview, ...sliders, stageLabel, actions);
      document.body.appendChild(dialog);
      draw();
      dialog.showModal();
    };
    image.src = source;
  });
}

function renderTeamControls() {
  teamControlList.innerHTML = "";

  if (!gameConfig.teamMode) return;

  teams.forEach(function (team) {
    const card = document.createElement("div");
    card.className = "team-control";

    const header = document.createElement("div");
    header.className = "team-control-header";

    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.value = team.name;

    nameInput.addEventListener("input", function () {
      team.name = nameInput.value;
    });

    nameInput.addEventListener("change", function () {
      team.name = nameInput.value;

      renderParticipantSettings();
      renderOperationPanel();
      renderStats();
    });

    header.appendChild(nameInput);

    const controlLabel =
      document.createElement("label");

    const checkbox =
      document.createElement("input");

    checkbox.type = "checkbox";
    checkbox.checked = team.controlled;

    checkbox.addEventListener("change", function () {
      team.controlled = checkbox.checked;
      delete playerThrows[`team-${team.id}`];

      renderTeamControls();
      renderOperationPanel();
    });

    controlLabel.appendChild(checkbox);

    controlLabel.appendChild(
      document.createTextNode(" 玩家控制")
    );

    header.appendChild(controlLabel);
    card.appendChild(header);

    const members = participants.filter(
      function (participant) {
        return participant.teamId === team.id;
      }
    );

    const memberList =
      document.createElement("div");

    memberList.className = "team-member-list";

    if (members.length === 0) {
      memberList.textContent = "尚無成員";
    } else {
      memberList.classList.add("team-member-portraits");
      members.forEach(participant => {
        const member = element("figure", undefined, "team-member-portrait");
        const name = getParticipantDisplayName(participant);
        const avatar = element("img", undefined, "team-member-avatar");
        avatar.src = participant.avatar || createDefaultAvatar(participant.name);
        avatar.alt = name;
        avatar.width = avatar.height = 48;
        avatar.addEventListener("error", () => {
          avatar.src = createDefaultAvatar(participant.name);
        }, { once: true });
        member.append(avatar, element("figcaption", name));
        memberList.appendChild(member);
      });
    }

    card.appendChild(memberList);
    teamControlList.appendChild(card);
  });
}

// ============================================================
// 同一畫面：出拳操作、出拳結果、衣物選擇
// ============================================================

function renderOperationPanel() {
  if (scenarioGameActive && activeCampaign?.reward) {
    renderCampaignReward();
    return;
  }

  participants.forEach(ensureEquipment);

  // 將原本的結果區嵌入操作區。
  if (resultPanel.parentElement !== operationPanel) {
    operationPanel.appendChild(resultPanel);
  }

  operationList.innerHTML = "";

  if (gameConfig.zenraPlayoff?.remaining) {
    renderZenraPlayoff();
  } else if (gameConfig.teamMode) {
    renderTeamOperation();
  } else {
    renderNormalOperation();
  }

  if (operationList.children.length === 2) {
    operationList.firstElementChild.after(element("span", "VS", "operation-matchup__vs"));
  }
  addStartButton();
  renderEquipmentDiscardPanel();
  if (!scenarioGameActive || !activeCampaign?.reward) renderStage();
}

function isHeadcountFrozen(participant) {
  if (
    gameConfig.eliminationMode !== "equipment" ||
    gameConfig.teamMode
  ) {
    return false;
  }

  ensureEquipment(participant);
  return participant.equipment.length === 0;
}

function isParticipantEligibleToAct(participant) {
  if (participant.eliminated || isHeadcountFrozen(participant)) {
    return false;
  }

  return true;
}

function createMatchupCard(participant, team) {
  const card = element("div", undefined, "operation-matchup__participant");
  if (team) card.appendChild(element("strong", team.name, "team-name"));
  const name = getParticipantDisplayName(participant);
  const avatar = element("img", undefined, "operation-matchup__avatar");
  avatar.src = participant.avatar || createDefaultAvatar(participant.name);
  avatar.alt = name;
  avatar.width = avatar.height = 80;
  avatar.addEventListener("error", () => {
    avatar.src = createDefaultAvatar(participant.name);
  }, { once: true });
  if (!scenarioGameActive || participant.avatar) card.appendChild(avatar);
  card.appendChild(element("strong", name, "participant-name"));
  return card;
}

function createMatchupThrowButtons(throwKey) {
  const buttons = element("div", undefined, "throw-buttons");
  buttons.dataset.throwKey = throwKey;
  for (const fist of ["rock", "paper", "scissors"]) {
    const button = createThrowButton(fist, () => {
      if (isStartRoundBlocked()) return;
      playerThrows[throwKey] = fist;
      const playerControls = operationList.querySelectorAll("[data-throw-key]");
      if ([...playerControls].every(control => playerThrows[control.dataset.throwKey])) {
        startRound();
      } else {
        for (const option of buttons.children) {
          option.setAttribute("aria-pressed", String(option === button));
        }
      }
    });
    button.setAttribute("aria-pressed", String(playerThrows[throwKey] === fist));
    buttons.appendChild(button);
  }
  return buttons;
}

function renderNormalOperation() {
  for (const participant of participants.filter(person => !person.eliminated)) {
    const card = createMatchupCard(participant);
    if (!isParticipantEligibleToAct(participant)) {
      card.appendChild(element("div", "衣物歸零，暫停出拳。", "small"));
      operationList.appendChild(card);
      continue;
    }
    const winRate = scenarioGameActive ? Number(participant.winRate.toFixed(2)) : participant.winRate;
    card.appendChild(participant.controlled
      ? createMatchupThrowButtons(participant.id)
      : element("div", `電腦將依照勝率 ${winRate}% 自動出拳`, "small"));
    operationList.appendChild(card);
  }
}

function getTeamRoundMembers(team) {
  if (team.eliminated) return [];

  const members = participants.filter(person => person.teamId === team.id && !person.eliminated);
  if (gameConfig.eliminationMode === "equipment" &&
      members.every(person => Array.isArray(person.equipment) && person.equipment.length === 0)) {
    return [];
  }
  return members;
}

function renderTeamOperation() {
  for (const team of teams) {
    const members = getTeamRoundMembers(team);
    if (!members.length) continue;

    const key = `team-${team.id}`;
    const representative = members.find(member => member.id === teamRepresentatives[key]) || members[0];
    teamRepresentatives[key] = representative.id;

    const card = createMatchupCard(representative, team);
    const label = element("label", "本回合代表", "representative-select");
    const select = element("select");
    for (const member of members) {
      const option = element("option", getParticipantDisplayName(member));
      option.value = member.id;
      select.appendChild(option);
    }
    select.value = representative.id;
    select.addEventListener("change", () => {
      teamRepresentatives[key] = Number(select.value);
      delete playerThrows[key];
      renderOperationPanel();
    });
    label.appendChild(select);
    card.append(label, team.controlled
      ? createMatchupThrowButtons(key)
      : element("div", `電腦依隊伍平均勝率 ${Number(getTeamAverageWinRate(team).toFixed(1))}% 自動出拳`, "small"));
    operationList.appendChild(card);
  }
}

// ============================================================
// 開始出拳
// ============================================================

function getRoundEndResult() {
  if (scenarioGameActive && participants[0]?.equipment?.length === 0) {
    return {
      winners: participants.slice(1).filter(person => person.equipment.length > 0).map(getParticipantDisplayName),
      losers: [getParticipantDisplayName(participants[0])],
      winnerLabel: "獲勝者", loserLabel: "淘汰者"
    };
  }
  if (gameConfig.zenraHandBefore || gameConfig.zenraPlayoff?.remaining) return null;
  if (!participants.length) return null;
  const lossReached = gameConfig.eliminationMode === "loss" && lossEliminationReached();
  const isOut = person => person.eliminated ||
    (gameConfig.eliminationMode === "loss" && !usesTeamElimination("loss") &&
      Number(person.roundLosses) >= Number(gameConfig.lossLimit)) ||
    (gameConfig.eliminationMode === "equipment" && !gameConfig.zenraPlayoff &&
      (usesTeamElimination("equipment") ? equipmentEliminationReached() && getStrippedTeamIds().has(person.teamId) :
        Array.isArray(person.equipment) && person.equipment.length === 0));
  const equipmentReached = gameConfig.eliminationMode === "equipment" && equipmentEliminationReached();
  if (gameConfig.teamMode) {
    const isTeamOut = team => team.eliminated ||
      (gameConfig.eliminationMode === "loss" && usesTeamElimination("loss") && Number(team.losses) >= Number(gameConfig.lossLimit)) ||
      !participants.some(person => person.teamId === team.id && !isOut(person));
    const winners = teams.filter(team => !isTeamOut(team));
    if (!lossReached && !equipmentReached && winners.length >= 2) return null;
    return {
      winners: winners.map(team => team.name),
      losers: !usesTeamElimination(gameConfig.eliminationMode) && ["loss", "equipment"].includes(gameConfig.eliminationMode)
        ? participants.filter(isOut).map(getParticipantDisplayName)
        : teams.filter(team => isTeamOut(team) && (team.eliminated ||
          participants.some(person => person.teamId === team.id))).map(team => team.name),
      winnerLabel: "獲勝隊伍", loserLabel: !usesTeamElimination(gameConfig.eliminationMode) &&
        ["loss", "equipment"].includes(gameConfig.eliminationMode) ? "淘汰者" : "淘汰隊伍"
    };
  }
  const winners = participants.filter(person => !isOut(person) && (gameConfig.zenraPlayoff || isParticipantEligibleToAct(person)));
  if (!lossReached && !equipmentReached && winners.length >= 2) return null;
  return {
    winners: winners.map(getParticipantDisplayName),
    losers: participants.filter(isOut).map(getParticipantDisplayName),
    winnerLabel: "獲勝者", loserLabel: "淘汰者"
  };
}

function isStartRoundBlocked() {
  return !!(tournamentFrozen || roundBusy || hasPendingEquipment() ||
    gameConfig.manualSettlementState || getRoundEndResult());
}

function startRound() {
  if (isStartRoundBlocked()) return;

  roundBusy = true;
  updateEquipmentSettlementButton();
  currentEquipmentDiscards = [];

  const button =
    document.getElementById("startRoundBtn");

  if (button) {
    button.disabled = true;
  }

  const reset =
    document.getElementById("resetCurrentRoundBtn");

  if (reset) {
    reset.disabled = true;
  }

  try {
    if (gameConfig.zenraPlayoff?.remaining) {
      startZenraPlayoff();
    } else if (gameConfig.teamMode) {
      startTeamRound();
    } else {
      startNormalRound();
    }
  } finally {
    roundBusy = false;
    renderEquipmentDiscardPanel();

    const reset =
      document.getElementById("resetCurrentRoundBtn");

    if (reset) {
      reset.disabled = false;
    }
  }
}

function startNormalRound() {
  const activeParticipants =
    participants.filter(isParticipantEligibleToAct);

  if (activeParticipants.length < 2) {
    return;
  }

  for (const participant of activeParticipants) {
    if (
      participant.controlled &&
      !playerThrows[participant.id]
    ) {
      alert(`${getParticipantDisplayName(participant)} 尚未選擇出拳。`);
      return;
    }
  }

  beginZenraHand();
  roundNumber++;

  const throws = generateCrossThrows(activeParticipants, playerThrows);

  const results = calculateNormalResults(
    activeParticipants,
    throws
  );

  const newlyEliminated =
    applyNormalResults(results);

  renderNormalResults(
    activeParticipants,
    throws,
    results,
    newlyEliminated
  );

  playerThrows = {};

  saveRoundToHistory({
    mode: "normal",
    round: roundNumber,
    throws: copyObject(throws),
    results: copyObject(results),
    eliminated: newlyEliminated.map(
      participant => participant.id
    )
  });

  currentEquipmentDiscards.forEach(
    appendEquipmentDiscardMessage
  );

  renderParticipantSettings();
  renderOperationPanel();
  renderStats();
  animateStage(activeParticipants.map(p => p.id), "glow");
}

function computerFistAgainst(
  opponentFist,
  selfRate,
  opponentRate = 50
) {
  const outcome = getCrossDesiredOutcome(
    selfRate,
    opponentRate
  );

  return fistForOutcome(opponentFist, outcome);
}

function fistForOutcome(opponentFist, outcome) {
  if (outcome === "tie") {
    return opponentFist;
  }

  if (outcome === "win") {
    if (opponentFist === "rock") return "paper";
    if (opponentFist === "paper") return "scissors";
    return "rock";
  }

  if (opponentFist === "rock") return "scissors";
  if (opponentFist === "paper") return "rock";

  return "paper";
}

// ============================================================
// 個人勝負判定
// ============================================================

function calculateNormalResults(
  activeParticipants,
  throws
) {
  const fistTypes = new Set(
    activeParticipants.map(function (participant) {
      return throws[participant.id];
    })
  );

  const results = {};

  if (
    fistTypes.size === 1 ||
    fistTypes.size === 3
  ) {
    activeParticipants.forEach(function (participant) {
      results[participant.id] = "tie";
    });

    return results;
  }

  const fists = Array.from(fistTypes);
  let winningFist = "";

  if (
    fists.includes("rock") &&
    fists.includes("scissors")
  ) {
    winningFist = "rock";
  } else if (
    fists.includes("scissors") &&
    fists.includes("paper")
  ) {
    winningFist = "scissors";
  } else {
    winningFist = "paper";
  }

  activeParticipants.forEach(function (participant) {
    results[participant.id] =
      throws[participant.id] === winningFist
        ? "win"
        : "loss";
  });

  return results;
}

function applyNormalResults(results) {
  const newlyEliminated = [];

  participants.forEach(function (participant) {
    if (participant.eliminated) return;

    const result = results[participant.id];

    if (!result) return;

    if (result === "win") {
      participant.wins++;
    } else if (result === "loss") {
      participant.losses++;
      participant.roundLosses = (Number(participant.roundLosses) || 0) + 1;
      handleEquipmentLoss(participant);
    } else {
      participant.ties++;
    }

    if (
      !gameConfig.teamMode &&
      gameConfig.eliminationMode === "loss" &&
      !participant.eliminated &&
      participant.roundLosses >= gameConfig.lossLimit
    ) {
      markParticipantEliminated(participant);
      newlyEliminated.push(participant);
    }
  });

  newlyEliminated.push(...eliminateFullyStrippedParticipants());

  return newlyEliminated;
}

function eliminateFullyStrippedParticipants() {
  if (scenarioGameActive && participants[0]?.eliminated) return [];
  if (gameConfig.eliminationMode !== "equipment" || gameConfig.zenraHandBefore || gameConfig.zenraPlayoff) return [];
  participants.forEach(ensureEquipment);
  if (!equipmentEliminationReached()) return [];
  const teamIds = getStrippedTeamIds();
  const eliminated = participants.filter(person => !person.eliminated &&
    (usesTeamElimination("equipment") ? teamIds.has(person.teamId) : person.equipment.length === 0));
  eliminated.forEach(person => {
    markParticipantEliminated(person);
    if (usesTeamElimination("equipment")) {
      person.pendingEquipmentLoss = false;
      person.pendingEquipmentDiscards = 0;
      person.pendingEquipmentSettlement = false;
    }
  });
  if (usesTeamElimination("equipment")) {
    teams.filter(team => teamIds.has(team.id)).forEach(team => { team.eliminated = true; });
  }
  return eliminated;
}

function getZenraUnits() {
  return usesTeamElimination("equipment") ? teams : participants;
}

function getZenraZeroIds() {
  return usesTeamElimination("equipment") ? [...getStrippedTeamIds()] :
    participants.filter(person => person.equipment?.length === 0).map(person => person.id);
}

function beginZenraHand() {
  if (gameConfig.eliminationMode === "equipment") {
    gameConfig.zenraHandBefore = getZenraZeroIds();
  }
}

function beginZenraPlayoff(candidates, limit) {
  gameConfig.zenraPlayoff = { candidates, eliminated: [], remaining: limit, includesAllZeroUnits: true };
}

function restoreZenraPlayoff() {
  const playoff = gameConfig.zenraPlayoff;
  if (!playoff?.remaining || playoff.includesAllZeroUnits) return;

  const zeroIds = getZenraZeroIds();
  const limit = readPositiveInteger({ value: gameConfig.emptyEquipmentLimit });
  if (zeroIds.length > limit) beginZenraPlayoff(zeroIds, limit);
}

function resolveZenraHand() {
  if (scenarioGameActive && participants[0]?.equipment?.length === 0) {
    if (participants[0].eliminated) return;
    markParticipantEliminated(participants[0]);
    delete gameConfig.zenraHandBefore;
    for (const person of participants) {
      person.pendingEquipmentLoss = false;
      person.pendingEquipmentDiscards = 0;
      person.pendingEquipmentSettlement = false;
    }
    const history = roundHistory[roundHistory.length - 1];
    if (history) recordZenraEliminations(history, [participants[0]]);
    return;
  }
  if (!gameConfig.zenraHandBefore || hasPendingEquipment()) return;
  delete gameConfig.zenraHandBefore;

  const zeroIds = getZenraZeroIds();
  const limit = readPositiveInteger({ value: gameConfig.emptyEquipmentLimit });

  if (zeroIds.length > limit) {
    beginZenraPlayoff(zeroIds, limit);
    return;
  }

  const history = roundHistory[roundHistory.length - 1];
  const eliminated = eliminateFullyStrippedParticipants();
  if (history && eliminated.length) {
    recordZenraEliminations(history, eliminated);
  }
}

function recordZenraEliminations(history, eliminated) {
  history.eliminated = [...new Set([...(history.eliminated || []), ...eliminated.map(person => person.id)])];
  if (usesTeamElimination("equipment")) {
    history.eliminatedTeams = [...new Set(eliminated.map(person => person.teamId))];
  }
  history.eliminationPenalty = gameConfig.eliminationPenalty || "";
  history.penalty = history.eliminationPenalty;
}

function getZenraPlayoffEntries() {
  return getZenraUnits().filter(unit => gameConfig.zenraPlayoff.candidates.includes(unit.id));
}

function renderZenraPlayoff() {
  const playoff = gameConfig.zenraPlayoff;
  const unit = usesTeamElimination("equipment") ? "隊" : "人";
  operationList.appendChild(element("div", `ZENRA 加賽｜剩餘淘汰名額：${playoff.remaining} ${unit}`));
  for (const entry of getZenraPlayoffEntries()) {
    const card = element("div", undefined, "operation-card");
    card.appendChild(element("strong", entry.name));
    if (entry.controlled) {
      card.appendChild(createMatchupThrowButtons(entry.id));
    } else {
      card.appendChild(element("div", "電腦自動出拳", "small"));
    }
    operationList.appendChild(card);
  }
}

function startZenraPlayoff() {
  const playoff = gameConfig.zenraPlayoff;
  const byTeam = usesTeamElimination("equipment");
  const entries = getZenraPlayoffEntries();
  for (const entry of entries) {
    if (entry.controlled && !playerThrows[entry.id]) {
      alert(`${entry.name} 尚未選擇出拳。`);
      return;
    }
  }

  const throws = generateCrossThrows(byTeam
    ? entries.map(team => ({ ...team, winRate: getTeamAverageWinRate(team) }))
    : entries, playerThrows);
  const results = calculateNormalResults(entries, throws);
  const losers = entries.filter(entry => results[entry.id] === "loss").map(entry => entry.id);
  if (losers.length > playoff.remaining) {
    playoff.candidates = losers;
  } else if (losers.length) {
    playoff.eliminated.push(...losers);
    playoff.remaining -= losers.length;
    playoff.candidates = entries.filter(entry => results[entry.id] === "win").map(entry => entry.id);
  }

  const eliminated = [];
  if (!playoff.remaining) {
    for (const entry of getZenraUnits()) {
      if (!playoff.eliminated.includes(entry.id)) continue;
      if (byTeam) {
        entry.eliminated = true;
        eliminated.push(...participants.filter(person => person.teamId === entry.id));
      } else {
        eliminated.push(entry);
      }
    }
    eliminated.forEach(markParticipantEliminated);
  }

  roundNumber++;
  playerThrows = {};
  resultList.innerHTML = "";
  resultPanel.classList.remove("hidden");
  for (const entry of entries) {
    const outcome = { win: "勝", loss: "敗", tie: "平手" }[results[entry.id]];
    resultList.appendChild(element("div", `${entry.name} ${fistEmoji(throws[entry.id])} ${outcome}`));
  }
  if (playoff.remaining) {
    resultList.appendChild(element("div", losers.length ? "剩餘名額繼續加賽。" : "平手，請再猜一次。"));
  }

  const history = {
    mode: byTeam ? "team" : "normal",
    zenraPlayoff: true,
    round: roundNumber,
    throws,
    results,
    representatives: byTeam ? copyObject(teamRepresentatives) : undefined
  };
  if (eliminated.length) recordZenraEliminations(history, eliminated);
  saveRoundToHistory(history);
  renderParticipantSettings();
  renderOperationPanel();
  renderStats();
}

function renderNormalResults(
  activeParticipants,
  throws,
  results,
  newlyEliminated,
  handNumber = roundNumber
) {
  resultPanel.classList.remove("hidden");
  resultList.innerHTML = "";

  const roundTitle = document.createElement("h3");
  roundTitle.textContent = `第 ${handNumber} 次出拳`;
  resultList.appendChild(roundTitle);

  activeParticipants.forEach(function (participant) {
    const result = results[participant.id];

    const card = document.createElement("div");

    card.className =
      "result-card " +
      (
        result === "win"
          ? "result-win"
          : result === "loss"
            ? "result-loss"
            : "result-tie"
      );

    const avatar = document.createElement("img");
    avatar.className = "operation-avatar";

    avatar.src =
      participant.avatar ||
      createDefaultAvatar(participant.name);

    avatar.alt = getParticipantDisplayName(participant);

    const fist = document.createElement("div");
    fist.className = "result-fist";
    fist.textContent = fistEmoji(throws[participant.id]);

    const info = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = getParticipantDisplayName(participant);
    name.className = "participant-name";

    const status = document.createElement("div");

    status.className =
      result === "win"
        ? "status-win"
        : result === "loss"
          ? "status-loss"
          : "status-tie";

    status.textContent =
      result === "win"
        ? "勝"
        : result === "loss"
          ? "敗"
          : "平手";

    info.appendChild(name);
    info.appendChild(status);

    if (!scenarioGameActive || participant.avatar) card.appendChild(avatar);
    card.appendChild(fist);
    card.appendChild(info);

    resultList.appendChild(card);
  });

  if (newlyEliminated.length > 0) {
    const eliminatedBox =
      document.createElement("div");

    eliminatedBox.className = "danger round-elimination-notice";
eliminatedBox.style.cssText =
  "display:inline-block; margin-top:15px; margin-right:12px; vertical-align:middle;";

    eliminatedBox.textContent =
      "淘汰者：" +
      newlyEliminated.map(function (participant) {
        return getParticipantDisplayName(participant);
      }).join("、");

    resultList.appendChild(eliminatedBox);

    if (gameConfig.eliminationPenalty) {
      const penalty = document.createElement("div");
      penalty.style.cssText =
  "display:inline-block; margin-top:15px; vertical-align:middle;";

      penalty.textContent =
        `（${gameConfig.eliminationPenalty}）`;

      resultList.appendChild(penalty);
    }
  }
}

// ============================================================
// 隊伍出拳與勝負判定
// ============================================================

function startTeamRound() {
  const activeTeams = teams.filter(team => getTeamRoundMembers(team).length > 0);

  if (activeTeams.length < 2) {
    return;
  }

  const manual = {};

  for (const team of activeTeams) {
    const representative =
      teamRepresentatives[`team-${team.id}`];

    if (
      !participants.some(participant => {
        return (
          participant.id === representative &&
          participant.teamId === team.id &&
          !participant.eliminated
        );
      })
    ) {
      alert(`${team.name} 尚未選擇本回合代表。`);
      return;
    }

    manual[team.id] =
      playerThrows[`team-${team.id}`];

    if (team.controlled && !manual[team.id]) {
      alert(`${team.name} 尚未選擇出拳。`);
      return;
    }
  }

  beginZenraHand();
  roundNumber++;

  const throws = generateCrossThrows(
    activeTeams.map(team => ({
      ...team,
      winRate: getTeamAverageWinRate(team)
    })),
    manual
  );

  const results =
    calculateTeamResults(activeTeams, throws);

  const eliminationResult =
    applyTeamResults(activeTeams, results);

  renderTeamResults(
    activeTeams,
    throws,
    results,
    eliminationResult
  );

  playerThrows = {};
  const representatives = copyObject(teamRepresentatives);

  saveRoundToHistory({
    mode: "team",
    round: roundNumber,
    throws: copyObject(throws),
    results: copyObject(results),

    representatives,

    eliminatedTeams:
      eliminationResult.eliminatedTeams.map(
        team => team.id
      ),

    eliminatedParticipants:
      eliminationResult.eliminatedParticipants.map(
        participant => participant.id
      )
  });

  currentEquipmentDiscards.forEach(
    appendEquipmentDiscardMessage
  );

  renderParticipantSettings();
  renderTeamControls();
  renderOperationPanel();
  renderStats();
  animateStage(activeTeams.map(t => representatives[`team-${t.id}`]), "glow");
}

function calculateTeamResults(activeTeams, throws) {
  const fistTypes = new Set(
    activeTeams.map(function (team) {
      return throws[team.id];
    })
  );

  const results = {};

  if (
    fistTypes.size === 1 ||
    fistTypes.size === 3
  ) {
    activeTeams.forEach(function (team) {
      results[team.id] = "tie";
    });

    return results;
  }

  const fists = Array.from(fistTypes);
  let winningFist = "";

  if (
    fists.includes("rock") &&
    fists.includes("scissors")
  ) {
    winningFist = "rock";
  } else if (
    fists.includes("scissors") &&    fists.includes("paper")
  ) {
    winningFist = "scissors";
  } else {
    winningFist = "paper";
  }

  activeTeams.forEach(function (team) {
    results[team.id] =
      throws[team.id] === winningFist
        ? "win"
        : "loss";
  });

  return results;
}

function applyTeamResults(activeTeams, results) {
  const eliminatedTeams = [];
  const eliminatedParticipants = [];

  activeTeams.forEach(function (team) {
    const result = results[team.id];

    if (result === "win") {
      team.wins++;
    } else if (result === "loss") {
      team.losses++;
    } else {
      team.ties++;
    }

    const representativeId =
      teamRepresentatives[`team-${team.id}`];

    const representative = participants.find(
      function (participant) {
        return participant.id === representativeId;
      }
    );

    if (
      representative &&
      !representative.eliminated
    ) {
      if (result === "win") {
        representative.wins++;
      } else if (result === "loss") {
        representative.losses++;
        representative.roundLosses = (Number(representative.roundLosses) || 0) + 1;

        if (gameConfig.teamEquipmentSolidarity !== false) {
          participants
            .filter(participant => participant.teamId === team.id && !participant.eliminated)
            .forEach(handleEquipmentLoss);
        } else {
          handleEquipmentLoss(representative);
        }
      } else {
        representative.ties++;
      }
    }

    if (
      gameConfig.teamMode &&
      gameConfig.eliminationMode === "loss" &&
      !team.eliminated &&
      usesTeamElimination("loss") &&
      team.losses >= gameConfig.lossLimit
    ) {
      team.eliminated = true;
      eliminatedTeams.push(team);

      participants.forEach(function (participant) {
        if (
          participant.teamId === team.id &&
          !participant.eliminated
        ) {
          markParticipantEliminated(participant);
          eliminatedParticipants.push(participant);
        }
      });
    }
  });

  if (gameConfig.eliminationMode === "loss" && !usesTeamElimination("loss")) {
    participants.filter(person => !person.eliminated && person.roundLosses >= gameConfig.lossLimit).forEach(person => {
      markParticipantEliminated(person);
      eliminatedParticipants.push(person);
    });
  }

  eliminatedParticipants.push(...eliminateFullyStrippedParticipants());

  teams.filter(team => team.eliminated && !eliminatedTeams.includes(team) && activeTeams.includes(team)).forEach(team => eliminatedTeams.push(team));

  return {
    eliminatedTeams: eliminatedTeams,
    eliminatedParticipants: eliminatedParticipants
  };
}

function renderTeamResults(
  activeTeams,
  throws,
  results,
  eliminationResult
) {
  resultPanel.classList.remove("hidden");
  resultList.innerHTML = "";

  const roundTitle = document.createElement("h3");
  roundTitle.textContent = `第 ${roundNumber} 次出拳`;
  resultList.appendChild(roundTitle);

  activeTeams.forEach(function (team) {
    const result = results[team.id];

    const representativeId =
      teamRepresentatives[`team-${team.id}`];

    const representative = participants.find(
      function (participant) {
        return participant.id === representativeId;
      }
    );

    const card = document.createElement("div");

    card.className =
      "result-card " +
      (
        result === "win"
          ? "result-win"
          : result === "loss"
            ? "result-loss"
            : "result-tie"
      );

    const fist = document.createElement("div");
    fist.className = "result-fist";
    fist.textContent = fistEmoji(throws[team.id]);

    const info = document.createElement("div");
    const title = document.createElement("strong");
    title.className = "team-name";

    title.textContent = representative
      ? `${team.name}｜${getParticipantDisplayName(representative)}`
      : team.name;

    const status = document.createElement("div");

    status.className =
      result === "win"
        ? "status-win"
        : result === "loss"
          ? "status-loss"
          : "status-tie";

    status.textContent =
      result === "win"
        ? "勝"
        : result === "loss"
          ? "敗"
          : "平手";

    info.appendChild(title);
    info.appendChild(status);

    card.appendChild(fist);
    card.appendChild(info);
    resultList.appendChild(card);
  });

  if (eliminationResult.eliminatedTeams.length > 0) {
    const eliminatedBox =
      document.createElement("div");

    eliminatedBox.className = "danger round-elimination-notice";
    eliminatedBox.style.marginTop = "15px";

    eliminatedBox.textContent =
      "淘汰隊伍：" +
      eliminationResult.eliminatedTeams.map(
        function (team) {
          return team.name;
        }
      ).join("、");

    resultList.appendChild(eliminatedBox);

    if (gameConfig.eliminationPenalty) {
      const penalty = document.createElement("div");
      penalty.style.marginTop = "15px";

      penalty.textContent =
        `（${gameConfig.eliminationPenalty}）`;

      resultList.appendChild(penalty);
    }
  }
}

// ============================================================
// 統計
// ============================================================

function renderStats() {
  statsList.innerHTML = "";

  if (gameConfig.teamMode) {
    renderTeamStats();
  } else {
    renderParticipantStats();
  }

  const summaryControl = document.getElementById("tournamentSummaryControl");
  if (summaryControl) {
    summaryControl.classList.toggle(
      "hidden",
      tournamentFrozen || (roundNumber < 1 && !tournamentRounds.some(round => round.roundNumber > 0))
    );
  }
}

function getEquipmentPatternResults(participant, equipmentHistory) {
  if (
    !Array.isArray(participant.equipment) ||
    participant.equipment.length === 0
  ) {
    return [];
  }

  const history = Array.isArray(equipmentHistory)
    ? equipmentHistory
    : Array.isArray(participant.equipmentHistory)
      ? participant.equipmentHistory
      : [];

  const discarded = new Set(
    history
      .map(record => record?.equipment)
      .filter(Boolean)
  );

  const results = [];

  if (discarded.has("胸罩") && 
      (discarded.has("上衣") || discarded.has("洋裝")) 
  ) {
    results.push("露奶");
  }

  if (
    discarded.has("內褲") &&
    (discarded.has("裙子") || discarded.has("褲子") || discarded.has("洋裝"))
  ) {
    results.push("露下體");
  }

  return results;
}

function getAccumulatedEquipmentHistory(
  participant,
  throughTournamentRound = tournamentRoundNumber
) {
  const participantKey =
    participant.participantKey || `legacy:${participant.name}`;
  const cutoff = Number(throughTournamentRound);
  const historyRecords = [];
  const seen = new Set();

  function addParticipantHistory(
    historyParticipant,
    tournamentRound
  ) {
    const historyKey =
      historyParticipant.participantKey ||
      `legacy:${historyParticipant.name}`;

    if (
      historyKey !== participantKey ||
      !Array.isArray(historyParticipant.equipmentHistory)
    ) {
      return;
    }

    historyParticipant.equipmentHistory.forEach((record, index) => {
      if (!record?.equipment) return;

      const uniqueKey = record.timestamp
        ? [
            "time",
            tournamentRound,
            record.timestamp,
            record.round,
            record.equipment
          ].join(":")
        : [
            "legacy",
            tournamentRound,
            record.round,
            record.participantId,
            record.equipment,
            index
          ].join(":");

      if (seen.has(uniqueKey)) return;

      seen.add(uniqueKey);
      historyRecords.push(record);
    });
  }

  tournamentRounds.forEach(snapshot => {
    const snapshotRound =
      Number(snapshot.tournamentRoundNumber);

    if (
      Number.isFinite(cutoff) &&
      snapshotRound > cutoff
    ) {
      return;
    }

    (snapshot.participants || []).forEach(historyParticipant => {
      addParticipantHistory(
        historyParticipant,
        snapshot.tournamentRoundNumber
      );
    });
  });

  if (
    !Number.isFinite(cutoff) ||
    Number(tournamentRoundNumber) <= cutoff
  ) {
    participants.forEach(historyParticipant => {
      addParticipantHistory(
        historyParticipant,
        tournamentRoundNumber
      );
    });
  }

  return historyRecords;
}

function getParticipantResultLines(
  participant,
  penalty,
  equipmentHistory
) {
  const lines = [];

  if (participant.eliminated) {
    lines.push("淘汰！");
  }

  if (Array.isArray(participant.equipment)) {
    if (participant.equipment.length === 0) {
      lines.push(
        isHeadcountFrozen(participant)
          ? "脫光全裸"
          : "脫光全裸"
      );
    }

  }

  if (participant.eliminated && penalty) {
    lines.push(penalty);
  }

  if (
    participant.pendingEquipmentLoss &&
    participant.equipment?.length > 0
  ) {
    lines.push("剩餘衣物");
  }

  return lines;
}

function freezeAndSummarizeTournament() {
  if (tournamentFrozen) return;
  if (!window.confirm("統整全部回合的參賽者結果後，遊戲將凍結，不能再操作。確定繼續？")) {
    return;
  }

  saveCurrentTournamentRoundSnapshot();

  const aggregateByParticipant = new Map();

  const output = tournamentRounds.map(snapshot => {
    const title = getTournamentRoundDisplayName(snapshot);
    const roundParticipants = snapshot.participants || [];

    const participantLines = roundParticipants.map(participant => {
      const roundStats = getSnapshotParticipantRoundStats(
        snapshot,
        participant
      );

      const key = participant.participantKey ||
        `legacy:${participant.name}`;

      let aggregate = aggregateByParticipant.get(key);

      if (!aggregate) {
        aggregate = {
          name: participant.name,
          wins: 0,
          losses: 0,
          ties: 0,
          latestSnapshot: null,
          latestParticipant: null,
          latestPenalty: ""
        };

        aggregateByParticipant.set(key, aggregate);
      }

      aggregate.name = participant.name || aggregate.name;
      aggregate.wins += roundStats.wins;
      aggregate.losses += roundStats.losses;
      aggregate.ties += roundStats.ties;
      aggregate.latestSnapshot = snapshot;
      aggregate.latestParticipant = participant;
      aggregate.latestPenalty =
        snapshot.gameConfig?.eliminationPenalty || "";


      return getRoundParticipantSummaryLines(snapshot, participant).join("\n");
    });

    return [`【${title}】`, ...participantLines].join("\n\n");
  }).join("\n\n");

  const totals = Array.from(aggregateByParticipant.values()).map(aggregate => {
    const finalStatus = getParticipantResultLines(
      aggregate.latestParticipant,
      aggregate.latestPenalty,
      getAccumulatedEquipmentHistory(
        aggregate.latestParticipant,
        aggregate.latestSnapshot?.tournamentRoundNumber
      )
    );
    const rate = calculateActualWinRate(aggregate);
    return [
      getParticipantDisplayName(aggregate.latestParticipant),
      `總勝 ${aggregate.wins}／總敗 ${aggregate.losses}／總平 ${aggregate.ties}`,
      `實際勝率 ${rate}`,
      `最終結果：${finalStatus.join("、") || "—"}`
    ].join("\t");
  });

  const summaryOutput = document.getElementById("frozenSummaryOutput");
  if (summaryOutput) {
    summaryOutput.textContent = [
      "【全部回合參賽者總彙整】",
      ...totals,
      "",
      output
    ].join("\n");
  }

  const summaryPanel = document.getElementById("frozenSummaryPanel");
  if (summaryPanel) {
    summaryPanel.classList.remove("hidden");
    summaryPanel.open = true;
  }
  tournamentFrozen = true;
  document.getElementById("tournamentSummaryControl")?.classList.add("hidden");

  document.querySelectorAll("button, input, select, textarea").forEach(control => {
    if (!["frozenSummaryOutput", "gameModeToggle"].includes(control.id) && !control.closest("#scenarioSetup")) {
      control.disabled = true;
    }
  });

  summaryPanel?.scrollIntoView({ block: "nearest" });
}

function getRoundParticipantSummaryLines(snapshot, participant) {
  const id = String(participant.id);
  const teamId = participant.teamId == null ? null : String(participant.teamId);
  const events = [];
  const recordedDiscards = new Set();
  let nonTieHands = 0;
  let hasThrowResults = false;
  let hasEliminationRecord = false;

  for (const record of snapshot.roundHistory || []) {
    const parts = [];
    const throwKey = record.mode === "team"
      ? Object.keys(record.representatives || {}).find(key => String(record.representatives[key]) === id)?.replace(/^team-/, "")
      : id;
    if (throwKey !== undefined) {
      const result = record.results?.[throwKey];
      const fist = record.throws?.[throwKey];
      if (result === "tie" || result === "win" || result === "loss") hasThrowResults = true;
      if (result === "win" || result === "loss") {
        nonTieHands++;
        parts.push(`${fist ? `出${fistName(fist)}` : "出拳未記錄"}（${result === "win" ? "勝" : "敗"}）`);
      }
    }

    for (const discard of record.equipmentDiscards || []) {
      const matchesParticipant = discard.participantId != null
        ? String(discard.participantId) === id
        : discard.participantKey != null && discard.participantKey === participant.participantKey;
      if (!matchesParticipant || !discard.equipment) continue;
      parts.push(`脫${discard.equipment}`);
      recordedDiscards.add(`${discard.round ?? record.round ?? ""}:${discard.equipment}`);
    }

    const eliminated = (record.eliminated || []).some(value => String(value) === id) ||
      (record.eliminatedParticipants || []).some(value => String(value) === id) ||
      (teamId !== null && (record.eliminatedTeams || []).some(value => String(value) === teamId));
    if (eliminated && !hasEliminationRecord) {
      hasEliminationRecord = true;
      const penalty = record.penalty || record.eliminationPenalty || snapshot.gameConfig?.eliminationPenalty;
      if (penalty) parts.push(`處罰：${penalty}`);
    }

    if (parts.length) {
      const label = record.round > 0 ? `第 ${record.round} 把` : "結算";
      events.push({ round: Number(record.round) || Infinity, text: `  ${label}${record.zenraPlayoff ? "（加賽）" : ""} · ${parts.join(" · ")}` });
    }
  }

  for (const discard of participant.equipmentHistory || []) {
    if (!discard.equipment || recordedDiscards.has(`${discard.round ?? ""}:${discard.equipment}`)) continue;
    const label = discard.round > 0 ? `第 ${discard.round} 把` : "衣物紀錄";
    events.push({ round: Number(discard.round) || Infinity, text: `  ${label} · 脫${discard.equipment}` });
  }
  const penalty = snapshot.gameConfig?.eliminationPenalty;
  if (!hasEliminationRecord && participant.eliminated && penalty) {
    events.push({ round: Infinity, text: `  處罰：${penalty}` });
  }

  if (!hasThrowResults) {
    const stats = getSnapshotParticipantRoundStats(snapshot, participant);
    nonTieHands = stats.wins + stats.losses;
  }
  return [`${getParticipantDisplayName(participant)} · ${nonTieHands} 把（不含和局）`,
    ...events.sort((a, b) => a.round - b.round).map(event => event.text)];
}

function getSnapshotParticipantRoundStats(snapshot, participant) {
  const totals = { wins: 0, losses: 0, ties: 0 };
  let hasHistory = false;

  (snapshot.roundHistory || []).forEach(record => {
    if (record.zenraPlayoff) return;
    let result = null;

    if (record.mode === "normal") {
      if (Object.prototype.hasOwnProperty.call(record.results || {}, participant.id)) {
        result = record.results[participant.id];
      }
    } else if (record.mode === "team") {
      const representedTeam = Object.entries(record.representatives || {})
        .find(([, participantId]) =>
          Number(participantId) === Number(participant.id)
        );

      if (representedTeam) {
        const teamId = representedTeam[0].replace(/^team-/, "");
        result = record.results?.[teamId];
      }
    }

    if (result === "win") {
      totals.wins++;
      hasHistory = true;
    } else if (result === "loss") {
      totals.losses++;
      hasHistory = true;
    } else if (result === "tie") {
      totals.ties++;
      hasHistory = true;
    }
  });

  if (hasHistory) return totals;

  const baseline = participant.roundStartStats;
  ["wins", "losses", "ties"].forEach(key => {
    const total = Number(participant[key]) || 0;
    const start = Number(baseline?.[key]);
    totals[key] = Number.isFinite(start)
      ? Math.max(0, total - start)
      : Math.max(0, total);
  });

  return totals;
}

function renderParticipantStats() {
  renderStatsTable(participants, true);
}

function renderTeamStats() {
  renderStatsTable(teams, false);

  const title = element("h3", "個人統計");
  title.style.marginTop = "25px";

  statsList.appendChild(title);
  renderStatsTable(participants, true, true);
}

function calculateActualWinRate(item) {
  const rawWins = Number(item?.wins);
  const rawLosses = Number(item?.losses);
  const wins = Number.isFinite(rawWins) ? Math.max(0, rawWins) : 0;
  const losses = Number.isFinite(rawLosses) ? Math.max(0, rawLosses) : 0;
  const total = wins + losses;

  if (total === 0) {
    return "0.0%";
  }

  return (wins / total * 100).toFixed(1) + "%";
}

// ============================================================
// 儲存 JSON
// ============================================================

let pendingGameSave = Promise.resolve();

async function saveGameState({ snapshotSaved = false } = {}) {
  if (!gameConfig.saveResults || !saveDirectoryHandle) return;

  try {
    if (!snapshotSaved) saveCurrentTournamentRoundSnapshot();

    const directory = saveDirectoryHandle;
    const filename = saveFileName ||= createJsonFileName();
    const json = JSON.stringify({
      version: "gamma",
      savedAt: new Date().toISOString(),
      gameConfig,
      participants,
      teams,
      roundNumber,
      roundHistory,
      tournamentRoundNumber,
      tournamentRounds
    }, null, 2);

    // Capture the current state immediately and write saves in the order requested.
    const save = pendingGameSave.then(async () => {
      const fileHandle = await directory.getFileHandle(filename, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(json);
      await writable.close();
    });
    pendingGameSave = save.catch(() => {});
    await save;

    if (storageStatus) {
      storageStatus.textContent = `已儲存：${filename}`;
      storageStatus.style.color = "green";
    }
  } catch (error) {
    console.error("儲存 JSON 失敗：", error);

    if (storageStatus) {
      storageStatus.textContent = "JSON 儲存失敗。";
      storageStatus.style.color = "red";
    }
  }
}

function saveRoundToHistory(roundData) {
  const eliminatedIds = [];

  if (Array.isArray(roundData.eliminated)) {
    eliminatedIds.push(...roundData.eliminated);
  }

  if (Array.isArray(roundData.eliminatedTeams)) {
    eliminatedIds.push(...roundData.eliminatedTeams);
  }

  if (Array.isArray(roundData.eliminatedParticipants)) {
    eliminatedIds.push(...roundData.eliminatedParticipants);
  }

  roundHistory.push({
    ...roundData,

    equipmentDiscards:
      copyObject(currentEquipmentDiscards),

    timestamp: new Date().toISOString(),

    penalty:
      eliminatedIds.length > 0
        ? gameConfig.eliminationPenalty
        : "",

    eliminationPenalty:
      gameConfig.eliminationPenalty
  });

  if (gameConfig.zenraHandBefore && !hasPendingEquipment()) resolveZenraHand();
  saveCurrentTournamentRoundSnapshot();
  void saveGameState({ snapshotSaved: true });
}

function createJsonFileName() {
  const now = new Date();
  const year = now.getFullYear();

  const month =
    String(now.getMonth() + 1).padStart(2, "0");

  const day =
    String(now.getDate()).padStart(2, "0");

  const hours =
    String(now.getHours()).padStart(2, "0");

  const minutes =
    String(now.getMinutes()).padStart(2, "0");

  const seconds =
    String(now.getSeconds()).padStart(2, "0");

  const milliseconds =
    String(now.getMilliseconds()).padStart(3, "0");

  return (
    `rps_${year}-${month}-${day}_` +
    `${hours}-${minutes}-${seconds}-` +
    `${milliseconds}.json`
  );
}

// ============================================================
// 匯入 JSON：兼容 Beta 舊紀錄
// ============================================================

function importGameData(event) {
  if (tournamentFrozen) {
    alert("總彙整後遊戲已凍結，不能再匯入或修改資料。");
    event.target.value = "";
    return;
  }

  if (blockPendingEquipment()) {
    event.target.value = "";
    return;
  }

  const file = event.target.files[0];

  if (!file) return;

  const reader = new FileReader();

  reader.onload = function (e) {
    try {
      const data = JSON.parse(e.target.result, avatarSaveReviver);

      if (
        !data.gameConfig ||
        !Array.isArray(data.participants)
      ) {
        alert("這不是有效的剪刀石頭布遊戲紀錄。");
        return;
      }

      saveFileName =
        file.name && file.name.toLowerCase().endsWith(".json")
          ? file.name.replace(/[\\/:*?"<>|]/g, "_")
          : createJsonFileName();

      gameConfig = data.gameConfig;
      gameConfig.stageNote = normalizeStageNote(gameConfig.stageNote);

      gameConfig.teamEquipmentSolidarity =
        gameConfig.teamEquipmentSolidarity !== false;

      gameConfig.equipmentRule =
        gameConfig.equipmentRule === "unlimited"
          ? "unlimited"
          : "normal";

      if (
        gameConfig.eliminationMode === "participant" ||
        gameConfig.eliminationMode === "team"
      ) {
        gameConfig.eliminationMode = "loss";
      }

      if (!["loss", "equipment"].includes(gameConfig.eliminationMode)) {
        gameConfig.eliminationMode = "none";
      }

      let importedLossLimit =
        parseInt(gameConfig.lossLimit, 10);

      if (
        Number.isNaN(importedLossLimit) ||
        importedLossLimit < 1
      ) {
        importedLossLimit = 1;
      }

      gameConfig.lossLimit = importedLossLimit;

      gameConfig.emptyEquipmentLimit =
        readPositiveInteger({ value: gameConfig.emptyEquipmentLimit });

      if (
        typeof gameConfig.eliminationPenalty !== "string"
      ) {
        gameConfig.eliminationPenalty = "";
      }

      participants = data.participants;

      teams = Array.isArray(data.teams)
        ? data.teams
        : [];

      roundNumber = Number(data.roundNumber) || 0;

      roundHistory = Array.isArray(data.roundHistory)
        ? data.roundHistory
        : [];

      participants.forEach(function (participant, index) {
        if (participant.id == null) {
          participant.id = index + 1;
        }

        if (!participant.participantKey) {
          participant.participantKey =
            createParticipantKey();
        }

        if (typeof participant.name !== "string") {
          participant.name = `參賽者 ${index + 1}`;
        }

        participant.avatar = normalizeImportedAvatar(participant.avatar);

        participant.controlled =
          !!participant.controlled;

        let winRate =
          parseInt(participant.winRate, 10);

        if (Number.isNaN(winRate)) {
          winRate = 33;
        }

        participant.winRate =
          Math.max(0, Math.min(100, winRate));

        participant.wins =
          Number(participant.wins) || 0;

        participant.losses =
          Number(participant.losses) || 0;

        participant.ties =
          Number(participant.ties) || 0;

        participant.eliminated =
          !!participant.eliminated;

        if (participant.teamId == null) {
          participant.teamId = null;
        }
      });

      normalizeRoundLossCounters();

      teams.forEach(function (team, index) {
        if (team.id == null) {
          team.id = index + 1;
        }

        if (typeof team.name !== "string") {
          team.name = `第 ${index + 1} 隊`;
        }

        team.controlled = !!team.controlled;
        team.wins = Number(team.wins) || 0;
        team.losses = Number(team.losses) || 0;
        team.ties = Number(team.ties) || 0;
        team.eliminated = !!team.eliminated;
      });

      restoreZenraPlayoff();
      playerThrows = {};
      teamRepresentatives = {};

      if (
        Array.isArray(data.tournamentRounds) &&
        data.tournamentRounds.length > 0
      ) {
        tournamentRounds =
          copyObject(data.tournamentRounds);

        tournamentRoundNumber =
          Number(data.tournamentRoundNumber) || 1;

        tournamentRounds.forEach(function (roundItem) {
          if (
            typeof roundItem.tournamentRoundName !== "string"
          ) {
            roundItem.tournamentRoundName = "";
          }

          if (!Array.isArray(roundItem.participants)) {
            roundItem.participants = [];
          }

          roundItem.participants.forEach(
            function (participant, index) {
              participant.avatar = normalizeImportedAvatar(participant.avatar);

              if (participant.id == null) {
                participant.id = index + 1;
              }

              if (!participant.participantKey) {
                const currentMatch = participants.find(
                  function (currentParticipant) {
                    return (
                      Number(currentParticipant.id) ===
                      Number(participant.id) &&
                      currentParticipant.name ===
                      participant.name
                    );
                  }
                );

                participant.participantKey =
                  currentMatch && currentMatch.participantKey
                    ? currentMatch.participantKey
                    : createParticipantKey();
              }
            }
          );
        });
      } else {
        tournamentRoundNumber = 1;
        tournamentRounds = [];
        saveCurrentTournamentRoundSnapshot();
      }

      gameThemeInput.value =
        gameConfig.theme || "";

      saveResultsInput.checked =
        !!gameConfig.saveResults;

      if (teamEquipmentSolidarityInput) {
        teamEquipmentSolidarityInput.checked =
          gameConfig.teamEquipmentSolidarity;
      }

      if (equipmentRuleInput) {
        equipmentRuleInput.value =
          gameConfig.equipmentRule;
      }

      playerCountInput.value =
        participants.length;

      teamModeInput.checked =
        !!gameConfig.teamMode;

      teamSettings.classList.toggle(
        "hidden",
        !gameConfig.teamMode
      );

      if (gameConfig.teamMode && teams.length > 0) {
        teamCountInput.value = teams.length;
      }

      eliminationModeInput.value =
        gameConfig.eliminationMode;

      emptyEquipmentLimitInput.value =
        gameConfig.emptyEquipmentLimit;

      lossLimitInput.value =
        gameConfig.lossLimit;
  restoreEliminationUnitControls();

      eliminationPenaltyInput.value =
        gameConfig.eliminationPenalty;

      updateEliminationSettingsVisibility();

      participantSettingsPanel.classList.remove("hidden");
      operationPanel.classList.remove("hidden");
      statsPanel.classList.remove("hidden");

      if (gameConfig.teamMode) {
        teamControlPanel.classList.remove("hidden");
      } else {
        teamControlPanel.classList.add("hidden");
      }

      resultPanel.classList.add("hidden");
      resultList.innerHTML = "";

      if (roundManagementPanel) {
        roundManagementPanel.classList.remove("hidden");
      }

      if (nextRoundSettingsPanel) {
        nextRoundSettingsPanel.classList.add("hidden");
      }

      renderParticipantSettings();
      renderTeamControls();
      renderOperationPanel();
      renderStats();
      renderTournamentRoundTabs();

      alert("遊戲紀錄匯入完成。");
    } catch (error) {
      console.error("匯入 JSON 失敗：", error);
      alert("JSON 檔案格式錯誤，無法匯入。");
    } finally {
      event.target.value = "";
    }
  };

  reader.readAsText(file);
}

// ============================================================
// 賽事回合設定
// ============================================================

const currentRoundNameInput =
  document.getElementById("currentRoundName");

const saveCurrentRoundNameBtn =
  document.getElementById("saveCurrentRoundNameBtn");

if (saveCurrentRoundNameBtn) {
  saveCurrentRoundNameBtn.addEventListener(
    "click",
    function () {
      saveCurrentTournamentRoundName();
    }
  );
}

function createParticipantKey() {
  if (
    window.crypto &&
    typeof window.crypto.randomUUID === "function"
  ) {
    return window.crypto.randomUUID();
  }

  return (
    "participant-" +
    Date.now().toString(36) + "-" +
    Math.random().toString(36).slice(2) + "-" +
    Math.random().toString(36).slice(2)
  );
}

function ensureParticipantKeys(participantArray) {
  if (!Array.isArray(participantArray)) return;

  participantArray.forEach(function (participant) {
    if (!participant.participantKey) {
      participant.participantKey =
        createParticipantKey();
    }
  });
}

function getCurrentTournamentRound() {
  return tournamentRounds.find(function (item) {
    return (
      item.tournamentRoundNumber ===
      tournamentRoundNumber
    );
  });
}

function getTournamentRoundDisplayName(item) {
  if (!item) return "";

  const name =
    typeof item.tournamentRoundName === "string"
      ? item.tournamentRoundName.trim()
      : "";

  if (name) return name;

  const number =
    Number(item.tournamentRoundNumber) || 1;

  return `回合 ${number}`;
}

function updateCurrentRoundNameInput() {
  if (!currentRoundNameInput) return;

  const currentRound =
    getCurrentTournamentRound();

  if (!currentRound) {
    currentRoundNameInput.value = "";
    return;
  }

  currentRoundNameInput.value =
    typeof currentRound.tournamentRoundName === "string"
      ? currentRound.tournamentRoundName
      : "";
}

async function saveCurrentTournamentRoundName() {
  const currentRound =
    getCurrentTournamentRound();

  if (!currentRound) {
    alert("目前沒有可命名的回合。");
    return;
  }

  const newName = currentRoundNameInput
    ? currentRoundNameInput.value.trim()
    : "";

  currentRound.tournamentRoundName = newName;

  saveCurrentTournamentRoundSnapshot();
  renderTournamentRoundTabs();
  updateCurrentRoundNameInput();

  if (gameConfig.saveResults) {
    await saveGameState();
  }

  if (newName) {
    alert(`回合名稱已改為「${newName}」。`);
  } else {
    alert(
      "已清除自訂名稱，將暫時顯示系統回合名稱。"
    );
  }
}

function saveCurrentTournamentRoundSnapshot() {
  if (participants.length === 0) return;

  ensureParticipantKeys(participants);

  const oldSnapshot =
    getCurrentTournamentRound();

  const currentRoundName =
    oldSnapshot &&
    typeof oldSnapshot.tournamentRoundName === "string"
      ? oldSnapshot.tournamentRoundName
      : "";

  const snapshot = {
    tournamentRoundNumber: tournamentRoundNumber,
    tournamentRoundName: currentRoundName,
    gameConfig: copyObject(gameConfig),
    participants: copyObject(participants),
    teams: copyObject(teams),
    roundNumber: roundNumber,
    roundHistory: copyObject(roundHistory)
  };

  const index = tournamentRounds.findIndex(
    function (item) {
      return (
        item.tournamentRoundNumber ===
        tournamentRoundNumber
      );
    }
  );

  if (index >= 0) {
    tournamentRounds[index] = snapshot;
  } else {
    tournamentRounds.push(snapshot);

    tournamentRounds.sort(function (a, b) {
      return (
        a.tournamentRoundNumber -
        b.tournamentRoundNumber
      );
    });
  }

  updateCurrentRoundNameInput();
}

function renderTournamentRoundTabs() {
  if (!roundTabs) return;

  roundTabs.innerHTML = "";

  tournamentRounds.forEach(function (item) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "round-tab";

    if (
      item.tournamentRoundNumber ===
      tournamentRoundNumber
    ) {
      button.classList.add("active");
    }

    button.textContent =
      getTournamentRoundDisplayName(item);

    button.addEventListener("click", function () {
      switchTournamentRound(
        item.tournamentRoundNumber
      );
    });

    roundTabs.appendChild(button);
  });

  updateCurrentRoundNameInput();
}

function switchTournamentRound(targetRoundNumber) {
  if (tournamentFrozen) return;
  if (blockPendingEquipment()) return;

  if (targetRoundNumber === tournamentRoundNumber) {
    updateCurrentRoundNameInput();
    return;
  }

  saveCurrentTournamentRoundSnapshot();

  const target = tournamentRounds.find(
    function (item) {
      return (
        item.tournamentRoundNumber ===
        targetRoundNumber
      );
    }
  );

  if (!target) return;

  tournamentRoundNumber =
    target.tournamentRoundNumber;

  gameConfig = copyObject(target.gameConfig);
  gameConfig.stageNote = normalizeStageNote(gameConfig.stageNote);

  gameConfig.teamEquipmentSolidarity =
    gameConfig.teamEquipmentSolidarity !== false;

  gameConfig.equipmentRule =
    gameConfig.equipmentRule === "unlimited"
      ? "unlimited"
      : "normal";

  participants = copyObject(target.participants);

  ensureParticipantKeys(participants);

  teams = copyObject(target.teams);
  roundNumber = Number(target.roundNumber) || 0;

  roundHistory =
    Array.isArray(target.roundHistory)
      ? copyObject(target.roundHistory)
      : [];

  gameConfig.emptyEquipmentLimit =
    readPositiveInteger({ value: gameConfig.emptyEquipmentLimit });
  normalizeRoundLossCounters();

  restoreZenraPlayoff();
  playerThrows = {};
  teamRepresentatives = {};

  syncTournamentRoundToInterface();

  resultPanel.classList.add("hidden");
  resultList.innerHTML = "";

  renderParticipantSettings();
  renderTeamControls();
  renderOperationPanel();
  renderStats();
  renderTournamentRoundTabs();
  updateCurrentRoundNameInput();

  if (nextRoundSettingsPanel) {
    nextRoundSettingsPanel.classList.add("hidden");
  }
}

function syncTournamentRoundToInterface() {
  gameThemeInput.value =
    gameConfig.theme || "";

  saveResultsInput.checked =
    !!gameConfig.saveResults;

  if (teamEquipmentSolidarityInput) {
    teamEquipmentSolidarityInput.checked =
      gameConfig.teamEquipmentSolidarity !== false;
  }

  if (equipmentRuleInput) {
    equipmentRuleInput.value =
      gameConfig.equipmentRule === "unlimited"
        ? "unlimited"
        : "normal";
  }

  playerCountInput.value =
    participants.length;

  teamModeInput.checked =
    !!gameConfig.teamMode;

  teamSettings.classList.toggle(    "hidden",
    !gameConfig.teamMode
  );

  if (gameConfig.teamMode && teams.length > 0) {
    teamCountInput.value = teams.length;
  }

  eliminationModeInput.value =
    gameConfig.eliminationMode || "none";

  if (emptyEquipmentLimitInput) {
    emptyEquipmentLimitInput.value =
      gameConfig.emptyEquipmentLimit || 1;
  }

  lossLimitInput.value =
    gameConfig.lossLimit || 1;
  restoreEliminationUnitControls();

  eliminationPenaltyInput.value =
    gameConfig.eliminationPenalty || "";

  updateEliminationSettingsVisibility();

  participantSettingsPanel.classList.remove("hidden");
  operationPanel.classList.remove("hidden");
  statsPanel.classList.remove("hidden");

  if (gameConfig.teamMode) {
    teamControlPanel.classList.remove("hidden");
  } else {
    teamControlPanel.classList.add("hidden");
  }

  updateCurrentRoundNameInput();
}

// ============================================================
// 新回合參賽者來源設定
// ============================================================

function updateParticipantSourceMode() {
  const createNew =
    !!createNewParticipantsInput?.checked;

  const importExisting =
    !!importExistingParticipantsInput?.checked;

  if (newParticipantSettings) {
    newParticipantSettings.classList.toggle(
      "hidden",
      !createNew
    );
  }

  if (inheritParticipantSettings) {
    inheritParticipantSettings.classList.toggle(
      "hidden",
      !importExisting
    );
  }
}

function addSourceRoundSelector(
  defaultRoundNumber = null
) {
  if (!sourceRoundList) return;

  const row = document.createElement("div");
  row.className = "source-round-row";
  row.style.marginBottom = "16px";
  row.style.padding = "12px";
  row.style.border = "1px solid #ddd";
  row.style.borderRadius = "8px";

  const top = document.createElement("div");

  const label = document.createElement("span");
  label.textContent = "來源回合：";
  label.style.marginRight = "8px";

  const select = document.createElement("select");
  select.className = "source-round-select";

  tournamentRounds.forEach(function (item) {
    const option = document.createElement("option");

    option.value =
      item.tournamentRoundNumber;

    option.textContent =
      getTournamentRoundDisplayName(item);

    select.appendChild(option);
  });

  if (
    defaultRoundNumber !== null &&
    tournamentRounds.some(function (item) {
      return (
        item.tournamentRoundNumber ===
        Number(defaultRoundNumber)
      );
    })
  ) {
    select.value = String(defaultRoundNumber);
  }

  const removeButton =
    document.createElement("button");

  removeButton.type = "button";
  removeButton.textContent = "移除此來源";
  removeButton.style.marginLeft = "8px";

  removeButton.addEventListener("click", function () {
    row.remove();
  });

  top.appendChild(label);
  top.appendChild(select);
  top.appendChild(removeButton);
  row.appendChild(top);

  const participantBox =
    document.createElement("div");

  participantBox.className =
    "source-participant-list";

  participantBox.style.marginTop = "10px";

  row.appendChild(participantBox);

  function renderSourceParticipants() {
    participantBox.innerHTML = "";

    const sourceRoundNumber =
      Number(select.value);

    const sourceRound = tournamentRounds.find(
      function (item) {
        return (
          item.tournamentRoundNumber ===
          sourceRoundNumber
        );
      }
    );

    if (!sourceRound) {
      participantBox.textContent =
        "找不到此回合資料.";
      return;
    }

    if (
      !Array.isArray(sourceRound.participants) ||
      sourceRound.participants.length === 0
    ) {
      participantBox.textContent =
        "此回合沒有參賽者。";
      return;
    }

    ensureParticipantKeys(sourceRound.participants);

    sourceRound.participants.forEach(
      function (participant) {
        const participantLabel =
          document.createElement("label");

        participantLabel.style.display = "block";
        participantLabel.style.marginBottom = "5px";

        const checkbox =
          document.createElement("input");

        checkbox.type = "checkbox";
        checkbox.className =
          "source-participant-checkbox";

        checkbox.dataset.round =
          sourceRoundNumber;

        checkbox.dataset.participantId =
          participant.id;

        checkbox.dataset.participantKey =
          participant.participantKey;

        checkbox.checked =
          !participant.eliminated;

        participantLabel.appendChild(checkbox);

        let text = ` ${getParticipantDisplayName(participant)}`;

        if (participant.eliminated) {
          text += "（淘汰）";
        }

        participantLabel.appendChild(
          document.createTextNode(text)
        );

        participantBox.appendChild(participantLabel);
      }
    );
  }

  select.addEventListener(
    "change",
    renderSourceParticipants
  );

  sourceRoundList.appendChild(row);
  renderSourceParticipants();
}

function openNextTournamentRoundSettings() {
  if (participants.length === 0) {
    alert("請先建立目前的遊戲。");
    return;
  }

  saveCurrentTournamentRoundSnapshot();

  if (!nextRoundSettingsPanel) return;

  nextRoundSettingsPanel.classList.remove("hidden");

  if (nextRoundNameInput) {
    nextRoundNameInput.value = "";
  }

if (createNewParticipantsInput) {
  createNewParticipantsInput.checked = true;
}

if (importExistingParticipantsInput) {
  importExistingParticipantsInput.checked = false;
}

  if (nextPlayerCountInput) {
    nextPlayerCountInput.value = 1
      Math.max(1, Math.min(64, participants.length));
  }

  if (sourceRoundList) {
    sourceRoundList.innerHTML = "";
    addSourceRoundSelector(tournamentRoundNumber);
  }

  if (inheritStatsInput) {
    inheritStatsInput.checked = false;
  }

  if (nextTeamModeInput) {
    nextTeamModeInput.checked =
      !!gameConfig.teamMode;
  }

  if (nextTeamCountInput) {
    nextTeamCountInput.value =
      gameConfig.teamMode
        ? Math.max(2, teams.length)
        : 2;
  }

  if (nextTeamEquipmentSolidarityInput) {
    nextTeamEquipmentSolidarityInput.checked =
      gameConfig.teamEquipmentSolidarity !== false;
  }

  if (nextEquipmentRuleInput) {
    nextEquipmentRuleInput.value =
      gameConfig.equipmentRule === "unlimited"
        ? "unlimited"
        : "normal";
  }

  if (nextEliminationModeInput) {
    nextEliminationModeInput.value =
      gameConfig.eliminationMode || "none";
  }

  if (nextLossLimitInput) {
    nextLossLimitInput.value =
      gameConfig.lossLimit || 1;
    restoreEliminationUnitControls("next");
  }

  if (nextEmptyEquipmentLimitInput) {
    nextEmptyEquipmentLimitInput.value =
      gameConfig.emptyEquipmentLimit || 1;
  }

  if (nextEliminationPenaltyInput) {
    nextEliminationPenaltyInput.value =
      gameConfig.eliminationPenalty || "";
  }

  updateParticipantSourceMode();
  updateNextTeamSettingsVisibility();
  updateNextEliminationSettingsVisibility();

  nextRoundSettingsPanel.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

function updateNextTeamSettingsVisibility() {
  if (!nextTeamModeInput || !nextTeamSettings) return;

  nextTeamSettings.classList.toggle(
    "hidden",
    !nextTeamModeInput.checked
  );
}

function updateNextEliminationSettingsVisibility() {
  if (!nextEliminationModeInput) return;

  const lossEnabled =
    nextEliminationModeInput.value === "loss";

  const equipmentEnabled =
    nextEliminationModeInput.value === "equipment";

  if (nextLossLimitBox) {
    nextLossLimitBox.classList.toggle(
      "hidden",
      !lossEnabled
    );
  }

  if (nextPenaltyBox) {
    nextPenaltyBox.classList.toggle(
      "hidden",
      !lossEnabled && !equipmentEnabled
    );
  }

  if (nextEmptyEquipmentLimitBox) {
    nextEmptyEquipmentLimitBox.classList.toggle(
      "hidden",
      !equipmentEnabled
    );
  }
}

// ============================================================
// 建立下一個賽事回合
// ============================================================

async function createNextTournamentRound() {
  if (tournamentFrozen) return;

  if (blockPendingEquipment()) return;

  if (participants.length === 0) {
    alert("目前沒有可延續的遊戲。");
    return;
  }

const createNew =
  !!createNewParticipantsInput?.checked;

const importExisting =
  !!importExistingParticipantsInput?.checked;

if (!createNew && !importExisting) {
  alert("請至少選擇一種參賽者來源。");
  return;
}

  const maxRoundNumber = tournamentRounds.reduce(
    function (max, item) {
      return Math.max(
        max,
        Number(item.tournamentRoundNumber) || 0
      );
    },
    0
  );

  const newTournamentRoundNumber =
    maxRoundNumber + 1;

  const newTournamentRoundName =
    nextRoundNameInput
      ? nextRoundNameInput.value.trim()
      : "";

let newParticipants = [];

// 建立全新參賽者
if (createNew) {
  let nextPlayerCount = parseInt(
    nextPlayerCountInput
      ? nextPlayerCountInput.value
      : 2,
    10
  );

  const minimumNewCount = importExisting ? 1 : 2;

  if (
    Number.isNaN(nextPlayerCount) ||
    nextPlayerCount < minimumNewCount ||
    nextPlayerCount > 64
  ) {
    alert(
      importExisting
        ? "新參賽者人數必須為 1～64 人。"
        : "新回合參賽人數必須為 1～64 人。"
    );
    return;
  }

  const randomAvatars = createRandomParticipantAvatars(nextPlayerCount);
  const randomNames =
    createRandomParticipantNames(nextPlayerCount, randomAvatars);

  for (let i = 0; i < nextPlayerCount; i++) {
    newParticipants.push({
      id: i + 1,
      participantKey: createParticipantKey(),
      name: randomNames[i],
      avatar: randomAvatars[i],
      initialEquipment: getInitialEquipmentForAvatar(randomAvatars[i]),
      age: createRandomParticipantAge(randomAvatars[i]),
      teamId: null,
      controlled: false,
      winRate: 33,
      wins: 0,
      losses: 0,
      ties: 0,
      roundLosses: 0,
      eliminated: false
    });
  }
}

// 導入既有回合的參賽者
if (importExisting) {
  const selectedCheckboxes = Array.from(
    document.querySelectorAll(
      ".source-participant-checkbox:checked"
    )
  );

  if (selectedCheckboxes.length === 0) {
    alert("請至少選擇一名參賽者。");
    return;
  }

  const inheritStats =
    inheritStatsInput
      ? !!inheritStatsInput.checked
      : false;

  const participantMap = new Map();

  selectedCheckboxes.forEach(function (checkbox) {
    const sourceRoundNumber =
      Number(checkbox.dataset.round);

    const sourceParticipantKey =
      checkbox.dataset.participantKey;

    const sourceParticipantId =
      Number(checkbox.dataset.participantId);

    const sourceRound = tournamentRounds.find(
      function (item) {
        return (
          item.tournamentRoundNumber ===
          sourceRoundNumber
        );
      }
    );

    if (!sourceRound) return;

    ensureParticipantKeys(sourceRound.participants);

    let sourceParticipant = null;

    if (sourceParticipantKey) {
      sourceParticipant =
        sourceRound.participants.find(
          function (participant) {
            return (
              participant.participantKey ===
              sourceParticipantKey
            );
          }
        );
    }

    if (!sourceParticipant) {
      sourceParticipant =
        sourceRound.participants.find(
          function (participant) {
            return (
              Number(participant.id) ===
              sourceParticipantId
            );
          }
        );
    }

    if (!sourceParticipant) return;

    if (!sourceParticipant.participantKey) {
      sourceParticipant.participantKey =
        createParticipantKey();
    }

    const permanentKey =
      sourceParticipant.participantKey;

    let target =
      participantMap.get(permanentKey);

    if (!target) {
      target = {
        participantKey: permanentKey,
        name: sourceParticipant.name,
        avatar: sourceParticipant.avatar || "",
        age: normalizeParticipantAge(sourceParticipant.age),
        teamId: null,
        controlled: !!sourceParticipant.controlled,

        winRate:
          Number.isFinite(
            Number(sourceParticipant.winRate)
          )
            ? Math.max(
                0,
                Math.min(
                  100,
                  Number(sourceParticipant.winRate)
                )
              )
            : 33,

        wins: 0,
        losses: 0,
        ties: 0,
        roundLosses: 0,
        eliminated: false,
        _latestSourceRound: sourceRoundNumber,
        _statsSourceRound: null
      };

      participantMap.set(permanentKey, target);
    }

    if (
      target._latestSourceRound == null ||
      sourceRoundNumber >= target._latestSourceRound
    ) {
ensureEquipment(sourceParticipant);

const inheritedEquipment =
  Array.isArray(sourceParticipant.equipment)
    ? [...sourceParticipant.equipment]
    : [...sourceParticipant.initialEquipment];

target.initialEquipment =
  [...inheritedEquipment];

target.equipment =
  [...inheritedEquipment];

      target.equipmentHistory = [];
      target.pendingEquipmentLoss = false;

      target.name =
        sourceParticipant.name;

      target.age = normalizeParticipantAge(sourceParticipant.age);

      target.avatar =
        sourceParticipant.avatar || "";
      target.onStage = sourceParticipant.onStage;
      target.stageImage = sourceParticipant.stageImage || "";

      target.controlled =
        !!sourceParticipant.controlled;

      target.winRate =
        Number.isFinite(
          Number(sourceParticipant.winRate)
        )
          ? Math.max(
              0,
              Math.min(
                100,
                Number(sourceParticipant.winRate)
              )
            )
          : 33;

      target._latestSourceRound =
        sourceRoundNumber;
    }

    if (inheritStats) {
      if (
        target._statsSourceRound == null ||
        sourceRoundNumber > target._statsSourceRound
      ) {
        target.wins =
          Number(sourceParticipant.wins) || 0;

        target.losses =
          Number(sourceParticipant.losses) || 0;

        target.ties =
          Number(sourceParticipant.ties) || 0;

        target._statsSourceRound =
          sourceRoundNumber;
      }
    }
  });

  // 把導入的人加入新人名單
  newParticipants.push(
    ...Array.from(participantMap.values())
  );

  // 重新編號並清除上一回合的淘汰狀態
  newParticipants.forEach(
    function (participant, index) {
      participant.id = index + 1;
      participant.teamId = null;
      participant.eliminated = false;

      delete participant._latestSourceRound;
      delete participant._statsSourceRound;
    }
  );
}

// 檢查合併後的總人數
if (newParticipants.length < 2) {
  alert("新回合至少需要 2 名不同參賽者。");
  return;
}

if (newParticipants.length > 64) {
  alert("新回合參賽人數不能超過 64 人。");
  return;
}

newParticipants.forEach(participant => {
  participant.roundLosses = 0;
  participant.pendingEquipmentLoss = false;
  participant.pendingEquipmentSettlement = false;
  participant.pendingEquipmentDiscards = 0;
  participant.eliminated = false;
  participant.roundStartStats = {
    wins: Number(participant.wins) || 0,
    losses: Number(participant.losses) || 0,
    ties: Number(participant.ties) || 0
  };
});

  const useTeamMode =
    nextTeamModeInput
      ? !!nextTeamModeInput.checked
      : false;

  const nextTeamEquipmentSolidarity =
    nextTeamEquipmentSolidarityInput?.checked !== false;

  const nextEquipmentRule =
    nextEquipmentRuleInput?.value === "unlimited"
      ? "unlimited"
      : "normal";

  let nextTeamCount = 0;

  if (useTeamMode) {
    nextTeamCount = parseInt(
      nextTeamCountInput
        ? nextTeamCountInput.value
        : 2,
      10
    );

    if (
      Number.isNaN(nextTeamCount) ||
      nextTeamCount < 2 ||
      nextTeamCount > 32
    ) {
      alert("隊伍數必須為 2～32 隊。");
      return;
    }

    if (nextTeamCount > newParticipants.length) {
      alert("隊伍數不能大於新回合參賽人數。");
      return;
    }
  }

  let nextLossLimit = parseInt(
    nextLossLimitInput
      ? nextLossLimitInput.value
      : 1,
    10
  );

  if (
    Number.isNaN(nextLossLimit) ||
    nextLossLimit < 1
  ) {
    nextLossLimit = 1;
  }

  const nextEmptyEquipmentLimit =
    readPositiveInteger(nextEmptyEquipmentLimitInput);

  const nextEliminationMode =
    ["loss", "equipment"].includes(nextEliminationModeInput?.value)
      ? nextEliminationModeInput.value
      : "none";

  const nextPenalty =
    nextEliminationPenaltyInput
      ? nextEliminationPenaltyInput.value.trim()
      : "";

  saveCurrentTournamentRoundSnapshot();

  participants = newParticipants;
  ensureParticipantKeys(participants);

  gameConfig = {
    ...gameConfig,
    stageNote: "",
    teamMode: useTeamMode,
    teamEquipmentSolidarity: nextTeamEquipmentSolidarity,
    equipmentRule: nextEquipmentRule,
    eliminationMode: nextEliminationMode,
    lossLimit: nextLossLimit,
    lossEliminationUnit: readEliminationUnit("loss", "next"),
    equipmentEliminationUnit: readEliminationUnit("equipment", "next"),
    emptyEquipmentLimit: nextEmptyEquipmentLimit,
    eliminationPenalty: nextPenalty
  };
  delete gameConfig.manualSettlementState;

  teams = [];

  if (useTeamMode) {
    for (let i = 0; i < nextTeamCount; i++) {
      teams.push({
        id: i + 1,
        name: `第 ${i + 1} 隊`,
        controlled: false,
        wins: 0,
        losses: 0,
        ties: 0,
        roundLosses: 0,
        eliminated: false
      });
    }

    participants.forEach(function (participant) {
      participant.teamId = teams[0].id;
    });
  } else {
    participants.forEach(function (participant) {
      participant.teamId = null;
    });
  }

  tournamentRoundNumber =
    newTournamentRoundNumber;

  roundNumber = 0;
  roundHistory = [];
  playerThrows = {};
  teamRepresentatives = {};

  const newSnapshot = {
    tournamentRoundNumber: tournamentRoundNumber,
    tournamentRoundName: newTournamentRoundName,
    gameConfig: copyObject(gameConfig),
    participants: copyObject(participants),
    teams: copyObject(teams),
    roundNumber: roundNumber,
    roundHistory: copyObject(roundHistory)
  };

  tournamentRounds.push(newSnapshot);

  tournamentRounds.sort(function (a, b) {
    return (
      a.tournamentRoundNumber -
      b.tournamentRoundNumber
    );
  });

  syncTournamentRoundToInterface();

  resultPanel.classList.add("hidden");
  resultList.innerHTML = "";

  renderParticipantSettings();
  renderTeamControls();
  renderOperationPanel();
  renderStats();
  renderTournamentRoundTabs();
  updateCurrentRoundNameInput();

  if (nextRoundSettingsPanel) {
    nextRoundSettingsPanel.classList.add("hidden");
  }

  if (gameConfig.saveResults) {
    await saveGameState();
  }
}

// ============================================================
// 遊戲結束判定
// ============================================================

function checkGameEnd() {
  if (scenarioGameActive && activeCampaign?.reward) return;
  if (gameConfig.manualSettlementState) {
    if (hasPendingEquipment()) return;
    gameConfig.manualSettlementState = "completed";
    updateStageStatus();
    resultPanel.classList.remove("hidden");
    if (!document.getElementById("manualSettlementEndMessage")) {
      const message = element("div", "本回合已結束");
      message.id = "manualSettlementEndMessage";
      message.style.cssText = "margin-top:20px;padding:15px;font-weight:bold";
      resultList.appendChild(message);
    }
    return;
  }
  const outcome = getRoundEndResult();
  let message = document.getElementById("roundEndMessage");
  if (!outcome) {
    message?.remove();
    return;
  }
  updateStageStatus();
  resultList.querySelectorAll(".round-elimination-notice").forEach(notice => notice.remove());
  resultPanel.classList.remove("hidden");
  if (!message) {
    message = element("div");
    message.id = "roundEndMessage";
    message.style.cssText = "margin-top:20px;padding:15px;font-weight:bold";
    resultList.appendChild(message);
  }
  message.replaceChildren(
    element("div", `${outcome.winnerLabel}：${outcome.winners.join("、") || "無"}`),
    element("div", `${outcome.loserLabel}：${outcome.losers.join("、") || "無"}`)
  );
  if (scenarioGameActive) renderCampaignOutcome();
}

// ============================================================
// 開始與重設按鍵
// ============================================================

function addStartButton() {
  let start =
    document.getElementById("startRoundBtn");

  if (!start) {
    start = element("button", "START！");
    start.type = "button";
    start.id = "startRoundBtn";
  }

  start.onclick = startRound;
  start.textContent = gameConfig.zenraPlayoff?.remaining ? "開始加賽" : "START！";
  start.hidden = !!operationList.querySelector("[data-throw-key]");

  let reset =
    document.getElementById("resetCurrentRoundBtn");

  if (!reset) {
    reset = element("button", "重設本回合");
    reset.type = "button";
    reset.id = "resetCurrentRoundBtn";
    reset.style.marginLeft = "8px";
    reset.addEventListener(
      "click",
      resetCurrentRound
    );
  }

  reset.disabled = roundBusy;

  let deleteButton =
    document.getElementById("deleteCurrentRoundBtn");

  if (!deleteButton) {
    deleteButton = element("button", "刪除此回合");
    deleteButton.type = "button";
    deleteButton.id = "deleteCurrentRoundBtn";
    deleteButton.style.marginLeft = "8px";
    deleteButton.addEventListener(
      "click",
      deleteCurrentTournamentRound
    );
  }

  deleteButton.disabled = roundBusy;

  let settle = document.getElementById("settleEquipmentBtn");
  if (!settle) {
    settle = element("button", "結算");
    settle.type = "button";
    settle.id = "settleEquipmentBtn";
    settle.style.marginLeft = "8px";
    settle.addEventListener("click", startEquipmentSettlement);
  }
  settle.hidden = gameConfig.eliminationMode !== "none";
  updateEquipmentSettlementButton();

  const actions = document.getElementById("roundActions");
  for (const button of [start, settle, reset, deleteButton]) {
    if (button.parentElement !== actions) actions.appendChild(button);
  }
}

async function resetCurrentRound() {
  if (scenarioGameActive || tournamentFrozen) return;
  if (roundBusy || !participants.length) return;

  if (
    !window.confirm(
      "確定重設本回合？\n\n" +
      "將清除本回合勝負、出拳及脫衣紀錄，恢復各人的起始衣物；其他回合不受影響。"
    )
  ) {
    return;
  }

  roundBusy = true;

  try {
    delete gameConfig.zenraHandBefore;
    delete gameConfig.zenraPlayoff;
    participants.forEach(participant => {
      ensureEquipment(participant);

      participant.wins = 0;
      participant.losses = Number(participant.roundStartStats?.losses) || 0;
      participant.ties = Number(participant.roundStartStats?.ties) || 0;
      participant.wins = Number(participant.roundStartStats?.wins) || 0;
      participant.roundLosses = 0;
      participant.eliminated = false;

      participant.equipment =
        [...participant.initialEquipment];

      participant.equipmentHistory = [];
      participant.pendingEquipmentLoss = false;
      participant.pendingEquipmentSettlement = false;
    });

    teams.forEach(team => {
      team.wins = 0;
      team.losses = 0;
      team.ties = 0;
      team.eliminated = false;
    });

    delete gameConfig.manualSettlementState;
    roundNumber = 0;
    roundHistory = [];
    playerThrows = {};
    teamRepresentatives = {};
    currentEquipmentDiscards = [];

    resultList.innerHTML = "";
    resultPanel.classList.add("hidden");

    saveCurrentTournamentRoundSnapshot();
    await saveGameState({ snapshotSaved: true });
  } finally {
    roundBusy = false;

    renderParticipantSettings();
    renderTeamControls();
    renderOperationPanel();
    renderStats();
    renderTournamentRoundTabs();
  }
}
async function deleteCurrentTournamentRound() {
  if (scenarioGameActive || tournamentFrozen) return;
  if (roundBusy || !participants.length) return;
  if (blockPendingEquipment()) return;

  const latestRoundNumber = tournamentRounds.reduce(
    function (max, item) {
      return Math.max(
        max,
        Number(item.tournamentRoundNumber) || 0
      );
    },
    0
  );

  if (Number(tournamentRoundNumber) !== latestRoundNumber) {    alert("目前只能刪除最新回合。");
    return;
  }

  if (tournamentRounds.length < 2) {
    alert("目前只有一個回合，無法刪除。");
    return;
  }

  const currentRound = getCurrentTournamentRound();
  const currentRoundName =
    getTournamentRoundDisplayName(currentRound);

  if (
    !window.confirm(
      `確定刪除「${currentRoundName}」？\n\n` +
      "刪除後會回到前一回合，這個操作無法復原。"
    )
  ) {
    return;
  }

  tournamentRounds = tournamentRounds.filter(
    function (item) {
      return (
        Number(item.tournamentRoundNumber) !==
        Number(tournamentRoundNumber)
      );
    }
  );

  const previousRound = tournamentRounds.reduce(
    function (latest, item) {
      if (
        !latest ||
        Number(item.tournamentRoundNumber) >
          Number(latest.tournamentRoundNumber)
      ) {
        return item;
      }

      return latest;
    },
    null
  );

  participants = [];
  currentEquipmentDiscards = [];

  switchTournamentRound(
    previousRound.tournamentRoundNumber
  );

  if (gameConfig.saveResults) {
    await saveGameState();
  }
}

// ============================================================
// 共用工具
// ============================================================

function createThrowButton(fist, callback) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "throw-btn";
  button.textContent = fistEmoji(fist);
  button.title = fistName(fist);
  button.addEventListener("click", callback);

  return button;
}

function randomFist() {
  const fists = ["rock", "paper", "scissors"];

  return fists[
    Math.floor(Math.random() * fists.length)
  ];
}

function getTeamAverageWinRate(team) {
  const members = participants.filter(
    function (participant) {
      return (
        participant.teamId === team.id &&
        !participant.eliminated
      );
    }
  );

  if (members.length === 0) {
    return 33;
  }

  const total = members.reduce(
    function (sum, member) {
      return sum + Number(member.winRate || 0);
    },
    0
  );

  return total / members.length;
}

function fistEmoji(fist) {
  if (fist === "rock") return "✊";
  if (fist === "paper") return "✋";
  if (fist === "scissors") return "✌️";
  return "";
}

function fistName(fist) {
  if (fist === "rock") return "石頭";
  if (fist === "paper") return "布";
  if (fist === "scissors") return "剪刀";
  return fist;
}

function createDefaultAvatar(name) {
  const text = (name || "?").charAt(0);

  const svg = `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="100"
      height="100"
      viewBox="0 0 100 100"
    >
      <rect
        width="100"
        height="100"
        rx="50"
        fill="#eeeeee"
      />
      <text
        x="50"
        y="58"
        text-anchor="middle"
        font-size="42"
        font-family="Arial"
        fill="#555555"
      >${escapeHtml(text)}</text>
    </svg>
  `;

  return (
    "data:image/svg+xml;charset=UTF-8," +
    encodeURIComponent(svg)
  );
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function copyObject(object) {
  return JSON.parse(JSON.stringify(object));
}

// ============================================================
// Beta 交叉勝率與和局機率
// ============================================================

function normalizeConfiguredWinRate(value) {
  let rate = parseFloat(value);

  if (Number.isNaN(rate)) {
    rate = 50;
  }

  return Math.max(0, Math.min(100, rate));
}

function calculateCrossWinProbability(
  selfRate,
  opponentRate
) {
  const self =
    normalizeConfiguredWinRate(selfRate);

  const opponent =
    normalizeConfiguredWinRate(opponentRate);

  const total = self + opponent;

  if (total <= 0) {
    return 0.5;
  }

  return self / total;
}

function getCrossDesiredOutcome(
  selfRate,
  opponentRate
) {
  const tieProbability = 1 / 3;
  const random = Math.random();

  if (random < tieProbability) {
    return "tie";
  }

  const winProbability =
    calculateCrossWinProbability(
      selfRate,
      opponentRate
    );

  const winLossRandom = Math.random();

  if (winLossRandom < winProbability) {
    return "win";
  }

  return "loss";
}

function getEliminationStatusText(item) {
  if (!item.eliminated) {
    return " ";
  }

  const penalty =
    typeof gameConfig.eliminationPenalty === "string"
      ? gameConfig.eliminationPenalty.trim()
      : "";

  if (penalty) {
    return `淘汰！${penalty}`;
  }

  return "淘汰！";
}

// ============================================================
// Gamma 衣物系統
// ============================================================

const EQUIPMENT_TYPES = [
  "外套", "洋裝", "上衣", "裙子",
  "褲子", "褲襪", "胸罩", "內褲"
];

const DEFAULT_EQUIPMENT = [
  "上衣", "裙子", "胸罩", "內褲"
];

// Confirmed full-body clothing audit for the 68 active default characters.
const PARTICIPANT_INITIAL_EQUIPMENT = Object.freeze({
  "avatar-01": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-02": Object.freeze(["外套", "上衣", "褲子", "胸罩", "內褲"]),
  "avatar-03": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-04": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-05": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-06": Object.freeze(["上衣", "褲子", "胸罩", "內褲"]),
  "avatar-07": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-08": Object.freeze(["上衣", "褲子", "胸罩", "內褲"]),
  "avatar-09": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-10": Object.freeze(["外套", "上衣", "裙子", "胸罩", "內褲"]),
  "avatar-11": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-12": Object.freeze(["外套", "上衣", "褲子", "胸罩", "內褲"]),
  "avatar-13": Object.freeze(["外套", "上衣", "裙子", "胸罩", "內褲"]),
  "avatar-14": Object.freeze(["外套", "上衣", "裙子", "胸罩", "內褲"]),
  "avatar-15": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-16": Object.freeze(["外套", "上衣", "褲子", "胸罩", "內褲"]),
  "avatar-25": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-26": Object.freeze(["外套", "上衣", "裙子", "褲襪", "胸罩", "內褲"]),
  "avatar-27": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-28": Object.freeze(["上衣", "褲子", "胸罩", "內褲"]),
  "avatar-29": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-30": Object.freeze(["外套", "上衣", "裙子", "胸罩", "內褲"]),
  "avatar-31": Object.freeze(["外套", "上衣", "裙子", "胸罩", "內褲"]),
  "avatar-32": Object.freeze(["上衣", "褲子", "胸罩", "內褲"]),
  "avatar-33": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-34": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-35": Object.freeze(["上衣", "褲子", "胸罩", "內褲"]),
  "avatar-36": Object.freeze(["上衣", "褲子", "胸罩", "內褲"]),
  "avatar-37": Object.freeze(["上衣", "褲子", "胸罩", "內褲"]),
  "avatar-38": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-39": Object.freeze(["上衣", "裙子", "褲襪", "胸罩", "內褲"]),
  "avatar-40": Object.freeze(["外套", "上衣", "褲子", "胸罩", "內褲"]),
  "avatar-49": Object.freeze(["洋裝", "胸罩", "內褲"]),
  "avatar-50": Object.freeze(["外套", "上衣", "裙子", "胸罩", "內褲"]),
  "avatar-51": Object.freeze(["外套", "上衣", "裙子", "胸罩", "內褲"]),
  "avatar-52": Object.freeze(["上衣", "褲子", "胸罩", "內褲"]),
  "avatar-53": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-54": Object.freeze(["洋裝", "胸罩", "內褲"]),
  "avatar-55": Object.freeze(["洋裝", "胸罩", "內褲"]),
  "avatar-56": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-57": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-58": Object.freeze(["洋裝", "胸罩", "內褲"]),
  "avatar-59": Object.freeze(["外套", "上衣", "裙子", "胸罩", "內褲"]),
  "avatar-60": Object.freeze(["外套", "上衣", "褲子", "胸罩", "內褲"]),
  "avatar-61": Object.freeze(["外套", "上衣", "胸罩", "內褲"]),
  "avatar-62": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-63": Object.freeze(["外套", "上衣", "裙子", "胸罩", "內褲"]),
  "avatar-64": Object.freeze(["外套", "上衣", "褲子", "胸罩", "內褲"]),
  "avatar-73": Object.freeze(["外套", "上衣", "裙子", "胸罩", "內褲"]),
  "avatar-74": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-75": Object.freeze(["洋裝", "胸罩", "內褲"]),
  "avatar-76": Object.freeze(["外套", "上衣", "褲子", "胸罩", "內褲"]),
  "avatar-77": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-78": Object.freeze(["洋裝", "胸罩", "內褲"]),
  "avatar-79": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-80": Object.freeze(["洋裝", "胸罩", "內褲"]),
  "avatar-81": Object.freeze(["洋裝", "胸罩", "內褲"]),
  "avatar-82": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-83": Object.freeze(["外套", "上衣", "褲子", "胸罩", "內褲"]),
  "avatar-84": Object.freeze(["上衣", "褲子", "胸罩", "內褲"]),
  "avatar-85": Object.freeze(["外套", "上衣", "裙子", "胸罩", "內褲"]),
  "avatar-86": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-87": Object.freeze(["上衣", "裙子", "胸罩", "內褲"]),
  "avatar-88": Object.freeze(["外套", "上衣", "褲子", "胸罩", "內褲"]),
  "avatar-jp": Object.freeze(["外套", "上衣", "裙子", "褲襪", "胸罩", "內褲"]),
  "avatar-kr": Object.freeze(["上衣", "褲子", "胸罩", "內褲"]),
  "avatar-vn": Object.freeze(["洋裝", "胸罩", "內褲"]),
  "avatar-us": Object.freeze(["洋裝", "胸罩", "內褲"])
});

const HIDDEN_DOMESTIC_PARTICIPANT_IDENTITIES = Object.freeze({
  "avatar-24": Object.freeze({ minAge: 18, maxAge: 24, cupSize: "C" }),
  "avatar-48": Object.freeze({ minAge: 25, maxAge: 31, cupSize: "B" }),
  "avatar-72": Object.freeze({ minAge: 32, maxAge: 38, cupSize: "D" }),
  "avatar-96": Object.freeze({ minAge: 39, maxAge: 45, cupSize: "C" })
});

function getHiddenDomesticParticipantIdentity(avatar) {
  const match = /^assets\/avatar\/hidden\/profile\/(avatar-(?:24|48|72|96))\.webp$/.exec(avatar || "");
  return match ? HIDDEN_DOMESTIC_PARTICIPANT_IDENTITIES[match[1]] : undefined;
}

const HIDDEN_CN_PARTICIPANT_IDENTITIES = Object.freeze({
  "avatar-cn1": Object.freeze({ origin: "東北", minAge: 22, maxAge: 30, equipment: Object.freeze(["洋裝", "胸罩", "內褲"]) }),
  "avatar-cn2": Object.freeze({ origin: "上海", minAge: 22, maxAge: 30, equipment: Object.freeze(["上衣", "褲子", "胸罩", "內褲"]) }),
  "avatar-cn3": Object.freeze({ origin: "新疆", minAge: 22, maxAge: 30, equipment: Object.freeze(["上衣", "裙子", "胸罩", "內褲"]) }),
  "avatar-cn4": Object.freeze({ origin: "香港", minAge: 22, maxAge: 30, equipment: Object.freeze(["上衣", "褲子", "胸罩", "內褲"]) })
});

function getHiddenCnParticipantIdentity(avatar) {
  const id = /^assets\/avatar\/hidden\/profile\/(avatar-cn[1-4])\.webp$/.exec(avatar || "")?.[1];
  return HIDDEN_CN_PARTICIPANT_IDENTITIES[id];
}

function getInitialEquipmentForAvatar(avatar) {
  const normalized = normalizeImportedAvatar(avatar);
  const cn = getHiddenCnParticipantIdentity(normalized);
  if (cn) return [...cn.equipment];
  if (getHiddenDomesticParticipantIdentity(normalized)) {
    return ["胸罩", "內褲"];
  }
  if (normalized === "assets/avatar/hidden/profile/avatar-ru.webp") {
    return ["洋裝", "胸罩", "內褲"];
  }
  if (normalized === "assets/avatar/hidden/profile/avatar-fr.webp") {
    return ["外套", "上衣", "裙子", "褲襪", "胸罩", "內褲"];
  }
  if (normalized === "assets/avatar/hidden/profile/avatar-in.webp") {
    return ["外套", "上衣", "裙子", "胸罩", "內褲"];
  }
  const match = /(?:^|\/)assets\/avatar\/regular\/profile\/(avatar-(?:\d{2}|jp|kr|vn|us))\.webp$/.exec(normalized);
  const equipment = match ? PARTICIPANT_INITIAL_EQUIPMENT[match[1]] : undefined;
  return [...(equipment || DEFAULT_EQUIPMENT)];
}

// Fixed identity details for the additional international characters.
const INTERNATIONAL_PARTICIPANT_IDENTITIES = Object.freeze({
  "avatar-jp": Object.freeze({ nationality: "日本人", country: "日本", surname: "佐藤", minAge: 22, maxAge: 30 }),
  "avatar-kr": Object.freeze({ nationality: "韓國人", country: "韓國", surname: "金", minAge: 22, maxAge: 30 }),
  "avatar-vn": Object.freeze({ nationality: "越南人", country: "越南", surname: "阮", minAge: 22, maxAge: 30 }),
  "avatar-us": Object.freeze({ nationality: "美國白人", country: "美國", surname: "史密斯", minAge: 22, maxAge: 30 })
});

function getInternationalParticipantIdentity(avatar) {
  const match = /(?:^|\/)assets\/avatar\/regular\/profile\/(avatar-(?:jp|kr|vn|us))\.webp$/.exec(avatar || "");
  return match ? INTERNATIONAL_PARTICIPANT_IDENTITIES[match[1]] : undefined;
}

// AI-generated fictional adult portraits, bundled locally for reliable loading.
const DEFAULT_PARTICIPANT_AVATARS = Object.freeze(
  Array.from({ length: 64 }, (_, index) =>
    `assets/avatar/regular/profile/avatar-${String(1 + Math.floor(index / 16) * 24 + index % 16).padStart(2, "0")}.webp`
  ).concat(Object.keys(INTERNATIONAL_PARTICIPANT_IDENTITIES).map(id =>
    `assets/avatar/regular/profile/${id}.webp`
  ))
);

function migrateLegacyAvatarPath(value) {
  if (typeof value !== "string") return value;
  return value
    .replace(/^assets\/hidden\/(profile|fullbody)\//, "assets/avatar/hidden/$1/")
    .replace(/^assets\/(profile|fullbody)\//, "assets/avatar/regular/$1/")
    .replace(/^assets\/avatars\/(avatar-\d{2}\.webp)$/, "assets/avatar/regular/profile/$1");
}

function avatarSaveReviver(key, value) {
  return migrateLegacyAvatarPath(value);
}

function normalizeImportedAvatar(avatar) {
  if (typeof avatar !== "string") return "";
  return migrateLegacyAvatarPath(avatar);
}

function normalizeParticipantAge(value) {
  if (value == null || String(value).trim() === "") return "";
  const age = Number(value);
  return Number.isInteger(age) && age >= 18 && age <= 120 ? age : "";
}

function getParticipantDisplayName(participant) {
  const age = normalizeParticipantAge(participant.age);
  return age === "" ? participant.name : `${participant.name}（${age}）`;
}

function createRandomParticipantAge(avatar) {
  const identity = getHiddenCnParticipantIdentity(normalizeImportedAvatar(avatar)) || getHiddenDomesticParticipantIdentity(normalizeImportedAvatar(avatar)) || getInternationalParticipantIdentity(avatar);
  if (identity) {
    return identity.minAge + Math.floor(Math.random() * (identity.maxAge - identity.minAge + 1));
  }
  const match = /avatar-(\d+)\.webp$/.exec(avatar || "");
  const index = match ? Number(match[1]) : 0;
  if (index < 1 || index > 88 || (index - 1) % 24 >= 16) return "";
  const minimum = 18 + Math.floor((index - 1) / 24) * 7;
  return minimum + Math.floor(Math.random() * 7);
}

function createRandomParticipantAvatars(count) {
  // Local portraits weigh 1 each; international portraits share total weight 1.
  const internationalCount = DEFAULT_PARTICIPANT_AVATARS.filter(avatar =>
    getInternationalParticipantIdentity(avatar)
  ).length;
  const pool = DEFAULT_PARTICIPANT_AVATARS
    .filter(avatar => avatar.startsWith("assets/avatar/regular/profile/"))
    .map(avatar => ({
    avatar,
    weight: getInternationalParticipantIdentity(avatar) ? 1 / internationalCount : 1
  }));
  const selected = [];
  while (selected.length < count && pool.length) {
    const totalWeight = pool.reduce((sum, item) => sum + item.weight, 0);
    let ticket = Math.random() * totalWeight;
    let index = 0;
    while (index < pool.length - 1 && ticket >= pool[index].weight) {
      ticket -= pool[index].weight;
      index++;
    }
    selected.push(pool.splice(index, 1)[0].avatar);
  }
  return selected;
}

const PARTICIPANT_SURNAMES = [
  "陳", "陳", "陳", "陳", "陳", "陳", "陳", "陳", 
  "林", "林", "林", "林", "林", "林", "林", "黃", 
  "黃", "黃", "黃", "張", "張", "張", "張", "王", 
  "王", "王", "吳", "吳", "吳", "劉", "劉", "劉", 
  "蔡", "蔡", "蔡", "楊", "楊", "楊", "許", "許", 
  "鄭", "鄭", "謝", "謝", "洪", "洪", "郭", "郭",
  "邱", "曾", "廖", "賴", "徐", "周", "葉", "蘇", 
  "莊", "呂", "江", "何", "蕭", "羅", "高", "潘", 
  "簡", "朱", "鍾", "游", "彭", "詹", "胡", "施",
  "沈", "余", "盧", "梁", "趙", "顏", "柯", "翁",
  "魏", "孫", "戴", "范", "方", "宋", "鄧", "杜",
  "傅", "侯", "曹", "薛", "丁", "張簡"
];

function createRandomParticipantNames(count, avatars = []) {
  const surnames = [...PARTICIPANT_SURNAMES];

  for (let i = surnames.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [surnames[i], surnames[j]] = [surnames[j], surnames[i]];
  }

  return surnames
    .slice(0, count)
    .map((surname, index) =>
      `${getHiddenCnParticipantIdentity(avatars[index])
        ? ["王", "張", "劉", "陳"][Math.floor(Math.random() * 4)]
        : getInternationalParticipantIdentity(avatars[index])?.surname || surname}小姐`
    );
}

const EQUIPMENT_BLOCKERS = {
  洋裝: ["外套"],
  上衣: ["外套"],
  胸罩: ["外套", "上衣", "洋裝"],
  內褲: ["褲子", "褲襪"]
};

let roundBusy = false;
let currentEquipmentDiscards = [];

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function cleanEquipment(items) {
  return EQUIPMENT_TYPES.filter(
    item => Array.isArray(items) && items.includes(item)
  );
}

function ensureEquipment(participant) {
  if (!Array.isArray(participant.initialEquipment)) {
    participant.initialEquipment =
      Array.isArray(participant.equipment)
        ? cleanEquipment(participant.equipment)
        : [...DEFAULT_EQUIPMENT];
  }

  participant.initialEquipment =
    cleanEquipment(participant.initialEquipment);

  participant.equipment =
    Array.isArray(participant.equipment)
      ? cleanEquipment(participant.equipment)
      : [...participant.initialEquipment];

  if (!Array.isArray(participant.equipmentHistory)) {
    participant.equipmentHistory = [];
  }

  participant.pendingEquipmentLoss =
    !!participant.pendingEquipmentLoss &&
    participant.equipment.length > 0;

  participant.pendingEquipmentDiscards =
    Math.max(
      0,
      Number(participant.pendingEquipmentDiscards) || 0
    );

  if (!participant.pendingEquipmentLoss) {
    participant.pendingEquipmentDiscards = 0;
    participant.pendingEquipmentSettlement = false;
  }
}

function updateEquipmentSettlementButton() {
  const button = document.getElementById("settleEquipmentBtn");
  if (!button) return;
  button.disabled = tournamentFrozen || roundBusy || hasPendingEquipment() ||
    !!gameConfig.manualSettlementState || !participants.length || roundNumber < 1;
}

async function startEquipmentSettlement() {
  if (tournamentFrozen || gameConfig.eliminationMode !== "none" ||
      gameConfig.manualSettlementState || !participants.length || roundNumber < 1 || blockPendingEquipment()) return;
  gameConfig.manualSettlementState = "pending";
  participants.forEach(participant => {
    ensureEquipment(participant);
    if (participant.eliminated || !participant.equipment.length) return;
    participant.pendingEquipmentLoss = true;
    participant.pendingEquipmentSettlement = true;
    participant.pendingEquipmentDiscards = 0;
  });
  renderParticipantSettings();
  renderOperationPanel();
  renderStats();
  saveCurrentTournamentRoundSnapshot();
  await saveGameState({ snapshotSaved: true });
}

function isUnlimitedEquipmentDiscard() {
  return gameConfig.equipmentRule === "unlimited";
}

function hasPendingEquipment() {
  return participants.some(
    participant => participant.pendingEquipmentLoss
  );
}

function blockPendingEquipment() {
  if (!hasPendingEquipment() && !roundBusy) {
    return false;
  }

  alert("請先脫，再進行此操作");
  return true;
}

function legalEquipment(participant) {
  ensureEquipment(participant);

  return participant.equipment.filter(item => {
    const blockers = EQUIPMENT_BLOCKERS[item] || [];

    return !blockers.some(
      blocker => participant.equipment.includes(blocker)
    );
  });
}

function discardEquipment(participant, item) {
  if (
    !participant.pendingEquipmentLoss ||
    !legalEquipment(participant).includes(item)
  ) {
    return null;
  }

  const previousPatterns = getEquipmentPatternResults(
    participant, getAccumulatedEquipmentHistory(participant)
  );

  participant.equipment =
    participant.equipment.filter(value => value !== item);

  participant.pendingEquipmentDiscards++;

  if (
    !isUnlimitedEquipmentDiscard() ||
    participant.equipment.length === 0
  ) {
    participant.pendingEquipmentLoss = false;
    participant.pendingEquipmentDiscards = 0;
    participant.pendingEquipmentSettlement = false;
  }

  const record = {
    participantId: participant.id,
    participantKey: participant.participantKey,
    participantName: getParticipantDisplayName(participant),
    equipment: item,
    round: roundNumber,
    timestamp: new Date().toISOString()
  };

  if (participant.equipment.length === 0) {
    queueGameEffect("stripped", "脫光全裸", participant);
  }

  queueMicrotask(playNextGameEffect);
  participant.equipmentHistory.push(record);
  getEquipmentPatternResults(participant, getAccumulatedEquipmentHistory(participant))
    .filter(pattern => !previousPatterns.includes(pattern))
    .forEach(pattern => queueGameEffect(
      pattern === "露奶" ? "upperExposure" : "lowerExposure",
      pattern, participant
    ));
  return record;
}

function handleEquipmentLoss(participant) {
  ensureEquipment(participant);

  if (participant.equipment.length === 0) {
    return;
  }

  participant.pendingEquipmentLoss = true;
  participant.pendingEquipmentDiscards = 0;

  const selectedDiscardMode =
  document.querySelector(
    'input[name="equipmentDiscardMode"]:checked'
  )?.value;

const discardMode =
  selectedDiscardMode === "computer" ||
  (
    selectedDiscardMode == null &&
    gameConfig.equipmentDiscardMode === "computer"
  )
    ? "computer"
    : "manual";

if (discardMode === "computer") {
    do {
      const options = legalEquipment(participant);

      if (options.length === 0) break;

      const item =
        options[Math.floor(Math.random() * options.length)];

      const record = discardEquipment(participant, item);

      if (record) {
        currentEquipmentDiscards.push(record);
      }
    } while (
      gameConfig.equipmentRule === "unlimited" &&
      participant.pendingEquipmentLoss
    );

    if (
      gameConfig.equipmentRule === "unlimited" &&
      participant.pendingEquipmentLoss &&
      participant.equipment.length === 0
    ) {
      participant.pendingEquipmentLoss = false;
      participant.pendingEquipmentDiscards = 0;
    }
  }
}

function renderEquipmentSettings(participant, card) {
  ensureEquipment(participant);

  const box = element("div", undefined, "inherit-box");
  box.style.marginTop = "12px";

  box.appendChild(element("strong", "個別衣物設定"));

  box.appendChild(
    element(
      "div",
      roundNumber > 0
        ? "本回合已開始，起始衣物已鎖定。"
        : "各參賽者可獨立勾選",
      "small"
    )
  );

  const options = element("div");

  options.style.cssText =
    "display:flex;flex-wrap:wrap;gap:12px;margin-top:8px";

  EQUIPMENT_TYPES.forEach(item => {
    const label =
      element("label", undefined, "checkbox-setting");

    const input = element("input");
    input.type = "checkbox";
    input.value = item;

    input.checked =
      participant.initialEquipment.includes(item);

    input.disabled =
      roundNumber > 0 ||
      roundBusy ||
      hasPendingEquipment();

    input.addEventListener("change", () => {
      const selected =
        participant.initialEquipment.filter(
          value => value !== item
        );

      if (input.checked) {
        selected.push(item);
      }

      participant.initialEquipment =
        cleanEquipment(selected);

      participant.equipment =
        [...participant.initialEquipment];

      participant.equipmentHistory = [];

      renderParticipantSettings();
      renderStats();
      saveCurrentTournamentRoundSnapshot();
      void saveGameState({ snapshotSaved: true });
    });

    label.append(
      input,
      document.createTextNode(" " + item)
    );

    options.appendChild(label);
  });

  box.appendChild(options);

  box.appendChild(
    element(
      "div",
      `剩餘衣物 ${participant.equipment.length}/${participant.initialEquipment.length}：${participant.equipment.join("、") || "無"}`,
      "small"
    )
  );

  card.appendChild(box);
}

function initializeEquipmentControls() {
  const apply =
    document.getElementById("applyEquipmentToAllBtn");

  if (apply) {
    apply.addEventListener("click", () => {
      if (!participants.length) {
        alert("請先建立遊戲。");
        return;
      }

      if (blockPendingEquipment()) {
        return;
      }

      if (roundNumber > 0) {
        alert("起始衣物只能在本回合開始前設定。");
        return;
      }

      const selected = cleanEquipment(
        Array.from(
          document.querySelectorAll(
            ".global-equipment-checkbox:checked"
          ),
          input => input.value
        )
      );

      participants.forEach(participant => {
        participant.initialEquipment = [...selected];
        participant.equipment = [...selected];
        participant.equipmentHistory = [];
        participant.pendingEquipmentLoss = false;
      });

      renderParticipantSettings();
      renderStats();
      saveCurrentTournamentRoundSnapshot();
      void saveGameState({ snapshotSaved: true });
    });
  }

  document
    .querySelectorAll(
  'input[name="initialEquipmentDiscardMode"], input[name="nextEquipmentDiscardMode"]'
)
    .forEach(input => {
      input.addEventListener("change", () => {
        if (input.checked) {
          gameConfig.equipmentDiscardMode =
            input.value === "computer"
              ? "computer"
              : "manual";

          saveCurrentTournamentRoundSnapshot();
          void saveGameState({ snapshotSaved: true });
        }
      });
    });
}

function renderEquipmentDiscardPanel() {
  document
    .getElementById("equipmentDiscardPanel")
    ?.remove();

  checkGameEnd();
  updateEquipmentSettlementButton();
  const pending = participants.filter(
    participant => participant.pendingEquipmentLoss
  );

  const start =
    document.getElementById("startRoundBtn");

  const blocked = isStartRoundBlocked();
  if (start) start.disabled = blocked;
  operationList.querySelectorAll(".throw-btn").forEach(button => {
    button.disabled = blocked;
  });

  if (!pending.length) {
    return;
  }

  const settlement = pending.some(participant => participant.pendingEquipmentSettlement);
  const panel = element("div", undefined, "inherit-box");
  panel.id = "equipmentDiscardPanel";

  panel.style.cssText =
    "padding:16px;margin-top:16px;border:2px solid #b33;border-radius:10px";

  if (settlement || gameConfig.equipmentRule !== "unlimited") {
    panel.appendChild(element("h3", settlement
      ? "結算"
      : "請選擇落敗者需脫掉的衣物"));
  }

  panel.appendChild(
    element(
      "div",
      gameConfig.equipmentRule === "unlimited"
        ? "選擇完需脫掉之衣物，即可按「夠了」"
        : settlement
          ? "每人選擇一件衣物並確認脫掉後，即完成結算。"
          : "每次只脫一件；確認脫掉後，才可再進行下一把。",
      "small"
    )
  );

  pending.forEach(participant => {
    const box = element("div");
    box.style.marginTop = "14px";
    box.appendChild(element("strong", getParticipantDisplayName(participant)));

    if (isUnlimitedEquipmentDiscard()) {
      box.appendChild(
        element(
          "div",
          `已脫 ${participant.pendingEquipmentDiscards || 0} 件；尚有 ${participant.equipment.length} 件衣物。`,
          "small"
        )
      );
    }

    const choices = element("div");

    choices.style.cssText =
      "display:flex;flex-wrap:wrap;gap:12px;margin:10px 0";

    const legal = legalEquipment(participant);

    participant.equipment.forEach(item => {
      const label = element("label");
      const input = element("input");

      input.type = "radio";
      input.name = "discard-" + participant.id;
      input.value = item;
      input.disabled = !legal.includes(item);

      if (input.disabled) {
        label.style.opacity = "0.45";

        label.title =
          "必須先脫：" +
          (EQUIPMENT_BLOCKERS[item] || [])
            .filter(
              value => participant.equipment.includes(value)
            )
            .join("、");
      }

      label.append(
        input,
        document.createTextNode(" " + item)
      );

      choices.appendChild(label);
    });

    box.appendChild(choices);

    const confirm = element("button", "脫", "button-secondary button-discard");
    confirm.type = "button";
    confirm.disabled = roundBusy;

    confirm.addEventListener("click", async () => {
      const selected =
        choices.querySelector("input:checked");

      if (!selected) {
        alert("請選擇目前物理上可脫的衣物。");
        return;
      }

      const record =
        discardEquipment(participant, selected.value);

      if (!record) {
        alert("目前無法脫這件。");
        return;
      }

      const history = roundHistory.findLast
        ? roundHistory.findLast(
            item => item.round === roundNumber
          )
        : [...roundHistory]
            .reverse()
            .find(item => item.round === roundNumber);

      if (history) {
        if (!Array.isArray(history.equipmentDiscards)) {
          history.equipmentDiscards = [];
        }

        history.equipmentDiscards.push(record);
      }

      resolveZenraHand();
      const eliminatedNow = eliminateFullyStrippedParticipants();
      if (history && eliminatedNow.length) {
        if (!Array.isArray(history.eliminated)) history.eliminated = [];
        history.eliminated.push(...eliminatedNow.map(item => item.id));
        history.eliminationPenalty = gameConfig.eliminationPenalty || "";
        history.penalty = gameConfig.eliminationPenalty || "";
      }

      appendEquipmentDiscardMessage(record);

      renderParticipantSettings();
      renderOperationPanel();
      renderStats();
      if (!scenarioGameActive || !activeCampaign?.reward) animateStage([participant.id], "shake");

      saveCurrentTournamentRoundSnapshot();
      await saveGameState({ snapshotSaved: true });
    });

    box.appendChild(confirm);

    if (isUnlimitedEquipmentDiscard()) {
      const finish = element("button", "夠了");
      finish.type = "button";
      finish.style.marginLeft = "8px";
      finish.disabled = roundBusy;

      finish.addEventListener("click", async () => {
        if (roundBusy || tournamentFrozen) return;

        participant.pendingEquipmentSettlement = false;
        participant.pendingEquipmentLoss = false;
        participant.pendingEquipmentDiscards = 0;
        queueMicrotask(playNextGameEffect);

        resolveZenraHand();
        renderParticipantSettings();
        renderOperationPanel();
        renderStats();

        saveCurrentTournamentRoundSnapshot();
        await saveGameState({ snapshotSaved: true });
      });

      box.appendChild(finish);
    }

    panel.appendChild(box);
  });

  resultPanel.before(panel);
}

function appendEquipmentDiscardMessage(record) {
  resultPanel.classList.remove("hidden");

  resultList.appendChild(
    element(
      "div",
      `${record.participantName} 脫掉${record.equipment}`,
      "small"
    )
  );
}


// ============================================================
// 啟用 Gamma 衣物設定
// ============================================================

// Event effects are transient: rendering and loading saved state never replay them.
// 動畫秒數：各事件獨立設定；CSS 特效與清除時間會自動同步。
const GAME_EFFECT_DURATION_SECONDS = Object.freeze({
  upperExposure: 1, // 露奶
  lowerExposure: 1, // 露下體
  stripped: 2, // 脫光全裸
  penalty: 3   // 淘汰處罰（包含指令回應）
});
const gameEffectQueue = [];
let gameEffectPlaying = false;
let gameEffectScheduled = false;

function markParticipantEliminated(participant) {
  if (participant.eliminated) return;
  participant.eliminated = true;
}

function queueGameEffect(kind, text, participant, onComplete) {
  if (scenarioGameActive) {
    // All scenarios omit event overlays, but still complete their state/reply work.
    if (!onComplete && ["upperExposure", "lowerExposure", "stripped"].includes(kind)) {
      onComplete = prepareCampaignExposureReply(participant, kind);
    }
    if (onComplete) queueMicrotask(onComplete);
    return;
  }
  const avatar = participant.avatar || "";
  const stageImage = isOnStage(participant) ? getStageImage(participant) : "";
  gameEffectQueue.push({
    kind, text, name: getParticipantDisplayName(participant), avatar, onComplete,
    fullbody: stageImage !== avatar ? stageImage : ""
  });
  if (gameEffectScheduled) return;
  gameEffectScheduled = true;
  // Collect synchronous events before playback so final equipment goes first.
  queueMicrotask(() => {
    gameEffectScheduled = false;
    playNextGameEffect();
  });
}

function playNextGameEffect() {
  if (gameEffectPlaying || !gameEffectQueue.length) return;
  // Manual equipment removal may finish after elimination is recorded.
  // Play equipment events first; hold penalties until discards are resolved.
  const equipmentIndex = gameEffectQueue.findIndex(event => event.kind !== "penalty");
  if (equipmentIndex < 0 && hasPendingEquipment()) return;
  const [event] = gameEffectQueue.splice(equipmentIndex < 0 ? 0 : equipmentIndex, 1);
  gameEffectPlaying = true;
  const overlay = document.createElement("div");
  const durationMs = GAME_EFFECT_DURATION_SECONDS[event.kind] * 1000;
  overlay.style.setProperty("--game-event-duration", `${durationMs}ms`);
  overlay.className = `game-event-effect game-event-effect--${event.kind}`;
  overlay.setAttribute("role", "status");
  const content = document.createElement("div");
  content.className = "game-event-effect__content";
  const name = document.createElement("div");
  name.className = "game-event-effect__name";
  name.textContent = event.name;
  const text = document.createElement("div");
  text.className = "game-event-effect__text";
  text.textContent = event.text;
  if (event.kind === "penalty") {
    const cracks = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    cracks.setAttribute("viewBox", "0 0 600 180");
    cracks.setAttribute("preserveAspectRatio", "none");
    cracks.setAttribute("aria-hidden", "true");
    cracks.classList.add("game-event-effect__cracks");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M325 0L290 52L317 78L270 116L290 180 M317 78L390 65L426 95L490 78 M290 52L220 38L190 65 M270 116L205 110L160 150");
    cracks.appendChild(path);
    text.appendChild(cracks);
  }
  if (event.fullbody || event.avatar) {
    const portrait = document.createElement("img");
    portrait.className = "game-event-effect__avatar";
    portrait.alt = event.name;
    if (event.fullbody) {
      portrait.classList.add("game-event-effect__avatar--fullbody");
    }
    portrait.addEventListener("error", () => {
      if (event.fullbody && event.avatar &&
          portrait.classList.contains("game-event-effect__avatar--fullbody")) {
        portrait.classList.remove("game-event-effect__avatar--fullbody");
        portrait.src = event.avatar;
      } else {
        portrait.remove();
      }
    });
    portrait.src = event.fullbody || event.avatar;
    content.appendChild(portrait);
  }
  content.append(name, text);
  if (event.kind === "penalty") {
    const responses = new Map([
      ["幹", "什麼啦.........嗯...嗯..."],
      ["插", "呃...嗯...嗯嗯...嗯哼嗯哼"],
      ["中出", "不可以......不可以啦...呃！"],
      ["陰道", "色狼！......啊啊啊啊啊！"]
    ]);
    // If multiple keywords match, use the first configured response.
    const response = [...responses].find(([keyword]) =>
      event.text.includes(keyword)
    )?.[1];
    if (response) {
      const reply = document.createElement("div");
      reply.className = "game-event-effect__response";
      reply.textContent = response;
      content.appendChild(reply);
    }
  }
  overlay.appendChild(content);
  // Scenario frames grow with their content; use the outer viewport for effects.
  let effectDocument = document;
  try {
    if (window.frameElement?.closest("#scenarioGame")) {
      effectDocument = window.frameElement.ownerDocument;
    }
  } catch {
    // Standalone or cross-origin embeds keep their own viewport.
  }
  effectDocument.body.appendChild(overlay);
  // A timer also cleans up if CSS animations are disabled or interrupted.
  setTimeout(() => {
    overlay.remove();
    gameEffectPlaying = false;
    event.onComplete?.();
    playNextGameEffect();
  }, durationMs);
}

initializeEquipmentControls();

// Stage preferences travel with participant snapshots and exported game data.
function getStageImage(participant) {
  if (participant.stageImage) return participant.stageImage;
  const match = (participant.avatar || "").match(/(?:^|\/)assets\/avatar\/regular\/profile\/(avatar-(?:\d{2}|jp|kr|vn|us))\.webp$/);
  return match ? `assets/avatar/regular/fullbody/${match[1]}.webp` : participant.avatar || "";
}

function isOnStage(participant) {
  if (typeof participant.onStage === "boolean") return participant.onStage;
  return /(?:^|\/)assets\/avatar\/regular\/profile\/avatar-(?:\d{2}|jp|kr|vn|us)\.webp$/.test(participant.avatar || "");
}

function stageNoteCharacters(value) {
  const text = typeof value === "string" ? value : "";
  if (typeof Intl.Segmenter === "function") {
    return Array.from(new Intl.Segmenter("zh-Hant", { granularity: "grapheme" }).segment(text), item => item.segment);
  }
  return Array.from(text);
}

function normalizeStageNote(value) {
  return stageNoteCharacters(value).slice(0, 100).join("");
}

function createStageNote() {
  const wrapper = element("div", undefined, "participant-stage__note");
  const input = element("textarea", undefined, "participant-stage__note-input");
  input.id = "stageNote";
  input.rows = 1;
  input.setAttribute("aria-label", "舞台腳註，最多100字");
  input.setAttribute("autocomplete", "off");
  input.spellcheck = false;
  input.readOnly = tournamentFrozen;
  input.value = normalizeStageNote(gameConfig.stageNote);
  gameConfig.stageNote = input.value;
  const counter = element("div", undefined, "participant-stage__note-count");
  counter.id = "stageNoteCount";
  input.setAttribute("aria-describedby", counter.id);
  let composing = false;
  const resize = () => {
    input.style.height = "auto";
    input.style.height = `${Math.max(40, input.scrollHeight)}px`;
  };
  const update = () => {
    if (composing) return;
    const value = normalizeStageNote(input.value);
    if (input.value !== value) input.value = value;
    gameConfig.stageNote = value;
    counter.textContent = `${stageNoteCharacters(value).length}／100`;
    resize();
    saveCurrentTournamentRoundSnapshot();
  };
  input.addEventListener("compositionstart", () => { composing = true; });
  input.addEventListener("compositionend", () => { composing = false; update(); });
  input.addEventListener("input", update);
  input.addEventListener("change", () => { update(); void saveGameState(); });
  input.addEventListener("focus", resize);
  counter.textContent = `${stageNoteCharacters(input.value).length}／100`;
  wrapper.append(input, counter);
  requestAnimationFrame(resize);
  return wrapper;
}

// Histories are read in tournament order. The live round replaces its saved snapshot.
function getStageStatusData() {
  const personal = new Map();
  const ties = new Map();
  const current = new Map();
  const teamStreaks = new Map();
  const identity = participant => participant.participantKey || `legacy:${participant.name}`;
  const advance = (map, key, result) => {
    if (result !== "win" && result !== "loss") return;
    const previous = map.get(key);
    map.set(key, { result, count: previous?.result === result ? previous.count + 1 : 1 });
  };
  const rounds = tournamentRounds
    .filter(snapshot => Number(snapshot.tournamentRoundNumber) < Number(tournamentRoundNumber))
    .sort((a, b) => Number(a.tournamentRoundNumber) - Number(b.tournamentRoundNumber));
  rounds.push({ participants, roundHistory, current: true });
  rounds.forEach(snapshot => {
    const people = new Map((snapshot.participants || []).map(p => [String(p.id), p]));
    (snapshot.roundHistory || []).forEach(record => {
      Object.entries(record.results || {}).forEach(([id, result]) => {
        if (!["win", "loss", "tie"].includes(result)) return;
        let person;
        if (record.mode === "team") {
          if (snapshot.current) advance(teamStreaks, String(id), result);
          person = people.get(String(record.representatives?.[`team-${id}`]));
        } else if (record.mode === "normal") {
          person = people.get(String(id));
        }
        if (!person) return;
        const key = identity(person);
        advance(personal, key, result);
        ties.set(key, result === "tie" ? (ties.get(key) || 0) + 1 : 0);
        if (snapshot.current) {
          const stats = current.get(key) || { wins: 0, losses: 0 };
          if (result === "win") stats.wins++;
          if (result === "loss") stats.losses++;
          current.set(key, stats);
        }
      });
    });
  });
  return { personal, current, teamStreaks, ties };
}

function getStageStatusMessages(participant, data) {
  const messages = [];
  const key = participant.participantKey || `legacy:${participant.name}`;
  const stats = data.current.get(key) || { wins: 0, losses: 0 };
  if (participant.equipment?.length === 1) {
    const allLast = participants.length > 1 && participants.every(p => p.equipment?.length === 1);
    messages.push(allLast ? "LAST，一把定江山" : stats.wins === 0 ? "LAST，一勝難求" : "LAST");
  }
  const streak = data.personal.get(key);
  if (streak?.count >= 2) {
    messages.push(`${streak.count}連${streak.result === "win" ? "勝" : "敗"}`);
  }
  if ((data.ties.get(key) || 0) >= 3) messages.push("纏鬥中");
  const opponents = participants.filter(p => p.id !== participant.id && !p.eliminated);
  if (!gameConfig.teamMode && !participant.eliminated && participant.equipment?.length > 0 &&
      stats.losses === 0 && opponents.length > 0 &&
      opponents.every(p => p.equipment?.length === 1)) {
    messages.push("一敗未嘗");
  }
  const teamStreak = gameConfig.teamMode && participant.teamId != null
    ? data.teamStreaks.get(String(participant.teamId)) : null;
  if (teamStreak?.count >= 2) {
    messages.push(`團隊${teamStreak.count}連${teamStreak.result === "win" ? "勝" : "敗"}`);
  }
  if (roundNumber === 0 && participants.length > 1) {
    const startingCount = p => (p.initialEquipment || p.equipment || []).length;
    const counts = participants.map(startingCount);
    const count = startingCount(participant);
    if (Math.max(...counts) - count >= 2) messages.push("劣勢開局");
    if (count - Math.min(...counts) >= 2) messages.push("優勢開局");
  }
  return messages;
}

// Reveal state follows participant objects and resets when a round is restarted.
const stagePenaltyReveals = new WeakMap();

function getRoundStagePenalty() {
  const penalty = gameConfig.eliminationPenalty?.trim() || "";
  if (!penalty || hasPendingEquipment() || gameConfig.zenraHandBefore) return "";
  const completed = gameConfig.manualSettlementState === "completed" ||
    (!gameConfig.manualSettlementState && !!getRoundEndResult());
  return completed ? penalty : "";
}

function updateStagePenalty(figure, participant, penalty) {
  figure.querySelector(".participant-stage__penalty")?.remove();
  if (!penalty) {
    stagePenaltyReveals.delete(participant);
    return;
  }
  const key = JSON.stringify([tournamentRoundNumber, penalty]);
  const holder = element("span", undefined, "participant-stage__penalty");
  if (stagePenaltyReveals.get(participant) === key) {
    holder.appendChild(element("span", penalty, "participant-stage__penalty-text"));
  } else {
    const button = element("button", "罰", "participant-stage__penalty-button");
    button.type = "button";
    button.setAttribute("aria-label", `${getParticipantDisplayName(participant)}：揭曉處罰內容`);
    button.addEventListener("click", () => {
      stagePenaltyReveals.set(participant, key);
      queueGameEffect("penalty", penalty, participant);
      const text = element("span", penalty, "participant-stage__penalty-text is-revealing");
      holder.replaceChildren(text);
      text.addEventListener("animationend", () => text.classList.remove("is-revealing"), {once: true});
    });
    holder.appendChild(button);
  }
  figure.querySelector(".participant-stage__status-reserved").appendChild(holder);
}

function getStageEquipmentStatus(participant) {
  if (!Array.isArray(participant.equipment)) return "";
  if (participant.equipment.length === 0) return "脫光全裸";
  return getEquipmentPatternResults(
    participant, getAccumulatedEquipmentHistory(participant)
  ).join("；");
}

function updateStageStatus() {
  const lines = document.querySelectorAll(".participant-stage__status-line");
  if (!lines.length) return;

  const data = getStageStatusData();
  const byId = new Map(participants.map(person => [String(person.id), person]));
  const roundPenalty = getRoundStagePenalty();
  const eliminatedTeamIds = roundPenalty && gameConfig.teamMode
    ? new Set(teams.filter(team => team.eliminated).map(team => team.id))
    : null;

  lines.forEach(line => {
    const participant = byId.get(line.dataset.participantId);
    const text = participant ? getStageStatusMessages(participant, data).join("；") : "";
    line.textContent = text;
    line.title = text;
    const equipmentLine = line.nextElementSibling;
    const equipmentText = participant ? getStageEquipmentStatus(participant) : "";
    equipmentLine.textContent = equipmentText;
    equipmentLine.title = equipmentText;
    if (participant) {
      const penalty = participant.eliminated || eliminatedTeamIds?.has(participant.teamId) ? roundPenalty : "";
      updateStagePenalty(line.closest(".participant-stage__person"), participant, penalty);
      if (scenarioGameActive) {
        const text = getCampaignStageResponse(participant);
        const existing = line.parentElement.querySelector(".campaign-stage__response");
        if (text && existing?.textContent !== text) {
          existing?.remove();
          line.parentElement.appendChild(createCampaignStageResponse(text));
        } else if (!text) {
          existing?.remove();
        }
      }
    }
  });
}

function openStagePortraitZoom(portrait, image, point) {
  if (!portrait.isConnected || !image.naturalWidth || !image.naturalHeight) return;

  let host = document;
  try {
    host = window.parent.document;
  } catch {
    // Cross-origin embeds keep the viewer in their own window.
  }

  const previous = host.querySelector(".stage-portrait-dialog");
  if (previous?.open) return;

  const bounds = image.getBoundingClientRect();
  const zoom = 5 * Math.min(bounds.width / image.naturalWidth, bounds.height / image.naturalHeight);
  const width = Math.round(image.naturalWidth * zoom);
  const height = Math.round(image.naturalHeight * zoom);
  if (!width || !height) return;

  const dialog = host.createElement("dialog");
  dialog.className = "stage-portrait-dialog";
  dialog.setAttribute("aria-label", `${image.alt}，人像放大 5 倍`);

  const close = host.createElement("button");
  close.type = "button";
  close.className = "stage-portrait-dialog__close";
  close.textContent = "關閉";
  close.addEventListener("click", () => dialog.close());

  const viewport = host.createElement("div");
  viewport.className = "stage-portrait-dialog__viewport";
  viewport.tabIndex = 0;
  viewport.setAttribute("aria-label", "放大人像，可拖曳或捲動查看");

  const canvas = host.createElement("div");
  canvas.className = "stage-portrait-dialog__canvas";
  const enlarged = host.createElement("img");
  enlarged.src = image.currentSrc || image.src;
  enlarged.alt = image.alt;
  enlarged.width = width;
  enlarged.height = height;
  enlarged.draggable = false;
  canvas.appendChild(enlarged);
  viewport.appendChild(canvas);
  dialog.append(viewport, close);
  host.body.appendChild(dialog);
  dialog.addEventListener("close", () => {
    dialog.remove();
    portrait.focus({ preventScroll: true });
  }, { once: true });
  dialog.showModal();
  close.focus({ preventScroll: true });

  const sourceLeft = bounds.left + (bounds.width - width / 5) / 2;
  const sourceTop = bounds.top + (bounds.height - height / 5) / 2;
  const targetX = point ? Math.max(0, Math.min(width, (point.clientX - sourceLeft) * 5)) : width / 2;
  const targetY = point ? Math.max(0, Math.min(height, (point.clientY - sourceTop) * 5)) : height / 2;
  viewport.scrollLeft = enlarged.offsetLeft + targetX - viewport.clientWidth / 2;
  viewport.scrollTop = enlarged.offsetTop + targetY - viewport.clientHeight / 2;

  let drag;
  viewport.addEventListener("pointerdown", event => {
    if (event.pointerType === "touch" || event.button !== 0 || event.target !== enlarged) return;
    event.preventDefault();
    drag = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener("pointermove", event => {
    if (!drag) return;
    viewport.scrollLeft = drag.left + drag.x - event.clientX;
    viewport.scrollTop = drag.top + drag.y - event.clientY;
  });
  viewport.addEventListener("lostpointercapture", () => { drag = undefined; });
}

function enableStagePortraitZoom(portrait, image) {
  portrait.tabIndex = 0;
  portrait.setAttribute("role", "button");
  portrait.setAttribute("aria-label", `放大人像：${image.alt}`);
  image.draggable = false;

  portrait.addEventListener("click", event => {
    openStagePortraitZoom(portrait, image, event.detail ? event : null);
  });
  portrait.addEventListener("keydown", event => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    openStagePortraitZoom(portrait, image);
  });

  let touchStart;
  let holdTimer;
  const resetHold = () => {
    clearTimeout(holdTimer);
    touchStart = undefined;
  };

  portrait.addEventListener("touchstart", event => {
    resetHold();
    if (event.touches.length !== 1 || !image.naturalWidth) return;
    touchStart = event.touches[0];
    holdTimer = setTimeout(() => openStagePortraitZoom(portrait, image, touchStart), 400);
  }, { passive: true });
  portrait.addEventListener("touchmove", event => {
    if (!touchStart) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch.identifier !== touchStart.identifier ||
        Math.hypot(touch.clientX - touchStart.clientX, touch.clientY - touchStart.clientY) > 8) resetHold();
  }, { passive: true });
  portrait.addEventListener("touchend", resetHold);
  portrait.addEventListener("touchcancel", resetHold);
  portrait.addEventListener("contextmenu", event => {
    if (touchStart) event.preventDefault();
  });
}

function getStageParticipantCaption(participant) {
  if (!scenarioGameActive) return getParticipantDisplayName(participant);

  const age = normalizeParticipantAge(participant.age);
  const country = participant.country ?? getInternationalParticipantIdentity(participant.avatar)?.country;
  const location = country ? `來自${country}` : participant.origin ? `${participant.origin}人` : "";
  return [participant.name, age === "" ? "" : `${age}歲`, location]
    .filter(part => part !== "").join("，");
}

function renderStage({ cast, renderStatus, actionRow = false } = {}) {
  let stage = document.getElementById("participantStage");
  if (!stage) {
    stage = element("section", undefined, "participant-stage");
    stage.id = "participantStage";
    stage.setAttribute("aria-label", "Game Stage");
    document.getElementById("roundActions").before(stage);
  }
  const previousScroll = stage.querySelector(".participant-stage__track")?.scrollLeft || 0;
  stage.replaceChildren();
  const stageCast = cast ?? participants.filter(p => isOnStage(p) && getStageImage(p));
  if (!cast && gameConfig.teamMode) {
    const teamOrder = new Map(teams.map((team, index) => [team.id, index]));
    // Sort only the stage cast; stable sorting preserves each team's member order.
    // Unassigned participants stay in their original order after the known teams.
    stageCast.sort((a, b) =>
      (teamOrder.get(a.teamId) ?? teams.length) -
      (teamOrder.get(b.teamId) ?? teams.length)
    );
  }
  stage.hidden = stageCast.length === 0;
  if (!stageCast.length) return stage;
  const header = element("div", undefined, "participant-stage__header");
  header.appendChild(element("h3", "Game Stage"));
  const navigation = element("div", undefined, "participant-stage__navigation");
  const track = element("div", undefined, "participant-stage__track");
  track.tabIndex = 0;
  track.setAttribute("role", "group");
  track.setAttribute("aria-label", "參賽者，可左右捲動");
  for (const [text, direction] of [["←", -1], ["→", 1]]) {
    const button = element("button", text);
    button.type = "button";
    button.setAttribute("aria-label", direction < 0 ? "舞台向左捲動" : "舞台向右捲動");
    button.addEventListener("click", () => track.scrollBy({left: direction * track.clientWidth * 0.75,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"}));
    navigation.appendChild(button);
  }
  header.appendChild(navigation);
  stageCast.forEach(p => {
    const figure = element("figure", undefined, "participant-stage__person");
    figure.dataset.participantId = String(p.id);
    const portrait = element("div", undefined, "participant-stage__portrait");
    const image = element("img");
    image.alt = getParticipantDisplayName(p);
    image.loading = "lazy";
    image.src = getStageImage(p);
    image.addEventListener("error", () => {
      if (!renderStatus) {
        figure.hidden = true;
      } else if (p.avatar && image.getAttribute("src") !== p.avatar) {
        image.src = p.avatar;
      } else {
        image.hidden = true;
      }
    });
    enableStagePortraitZoom(portrait, image);
    portrait.appendChild(image);
    const actions = actionRow ? element("div", undefined, "participant-stage__actions") : null;
    const status = element("div", undefined, "participant-stage__status");
    if (renderStatus) {
      renderStatus(status, p, actions);
    } else {
      const statusLine = element("div", undefined, "participant-stage__status-line");
      statusLine.dataset.participantId = String(p.id);
      status.append(statusLine, element("div", undefined, "participant-stage__status-reserved"));
    }
    figure.appendChild(portrait);
    if (actions) figure.appendChild(actions);
    figure.append(element("figcaption", getStageParticipantCaption(p)), status);
    track.appendChild(figure);
  });
  stage.append(header, track);
  if (actionRow) {
    const description = element("p", undefined, "participant-stage__description");
    description.hidden = true;
    stage.appendChild(description);
  }
  if (!renderStatus) {
    stage.appendChild(createStageNote());
    updateStageStatus();
  }
  track.scrollLeft = previousScroll;
  const updateNavigation = () => {
    const overflow = track.scrollWidth > track.clientWidth + 1;
    navigation.hidden = !overflow;
    navigation.children[0].disabled = track.scrollLeft <= 1;
    navigation.children[1].disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
  };
  track.addEventListener("scroll", updateNavigation, {passive: true});
  stageResizeObserver ||= new ResizeObserver(updateNavigation);
  stageResizeObserver.disconnect();
  stageResizeObserver.observe(track);
  requestAnimationFrame(updateNavigation);
  return stage;
}
var stageResizeObserver;

function animateStage(ids, effect) {
  const targets = new Set(ids.map(String));
  const figures = [...document.querySelectorAll(".participant-stage__person")]
    .filter(node => targets.has(node.dataset.participantId));
  if (!figures.length) return;
  const track = figures[0].parentElement;
  const visible = figures.some(figure =>
    figure.offsetLeft >= track.scrollLeft &&
    figure.offsetLeft + figure.offsetWidth <= track.scrollLeft + track.clientWidth
  );
  if (!visible) {
    const first = figures[0];
    track.scrollLeft = first.offsetLeft - (track.clientWidth - first.offsetWidth) / 2;
  }
  figures.forEach(node => {
    node.classList.remove("is-glowing", "is-shaking");
    void node.offsetWidth;
    const className = effect === "shake" ? "is-shaking" : "is-glowing";
    node.classList.add(className);
    node.addEventListener("animationend", () => node.classList.remove(className), {once: true});
  });
}

// Scenario modes share the campaign's normal hand-result cards.
function renderScenarioHandResults({ cast, throws, number }) {
  renderNormalResults(cast, throws, calculateNormalResults(cast, throws), [], number);
}
