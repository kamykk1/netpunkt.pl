const SIZE = 9;
const NEI = [[0, 1], [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1]];

export function hexHasConnection(board: (string | null)[][], color: "red" | "blue"): boolean {
  if (color === "red") {
    const q: [number, number][] = [];
    const seen = new Set<string>();
    for (let c = 0; c < SIZE; c++) {
      if (board[0][c] === "red") q.push([0, c]);
    }
    while (q.length) {
      const [r, c] = q.pop()!;
      const key = `${r},${c}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (r === SIZE - 1) return true;
      for (const [dr, dc] of NEI) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === "red") q.push([nr, nc]);
      }
    }
    return false;
  }
  const q: [number, number][] = [];
  const seen = new Set<string>();
  for (let r = 0; r < SIZE; r++) {
    if (board[r][0] === "blue") q.push([r, 0]);
  }
  while (q.length) {
    const [r, c] = q.pop()!;
    const key = `${r},${c}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (c === SIZE - 1) return true;
    for (const [dr, dc] of NEI) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === "blue") q.push([nr, nc]);
    }
  }
  return false;
}