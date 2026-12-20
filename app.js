import { db, doc, setDoc, getDoc, updateDoc, onSnapshot } from "./firebase.js";
import {
  createInitialGameState,
  prepareChoicesReveal,
  resolveTurnDecisions,
  revealNextCard,
  startNextRound
} from "./gameLogic.js";
import {
  showView,
  renderWaitingRoom,
  renderGameBoard,
  renderGameOver,
  openCardModal,
  closeCardModal,
  bindCardModalEvents
} from "./ui.js";

let currentRoomCode = null;
let myPlayerId = localStorage.getItem("incan_player_id") || "p_" + Math.random().toString(36).slice(2, 9);
localStorage.setItem("incan_player_id", myPlayerId);

let unsubscribe = null;
let latestRoom = null;
let lastSeenCardKey = null;
let modalAutoCloseTimer = null;

bindCardModalEvents(() => latestRoom?.path || []);

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function getPlayerName() {
  return document.getElementById("input-name").value.trim() || "นักสำรวจ";
}

function showError(msg) {
  document.getElementById("lobby-error").textContent = msg;
}

function subscribeToRoom(roomCode) {
  if (unsubscribe) unsubscribe();
  currentRoomCode = roomCode;
  lastSeenCardKey = null;
  clearTimeout(modalAutoCloseTimer);
  closeCardModal();

  document.getElementById("display-room-code").textContent = roomCode;
  document.getElementById("room-info").classList.remove("hidden");

  const ref = doc(db, "incanRooms", roomCode);
  unsubscribe = onSnapshot(ref, (snap) => {
    if (!snap.exists()) return;
    latestRoom = snap.data();

    if (latestRoom.status === "waiting") {
      showView("view-waiting");
      renderWaitingRoom(latestRoom, myPlayerId);
    } else if (latestRoom.status === "playing") {
      showView("view-game");

      const path = latestRoom.path || [];
      const newestCard = path[path.length - 1];
      const cardKey = newestCard ? `${latestRoom.round}-${path.length}-${newestCard.id}` : null;
      const animatedIds = new Set();

      if (newestCard && cardKey !== lastSeenCardKey) {
        lastSeenCardKey = cardKey;
        if (newestCard.type === "hazard") animatedIds.add(newestCard.id);

        const priorSameHazard =
          newestCard.type === "hazard" &&
          path.slice(0, -1).some((c) => c.type === "hazard" && c.hazardType === newestCard.hazardType);

        openCardModal(newestCard, {
          isReplay: false,
          isDuplicateHazard: priorSameHazard,
          onRevealComplete: () => {
            clearTimeout(modalAutoCloseTimer);
            if (newestCard.type !== "hazard") {
              modalAutoCloseTimer = setTimeout(() => closeCardModal(), 1800);
            }
          }
        });
      }

      renderGameBoard(latestRoom, myPlayerId, animatedIds);
      handleHostAutomation(latestRoom);
    } else if (latestRoom.status === "finished") {
      clearTimeout(modalAutoCloseTimer);
      closeCardModal();
      showView("view-gameover");
      renderGameOver(latestRoom, myPlayerId);
    }
  });
}

async function handleHostAutomation(room) {
  if (room.hostId !== myPlayerId || room.phase !== "deciding") return;

  const activePlayers = room.players.filter((p) => p.inTemple);
  if (activePlayers.length === 0) return;

  let botsChanged = false;
  const updatedPlayers = room.players.map((p) => {
    if (p.isBot && p.inTemple && !p.decision) {
      botsChanged = true;
      const hazardCount = room.path.filter((c) => c.type === "hazard").length;
      const leaveChance = p.roundGems > 8 ? 0.55 : hazardCount >= 3 ? 0.45 : 0.2;
      return { ...p, decision: Math.random() < leaveChance ? "return" : "continue" };
    }
    return p;
  });

  if (botsChanged) {
    await updateDoc(doc(db, "incanRooms", currentRoomCode), { players: updatedPlayers });
    return;
  }

  const allDecided = activePlayers.every((p) => p.decision !== null);
  if (allDecided) {
    const nextState = prepareChoicesReveal(structuredClone(room));
    await updateDoc(doc(db, "incanRooms", currentRoomCode), nextState);
  }
}

document.getElementById("btn-create-room").addEventListener("click", async () => {
  showError("");
  const roomCode = generateRoomCode();
  const roomData = {
    code: roomCode,
    hostId: myPlayerId,
    status: "waiting",
    players: [{ id: myPlayerId, name: getPlayerName(), isBot: false }]
  };
  await setDoc(doc(db, "incanRooms", roomCode), roomData);
  subscribeToRoom(roomCode);
});

document.getElementById("btn-join-room").addEventListener("click", async () => {
  showError("");
  const code = document.getElementById("input-room-code").value.trim().toUpperCase();
  if (!code) return showError("กรุณากรอกรหัสห้อง");

  const ref = doc(db, "incanRooms", code);
  const snap = await getDoc(ref);
  if (!snap.exists()) return showError("ไม่พบห้องนี้");

  const room = snap.data();
  if (room.status !== "waiting") return showError("เกมนี้เริ่มไปแล้ว");
  if (room.players.length >= 8) return showError("ห้องเต็มแล้ว (สูงสุด 8 คน)");

  const alreadyIn = room.players.some((p) => p.id === myPlayerId);
  if (!alreadyIn) {
    room.players.push({ id: myPlayerId, name: getPlayerName(), isBot: false });
    await updateDoc(ref, { players: room.players });
  }
  subscribeToRoom(code);
});

document.getElementById("btn-add-bot").addEventListener("click", async () => {
  if (!latestRoom || latestRoom.players.length >= 8) return;
  const botNum = latestRoom.players.filter((p) => p.isBot).length + 1;
  const players = [...latestRoom.players, { id: `bot_${Date.now()}`, name: `บอท ${botNum}`, isBot: true }];
  await updateDoc(doc(db, "incanRooms", currentRoomCode), { players });
});

document.getElementById("btn-start-game").addEventListener("click", async () => {
  if (!latestRoom) return;
  const initialState = createInitialGameState(latestRoom.players);
  await updateDoc(doc(db, "incanRooms", currentRoomCode), initialState);
});

async function submitDecision(choice) {
  if (!latestRoom || !currentRoomCode) return;
  const updatedPlayers = latestRoom.players.map((p) =>
    p.id === myPlayerId ? { ...p, decision: choice } : p
  );
  await updateDoc(doc(db, "incanRooms", currentRoomCode), { players: updatedPlayers });
}

document.getElementById("btn-continue").addEventListener("click", () => submitDecision("continue"));
document.getElementById("btn-return").addEventListener("click", () => submitDecision("return"));

document.getElementById("btn-show-choices").addEventListener("click", async () => {
  if (!latestRoom || latestRoom.hostId !== myPlayerId) return;
  const resolved = resolveTurnDecisions(structuredClone(latestRoom));
  await updateDoc(doc(db, "incanRooms", currentRoomCode), resolved);
});

document.getElementById("btn-reveal-card").addEventListener("click", async () => {
  if (!latestRoom || latestRoom.hostId !== myPlayerId) return;
  const nextState = revealNextCard(structuredClone(latestRoom));
  await updateDoc(doc(db, "incanRooms", currentRoomCode), nextState);
});

document.getElementById("btn-next-round").addEventListener("click", async () => {
  if (!latestRoom) return;
  const nextState = startNextRound(structuredClone(latestRoom));
  await updateDoc(doc(db, "incanRooms", currentRoomCode), nextState);
});

document.getElementById("btn-finish-game").addEventListener("click", async () => {
  await updateDoc(doc(db, "incanRooms", currentRoomCode), { status: "finished", phase: "gameOver" });
});

document.getElementById("btn-play-again").addEventListener("click", async () => {
  if (!latestRoom) return;
  const initialState = createInitialGameState(latestRoom.players);
  await updateDoc(doc(db, "incanRooms", currentRoomCode), initialState);
});

document.getElementById("btn-copy-code").addEventListener("click", () => {
  navigator.clipboard.writeText(currentRoomCode);
});

function leaveToLobby() {
  if (unsubscribe) unsubscribe();
  unsubscribe = null;
  currentRoomCode = null;
  latestRoom = null;
  lastSeenCardKey = null;
  clearTimeout(modalAutoCloseTimer);
  closeCardModal();
  document.getElementById("room-info").classList.add("hidden");
  showView("view-lobby");
}

document.getElementById("btn-leave-room").addEventListener("click", leaveToLobby);
document.getElementById("btn-back-lobby").addEventListener("click", leaveToLobby);
