import { getPlayerTotalScore } from "./gameLogic.js";

export function showView(viewId) {
  document.querySelectorAll(".view").forEach((el) => el.classList.add("hidden"));
  document.getElementById(viewId).classList.remove("hidden");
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

export function renderGameBoard(room, myPlayerId) {
  const isHost = room.hostId === myPlayerId;
  const me = room.players.find((p) => p.id === myPlayerId);

  document.getElementById("game-round").textContent = room.round;
  document.getElementById("deck-count").textContent = room.deck.length;

  const pathLeftover = room.path.reduce((s, c) => s + (c.leftover || 0), 0);
  const pathArtifacts = room.path.filter((c) => c.type === "artifact" && !c.claimed).length;
  document.getElementById("path-leftover").textContent = pathLeftover;
  document.getElementById("path-artifacts").textContent = pathArtifacts;

  // Hazard badges
  const hazardCounts = {};
  room.path.forEach((c) => {
    if (c.type === "hazard") hazardCounts[c.name] = (hazardCounts[c.name] || 0) + 1;
  });
  document.getElementById("hazard-tracker").innerHTML = Object.entries(hazardCounts)
    .map(([name, count]) => `<span class="hazard-badge">⚠️ ${name}: ${count}/2</span>`)
    .join("");

  // Cards on path
  document.getElementById("temple-path").innerHTML = room.path
    .map((c) => {
      if (c.type === "treasure") {
        return `
          <div class="quest-card treasure">
            <div class="card-title">สมบัติ</div>
            <div class="card-icon">💎</div>
            <div class="card-title">${c.value} เม็ด</div>
            ${c.leftover > 0 ? `<div class="card-leftover">เหลือ ${c.leftover}</div>` : `<div class="card-sub">แบ่งหมดแล้ว</div>`}
          </div>`;
      }
      if (c.type === "artifact") {
        return `
          <div class="quest-card artifact">
            <div class="card-title">${c.name}</div>
            <div class="card-icon">${c.icon}</div>
            <div class="card-title">${c.value} แต้ม</div>
            <div class="card-sub">${c.claimed ? "เก็บไปแล้ว" : "ยังอยู่บนทาง"}</div>
          </div>`;
      }
      return `
        <div class="quest-card hazard">
          <div class="card-title">กับดัก</div>
          <div class="card-icon">${c.icon}</div>
          <div class="card-title">${c.name}</div>
          <div class="card-sub">อันตราย!</div>
        </div>`;
    })
    .join("");

  document.getElementById("game-message").textContent = room.message || "";

  // Players strip
  document.getElementById("game-players").innerHTML = room.players
    .map((p) => {
      const classes = ["player-card"];
      if (!p.inTemple) classes.push("out");
      if (p.busted) classes.push("busted");
      if (p.id === myPlayerId) classes.push("me");

      let statusText = "กำลังสำรวจ...";
      if (p.busted) statusText = "💥 วิหารพัง (เสียเพชร)";
      else if (!p.inTemple) statusText = "⛺ กลับค่ายแล้ว";
      else if (p.decision) statusText = "✅ เลือกแล้ว";

      const artTotal = (p.artifacts || []).reduce((s, a) => s + a.value, 0);

      return `
        <div class="${classes.join(" ")}">
          <div class="p-head">
            <span>${p.isBot ? "🤖 " : ""}${p.name}</span>
            <span>⛺ ${p.tentGems + artTotal}</span>
          </div>
          <div class="p-stats">
            <span>ในมือ: ${p.roundGems}</span>
            <span>🗿 ${p.artifacts?.length || 0}</span>
          </div>
          <div class="p-status">${statusText}</div>
        </div>`;
    })
    .join("");

  // Decision controls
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

  // Host controls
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