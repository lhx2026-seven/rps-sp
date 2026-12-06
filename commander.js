const commanderScenario = "commander";
const commanderAssetVersion = new URL(document.currentScript.src).searchParams.get("v");
const commanderPlayerWinRate = 58;
const commanderFists = ["rock", "paper", "scissors"];
const commanderWardrobeGroups = [
  ["外套", "上衣"],
  ["洋裝", "褲子", "裙子", "褲襪"],
  ["胸罩"],
  ["內褲"]
];
const commanderStageReplies = {
  teamTrouble: ["被你們害慘了", "哪有這樣的啦", "沒聽錯吧", "蛤？", "會沒事的", "我可以先知道會選誰嗎", "現在轉隊來得及嗎"],
  honorSelected: ["我會一直贏吧", "你很會選嘛"],
  honorDefeat: ["我們贏了很開心，我輸掉自己OK的", "比較犧牲，獎金會比較多嗎？"]
};
const commanderPlayer = {
  id: "player", name: "我", avatar: "", age: "", initialEquipment: ["外套", "上衣", "褲子", "內褲"]
};
let commanderSave;
let commanderState;
let commanderStage;
let commanderStageKey;
let commanderStagePhase;
const commanderOpeningReplies = new Map();
const commanderResponseChoices = new Map();

function commanderRoster() {
  const convert = ({ avatar, name, age, origin }) => ({ avatar, name, age, origin });
  const domestic = createDominationRoster("local").slice(0, 13).map(convert);
  const abroad = createDominationRoster("international");
  const standard = abroad.filter(person => !getDominationHiddenIdentity(person.avatar)).slice(0, 3);
  const hidden = abroad.find(person => getDominationHiddenIdentity(person.avatar));
  return { domestic, international: standard.concat(hidden).map(convert) };
}

function getCommanderPerson({ people }, id) {
  return people.get(id);
}

function commanderPerson({ avatar, name, age, origin }) {
  const hidden = getDominationHiddenIdentity(avatar);
  return {
    id: avatar, avatar, name: hidden?.name ?? name, age, origin, country: hidden?.country,
    stageImage: hidden ? avatar.replace("/profile/", "/fullbody/") : undefined,
    onStage: true, initialEquipment: getInitialEquipmentForAvatar(avatar)
  };
}

function createCommanderState({ domestic, international, version }) {
  const teammates = domestic.slice(0, 6).map(person => person.avatar);
  const opponents = domestic.slice(6).map(person => person.avatar);
  const internationalIds = international.map(person => person.avatar);
  const characters = [commanderPlayer, ...domestic.concat(international).map(commanderPerson)];
  const state = {
    people: new Map(characters.map(person => [person.id, { ...person, equipment: [...person.initialEquipment] }])),
    teammates, opponents, international: internationalIds, version,
    allies: ["player", ...teammates], rivals: opponents, phase: "first",
    schedule: [], duel: null, records: [], settlements: [], gameResults: [], rivalTurn: 0,
    responses: new Map()
  };
  const pairs = commanderRotatesRivals(state) ? [["player"]] : opponents.map(id => ["player", id]);
  setCommanderSchedule(state, pairs);
  return state;
}

function setCommanderSchedule(state, pairs) {
  state.schedule = pairs.slice();
  startCommanderDuel(state);
}

function commanderRotatesRivals(state) {
  return state.version === 2 && (state.phase === "first" || state.phase === "first-team");
}

function startCommanderDuel(state) {
  const [left, scheduledRival] = state.schedule.shift();
  const right = commanderRotatesRivals(state) ? state.opponents[state.rivalTurn] : scheduledRival;
  state.duel = { left, right, wins: [0, 0], hands: [], pending: null };
}

function commanderDiscardOptions(person, normal) {
  return normal ? person.equipment.map(item => [item]) : commanderWardrobeGroups
    .map(group => group.filter(item => person.equipment.includes(item))).filter(group => group.length);
}

function getCommanderDiscardBlockers(person, items) {
  return person.equipment.filter(blocker => !items.includes(blocker) &&
    items.some(item => EQUIPMENT_BLOCKERS[item]?.includes(blocker)));
}

function getCommanderExposurePatterns(person) {
  const removed = person.initialEquipment
    .filter(item => !person.equipment.includes(item))
    .map(equipment => ({ equipment }));
  return getEquipmentPatternResults(person, removed);
}

function commanderEligiblePlayoff(state) {
  const clothed = state.rivals.filter(id => getCommanderPerson(state, id).equipment.length);
  return clothed.length ? clothed : state.rivals;
}

function commanderValidOrder(ids, allowed, count) {
  return Array.isArray(ids) && ids.length === count &&
    new Set(ids).size === count && ids.every(id => allowed.includes(id));
}

function assertCommander(condition) {
  if (!condition) throw new Error("Invalid commander state");
}

function applyCommanderEvent(state, event, effects = []) {
  const { phase, duel, teammates, opponents } = state;
  switch (event?.type) {
    case "order": {
      assertCommander(phase === "first-order" && commanderValidOrder(event.ids, teammates, 6));
      state.phase = "first-team";
      state.allies = ["player", ...event.ids];
      const pairs = commanderRotatesRivals(state) ? event.ids.map(id => [id])
        : event.ids.flatMap(id => opponents.map(rival => [id, rival]));
      setCommanderSchedule(state, pairs);
      return;
    }
    case "reward": {
      const opponent = getCommanderPerson(state, event.id);
      assertCommander(phase === "first-reward" && opponents.includes(event.id) && !opponent.equipment.length);
      state.settlements.push({ phase, id: event.id, text: campaignRewardPenalty });
      state.responses.set(event.id, "rewardDefeat");
      state.phase = "first-penalty";
      return;
    }
    case "reveal-penalty": {
      const settlement = state.settlements[event.index];
      assertCommander(settlement && !settlement.revealed);
      settlement.revealed = true;
      if (phase === "first-penalty") state.phase = "second-setup";
      effects.push(["penalty", settlement.text, getCommanderPerson(state, settlement.id)]);
      return;
    }
    case "second": {
      assertCommander(phase === "second-setup" && commanderValidOrder(event.ids, teammates, 3) &&
        state.international.includes(event.opponent));
      state.responses.clear();
      state.phase = "second";
      state.allies = ["player", ...event.ids];
      state.rivals = [event.opponent, ...state.international.filter(id => id !== event.opponent)];
      for (const id of state.allies) {
        const person = getCommanderPerson(state, id);
        person.equipment = [...person.initialEquipment];
      }
      setCommanderSchedule(state, state.allies.map((id, index) => [id, state.rivals[index]]));
      return;
    }
    case "playoff": {
      assertCommander(phase === "playoff-setup" && commanderEligiblePlayoff(state).includes(event.id));
      state.phase = "playoff";
      setCommanderSchedule(state, [["player", event.id]]);
      return;
    }
    case "honor": {
      assertCommander(phase === "honor-setup" && teammates.includes(event.id));
      state.responses.clear();
      state.phase = "honor";
      state.responses.set(event.id, "honorSelected");
      for (const id of ["player", event.id]) {
        const person = getCommanderPerson(state, id);
        person.equipment = [...person.initialEquipment];
      }
      setCommanderSchedule(state, [["player", event.id]]);
      return;
    }
    case "hand": {
      assertCommander(duel && !duel.pending && commanderFists.includes(event.left) && commanderFists.includes(event.right));
      const result = getDominationResult({ player: event.left, opponent: event.right });
      if (result === "tie") return;
      const loser = result === "win" ? 1 : 0;
      duel.wins[1 - loser]++;
      const hand = { left: event.left, right: event.right, rival: duel.right, loser };
      duel.hands.push(hand);
      updateCommanderHandResponses(state);
      const losingId = loser ? duel.right : duel.left;
      const person = getCommanderPerson(state, losingId);
      if (person.equipment.length) duel.pending = { id: losingId, hand };
      else completeCommanderHand(state, effects);
      return;
    }
    case "discard": {
      assertCommander(duel?.pending);
      const { id, hand } = duel.pending;
      const person = getCommanderPerson(state, id);
      const options = commanderDiscardOptions(person, phase === "honor");
      assertCommander(Number.isInteger(event.index) && event.index >= 0 && event.index < options.length);
      const previousPatterns = getCommanderExposurePatterns(person);
      const items = options[event.index];
      person.equipment = person.equipment.filter(item => !items.includes(item));
      hand.removed = items;
      if (!person.equipment.length) {
        hand.stripped = true;
        state.responses.set(id, "stripped");
        effects.push(["stripped", "脫光全裸", person]);
      } else {
        for (const pattern of getCommanderExposurePatterns(person)) {
          if (!previousPatterns.includes(pattern)) {
            state.responses.set(id, pattern === "露奶" ? "upperExposure" : "lowerExposure");
            effects.push([pattern === "露奶" ? "upperExposure" : "lowerExposure", pattern, person]);
          }
        }
      }
      duel.pending = null;
      completeCommanderHand(state, effects);
      return;
    }
    default:
      throw new Error("Unknown commander event");
  }
}

function completeCommanderHand(state, effects) {
  const { duel, phase } = state;
  const honor = phase === "honor";
  const lastHand = duel.hands.at(-1);
  const rotating = commanderRotatesRivals(state);
  if (rotating) state.rivalTurn = (state.rivalTurn + 1) % state.opponents.length;
  if (honor ? !lastHand.stripped : !duel.wins.includes(4)) {
    if (rotating) duel.right = state.opponents[state.rivalTurn];
    return;
  }
  const leftWon = honor ? lastHand.loser === 1 : duel.wins[0] === 4;
  state.records.push({
    phase, left: duel.left, right: duel.right, leftWon, rotating,
    wins: duel.wins, hands: duel.hands,
    leftStripped: state.allies.filter(id => !getCommanderPerson(state, id).equipment.length).length,
    rightStripped: state.rivals.filter(id => !getCommanderPerson(state, id).equipment.length).length
  });
  state.duel = null;
  if (state.schedule.length) {
    startCommanderDuel(state);
    return;
  }
  switch (phase) {
    case "first":
      state.phase = "first-order";
      break;
    case "first-team":
      finishCommanderGame(state, 1);
      break;
    case "second":
      finishCommanderGame(state, 2);
      break;
    case "playoff":
      state.gameResults.at(-1).leftWon = leftWon;
      state.gameResults.at(-1).decidedBy = "加賽";
      state.phase = leftWon ? "honor-setup" : "finished";
      break;
    case "honor":
      if (leftWon) {
        state.settlements.push({ phase, id: duel.right, text: "中出" });
        state.responses.set(duel.right, "honorDefeat");
      }
      state.phase = "finished";
      break;
  }
}

function finishCommanderGame(state, game) {
  const leftStripped = state.allies.filter(id => !getCommanderPerson(state, id).equipment.length).length;
  const rightStripped = state.rivals.filter(id => !getCommanderPerson(state, id).equipment.length).length;
  const tied = leftStripped === rightStripped;
  const first = game === 1;
  const firstWins = first ? state.records.filter(record => record.leftWon).length : 0;
  const leftWon = tied ? first ? firstWins * 2 > state.records.length : null : leftStripped < rightStripped;
  state.gameResults.push({ game, leftStripped, rightStripped, leftWon, decidedBy: first && tied ? "對決勝場" : "" });
  if (first) {
    state.phase = leftWon ? (rightStripped ? "first-reward" : "second-setup") : "finished";
  } else {
    state.phase = tied ? "playoff-setup" : leftWon ? "honor-setup" : "finished";
  }
}

function validateCommanderState(save) {
  assertCommander(save?.scenario === commanderScenario && [1, 2].includes(save.version) &&
    Array.isArray(save.events) && save.events.length <= 12000);
  const domestic = getDominationAvatars("local");
  const international = getDominationAvatars("international");
  validateRoster(save.domestic, domestic, 13, false);
  validateRoster(save.international, international, 4, true);
  assertCommander(save.international.filter(person => getDominationHiddenIdentity(person.avatar)).length === 1);
  const state = createCommanderState(save);
  for (const event of save.events) {
    // Older saves could start battle two without a separate penalty reveal.
    if (event.type === "second" && state.phase === "first-penalty") state.phase = "second-setup";
    applyCommanderEvent(state, event);
  }
  return state;

  function validateRoster(roster, allowed, count, abroad) {
    assertCommander(Array.isArray(roster) && roster.length === count &&
      roster.every(person => person && typeof person.name === "string" && person.name.trim() &&
        person.name.length <= 64 && normalizeParticipantAge(person.age) === person.age &&
        typeof person.origin === "string" && person.origin.length <= 16 &&
        (!abroad || person.origin === "")) &&
      commanderValidOrder(roster.map(person => person.avatar), allowed, count));
  }
}

function startCommander() {
  restoreCommanderState({ scenario: commanderScenario, version: 2, ...commanderRoster(), events: [] });
}

function restoreCommanderState(save) {
  commanderState = validateCommanderState(save);
  commanderSave = structuredClone(save);
  commanderStage = undefined;
  commanderStageKey = undefined;
  commanderStagePhase = undefined;
  commanderOpeningReplies.clear();
  commanderResponseChoices.clear();
  scenarioGameActive = true;
  document.body.classList.add("scenario-game", "campaign-reward", "commander-game");
  resultPanel.classList.add("hidden");
  operationPanel.classList.remove("hidden");
  renderCommander();
}

function exportCommanderState() {
  return commanderSave;
}

function commitCommander(event, effects) {
  if (event.type === "discard") {
    const person = getCommanderPerson(commanderState, commanderState.duel.pending.id);
    const items = commanderDiscardOptions(person, commanderState.phase === "honor")[event.index];
    assertCommander(items && !getCommanderDiscardBlockers(person, items).length);
  }
  applyCommanderEvent(commanderState, event, effects);
  commanderSave.events.push(event);
}

function getCommanderHandWinRates(state) {
  // Probabilities among decisive hands; ties keep their existing probability.
  const teammateBonus = ["first", "first-team", "second"].includes(state.phase);
  const baseLeft = state.duel.left === "player" ? commanderPlayerWinRate : teammateBonus ? 100 * 4 / 7 : 50;
  const openingWinBonus = teammateBonus && state.duel.hands[0]?.loser === 1 ? 7.14 : 0;
  const left = baseLeft + openingWinBonus;
  return { left, right: 100 - left };
}

function playCommander(playerFist) {
  const state = commanderState;
  const start = state.duel;
  if (!start || start.pending) return;
  const effects = [];
  let message = "";
  do {
    const duel = state.duel;
    const left = playerFist ?? randomFist();
    const rates = getCommanderHandWinRates(state);
    const right = computerFistAgainst(left, rates.right, rates.left);
    const result = getDominationResult({ player: left, opponent: right });
    const cast = [getCommanderPerson(state, duel.left), getCommanderPerson(state, duel.right)];
    message = { cast, throws: { [duel.left]: left, [duel.right]: right },
      number: (state.displayHandNumber = (state.displayHandNumber ??
        state.records.reduce((total, record) => total + record.hands.length, 0) + duel.hands.length) + 1) };
    // Ties have no lasting effect and do not belong in the save log.
    if (result !== "tie") commitCommander({ type: "hand", left, right }, effects);
    if (duel.pending && !playerFist) {
      const person = getCommanderPerson(state, duel.pending.id);
      const options = commanderDiscardOptions(person, state.phase === "honor");
      const legal = options.flatMap((items, index) => getCommanderDiscardBlockers(person, items).length ? [] : [index]);
      commitCommander({ type: "discard", index: legal[Math.floor(Math.random() * legal.length)] }, effects);
    }
  } while (!playerFist && state.duel === start);
  for (const effect of effects) queueGameEffect(...effect);
  renderCommander(message);
}

function chooseCommanderAction(event) {
  const effects = [];
  const finishFirstPenalty = event.type === "reveal-penalty" && commanderState.phase === "first-penalty";
  commitCommander(event, effects);
  if (finishFirstPenalty) {
    for (const effect of effects) queueGameEffect(...effect, () => renderCommander());
    return;
  }
  for (const effect of effects) queueGameEffect(...effect);
  renderCommander();
}

const commanderTitles = {
  first: "第一戰", "first-order": "第一戰 · 戰術布局", "first-team": "第一戰",
  "first-reward": "第一戰 · 處罰遊戲", "first-penalty": "第一戰 · 處罰遊戲",
  "second-setup": "第二戰 · 戰術布局", second: "第二戰",
  "playoff-setup": "第二戰 · 選擇加賽對手", playoff: "第二戰 · 加賽",
  "honor-setup": "榮譽戰", honor: "榮譽戰", finished: "比賽總結"
};

function getCommanderEncouragement(state) {
  const { phase, records, gameResults } = state;
  if (phase === "finished") {
    const honor = records.find(record => record.phase === "honor");
    if (honor) return honor.leftWon
      ? "和隊友共享勝利的甜美果實！"
      : "一路征戰，辛苦了，應該不是一無所獲吧？";
  }
  if (!["first-reward", "first-penalty", "second-setup", "honor-setup", "finished"].includes(phase)) return "";
  const result = gameResults.at(-1);
  if (!result || result.leftWon === null) return "";
  if (result.game === 1) return result.leftWon
    ? "成功晉級，對手獲得懲罰。" : "可惜...無緣晉級。";
  return result.leftWon ? "恭喜征服海內外。" : "可惜...兵敗第二戰。";
}

function renderCommander(message = "") {
  const state = commanderState;
  const { phase, duel, records } = state;
  const title = phase === "finished" && state.settlements.some(item => item.phase === "honor")
    ? "榮譽戰 · 處罰遊戲" : commanderTitles[phase];
  document.getElementById("operationHeading").textContent = `統帥模式 · ${title}`;
  renderCommanderStage(state);
  const controls = element("div", undefined, "campaign-reward__controls");
  const enteredSecondBattle = ["second-setup", "second", "playoff-setup", "playoff", "honor-setup", "honor"].includes(phase) ||
    state.gameResults.some(result => result.game === 2);
  for (const result of state.gameResults) {
    if (enteredSecondBattle && result.game === 1) continue;
    const ending = result.leftWon === null ? "雙方加賽" : result.leftWon ? "我方勝" : "我方敗";
    controls.appendChild(element("p", `第${result.game}戰，${result.rightStripped}：${result.leftStripped}，${ending}`));
  }

  if (["first", "first-order", "first-team", "second"].includes(phase)) {
    const count = ids => ids.filter(id => !getCommanderPerson(state, id).equipment.length).length;
    controls.appendChild(element("p", `全裸人數：${count(state.rivals)}：${count(state.allies)}`));
  }

  if (duel) {
    const left = getCommanderPerson(state, duel.left);
    const right = getCommanderPerson(state, duel.right);
    const stageProgress = commanderDuelProgress(state);
    controls.appendChild(element("p", `${stageProgress}${left.name} 對 ${right.name}｜${duel.wins.join("：")}`));

    if (duel.pending) {
      const person = getCommanderPerson(state, duel.pending.id);
      controls.appendChild(renderCommanderDiscardPanel(person, phase === "honor"));
    } else if (duel.left === "player") {
      const throws = element("div", undefined, "throw-buttons");
      for (const fist of commanderFists) throws.appendChild(createThrowButton(fist, () => playCommander(fist)));
      controls.appendChild(throws);
    } else {
      controls.appendChild(commanderButton("Go", () => playCommander()));
    }
  } else if (phase === "first-order") {
    renderCommanderSelection(controls, {
      instruction: "選擇隊友順序",
      groups: [{ label: "隊友", ids: state.teammates, count: 6 }],
      action: ids => ({ type: "order", ids })
    });
  } else if (phase === "first-reward") {
    renderCommanderSelection(controls, {
      instruction: "選擇要處罰的對手",
      groups: [{ label: "對手", ids: state.rivals.filter(id => !getCommanderPerson(state, id).equipment.length), count: 1 }],
      confirmText: "確定對手",
      action: ([id]) => ({ type: "reward", id })
    });
  } else if (phase === "second-setup") {
    renderCommanderSelection(controls, {
      instruction: "選擇對手及上場隊友",
      groups: [
        { label: "我的對手", ids: state.international, count: 1 },
        { label: "隊友", ids: state.teammates, count: 3 }
      ],
      action: ([opponent, ...ids]) => ({ type: "second", opponent, ids })
    });
  } else if (phase === "playoff-setup") {
    const eligible = commanderEligiblePlayoff(state);
    renderCommanderSelection(controls, {
      instruction: "選擇加賽對手",
      groups: [{ label: "加賽對手", ids: eligible, count: 1 }],
      confirmText: "開始加賽",
      action: ([id]) => ({ type: "playoff", id })
    });
    const track = commanderStage.querySelector(".participant-stage__track");
    const firstEligible = Array.from(track.children).find(figure => figure.dataset.participantId === eligible[0]);
    if (firstEligible) {
      track.scrollLeft = firstEligible.offsetLeft - (track.clientWidth - firstEligible.clientWidth) / 2;
    }
  } else if (phase === "honor-setup") {
    renderCommanderSelection(controls, {
      instruction: "選擇光榮的隊友",
      groups: [{ label: "榮譽戰隊友", ids: state.teammates, count: 1 }],
      action: ([id]) => ({ type: "honor", id })
    });
  }

  const encouragement = getCommanderEncouragement(state);
  if (encouragement) {
    const ending = element("p", encouragement);
    ending.setAttribute("role", "status");
    controls.appendChild(ending);
  }

  if (message) renderScenarioHandResults(message);
  controls.appendChild(renderCommanderRankings(state));
  if (records.length) controls.appendChild(renderCommanderSummary(state));
  operationList.replaceChildren(controls);
}

function renderCommanderDiscardPanel(person, normal) {
  const panel = element("div", undefined, "inherit-box");
  panel.appendChild(element("h3", "請選擇落敗者需脫掉的衣物"));
  panel.appendChild(element("p", normal
    ? "每次只脫一件；確認脫掉後，才可再進行下一把。"
    : "確認脫掉後，才可再進行下一把。", "small"));

  const box = element("div");
  box.appendChild(element("strong", getParticipantDisplayName(person)));
  const choices = element("div");
  choices.style.cssText = "display:flex;flex-wrap:wrap;gap:12px;margin:10px 0";
  const options = commanderDiscardOptions(person, normal);
  const blockers = options.map(items => getCommanderDiscardBlockers(person, items));
  for (const item of person.equipment) {
    const label = element("label");
    const input = element("input");
    input.type = normal ? "radio" : "checkbox";
    input.name = "commander-discard";
    input.value = item;
    const required = blockers[options.findIndex(items => items.includes(item))];
    if (required.length) {
      input.disabled = true;
      label.style.opacity = "0.45";
      label.title = `必須先脫：${required.join("、")}`;
    }
    label.append(input, document.createTextNode(" " + item));
    choices.appendChild(label);
  }

  let discardIndex = -1;
  const confirm = commanderButton("脫", () => {
    if (discardIndex >= 0) chooseCommanderAction({ type: "discard", index: discardIndex });
  });
  confirm.classList.add("button-secondary", "button-discard");
  confirm.disabled = true;
  choices.addEventListener("change", event => {
    const input = event.target;
    const group = input.checked ? options.findIndex(items => items.includes(input.value)) : -1;
    if (!normal) {
      const selected = options[group] ?? [];
      for (const checkbox of choices.querySelectorAll("input")) {
        checkbox.checked = selected.includes(checkbox.value);
      }
    }
    discardIndex = group;
    confirm.disabled = discardIndex < 0;
  });
  box.append(choices, confirm);
  panel.appendChild(box);
  return panel;
}

function commanderDuelProgress(state) {
  if (state.phase === "first" || state.phase === "first-team") {
    return `第 ${state.records.length + 1}／${commanderRotatesRivals(state) ? 7 : 49} 場 · `;
  }
  if (state.phase === "second") return `第 ${state.records.filter(record => record.phase === "second").length + 1}／4 場 · `;
  return "";
}

function commanderButton(text, action) {
  const button = element("button", text);
  button.type = "button";
  button.addEventListener("click", action);
  return button;
}

function renderCommanderSelection(controls, { instruction, groups, confirmText = "確定", action }) {
  controls.appendChild(element("p", instruction));
  const figureById = new Map(Array.from(
    commanderStage.querySelectorAll(".participant-stage__person"),
    figure => [figure.dataset.participantId, figure]
  ));
  const picks = groups.map(() => []);
  const choices = groups.map(({ label, ids, count }, groupIndex) => ids.map(id => {
    const figure = figureById.get(id);
    const caption = figure.querySelector("figcaption").textContent;
    const wrapper = element("label", undefined, "campaign-reward__select");
    const input = element("input");
    const text = element("span", `選擇${caption}`);
    input.type = "checkbox";
    input.setAttribute("aria-label", `${label}：${caption}`);
    input.addEventListener("change", () => {
      const selected = picks[groupIndex];
      if (input.checked) selected.push(id);
      else selected.splice(selected.indexOf(id), 1);
      update();
      if (["first-reward", "honor-setup"].includes(commanderState.phase)) {
        figure.querySelector(".campaign-stage__response")?.remove();
        const reply = getCommanderStageReply(getCommanderPerson(commanderState, id), commanderState,
          input.checked ? (commanderState.phase === "first-reward" ? "rewardDefeat" : "honorSelected") : undefined);
        if (reply) figure.querySelector(".participant-stage__status").appendChild(reply);
      }
    });
    wrapper.append(input, text);
    figure.querySelector(".participant-stage__status").appendChild(wrapper);
    return { id, input, text, count };
  }));
  const confirm = commanderButton(confirmText, () => chooseCommanderAction(action(picks.flat())));

  function update() {
    confirm.disabled = groups.some(({ count }, index) => picks[index].length !== count);
    choices.forEach((group, index) => {
      const selected = picks[index];
      for (const { id, input, text, count } of group) {
        const position = selected.indexOf(id);
        input.checked = position >= 0;
        input.disabled = position < 0 && selected.length >= count;
        text.textContent = position < 0 ? "選擇" : count > 1 ? `第 ${position + 1} 位` : "已選擇";
      }
    });
  }

  update();
  controls.appendChild(confirm);
}

function getCommanderOpeningReply(person, state) {
  const { duel, records } = state;
  if (!duel || duel.pending || (person.id !== duel.left && person.id !== duel.right)) return "";
  const replies = getCampaignOpeningReplies(person.avatar);
  if (!replies.length) return "";
  const alreadyPlayed = records.some(record => record.left === person.id ||
    record.hands.some(hand => hand.rival === person.id)) ||
    duel.hands.some(hand => duel.left === person.id || hand.rival === person.id);
  if (alreadyPlayed) return "";
  if (!commanderOpeningReplies.has(person.id)) {
    commanderOpeningReplies.set(person.id, replies[Math.floor(Math.random() * replies.length)]);
  }
  return commanderOpeningReplies.get(person.id);
}

// Replayable response situations; wording is shared with campaign mode.
function updateCommanderHandResponses(state) {
  for (const id of [state.duel.left, state.duel.right]) state.responses.delete(id);
}

function getCommanderStageReply(person, state, selectedSituation) {
  if (person.id === "player") return null;
  const teamTrouble = state.rivals.includes(person.id) && !!getCommanderStageContext(state);
  const situation = selectedSituation ?? (teamTrouble ? "teamTrouble" : state.responses.get(person.id));
  const opening = getCommanderOpeningReply(person, state);
  const international = getCampaignInternationalResponse(person) ?? getDominationHiddenIdentity(person.avatar);
  if (international) {
    return ["rewardSelected", "rewardDefeat"].includes(situation)
      ? createCampaignStageResponse(international.text, international.lang) : null;
  }
  if (!commanderResponseChoices.has(person.id)) {
    commanderResponseChoices.set(person.id, sampleCampaignStageReplies(person.avatar));
  }
  const choices = commanderResponseChoices.get(person.id);
  const pool = commanderStageReplies[situation] ?? campaignStageReplies[situation];
  if (pool && choices[situation] === undefined) choices[situation] = Math.floor(Math.random() * pool.length);
  const response = pool?.[choices[situation]];
  const text = [situation ? "" : opening, response].filter(Boolean).join("...");
  return text ? createCampaignStageResponse(text) : null;
}

function getCommanderStageContext(state) {
  if (!["first", "first-order", "first-team"].includes(state.phase)) return "";
  const reachedThreshold = state.rivals.filter(id =>
    getCommanderPerson(state, id).equipment.length === 0).length >= 3;
  return reachedThreshold ? "如果男生率隊獲勝，要從敗隊挑一位女生來幹。" : "";
}

function getCommanderStageRecords(state) {
  const totals = new Map();
  const add = (id, won) => {
    const record = totals.get(id) ?? { wins: 0, losses: 0 };
    record[won ? "wins" : "losses"]++;
    totals.set(id, record);
  };
  for (const duel of [...state.records, ...(state.duel ? [state.duel] : [])]) {
    for (const hand of duel.hands) {
      add(duel.left, hand.loser === 1);
      add(hand.rival, hand.loser === 0);
    }
  }
  return totals;
}

function getCommanderRankings(state) {
  const totals = getCommanderStageRecords(state);
  const ids = [...new Set([
    "player", ...state.teammates, ...(state.opponents ?? []),
    ...state.allies, ...state.rivals,
    ...(state.phase === "second-setup" ? state.international : []),
    ...totals.keys()
  ])];
  const rows = ids.map(id => ({
    id, team: id === "player" || state.teammates.includes(id) ? "我方" : "對手",
    ...(totals.get(id) ?? { wins: 0, losses: 0 })
  })).sort((a, b) => b.wins - a.wins || a.losses - b.losses);
  rows.forEach((row, index) => {
    const previous = rows[index - 1];
    row.rank = previous && row.wins === previous.wins && row.losses === previous.losses
      ? previous.rank : index + 1;
  });
  return rows;
}

function renderCommanderRankings(state) {
  const panel = element("section", undefined, "commander-rankings");
  const table = element("table");
  const head = element("thead");
  const headings = element("tr");
  for (const text of ["排名", "選手", "隊伍", "勝", "敗", "處罰"]) {
    const cell = element("th", text);
    cell.scope = "col";
    headings.appendChild(cell);
  }
  head.appendChild(headings);
  const body = element("tbody");
  for (const { id, rank, team, wins, losses } of getCommanderRankings(state)) {
    const row = element("tr");
    const penalties = state.settlements
      .filter(settlement => settlement.id === id && settlement.revealed)
      .map(settlement => settlement.text).join("、");
    for (const value of [rank, getCommanderPerson(state, id).name, team, wins, losses, penalties]) {
      row.appendChild(element("td", String(value)));
    }
    body.appendChild(row);
  }
  table.append(head, body);
  panel.appendChild(table);
  return panel;
}

function isCommanderHonorStage(state) {
  return ["honor-setup", "honor"].includes(state.phase) ||
    (state.phase === "finished" && state.records.some(record => record.phase === "honor"));
}

function getCommanderStageIds(state) {
  const second = ["second-setup", "second", "playoff-setup", "playoff"].includes(state.phase) ||
    (state.phase === "finished" && !isCommanderHonorStage(state) && state.gameResults?.some(result => result.game === 2));
  const honor = isCommanderHonorStage(state);
  const firstRivals = state.opponents ?? [];
  const secondRivals = state.phase === "second-setup" ? state.international :
    state.rivals.filter(id => state.international?.includes(id));
  return [...new Set([
    ...state.teammates,
    ...(second ? [...secondRivals, ...firstRivals] : honor ? [...firstRivals, ...secondRivals] : state.rivals)
  ])];
}

function isCommanderResting(state, id) {
  if (state.duel && [state.duel.left, state.duel.right].includes(id)) return false;
  const { phase } = state;
  if (phase === "first-order") return !state.teammates.includes(id);
  if (phase === "second-setup") return ![...state.teammates, ...state.international].includes(id);
  if (phase === "honor-setup") return !state.teammates.includes(id);
  if (phase === "playoff-setup") return !commanderEligiblePlayoff(state).includes(id);
  if (phase === "first-reward") return !(state.opponents.includes(id) && !getCommanderPerson(state, id).equipment.length);
  if (["first", "first-team"].includes(phase) && state.opponents.includes(id)) return false;
  if (phase === "first" && state.teammates.includes(id)) return false;
  return !(state.schedule ?? []).some(pair => pair.includes(id));
}

function renderCommanderStage(state) {
  const { phase, duel } = state;
  const resetToLeft = ["first-order", "second-setup", "honor-setup"].includes(phase) && commanderStagePhase !== phase;
  commanderStagePhase = phase;
  const honor = isCommanderHonorStage(state);
  const cast = getCommanderStageIds(state).map(id => getCommanderPerson(state, id));
  const key = cast.map(person => person.id).join("|");
  if (commanderStageKey !== key) {
    commanderStageKey = key;
    commanderStage = renderStage({ cast, renderStatus() {}, actionRow: true });
    if (commanderStage.nextElementSibling !== operationList) operationList.before(commanderStage);
  }
  let description = commanderStage.querySelector(".participant-stage__description");
  if (!description) {
    description = element("p", undefined, "participant-stage__description");
    commanderStage.appendChild(description);
  }
  const context = getCommanderStageContext(state);
  description.textContent = context;
  description.hidden = !context;
  const track = commanderStage.querySelector(".participant-stage__track");
  const totals = getCommanderStageRecords(state);
  let focus;
  for (const [index, figure] of Array.from(track.children).entries()) {
    const person = cast[index];
    const computerDuel = duel && duel.left !== "player";
    const active = person.id === duel?.left || (!computerDuel && person.id === duel?.right);
    const actions = figure.querySelector(".participant-stage__actions");
    actions.replaceChildren();
    state.settlements.forEach((settlement, index) => {
      if (settlement.id !== person.id) return;
      if (settlement.revealed) {
        actions.appendChild(element("span", settlement.text, "participant-stage__penalty-text"));
      } else {
        const reveal = commanderButton("罰", () => chooseCommanderAction({ type: "reveal-penalty", index }));
        reveal.classList.add("button-discard");
        reveal.setAttribute("aria-label", `${person.name}：罰`);
        actions.appendChild(reveal);
      }
    });
    const isOpponent = !state.teammates.includes(person.id) || (honor && person.id === duel?.right);
    figure.querySelector("figcaption").textContent = getStageParticipantCaption(person) + (isOpponent ? "（對手）" : "");
    const status = figure.querySelector(".participant-stage__status");
    const { wins, losses } = totals.get(person.id) ?? { wins: 0, losses: 0 };
    const details = [`${wins} 勝 ${losses} 敗`];
    if (!person.equipment.length) details.push("脫光全裸");
    if (isCommanderResting(state, person.id)) details.push("休");
    status.replaceChildren(element("div", details.join(" · ")));
    const reply = getCommanderStageReply(person, state);
    if (reply) status.appendChild(reply);
    figure.setAttribute("aria-current", String(active));
    if (person.id === (computerDuel ? duel.left : duel?.right)) focus = figure;
  }
  if (focus && focus !== commanderStage.activeOpponent) {
    track.scrollLeft = focus.offsetLeft - (track.clientWidth - focus.clientWidth) / 2;
  }
  if (resetToLeft) track.scrollLeft = 0;
  commanderStage.activeOpponent = focus;
}

function getCommanderSummaryLines({ records, settlements, people, gameResults }) {
  const lines = [];
  let firstMatch = 0, secondMatch = 0;
  const firstRecords = records.filter(record => ["first", "first-team"].includes(record.phase));
  records.forEach((record, index) => {
    const { phase, left, right, wins, hands } = record;
    const first = ["first", "first-team"].includes(phase);
    const player = left === "player";
    const a = people.get(left).name;
    const leftLabel = player ? "我" : `${a}(${first ? "隊友" : "我方"})`;
    const rivalLabel = id => people.get(id).name + (player ? "" : "(對方)");
    const score = `${wins[0]}勝${wins[1]}敗`;
    if (lines.length) lines.push("");
    if (first) lines.push(`第一戰第${++firstMatch}場｜${leftLabel}${score}`);
    else {
      const title = phase === "second" ? `第二戰第${++secondMatch}場` : phase === "playoff" ? "第二戰加賽" : "榮譽戰";
      lines.push(`${title}，${leftLabel}vs${rivalLabel(right)}｜${score}`);
    }
    hands.forEach((hand, handIndex) => {
      const parts = [`第${campaignSummaryNumber(handIndex + 1)}把`,
        `${leftLabel}出${fistName(hand.left)}${hand.loser === 1 ? "贏" : "輸"}${rivalLabel(hand.rival)}`];
      if (hand.removed?.length) {
        const loser = hand.loser === 0 ? (player ? "我" : a) : people.get(hand.rival).name;
        parts.push(`${loser}脫${hand.removed.join("、")}${hand.stripped ? "全裸" : ""}`);
      } else if (hand.stripped) {
        parts.push(`${hand.loser === 0 ? a : people.get(hand.rival).name}全裸`);
      }
      if (phase === "honor" && handIndex === hands.length - 1 && record.leftWon &&
          settlements.some(item => item.phase === "honor" && item.id === right)) parts.push("被中出");
      lines.push(parts.join("，"));
    });
    const next = records[index + 1];
    if (first && (!next || !["first", "first-team"].includes(next.phase)) &&
        gameResults.some(result => result.game === 1)) {
      const won = firstRecords.filter(record => record.leftWon).length;
      const settlement = settlements.find(item => item.phase === "first-reward");
      const penalty = settlement ? `，對方${people.get(settlement.id).name}被插入` : "";
      lines.push(`本隊${won}勝${firstRecords.length - won}敗${penalty}。`);
    }
  });
  return lines;
}

function renderCommanderSummary(state) {
  const summary = element("details", undefined, "campaign-summary");
  summary.open = operationList.querySelector("details.campaign-summary")?.open ?? false;
  summary.append(element("summary", "總結比賽"), element("pre", getCommanderSummaryLines(state).join("\n")));
  return summary;
}
