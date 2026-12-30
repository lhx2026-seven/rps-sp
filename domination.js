const dominationScenario = "domination";
const dominationAssetVersion = new URL(document.currentScript.src).searchParams.get("v");
const dominationRounds = 5;
const dominationUnlockCount = 33;
const dominationStartingRate = 50;
const dominationRateStep = 10;
const dominationTwoLossReplies = [
  "不會吧!?我就要沒了嗎",
  "所以再輸就沒了耶",
  "這把讓我一下嘛",
  "太扯了，你運氣也太好",
  "拜託翻盤",
  "贏一把這麼難嗎",
  "集氣，我不會輸的",
  "我就知道不能退出肯定有鬼"
];
const dominationFifthRoundReplies = [
  "玩太大了啦",
  "我不知道還有這PART",
  "等一下，是我理解的那樣嗎",
  "輸了…真的要那個嗎",
  "這把贏了就沒事了吧"
];
const dominationFists = ["rock", "paper", "scissors"];
const dominationHiddenCast = {
  cn1: { name: "張小姐", country: "東北", group: "international", lang: "zh-Hant" },
  cn2: { name: "陳小姐", country: "上海", group: "international", lang: "zh-Hant" },
  cn3: { name: "阿依小姐", country: "新疆", group: "international", lang: "zh-Hant" },
  cn4: { name: "梁小姐", country: "香港", group: "international", lang: "zh-Hant" },
  mx: { name: "賈西亞小姐", country: "墨西哥", lang: "es", text: "¡Chingada madre! ¿De verdad vamos a coger?" },
  fr: { name: "貝納小姐", country: "法國", lang: "fr", text: "Putain, espèce de pervers !" },
  ru: { name: "斯密諾夫小姐", country: "俄羅斯", lang: "ru", text: "Только попробуй выиграть этот раунд!" },
  in: { name: "辛格小姐", country: "印度", lang: "hi", text: "हाय... मैं अपने परिवार का सामना नहीं कर पाऊँगी।" }
};
let dominationState;
let dominationCast;
let dominationTrack;
const dominationExposureReplies = new Set();
const dominationPendingPenalties = new Set();

function getDominationAvatars(group) {
  const regular = DEFAULT_PARTICIPANT_AVATARS.filter(avatar =>
    Boolean(getInternationalParticipantIdentity(avatar)) === (group === "international"));
  return regular.concat(
    Object.keys(dominationHiddenCast)
      .filter(code => (dominationHiddenCast[code].group || "international") === group)
      .map(code => `assets/avatar/hidden/profile/avatar-${code}.webp`)
  );
}

function createDominationRoster(group) {
  const avatars = getDominationAvatars(group);
  for (let index = avatars.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [avatars[index], avatars[other]] = [avatars[other], avatars[index]];
  }
  const names = createRandomParticipantNames(avatars.length, avatars);
  return avatars.map((avatar, index) => {
    const hidden = getDominationHiddenIdentity(avatar);
    return {
      avatar,
      name: hidden?.name ?? names[index],
      age: createDominationAge(avatar),
      origin: hidden?.group === "local" ? hidden.country : group === "local" ? drawCampaignOrigin(avatar) : "",
      hands: [],
      quit: false,
      penalized: false
    };
  });
}

function getDominationHiddenIdentity(avatar) {
  const code = avatar.match(/^assets\/avatar\/hidden\/profile\/avatar-([a-z]{2}|cn[1-4])\.webp$/)?.[1];
  return dominationHiddenCast[code];
}

function createDominationAge(avatar) {
  // These hidden groups both use ages 22–30.
  return createRandomParticipantAge(getDominationHiddenIdentity(avatar) ? "assets/avatar/regular/profile/avatar-jp.webp" : avatar);
}

function startDomination() {
  restoreDominationState({
    scenario: dominationScenario,
    version: 1,
    phase: "local",
    round: 1,
    local: createDominationRoster("local"),
    international: []
  });
}

function exportDominationState() {
  return dominationState;
}

function getDominationResult({ player, opponent }) {
  return calculateNormalResults([{ id: 1 }, { id: 2 }], { 1: player, 2: opponent })[1];
}

function getDominationRecord(opponent) {
  const losses = opponent.hands.filter(hand => getDominationResult(hand) === "win").length;
  return { losses, wins: opponent.hands.length - losses };
}

function canUnlockDomination(roster) {
  return roster.filter(opponent => getDominationRecord(opponent).losses >= 3).length >= dominationUnlockCount;
}

function validateDominationState(state) {
  const validPhase = ["local", "international", "finished"].includes(state?.phase);
  if (state?.scenario !== dominationScenario || state.version !== 1 || !validPhase ||
      !Number.isInteger(state.round) || state.round < 1 || state.round > dominationRounds ||
      !Array.isArray(state.international)) throw new Error("Invalid domination save");

  validateRoster("local", state.phase === "local");
  const unlocked = state.phase !== "local" && canUnlockDomination(state.local);
  if ((state.phase === "international" && !unlocked) ||
      (state.phase === "local" && state.international.length) ||
      (state.phase === "finished" && state.round !== dominationRounds) ||
      (state.phase === "finished" && state.international.length && !unlocked)) {
    throw new Error("Invalid domination phase");
  }
  if (state.international.length || state.phase === "international") {
    validateRoster("international", state.phase === "international");
  }

  function validateRoster(group, current) {
    const avatars = new Set(getDominationAvatars(group));
    const roster = state[group];
    const round = current ? state.round : dominationRounds;
    let waiting = false;
    // Existing international saves predate the four optional CN characters.
    const legacyInternational = group === "international" && roster?.length === avatars.size - 4 &&
      !roster.some(opponent => /avatar-cn[1-4]\.webp$/.test(opponent?.avatar));
    if (!Array.isArray(roster) || (roster.length !== avatars.size && !legacyInternational)) throw new Error("Invalid domination roster");
    for (const opponent of roster) {
      const { avatar, name, age, origin, hands, quit, penalized } = opponent;
      if (!avatars.delete(avatar) || typeof name !== "string" || !name.trim() || name.length > 64 ||
          normalizeParticipantAge(age) !== age || typeof origin !== "string" || origin.length > 16 ||
          typeof quit !== "boolean" || typeof penalized !== "boolean" ||
          !Array.isArray(hands) || hands.length > round || hands.some(hand => !hand ||
            !dominationFists.includes(hand.player) || !dominationFists.includes(hand.opponent) ||
            hand.player === hand.opponent)) throw new Error("Invalid domination opponent");
      const { losses } = getDominationRecord(opponent);
      if (quit && losses < 3) {
        throw new Error("Invalid domination withdrawal");
      }
      if (penalized && (state.phase !== "finished" || losses !== dominationRounds)) {
        throw new Error("Invalid domination penalty");
      }
      if (!quit) {
        if (hands.length < round - (current ? 1 : 0) || (waiting && hands.length === round)) {
          throw new Error("Invalid match order");
        }
        waiting ||= hands.length < round;
      }
    }
    if (waiting && roster.some(opponent => opponent.quit && opponent.hands.length === round)) {
      throw new Error("Round still in progress");
    }
  }
}

function restoreDominationState(state) {
  validateDominationState(state);
  // Retain only the gameplay fields. Replies and image state are transient.
  const { phase, round, local, international } = state;
  const copyRoster = roster => roster.map(({ avatar, name, age, origin, hands, quit, penalized }) => ({
    avatar, name: getDominationHiddenIdentity(avatar)?.name ?? name,
    age: age === "" && getDominationHiddenIdentity(avatar) ? createDominationAge(avatar) : age,
    origin, quit, penalized,
    hands: hands.map(({ player, opponent }) => ({ player, opponent }))
  }));
  dominationState = {
    scenario: dominationScenario, version: 1, phase, round,
    local: copyRoster(local), international: copyRoster(international)
  };
  scenarioGameActive = true;
  dominationExposureReplies.clear();
  dominationPendingPenalties.clear();
  dominationTrack = undefined;
  document.body.classList.add("scenario-game", "campaign-reward", "domination-game");
  resultPanel.classList.add("hidden");
  operationPanel.classList.remove("hidden");
  renderDomination();
}

function getDominationOpponent() {
  const { phase, round } = dominationState;
  if (phase === "finished") return undefined;
  return dominationState[phase].find(opponent => !opponent.quit && opponent.hands.length < round);
}

function isDominationStripped(opponent, current) {
  const hands = current ? opponent.hands.slice(0, dominationState.round - 1) : opponent.hands;
  return hands.filter(hand => getDominationResult(hand) === "win").length >= 3;
}

function getDominationReply(participant, current) {
  const { opponent, choices, hidden } = participant;
  const { losses } = getDominationRecord(opponent);
  if (opponent === current && dominationState.round === dominationRounds && losses === 4) {
    const internationalReply = getCampaignInternationalResponse(opponent) ?? (hidden?.text ? hidden : undefined);
    if (internationalReply) return internationalReply;
    choices.fifthRound ??= Math.floor(Math.random() * dominationFifthRoundReplies.length);
    return { text: dominationFifthRoundReplies[choices.fifthRound] };
  }
  if (participant.group !== "local" || opponent.quit) return undefined;
  if (opponent === current && losses === 2) {
    choices.twoLosses ??= Math.floor(Math.random() * dominationTwoLossReplies.length);
    return { text: dominationTwoLossReplies[choices.twoLosses] };
  }

  let situation;
  if (dominationState.phase === "finished" && losses === 5 && !opponent.penalized) {
    situation = "rewardDefeat";
  } else if (dominationExposureReplies.has(opponent)) {
    situation = "stripped";
  } else if (!opponent.hands.length && opponent === current) {
    return { text: getCampaignOpeningReplies(opponent.avatar)[choices.opening] };
  } else if (opponent.hands.length === 1 && losses === 1) {
    situation = "firstLoss";
  }
  return { text: campaignStageReplies[situation]?.[choices[situation]] };
}

function getDominationRoundResults(roster) {
  const lines = [];
  for (let round = 1; round <= dominationRounds; round++) {
    const played = roster.filter(person => person.hands.length >= round);
    if (!played.length || roster.some(person => !person.quit && person.hands.length < round)) break;
    const winners = played.filter(person => getDominationResult(person.hands[round - 1]) === "win");
    const stripped = winners.filter(person => person.hands.slice(0, round)
      .filter(hand => getDominationResult(hand) === "win").length === 3).map(person => person.name);
    const ending = stripped.length ? `（${stripped.join("、")}全裸）` : "";
    lines.push(`第${campaignSummaryNumber(round)}輪，${winners.length}勝${played.length - winners.length}敗${ending}`);
  }
  return lines;
}

function renderDomination(message = "") {
  const { phase, round, local, international } = dominationState;
  const current = getDominationOpponent();
  const finished = phase === "finished";
  const title = phase === "international" ? "制霸模式 · 國際制霸" : "制霸模式";
  document.getElementById("operationHeading").textContent = finished ? "制霸模式 · 比賽總結" :
    `${title} · 第 ${round}／${dominationRounds} 輪`;

  if (!dominationTrack) buildDominationStage();
  refreshDominationStage(current);
  const description = dominationTrack.nextElementSibling;
  const english = phase === "international" && round === 5;
  const context = finished ? "" : round === 3 ? "從這一輪起，累計達3敗的人，要把衣服脫光" :
    round === 5 ? (english ? "Watch out, girls with 4 losses. If you lose all 5 rounds, you will get penetrated." :
      "四連敗的請小心，如果5輪全輸的話，等一下就要被放進去") : "";
  description.textContent = context;
  description.hidden = !context;
  description.lang = english && context ? "en" : "zh-Hant";
  const controls = element("div", undefined, "campaign-reward__controls");
  if (current) {
    const active = dominationState[phase].filter(opponent => !opponent.quit);
    const played = active.filter(opponent => opponent.hands.length === round).length;
    controls.appendChild(element("p", `我 對 ${current.name} · 本輪 ${played + 1}／${active.length} 場`));
    const throws = element("div", undefined, "throw-buttons");
    for (const fist of dominationFists) {
      throws.appendChild(createThrowButton(fist, () => playDominationHand(current, fist)));
    }
    controls.appendChild(throws);
  } else if (!finished) {
    const roster = dominationState[phase];
    const hasNextRound = round < dominationRounds && roster.some(opponent => !opponent.quit);
    const next = element("button", hasNextRound ? "下一輪" :
      phase === "local" && canUnlockDomination(local) ? "進入國際制霸" : "比賽總結");
    next.type = "button";
    next.addEventListener("click", advanceDomination);
    controls.appendChild(next);
  } else {
    renderDominationResults(controls, local, international);
  }
  const history = element("div", undefined, "domination-round-results");
  for (const [label, roster] of [["制霸模式", local], ["國際制霸", international]]) {
    const lines = getDominationRoundResults(roster);
    if (!lines.length) continue;
    if (international.length) history.appendChild(element("h3", label));
    for (const line of lines) history.appendChild(element("p", line));
  }
  controls.prepend(history);
  if (message) renderScenarioHandResults(message);
  operationList.replaceChildren(controls);
}

function renderDominationResults(controls, local, international) {
  const opponents = local.concat(international);
  const fiveLosses = [];
  let total = 0;
  let wins = 0;
  let threeToFourLosses = 0;
  for (const opponent of opponents) {
    const { losses } = getDominationRecord(opponent);
    total += opponent.hands.length;
    wins += losses;
    if (losses === dominationRounds) fiveLosses.push(opponent);
    else if (losses >= 3) threeToFourLosses++;
  }

  const results = element("ul", undefined, "domination-results");
  results.append(
    element("li", `總戰績：${wins}勝${total - wins}敗，共${total}把`),
    element("li", `5戰3勝：${threeToFourLosses}人`),
    element("li", `5戰全勝：${fiveLosses.length}人`)
  );
  controls.appendChild(results);

  if (fiveLosses.every(opponent => opponent.penalized) && !dominationPendingPenalties.size) {
    const ending = element("p", fiveLosses.length
      ? "恭喜制霸！這是你應得的光榮。"
      : "可惜...功敗垂成，但至少不是毫無收穫？");
    ending.setAttribute("role", "status");
    controls.appendChild(ending);
  }

  const summary = element("details", undefined, "campaign-summary");
  summary.open = operationList.querySelector(".campaign-summary")?.open ?? false;
  const lines = [];
  for (const [title, roster] of [["制霸模式", local], ["國際制霸", international]]) {
    if (!roster.length) continue;
    if (lines.length) lines.push("");
    lines.push(title);
    for (const opponent of roster) {
      const { wins, losses } = getDominationRecord(opponent);
      lines.push("", `${getParticipantDisplayName(opponent)}｜${wins}勝${losses}敗`);
      let roundWins = 0;
      let roundLosses = 0;
      opponent.hands.forEach((hand, index) => {
        const lost = getDominationResult(hand) === "win";
        const record = lost ? `第${++roundLosses}敗` : `第${++roundWins}勝`;
        const parts = [
          `第${index + 1}輪`,
          `出${fistName(hand.opponent)}${lost ? "輸" : "贏"}我的${fistName(hand.player)}`,
          record
        ];
        if (lost && roundLosses === 3) parts.push("即全裸");
        if (lost && roundLosses === dominationRounds) {
          parts.push(`即${campaignRewardPenalty}`);
        }
        if (opponent.quit && index === opponent.hands.length - 1) parts.push("退場");
        lines.push(parts.join("，"));
      });
    }
  }
  summary.append(element("summary", "總結比賽"), element("pre", lines.join("\n")));
  controls.appendChild(summary);
}

function buildDominationStage() {
  const { phase, local, international } = dominationState;
  const groups = phase === "finished" ? ["local", "international"] : [phase];
  dominationCast = groups.flatMap(group => (group === "local" ? local : international).map(opponent => {
    const hidden = getDominationHiddenIdentity(opponent.avatar);
    return {
      id: opponent.avatar, name: opponent.name, country: hidden?.country,
      avatar: opponent.avatar, age: opponent.age, origin: opponent.origin, group,
      onStage: true,
      stageImage: hidden ? opponent.avatar.replace("/profile/", "/fullbody/") : undefined,
      opponent, hidden, choices: sampleCampaignStageReplies(opponent.avatar)
    };
  }));
  const stage = renderStage({ cast: dominationCast, renderStatus() {}, actionRow: true });
  if (stage.nextElementSibling !== operationList) operationList.before(stage);
  dominationTrack = stage.querySelector(".participant-stage__track");
}

function refreshDominationStage(current) {
  const { phase } = dominationState;
  const finished = phase === "finished";
  let currentFigure;
  dominationCast.forEach((participant, index) => {
    const { opponent } = participant;
    const figure = dominationTrack.children[index];
    figure.hidden = false;
    figure.style.order = opponent.quit ? "1" : "0";
    figure.toggleAttribute("data-quit", opponent.quit);
    const active = opponent === current;
    figure.setAttribute("aria-current", String(active));
    if (active) currentFigure = figure;
    const status = figure.querySelector(".participant-stage__status");
    const { wins, losses } = getDominationRecord(opponent);
    const stripped = isDominationStripped(opponent, current);
    const details = [`${wins} 勝 ${losses} 敗`];
    if (stripped) details.push("脫光全裸");
    if (opponent.quit) details.push("休");
    const reply = getDominationReply(participant, current);
    const canQuit = !finished && !current && stripped && losses < dominationRounds && !opponent.quit;
    const canPenalize = finished && losses === dominationRounds;
    const revision = JSON.stringify([details, reply?.text, canQuit, canPenalize, opponent.penalized]);
    if (status.dataset.revision === revision) return;
    status.dataset.revision = revision;
    const actions = figure.querySelector(".participant-stage__actions");
    actions.replaceChildren();
    status.replaceChildren(element("div", details.join(" · ")));
    if (reply?.text) status.appendChild(createCampaignStageResponse(reply.text, reply.lang));

    if (canQuit) {
      addAction("退", "button-discard domination-quit", () => {
        if (getDominationOpponent()) return;
        opponent.quit = true;
        renderDomination();
      });
    }
    if (canPenalize) {
      if (opponent.penalized) {
        actions.appendChild(element("span", campaignRewardPenalty, "participant-stage__penalty-text"));
      } else {
        addAction("罰", "button-discard", () => {
          opponent.penalized = true;
          dominationPendingPenalties.add(opponent);
          queueGameEffect("penalty", campaignRewardPenalty, participant, () => {
            dominationPendingPenalties.delete(opponent);
            renderDomination();
          });
          renderDomination();
        });
      }
    }

    function addAction(text, className, action) {
      const button = element("button", text, className);
      button.type = "button";
      button.setAttribute("aria-label", `${opponent.name}：${text}`);
      button.addEventListener("click", action);
      actions.appendChild(button);
    }
  });
  if (currentFigure) {
    dominationTrack.scrollLeft = currentFigure.offsetLeft - (dominationTrack.clientWidth - currentFigure.clientWidth) / 2;
  }
}

function playDominationHand(opponent, player) {
  if (opponent !== getDominationOpponent()) return;
  const { wins, losses } = getDominationRecord(opponent);
  const opponentRate = dominationStartingRate + (wins - losses) * dominationRateStep;
  const hand = {
    player,
    opponent: computerFistAgainst(player, opponentRate, 100 - opponentRate)
  };
  const result = getDominationResult(hand);
  const detail = {
    cast: [{ id: "player", name: "我", avatar: "" }, { ...opponent, id: "opponent" }],
    throws: { player, opponent: hand.opponent },
    number: (dominationState.displayHandNumber = (dominationState.displayHandNumber ??
      dominationState.local.concat(dominationState.international).reduce((total, person) => total + person.hands.length, 0)) + 1)
  };
  if (result === "tie") {
    renderDomination(detail);
    return;
  }
  opponent.hands.push(hand);
  dominationExposureReplies.delete(opponent);
  const newlyStripped = [];
  if (!getDominationOpponent()) {
    for (const participant of dominationCast) {
      const rival = participant.opponent;
      if (rival.hands.length === dominationState.round &&
          getDominationRecord(rival).losses === 3 &&
          getDominationResult(rival.hands.at(-1)) === "win") {
        newlyStripped.push(participant);
        dominationExposureReplies.add(rival);
      }
    }
  }
  renderDomination(detail);
  if (newlyStripped.length) {
    animateStage(newlyStripped.map(participant => participant.id), "shake");
    for (const participant of newlyStripped) {
      queueGameEffect("stripped", "脫光全裸", participant);
    }
  }
}

function advanceDomination() {
  const { phase, round, local } = dominationState;
  if (phase === "finished" || getDominationOpponent()) return;
  const roster = dominationState[phase];
  if (round < dominationRounds && roster.some(opponent => !opponent.quit)) {
    dominationState.round++;
  } else if (phase === "local" && canUnlockDomination(local)) {
    dominationState.phase = "international";
    dominationState.round = 1;
    dominationState.international = createDominationRoster("international");
    dominationTrack = undefined;
  } else {
    dominationState.phase = "finished";
    dominationState.round = dominationRounds;
    dominationTrack = undefined;
  }
  dominationExposureReplies.clear();
  renderDomination();
}
