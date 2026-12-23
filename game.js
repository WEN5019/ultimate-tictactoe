// 純遊戲規則：不讀取或修改 DOM，也不依賴畫面程式。
export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function createGame(firstPlayer = 'X') {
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

export function boardStatus(state, boardIndex) {
  if (state.smallResults?.[boardIndex]) return state.smallResults[boardIndex];
  if (state.smallWinners[boardIndex]) return state.smallWinners[boardIndex];
  return state.boards[boardIndex].every(Boolean) ? 'draw' : null;
}

export function getMoveError(state, boardIndex, cellIndex) {
  if (state.outcome) return '這局已經結束，請重新開始。';
  if (!Number.isInteger(boardIndex) || boardIndex < 0 || boardIndex > 8 ||
      !Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex > 8) return '請選擇棋盤內的格子。';
  if (state.nextBoard !== null && boardStatus(state, state.nextBoard) === null && boardIndex !== state.nextBoard) {
    return `這一步要下在第 ${state.nextBoard + 1} 間寢室。`;
  }
  if (boardStatus(state, boardIndex) !== null) return '這間寢室已經結束，請選其他還沒結束的寢室。';
  if (state.boards[boardIndex][cellIndex] !== null) return '這個位置已經有棋子了。';
  return null;
}

export function getOutcome(state) {
  for (const line of LINES) {
    const first = state.smallWinners[line[0]];
    if (first && line.every((i) => state.smallWinners[i] === first)) return { type: 'win', winner: first };
  }
  if (state.smallResults.every(Boolean)) return { type: 'draw' };
  return null;
}

export function applyMove(state, boardIndex, cellIndex) {
  const error = getMoveError(state, boardIndex, cellIndex);
  if (error) return { state, error };
  const boards = state.boards.map((board) => board.slice());
  boards[boardIndex][cellIndex] = state.currentPlayer;
  const smallWinners = state.smallWinners.slice();
  const smallResults = state.smallResults.slice();
  if (LINES.some((line) => line.every((i) => boards[boardIndex][i] === state.currentPlayer))) {
    smallWinners[boardIndex] = state.currentPlayer;
    smallResults[boardIndex] = state.currentPlayer;
  } else if (boards[boardIndex].every(Boolean)) {
    smallResults[boardIndex] = 'draw';
  }
  const next = {
    boards,
    smallWinners,
    smallResults,
    nextBoard: cellIndex,
    currentPlayer: state.currentPlayer === 'X' ? 'O' : 'X',
    firstPlayer: state.firstPlayer || 'X',
    outcome: null,
    moves: state.moves + 1,
  };
  next.outcome = getOutcome(next);
  return { state: next, error: null };
}
