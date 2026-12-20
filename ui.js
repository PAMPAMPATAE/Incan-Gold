import { getPlayerTotalScore } from "./gameLogic.js";

let flipTimer = null;
let hazardAnimTimer = null;
let revealDoneTimer = null;

function clearRevealTimers() {
  clearTimeout(flipTimer);
  clearTimeout(hazardAnimTimer);
  clearTimeout(revealDoneTimer);
}

function getHazardAnimClass(card) {
  if (card.type !== "hazard" || !card.hazardType) return "";
  return `anim-${card.hazardType}`;
}

export function showView(viewId) {
  document.querySelectorAll(".view").forEach((el) => el.classList.add("hidden"));
  document.getElementById(viewId).classList.remove("hidden");
}

export function openCardModal(
  card,
  { isReplay = false, isDuplicateHazard = false, onRevealComplete = null } = {}
) {
  clearRevealTimers();

  const modal = document.getElementById("card-modal");
  const box = document.getElementById("card-modal-box");
  const flipInner = document.getElementById("flip-card-inner");
  const badge = document.getElementById("modal-badge");
  const icon = document.getElementById("modal-icon");
  const title = document.getElementById("modal-title");
  const detail = document.getElementById("modal-detail");
  const okBtn = document.getElementById("btn-modal-ok");

  box.className = `card-modal-box ${card.type}`;
  flipInner.style.transition = "none";
  flipInner.classList.remove("is-flipped");

  if (card.type === "treasure") {
    icon.textContent = "💎";
    title.textContent = `สมบัติ ${card.value} เม็ด`;
    detail.textContent =
      card.leftover > 0
        ? `แบ่งให้ผู้สำรวจแล้ว ยังมีเศษเหลือบนทาง ${card.leftover} เม็ด`
        : "แบ่งให้ผู้สำรวจในวิหารครบถ้วนแล้ว";
  } else if (card.type === "artifact") {
    icon.textContent = card.icon || "🗿";
    title.textContent = `${card.name} (${card.value} แต้ม)`;
    detail.textContent = card.claimed
      ? "มีผู้สำรวจเก็บไปแล้ว"
      : "ต้องออกจากวิหารคนเดียวถึงจะคว้าวัตถุโบราณนี้ได้!";
  } else {
    icon.textContent = card.icon || "⚠️";
    title.textContent = `กับดัก: ${card.name}`;
    detail.textContent = isDuplicateHazard
      ? "💥 เจอซ้ำครั้งที่ 2! วิหารพังทลาย ทุกคนในวิหารเสียเพชรรอบนี้!"
      : "⚠️ เจอครั้งแรก! ถ้าเจอซ้ำในวิหารนี้จะถล่มทันที";
  }

  modal.classList.remove("hidden");

  void flipInner.offsetWidth;
  flipInner.style.transition = "";

  if (isReplay) {
    badge.textContent = "ทบทวนการ์ดบนทาง";
    detail.classList.remove("is-hidden-detail");
    okBtn.disabled = false;
    box.classList.add("is-revealed");
    flipInner.classList.add("is-flipped");
    return;
  }

  badge.textContent = "กำลังเปิดการ์ด...";
  detail.classList.add("is-hidden-detail");
  okBtn.disabled = true;

  flipTimer = setTimeout(() => {
    flipInner.classList.add("is-flipped");

    if (card.type === "hazard" && card.hazardType) {
      hazardAnimTimer = setTimeout(() => {
        void box.offsetWidth;
        box.classList.add(`modal-anim-${card.hazardType}`);
      }, 300);
    }

    revealDoneTimer = setTimeout(() => {
      badge.textContent = "การ์ดที่เพิ่งเปิด!";
      detail.classList.remove("is-hidden-detail");
      box.classList.add("is-revealed");
      okBtn.disabled = false;
      if (typeof onRevealComplete === "function") {
        onRevealComplete();
      }
    }, 650);
  }, 550);
}

export function closeCardModal() {
  clearRevealTimers();
  document.getElementById("card-modal").classList.add("hidden");
}

export function bindCardModalEvents(getPath) {
  document.getElementById("btn-close-modal").addEventListener("click", closeCardModal);
  document.getElementById("btn-modal-ok").addEventListener("click", closeCardModal);
  document.getElementById("card-modal").addEventListener("click", (e) => {
    if (e.target.id === "card-modal") closeCardModal();
  });

  document.getElementById("temple-path").addEventListener("click", (e) => {
    const cardEl = e.target.closest(".quest-card");
    if (!cardEl) return;
    const idx = Number(cardEl.dataset.index);
    const path = getPath() || [];
    const card = path[idx];
    if (!card) return;

    const priorSameHazard =
      card.type === "hazard" &&
      path.slice(0, idx).some((c) => c.type === "hazard" && c.hazardType === card.hazardType);

    openCardModal(card, { isReplay: true, isDuplicateHazard: priorSameHazard });
  });
}

export function renderWaitingRoom(room, myPlayerId) {
  const isHost = room.hostId === myPlayerId;
  document.getElementById("waiting-count").textContent = room.players.length;

  const list = document.getElementById("waiting-player-list");
  list.innerHTML = room.players
    .map(
      (p) => `
      <div class="waiting-player">
        <span>${p.isBot ? "🤖" : "Explorer"} ${p.name}</span>
        ${p.id === room.hostId ? "<span>👑</span>" : ""}
      </div>`
    )
    .join("");

  document.getElementById("btn-add-bot").classList.toggle("hidden", !isHost || room.players.length >= 8);
  document.getElementById("btn-start-game").classList.toggle("hidden", !isHost || room.players.length < 2);
  document.getElementById("waiting-status").classList.toggle("hidden", isHost);
}

export function renderGameBoard(room, myPlayerId, animatedCardIds = new Set()) {
  const isHost = room.hostId === myPlayerId;
  const me = room.players.find((p) => p.id === myPlayerId);

  document.getElementById("game-round").textContent = room.round;
  document.getElementById("deck-count").textContent = room.deck.length;

  const pathLeftover = room.path.reduce((s, c) => s + (c.leftover || 0), 0);
  const pathArtifacts = room.path.filter((c) => c.type === "artifact" && !c.claimed).length;
  document.getElementById("path-leftover").textContent = pathLeftover;
  document.getElementById("path-artifacts").textContent = pathArtifacts;

  const hazardCounts = {};
  room.path.forEach((c) => {
    if (c.type === "hazard") hazardCounts[c.name] = (hazardCounts[c.name] || 0) + 1;
  });
  document.getElementById("hazard-tracker").innerHTML = Object.entries(hazardCounts)
    .map(([name, count]) => `<span class="hazard-badge">⚠️ ${name}: ${count}/2</span>`)
    .join("");

  document.getElementById("temple-path").innerHTML = room.path
    .map((c, idx) => {
      const animClass = animatedCardIds.has(c.id) ? getHazardAnimClass(c) : "";
      if (c.type === "treasure") {
        return `
          <div class="quest-card treasure revealed ${animClass}" data-index="${idx}" title="คลิกเพื่อดูรายละเอียด">
            <div class="card-title">สมบัติ</div>
            <div class="card-icon">💎</div>
            <div class="card-title">${c.value} เม็ด</div>
            ${c.leftover > 0 ? `<div class="card-leftover">เหลือ ${c.leftover}</div>` : `<div class="card-sub">แบ่งหมดแล้ว</div>`}
          </div>`;
      }
      if (c.type === "artifact") {
        return `
          <div class="quest-card artifact revealed ${animClass}" data-index="${idx}" title="คลิกเพื่อดูรายละเอียด">
            <div class="card-title">${c.name}</div>
            <div class="card-icon">${c.icon}</div>
            <div class="card-title">${c.value} แต้ม</div>
            <div class="card-sub">${c.claimed ? "เก็บไปแล้ว" : "ยังอยู่บนทาง"}</div>
          </div>`;
      }
      return `
        <div class="quest-card hazard revealed ${animClass}" data-index="${idx}" title="คลิกเพื่อดูรายละเอียด">
          <div class="card-title">กับดัก</div>
          <div class="card-icon">${c.icon}</div>
          <div class="card-title">${c.name}</div>
          <div class="card-sub">อันตราย!</div>
        </div>`;
    })
    .join("");

  document.getElementById("game-message").textContent = room.message || "";

  document.getElementById("game-players").innerHTML = room.players
    .map((p) => {
      const isMe = p.id === myPlayerId;
      const classes = ["player-card"];
      if (!p.inTemple) classes.push("out");
      if (p.busted) classes.push("busted");
      if (isMe) classes.push("me");

      let statusText = "กำลังสำรวจ...";
      if (p.busted) statusText = "💥 วิหารพัง (เสียเพชร)";
      else if (!p.inTemple) statusText = "⛺ กลับค่ายแล้ว";
      else if (p.decision) statusText = "✅ เลือกแล้ว";

      const artTotal = (p.artifacts || []).reduce((s, a) => s + a.value, 0);
      const tentDisplay = isMe ? `⛺ ${p.tentGems + artTotal}` : "⛺ ???";

      return `
        <div class="${classes.join(" ")}">
          <div class="p-head">
            <span>${p.isBot ? "🤖 " : ""}${p.name}</span>
            <span>${tentDisplay}</span>
          </div>
          <div class="p-stats">
            <span>ในมือ: ${p.roundGems}</span>
            <span>🗿 ${p.artifacts?.length || 0}</span>
          </div>
          <div class="p-status">${statusText}</div>
        </div>`;
    })
    .join("");

  const decisionPanel = document.getElementById("decision-panel");
  const decisionStatus = document.getElementById("decision-status");
  if (room.phase === "deciding" && me && me.inTemple && !me.decision) {
    decisionPanel.classList.remove("hidden");
    decisionStatus.textContent = "เลือกการกระทำของคุณ";
  } else {
    decisionPanel.classList.add("hidden");
    if (room.phase === "deciding" && me && me.inTemple && me.decision) {
      decisionStatus.textContent = "คุณเลือกแล้ว รอผู้เล่นคนอื่น...";
    } else if (room.phase === "deciding") {
      decisionStatus.textContent = "คุณกลับค่ายแล้ว รอรอบต่อไป...";
    } else {
      decisionStatus.textContent = "";
    }
  }

  const revealControls = document.getElementById("reveal-controls");
  const btnShowChoices = document.getElementById("btn-show-choices");
  const btnRevealCard = document.getElementById("btn-reveal-card");
  const choicesSummary = document.getElementById("choices-summary");

  const revealedChoices = Array.isArray(room.lastChoices) ? room.lastChoices : [];
  const showChoicesNow = room.phase === "revealingCard" && revealedChoices.length > 0;

  revealControls.classList.toggle(
    "hidden",
    !(isHost && (room.phase === "revealingChoices" || room.phase === "revealingCard"))
  );
  btnShowChoices.classList.toggle("hidden", !(isHost && room.phase === "revealingChoices"));
  btnRevealCard.classList.toggle("hidden", !(isHost && room.phase === "revealingCard"));

  if (showChoicesNow) {
    choicesSummary.classList.remove("hidden");
    choicesSummary.innerHTML = revealedChoices
      .map((entry) => {
        const isReturn = entry.decision === "return";
        const label = isReturn ? "⛺ กลับค่าย" : "🔦 สำรวจต่อ";
        const prefix = entry.isBot ? "🤖 " : "";
        return `<span class="choice-chip ${entry.decision}">${prefix}${entry.name}: ${label}</span>`;
      })
      .join("");
  } else {
    choicesSummary.classList.add("hidden");
    choicesSummary.innerHTML = "";
  }

  const hostControls = document.getElementById("host-controls");
  const btnNext = document.getElementById("btn-next-round");
  const btnFinish = document.getElementById("btn-finish-game");
  if (isHost && room.phase === "roundEnd") {
    hostControls.classList.remove("hidden");
    const isFinal = room.round >= 5;
    btnNext.classList.toggle("hidden", isFinal);
    btnFinish.classList.toggle("hidden", !isFinal);
  } else {
    hostControls.classList.add("hidden");
  }
}

export function renderGameOver(room, myPlayerId) {
  const sorted = [...room.players].sort((a, b) => getPlayerTotalScore(b) - getPlayerTotalScore(a));
  document.getElementById("leaderboard").innerHTML = sorted
    .map((p, idx) => {
      const total = getPlayerTotalScore(p);
      const artCount = p.artifacts?.length || 0;
      return `
        <div class="leader-row ${idx === 0 ? "winner" : ""}">
          <div>
            <strong>#${idx + 1} ${p.name}</strong>
            <div style="font-size:0.8rem; color:#a89f96">เพชร ${p.tentGems} + วัตถุโบราณ ${artCount} ชิ้น</div>
          </div>
          <div style="font-size:1.25rem; font-weight:800; color:#f5b942">${total}</div>
        </div>`;
    })
    .join("");

  document.getElementById("btn-play-again").classList.toggle("hidden", room.hostId !== myPlayerId);
}
