import { createNetwork } from './net.js';

const boardElement = document.querySelector('#board');
const homeSection = document.querySelector('#home');
const gameSection = document.querySelector('#game');
const lobbyPanel = document.querySelector('#lobby-panel');
const offlinePanel = document.querySelector('#offline-panel');
const homeStatus = document.querySelector('#home-status');
let rules = null;
let game = emptyState();
let mode = 'practice';
let role = null;
let myName = '';
let opponentName = '對手';
let roomCode = '';
let votes = { host: false, guest: false };

const pillow = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 12c4-3 8 0 14 0s10-3 14 0 0 8 0 12 4 10 0 14-8 0-14 0-10 4-14 0 0-8 0-14-4-8 0-12Z"/><path class="pillow-seam" d="M16 17c3 2 4 2 8 2s6 0 8-2M16 31c3-2 4-2 8-2s6 0 8 2"/></svg>';
const donut = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 6a18 18 0 1 0 0 36 18 18 0 0 0 0-36Zm0 12a6 6 0 1 1 0 12 6 6 0 0 1 0-12Z" fill-rule="evenodd"/><path class="sprinkle" d="m13 17 3 2m17-4 2 3M9 27l3-1m23 9-2-3M19 39l1-3"/></svg>';
const opposite = (player) => player === 'X' ? 'O' : 'X';
const symbolMarkup = (player) => player === 'X' ? `<span class="piece piece-x">${pillow}</span>` : player === 'O' ? `<span class="piece piece-o">${donut}</span>` : '';
const symbolName = (player) => player === 'X' ? '枕頭' : '甜甜圈';
const localPlayer = () => role === 'host' ? game.firstPlayer : opposite(game.firstPlayer);
const playerName = (symbol) => mode === 'online' ? (symbol === localPlayer() ? myName : opponentName) : symbolName(symbol);

function emptyState(firstPlayer = 'X') {
  return {
    boards: Array.from({ length: 9 }, () => Array(9).fill(null)),
    smallWinners: Array(9).fill(null),
    smallResults: Array(9).fill(null),
    nextBoard: null,
    currentPlayer: firstPlayer,
    firstPlayer,
    outcome: null,
    moves: 0,
  };
}

const roomStatus = (state, boardIndex) => state.smallResults[boardIndex];

function setScreen(screen) {
  homeSection.hidden = screen !== 'home';
  lobbyPanel.hidden = screen !== 'lobby';
  gameSection.hidden = screen !== 'game';
  offlinePanel.hidden = screen !== 'offline';
}

function setHomeMessage(text) { homeStatus.textContent = text || ''; }

function showLobby(title, status) {
  document.querySelector('#lobby-title').textContent = title;
  document.querySelector('#lobby-status').textContent = status;
}

function render() {
  boardElement.replaceChildren();
  for (let b = 0; b < 9; b += 1) {
    const status = roomStatus(game, b);
    const targetAvailable = game.nextBoard === null || roomStatus(game, game.nextBoard) !== null;
    const allowedRoom = targetAvailable || game.nextBoard === b;
    const playable = !game.outcome && status === null && allowedRoom &&
      (mode !== 'online' || game.currentPlayer === localPlayer());
    const required = !game.outcome && game.nextBoard === b && status === null;
    const room = document.createElement('section');
    room.className = `room${playable ? ' room-playable' : ''}${required ? ' room-required' : ''}${status ? ' room-ended' : ''}`;
    room.setAttribute('aria-label', `第 ${b + 1} 間寢室${status === 'X' ? '，枕頭獲勝' : status === 'O' ? '，甜甜圈獲勝' : status === 'draw' ? '，平手' : required ? '，指定寢室' : ''}`);
    const title = document.createElement('div');
    title.className = 'room-title';
    title.innerHTML = `<span>ROOM ${String(b + 1).padStart(2, '0')}</span>${required ? '<b>你的下一站</b>' : '<span class="room-status">' + (status ? (status === 'draw' ? '平手' : `${status} WIN`) : '') + '</span>'}`;
    const cells = document.createElement('div');
    cells.className = 'small-board';
    for (let c = 0; c < 9; c += 1) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell';
      const player = game.boards[b][c];
      cell.innerHTML = symbolMarkup(player);
      cell.disabled = !playable || Boolean(player);
      cell.setAttribute('aria-label', `第 ${b + 1} 間寢室，第 ${c + 1} 格${player ? `，${player === 'X' ? '枕頭' : '甜甜圈'}` : ''}`);
      cell.addEventListener('click', () => makeMove(b, c));
      cells.append(cell);
    }
    room.append(title, cells);
    if (status) {
      const overlay = document.createElement('div');
      overlay.className = `room-overlay${status === 'draw' ? ' overlay-draw' : ''}`;
      overlay.innerHTML = status === 'draw' ? '<span>平手</span>' : symbolMarkup(status);
      room.append(overlay);
    }
    boardElement.append(room);
  }
  updateAside();
}

function updateAside() {
  const x = game.smallWinners.filter((v) => v === 'X').length;
  const o = game.smallWinners.filter((v) => v === 'O').length;
  const draws = game.smallResults.filter((result) => result === 'draw').length;
  document.querySelector('#x-score').textContent = x;
  document.querySelector('#o-score').textContent = o;
  document.querySelector('#draw-score').textContent = draws;
  document.querySelector('#move-count').textContent = `第 ${game.moves + 1} 手`;
  const player = document.querySelector('#turn-player');
  const hint = document.querySelector('#turn-hint');
  const nextRoom = document.querySelector('#next-room');
  const message = document.querySelector('#game-message');
  const names = document.querySelector('#player-names');
  const restart = document.querySelector('#restart-button');
  message.textContent = '';
  names.hidden = mode !== 'online';
  if (mode === 'online') names.textContent = `你：${myName}　·　對手：${opponentName}`;
  restart.hidden = mode !== 'online';
  if (game.outcome?.type === 'win') {
    const name = playerName(game.outcome.winner);
    player.innerHTML = `<span class="turn-symbol ${game.outcome.winner === 'X' ? 'pillow-symbol' : 'donut-symbol'}">${game.outcome.winner === 'X' ? '×' : '○'}</span><span>${name}獲勝！</span>`;
    hint.textContent = '大棋盤連成一線，恭喜獲勝。';
    nextRoom.textContent = '本局已結束';
    message.textContent = `${name}拿下宿舍！`;
  } else if (game.outcome?.type === 'draw') {
    player.innerHTML = '<span class="turn-symbol draw-symbol">＝</span><span>宿舍和平收場</span>';
    hint.textContent = '所有寢室都結束了，這局是和局。';
    nextRoom.textContent = '所有寢室都已結束';
    message.textContent = '和局！';
  } else {
    const xTurn = game.currentPlayer === 'X';
    const symbol = game.currentPlayer;
    const isMine = mode !== 'online' || symbol === localPlayer();
    player.innerHTML = `<span class="turn-symbol ${xTurn ? 'pillow-symbol' : 'donut-symbol'}">${xTurn ? '×' : '○'}</span><span>輪到${mode === 'online' ? playerName(symbol) : symbolName(symbol)}</span>`;
    if (game.nextBoard === null) {
      hint.textContent = '選一間寢室，開始第一場小對決。';
      nextRoom.textContent = '第一手可以選任何寢室';
    } else if (roomStatus(game, game.nextBoard) !== null) {
      hint.textContent = `第 ${game.nextBoard + 1} 間已結束，這一步自由選房。`;
      nextRoom.textContent = `第 ${game.nextBoard + 1} 間已結束 · 自由選擇`;
    } else {
      hint.textContent = `你被送到第 ${game.nextBoard + 1} 間寢室。`;
      nextRoom.textContent = `第 ${game.nextBoard + 1} 間寢室已標亮`;
    }
    if (mode === 'online' && !isMine) hint.textContent = `等候 ${playerName(symbol)} 下棋…`;
  }
  if (mode === 'online') {
    restart.disabled = votes[role];
    restart.innerHTML = `<span aria-hidden="true">↻</span> ${votes[role] ? '等待對方同意' : '再來一局'}`;
  }
}

function applyAndBroadcast(boardIndex, cellIndex) {
  const result = rules.applyMove(game, boardIndex, cellIndex);
  if (result.error) {
    document.querySelector('#game-message').textContent = result.error;
    return false;
  }
  game = result.state;
  render();
  if (mode === 'online' && role === 'host') network.send({ type: 'state', state: game });
  return true;
}

function makeMove(boardIndex, cellIndex) {
  if (mode === 'online' && game.currentPlayer !== localPlayer()) return;
  if (mode === 'online' && role === 'guest') {
    network.send({ type: 'move', boardIndex, cellIndex });
    return;
  }
  applyAndBroadcast(boardIndex, cellIndex);
}

function validGameState(state) {
  return state && Array.isArray(state.boards) && state.boards.length === 9 &&
    state.boards.every((board) => Array.isArray(board) && board.length === 9) &&
    Array.isArray(state.smallWinners) && state.smallWinners.length === 9 &&
    Array.isArray(state.smallResults) && state.smallResults.length === 9 &&
    ['X', 'O'].includes(state.currentPlayer) && ['X', 'O'].includes(state.firstPlayer);
}

function startNewRound() {
  const firstPlayer = opposite(game.firstPlayer);
  game = rules.createGame(firstPlayer);
  votes = { host: false, guest: false };
  render();
  network.send({ type: 'state', state: game });
}

function maybeRestart() {
  if (votes.host && votes.guest) startNewRound();
  else render();
}

function onNetworkEvent(event) {
  if (event.type === 'room-code') {
    roomCode = event.roomCode;
    document.querySelector('#room-code-display').textContent = roomCode;
    document.querySelector('#room-invite').hidden = false;
    showLobby('房間已開好', `把代碼 ${roomCode} 或邀請連結傳給對手。`);
  } else if (event.type === 'waiting') {
    showLobby('等待對手加入', `房間代碼：${event.roomCode}`);
  } else if (event.type === 'waiting-reconnect') {
    showLobby('正在重新連線', '配對伺服器暫時中斷，正在自動重試。');
  } else if (event.type === 'joining') {
    roomCode = event.roomCode;
    showLobby('正在加入房間', `正在尋找房間 ${roomCode}…`);
  } else if (event.type === 'connected') {
    setScreen('game');
    document.querySelector('#game-kicker').innerHTML = '<span class="eyebrow-dot"></span> DIRECT WEBRTC CONNECTION';
    document.querySelector('#game-heading').textContent = '宿舍對決 · 線上';
    network.send({ type: 'hello', nickname: myName });
    if (role === 'host') {
      game = rules.createGame('X');
      render();
    }
  } else if (event.type === 'connection-error') {
    showLobby('暫時無法連線', event.message);
  } else if (event.type === 'offline') {
    setScreen('offline');
  } else if (event.type === 'message') {
    const message = event.message;
    if (message.type === 'hello') {
      opponentName = String(message.nickname || '對手').slice(0, 20);
      if (role === 'host') network.send({ type: 'state', state: game });
      if (!gameSection.hidden) render();
    } else if (message.type === 'move' && role === 'host') {
      if (game.currentPlayer !== opposite(localPlayer())) {
        network.send({ type: 'reject', reason: '現在還沒輪到你下棋。' });
        return;
      }
      const result = rules.applyMove(game, message.boardIndex, message.cellIndex);
      if (result.error) network.send({ type: 'reject', reason: result.error });
      else {
        game = result.state;
        render();
        network.send({ type: 'state', state: game });
      }
    } else if (message.type === 'state' && role === 'guest' && validGameState(message.state)) {
      // 加入方只接收裁判狀態；不套用任何對手 move 或本機推算的棋盤。
      game = message.state;
      votes = { host: false, guest: false };
      render();
    } else if (message.type === 'reject' && role === 'guest') {
      document.querySelector('#game-message').textContent = String(message.reason || '這一步不合法。');
    } else if (message.type === 'restart') {
      if (role === 'host') {
        votes.guest = true;
        network.send({ type: 'restart', hostVote: votes.host, guestVote: votes.guest });
        maybeRestart();
      } else {
        votes.host = Boolean(message.hostVote);
        render();
      }
    }
  }
}

const network = createNetwork(onNetworkEvent);

function nickname() {
  const value = document.querySelector('#nickname-input').value.trim().slice(0, 20);
  return value || '玩家';
}

async function beginHost() {
  rules = await import('./game.js');
  myName = nickname();
  role = 'host';
  mode = 'online';
  game = rules.createGame('X');
  votes = { host: false, guest: false };
  document.querySelector('#room-invite').hidden = true;
  setScreen('lobby');
  showLobby('正在開房', '正在連接 PeerJS 配對伺服器…');
  network.startHost();
}

function beginJoin(code) {
  const cleanCode = String(code || '').toUpperCase().trim();
  if (!/^[A-HJ-NP-Z2-9]{4}$/.test(cleanCode)) {
    setHomeMessage('房間代碼需為 4 碼大寫英文或數字（不含 0、O、1、I）。');
    return;
  }
  myName = nickname();
  role = 'guest';
  mode = 'online';
  votes = { host: false, guest: false };
  document.querySelector('#room-invite').hidden = true;
  setScreen('lobby');
  network.joinRoom(cleanCode);
}

document.querySelector('#host-button').addEventListener('click', beginHost);
document.querySelector('#join-form').addEventListener('submit', (event) => {
  event.preventDefault();
  beginJoin(document.querySelector('#room-code-input').value);
});
document.querySelector('#room-code-input').addEventListener('input', (event) => {
  event.target.value = event.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 4);
});
document.querySelector('#start-button').addEventListener('click', async () => {
  rules = await import('./game.js');
  role = null;
  mode = 'practice';
  game = rules.createGame();
  document.querySelector('#game-kicker').innerHTML = '<span class="eyebrow-dot"></span> THE COMMON ROOM';
  document.querySelector('#game-heading').textContent = '宿舍對決';
  setScreen('game');
  render();
  gameSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
document.querySelector('#restart-button').addEventListener('click', () => {
  if (mode !== 'online' || votes[role]) return;
  votes[role] = true;
  network.send({ type: 'restart', vote: true });
  document.querySelector('#game-message').textContent = '已送出再開一局邀請，等候對方同意。';
  if (role === 'host') maybeRestart();
  else render();
});
document.querySelector('#copy-invite').addEventListener('click', async () => {
  const invite = new URL(location.href);
  invite.search = '';
  invite.searchParams.set('room', roomCode);
  const inviteField = document.querySelector('#invite-url');
  inviteField.value = invite.href;
  inviteField.hidden = true;
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(invite.href);
      copied = true;
    }
  } catch {}
  if (!copied) {
    const temporary = document.createElement('textarea');
    temporary.value = invite.href;
    temporary.setAttribute('readonly', '');
    temporary.style.position = 'fixed';
    temporary.style.opacity = '0';
    temporary.style.pointerEvents = 'none';
    document.body.append(temporary);
    temporary.focus();
    temporary.select();
    try { copied = document.execCommand('copy'); } catch {}
    temporary.remove();
  }
  if (copied) {
    showLobby('邀請連結已複製', `把連結傳給對手，或使用代碼 ${roomCode} 加入。`);
    return;
  }
  inviteField.hidden = false;
  inviteField.focus();
  inviteField.select();
  showLobby('請手動複製邀請連結', '連結已選取，請按 Ctrl+C 複製。');
});

function returnHome() {
  network.close();
  role = null;
  mode = 'practice';
  const clean = new URL(location.href);
  clean.search = '';
  history.replaceState(null, '', clean);
  setScreen('home');
}
document.querySelector('#lobby-home-button').addEventListener('click', returnHome);
document.querySelector('#home-button').addEventListener('click', returnHome);
window.addEventListener('pagehide', () => network.close());

const linkRoom = new URLSearchParams(location.search).get('room');
if (linkRoom) beginJoin(linkRoom);
