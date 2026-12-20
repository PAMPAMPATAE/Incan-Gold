import { TREASURE_VALUES, HAZARDS, ARTIFACTS, TOTAL_ROUNDS } from "./constants.js";

export function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildBaseDeck() {
  const treasures = TREASURE_VALUES.map((val, idx) => ({
    id: `t-${idx}`,
    type: "treasure",
    value: val,
    leftover: 0
  }));

  const hazards = [];
  Object.keys(HAZARDS).forEach((hazardKey) => {
    for (let i = 0; i < 3; i++) {
      hazards.push({
        id: `h-${hazardKey}-${i}`,
        type: "hazard",
        hazardType: hazardKey,
        name: HAZARDS[hazardKey].name,
        icon: HAZARDS[hazardKey].icon
      });
    }
  });

  return [...treasures, ...hazards];
}

export function createInitialGameState(players) {
  const resetPlayers = players.map((p) => ({
    ...p,
    tentGems: 0,
    roundGems: 0,
    artifacts: [],
    inTemple: true,
    busted: false,
    decision: null
  }));

  const removedHazards = [];
  const deck = prepareRoundDeck(1, removedHazards);

  const initialState = {
    status: "playing",
    round: 1,
    phase: "deciding",
    deck,
    path: [],
    removedHazards,
    players: resetPlayers,
    lastChoices: [],
    message: "เปิดวิหารที่ 1! กดสำรวจต่อหรือกลับค่าย"
  };

  return revealNextCard(initialState);
}

export function prepareRoundDeck(roundNumber, removedHazards) {
  let deck = buildBaseDeck();

  const countsToRemove = {};
  removedHazards.forEach((h) => {
    countsToRemove[h] = (countsToRemove[h] || 0) + 1;
  });

  deck = deck.filter((card) => {
    if (card.type === "hazard" && countsToRemove[card.hazardType] > 0) {
      countsToRemove[card.hazardType]--;
      return false;
    }
    return true;
  });

  const artifactsToAdd = ARTIFACTS.slice(0, roundNumber).map((a) => ({
    ...a,
    type: "artifact",
    claimed: false
  }));

  return shuffle([...deck, ...artifactsToAdd]);
}

export function prepareChoicesReveal(state) {
  return {
    ...state,
    phase: "revealingChoices",
    message: "ทุกคนเลือกครบแล้ว! กดปุ่มเพื่อดูตัวเลือกของผู้เล่น"
  };
}

export function revealNextCard(state) {
  if (state.deck.length === 0) {
    return {
      ...state,
      phase: "roundEnd",
      message: "การ์ดหมดวิหารแล้ว! ทุกคนกลับค่ายอย่างปลอดภัย"
    };
  }

  const nextCard = state.deck.shift();
  const activePlayers = state.players.filter((p) => p.inTemple);

  if (nextCard.type === "treasure") {
    const share = Math.floor(nextCard.value / activePlayers.length);
    const remainder = nextCard.value % activePlayers.length;
    nextCard.leftover = remainder;

    state.players.forEach((p) => {
      if (p.inTemple) p.roundGems += share;
    });

    state.path.push(nextCard);
    state.message = `พบสมบัติ ${nextCard.value} เม็ด! แบ่งคนละ ${share} เม็ด (เหลือบนทาง ${remainder} เม็ด)`;
  } else if (nextCard.type === "artifact") {
    state.path.push(nextCard);
    state.message = `พบวัตถุโบราณ "${nextCard.name}" (${nextCard.value} แต้ม)! ออกคนเดียวถึงจะได้ไป!`;
  } else if (nextCard.type === "hazard") {
    const duplicate = state.path.find(
      (c) => c.type === "hazard" && c.hazardType === nextCard.hazardType
    );
    state.path.push(nextCard);

    if (duplicate) {
      state.players.forEach((p) => {
        if (p.inTemple) {
          p.roundGems = 0;
          p.inTemple = false;
          p.busted = true;
        }
        p.decision = null;
      });
      state.removedHazards.push(nextCard.hazardType);
      state.phase = "roundEnd";
      state.message = `💥 เจอ${nextCard.name}ซ้ำ! วิหารพังทลาย ทุกคนที่อยู่ข้างในเสียเพชรรอบนี้ทั้งหมด!`;
      return state;
    } else {
      state.message = `⚠️ พบกับดัก ${nextCard.name} ครั้งที่ 1! ถ้าเจออีกครั้งวิหารจะถล่ม!`;
    }
  }

  state.players.forEach((p) => (p.decision = null));
  state.phase = "deciding";
  return state;
}

export function resolveTurnDecisions(state) {
  const activeBeforeExit = state.players.filter((p) => p.inTemple);
  state.lastChoices = activeBeforeExit.map((p) => ({
    id: p.id,
    name: p.name,
    isBot: Boolean(p.isBot),
    decision: p.decision || "continue"
  }));

  const leaving = activeBeforeExit.filter((p) => p.decision === "return");
  const staying = activeBeforeExit.filter((p) => p.decision === "continue");

  if (leaving.length > 0) {
    let totalLeftover = 0;
    state.path.forEach((c) => {
      if (c.type === "treasure" && c.leftover > 0) {
        totalLeftover += c.leftover;
      }
    });

    const bonusShare = Math.floor(totalLeftover / leaving.length);
    const remainingAfterExit = totalLeftover % leaving.length;

    state.path.forEach((c) => {
      if (c.type === "treasure") c.leftover = 0;
    });
    if (remainingAfterExit > 0) {
      const lastTreasure = [...state.path].reverse().find((c) => c.type === "treasure");
      if (lastTreasure) lastTreasure.leftover = remainingAfterExit;
    }

    const claimedArtifacts = [];
    if (leaving.length === 1) {
      state.path.forEach((c) => {
        if (c.type === "artifact" && !c.claimed) {
          c.claimed = true;
          claimedArtifacts.push({ name: c.name, value: c.value });
        }
      });
    }

    leaving.forEach((p) => {
      p.tentGems += p.roundGems + bonusShare;
      p.roundGems = 0;
      p.inTemple = false;
      p.decision = null;
      if (claimedArtifacts.length > 0) {
        p.artifacts.push(...claimedArtifacts);
      }
    });
  }

  staying.forEach((p) => {
    p.decision = null;
  });

  if (staying.length === 0) {
    state.phase = "roundEnd";
    state.message = `ผู้เล่นทุกคนกลับค่ายอย่างปลอดภัย! จบวิหารที่ ${state.round}`;
    return state;
  }

  state.phase = "revealingCard";
  state.message = "ดูตัวเลือกครบแล้ว! กดเปิดการ์ดสมบัติหรือกับดักใบถัดไป";
  return state;
}

export function startNextRound(state) {
  const nextRound = state.round + 1;
  if (nextRound > TOTAL_ROUNDS) {
    state.phase = "gameOver";
    state.status = "finished";
    state.message = "จบการผจญภัยทั้ง 5 วิหารแล้ว!";
    return state;
  }

  state.round = nextRound;
  state.path = [];
  state.lastChoices = [];
  state.deck = prepareRoundDeck(nextRound, state.removedHazards);
  state.players.forEach((p) => {
    p.roundGems = 0;
    p.inTemple = true;
    p.busted = false;
    p.decision = null;
  });

  return revealNextCard(state);
}

export function getPlayerTotalScore(player) {
  const artifactTotal = (player.artifacts || []).reduce((sum, a) => sum + a.value, 0);
  return player.tentGems + artifactTotal;
}
