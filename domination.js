const dominationScenario = "domination";
const dominationAssetVersion = new URL(document.currentScript.src).searchParams.get("v");
const dominationRounds = 5;
const dominationUnlockCount = 33;
const dominationPlayerRate = 50;
const dominationOpponentRate = 50;
const dominationFists = ["rock", "paper", "scissors"];
const dominationHiddenCast = {
  mx: { name: "賈西亞小姐", country: "墨西哥", lang: "es", text: "¿Qué? ¡No puede ser!" },
  fr: { name: "馬汀小姐", country: "法國", lang: "fr", text: "Quoi ? C’est pas possible !" },
  ru: { name: "斯密諾夫小姐", country: "俄羅斯", lang: "ru", text: "Что? Не может быть!" },
  in: { name: "辛格小姐", country: "印度", lang: "hi", text: "क्या? ऐसा नहीं हो सकता!" }
};
let dominationState;
let dominationCast;
let dominationTrack;
const dominationExposureReplies = new Set();

function getDominationAvatars(group) {
  const regular = DEFAULT_PARTICIPANT_AVATARS.filter(avatar =>
    Boolean(getInternationalParticipantIdentity(avatar)) === (group === "international"));
  return group === "local" ? regular : regular.concat(
    Object.keys(dominationHiddenCast).map(code => `assets/hidden/profile/avatar-${code}.webp`)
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
      age: hidden ? "" : createRandomParticipantAge(avatar),
      origin: group === "local" ? drawCampaignOrigin() : "",
      hands: [],
      quit: false,
      penalized: false
    };
  });
}

function getDominationHiddenIdentity(avatar) {
  const code = avatar.match(/^assets\/hidden\/profile\/avatar-([a-z]{2})\.webp$/)?.[1];
  return dominationHiddenCast[code];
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
    if (!Array.isArray(roster) || roster.length !== avatars.size) throw new Error("Invalid domination roster");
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
    avatar, name: getDominationHiddenIdentity(avatar)?.name ?? name, age, origin, quit, penalized,
    hands: hands.map(({ player, opponent }) => ({ player, opponent }))
  }));
  dominationState = {
    scenario: dominationScenario, version: 1, phase, round,
    local: copyRoster(local), international: copyRoster(international)
  };
  scenarioGameActive = true;
  dominationExposureReplies.clear();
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
    return getCampaignInternationalResponse(opponent) ?? hidden ??
      { text: campaignStageReplies.rewardSelected[choices.rewardSelected] };
  }
  if (participant.group !== "local" || opponent.quit) return undefined;

  let situation;
  if (dominationState.phase === "finished" && losses === 5 && !opponent.penalized) {
    situation = "rewardDefeat";
  } else if (dominationExposureReplies.has(opponent)) {
    situation = "stripped";
  } else if (!opponent.hands.length && opponent === current) {
    return { text: getCampaignOpeningReplies(opponent.avatar)[choices.opening] };
  } else {
    const history = opponent.hands.map(hand => {
      const player = getDominationResult(hand);
      return { results: { 1: player, 2: player === "win" ? "loss" : "win" } };
    });
    situation = getCampaignStageSituation({ id: 2, initialEquipment: [] },
      { id: 1, initialEquipment: [] }, history);
  }
  return { text: campaignStageReplies[situation]?.[choices[situation]] };
}

function renderDomination(message = "") {
  const { phase, round, local, international } = dominationState;
  const current = getDominationOpponent();
  const finished = phase === "finished";
  const title = phase === "international" ? "國際制霸" : "制霸模式";
  document.getElementById("operationHeading").textContent = finished ? "制霸模式 · 比賽總結" :
    `${title} · 第 ${round}／${dominationRounds} 輪`;

  if (!dominationTrack) buildDominationStage();
  refreshDominationStage(current);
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
    const hands = roster.flatMap(opponent => opponent.hands.slice(round - 1, round));
    const wins = hands.filter(hand => getDominationResult(hand) === "win").length;
    controls.appendChild(element("p", `第${round}輪結束，本輪${wins}勝${hands.length - wins}敗。`));
    const hasNextRound = round < dominationRounds && roster.some(opponent => !opponent.quit);
    const next = element("button", hasNextRound ? "下一輪" :
      phase === "local" && canUnlockDomination(local) ? "進入國際制霸" : "比賽總結");
    next.type = "button";
    next.addEventListener("click", advanceDomination);
    controls.appendChild(next);
  } else {
    const opponents = local.concat(international);
    const total = opponents.reduce((count, opponent) => count + opponent.hands.length, 0);
    const wins = opponents.reduce((count, opponent) => count + getDominationRecord(opponent).losses, 0);
    controls.appendChild(element("p", `我 · ${total} 場 · ${wins} 勝 ${total - wins} 敗`));
  }
  if (message) {
    const feedback = element("p", message);
    feedback.setAttribute("role", "status");
    controls.appendChild(feedback);
  }
  operationList.replaceChildren(controls);
}

function buildDominationStage() {
  const { phase, local, international } = dominationState;
  const groups = phase === "finished" ? ["local", "international"] : [phase];
  dominationCast = groups.flatMap(group => (group === "local" ? local : international).map(opponent => {
    const hidden = getDominationHiddenIdentity(opponent.avatar);
    return {
      id: opponent.avatar, name: hidden ? `${opponent.name}，來自${hidden.country}` : opponent.name,
      avatar: opponent.avatar, age: opponent.age, origin: opponent.origin, group,
      onStage: true,
      stageImage: hidden ? opponent.avatar.replace("/profile/", "/fullbody/") : undefined,
      opponent, hidden, choices: sampleCampaignStageReplies(opponent.avatar)
    };
  }));
  const stage = renderStage({ cast: dominationCast, renderStatus() {} });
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
    figure.hidden = opponent.quit && !finished;
    figure.toggleAttribute("data-quit", opponent.quit);
    const active = opponent === current;
    figure.setAttribute("aria-current", String(active));
    if (active) currentFigure = figure;
    const status = figure.querySelector(".participant-stage__status");
    const { wins, losses } = getDominationRecord(opponent);
    const stripped = isDominationStripped(opponent, current);
    const details = [`${wins} 勝 ${losses} 敗`];
    if (stripped) details.push("脫光全裸");
    if (opponent.quit) details.push("已退場");
    const reply = getDominationReply(participant, current);
    const canQuit = !finished && !current && stripped && !opponent.quit;
    const canPenalize = finished && losses === dominationRounds;
    const revision = JSON.stringify([details, reply?.text, canQuit, canPenalize, opponent.penalized]);
    if (status.dataset.revision === revision) return;
    status.dataset.revision = revision;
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
        status.appendChild(element("span", campaignRewardPenalty, "participant-stage__penalty-text"));
      } else {
        addAction("罰", "button-discard", () => {
          opponent.penalized = true;
          queueGameEffect("penalty", campaignRewardPenalty, participant);
          renderDomination();
        });
      }
    }

    function addAction(text, className, action) {
      const button = element("button", text, className);
      button.type = "button";
      button.setAttribute("aria-label", `${opponent.name}：${text}`);
      button.addEventListener("click", action);
      status.appendChild(button);
    }
  });
  if (currentFigure) {
    dominationTrack.scrollLeft = currentFigure.offsetLeft - (dominationTrack.clientWidth - currentFigure.clientWidth) / 2;
  }
}

function playDominationHand(opponent, player) {
  if (opponent !== getDominationOpponent()) return;
  const hand = {
    player,
    opponent: computerFistAgainst(player, dominationOpponentRate, dominationPlayerRate)
  };
  const result = getDominationResult(hand);
  const detail = `我 ${fistEmoji(player)}　${opponent.name} ${fistEmoji(hand.opponent)}`;
  if (result === "tie") {
    renderDomination(`${detail}　平手，再猜一把。`);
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
        newlyStripped.push(participant.id);
        dominationExposureReplies.add(rival);
      }
    }
  }
  renderDomination(`${detail}　${result === "win" ? "我獲勝" : "對手獲勝"}。`);
  if (newlyStripped.length) animateStage(newlyStripped, "shake");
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
