// The rules of 증강체스 (Augmented Chess) v0.3, without anything about the screen.
// There is no checkmate: a move onto the enemy king is a hit that costs a life.

export type Color = 'w' | 'b';
export type Kind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Piece = `${Color}${Kind}`;
export type Board = (Piece | null)[][];
export type CardType = 'num' | 'reverse' | 'skip' | 'wild' | 'heal' | 'revive';
export interface Card {
  type: CardType;
  n: number;
}
/** A pawn that has just moved two squares: where it can be taken, where it stands, and on which turn it moved. */
export interface Passing {
  r: number;
  c: number;
  pr: number;
  pc: number;
  color: Color;
  t: number;
}
export interface Context {
  castle: Record<string, boolean>;
  eps: Passing[];
}
export interface Move {
  fr: number;
  fc: number;
  tr: number;
  tc: number;
  cap: Piece | null;
  kingHit: boolean;
  dbl?: boolean;
  ep?: [number, number];
  castle?: 'K' | 'Q';
}

export const VAL: Record<Kind, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const FILES = 'abcdefgh';

const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const KING = [...STRAIGHT, ...DIAGONAL];

const colorOf = (p: Piece) => p[0] as Color;
const kindOf = (p: Piece) => p[1] as Kind;
const inside = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
export const opp = (c: Color): Color => (c === 'w' ? 'b' : 'w');
export const square = (r: number, c: number) => FILES[c] + (8 - r);

export function initialBoard(): Board {
  const b: Board = Array.from({ length: 8 }, () => new Array(8).fill(null));
  [...'rnbqkbnr'].forEach((k, c) => {
    b[0][c] = `b${k as Kind}`;
    b[1][c] = 'bp';
    b[6][c] = 'wp';
    b[7][c] = `w${k as Kind}`;
  });
  return b;
}

export const newContext = (): Context => ({ castle: { wK: true, wQ: true, bK: true, bQ: true }, eps: [] });

export function findKing(b: Board, col: Color): [number, number] | null {
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (b[r][c] === `${col}k`) return [r, c];
  return null;
}

function nearKing(b: Board, col: Color, r: number, c: number) {
  const k = findKing(b, col);
  return !!k && Math.abs(k[0] - r) <= 1 && Math.abs(k[1] - c) <= 1;
}

/** Whether the pieces of `by` attack the square. */
export function attacked(b: Board, by: Color, r: number, c: number): boolean {
  const d = by === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) if (inside(r + d, c + dc) && b[r + d][c + dc] === `${by}p`) return true;
  for (const [dr, dc] of KNIGHT) if (inside(r + dr, c + dc) && b[r + dr][c + dc] === `${by}n`) return true;
  for (const [dr, dc] of KING) if (inside(r + dr, c + dc) && b[r + dr][c + dc] === `${by}k`) return true;
  for (const [dirs, kinds] of [[STRAIGHT, 'rq'], [DIAGONAL, 'bq']] as const) {
    for (const [dr, dc] of dirs) {
      for (let tr = r + dr, tc = c + dc; inside(tr, tc); tr += dr, tc += dc) {
        const p = b[tr][tc];
        if (!p) continue;
        if (colorOf(p) === by && kinds.includes(kindOf(p))) return true;
        break;
      }
    }
  }
  return false;
}

/** Every move of one side. A move onto the enemy king has kingHit. */
export function genMoves(b: Board, col: Color, ctx: Context = newContext()): Move[] {
  const moves: Move[] = [];
  const foe = opp(col);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p || colorOf(p) !== col) continue;
      const kind = kindOf(p);
      // Returns whether a sliding piece may go on past this square.
      const add = (tr: number, tc: number, extra: Partial<Move> = {}) => {
        const target = b[tr][tc];
        if (target && colorOf(target) === col) return false;
        if (kind === 'k' && ((target && kindOf(target) === 'k') || nearKing(b, foe, tr, tc))) return false;
        moves.push({ fr: r, fc: c, tr, tc, cap: target, kingHit: !!target && kindOf(target) === 'k', ...extra });
        return !target;
      };
      if (kind === 'p') {
        const d = col === 'w' ? -1 : 1;
        const start = col === 'w' ? 6 : 1;
        if (inside(r + d, c) && !b[r + d][c]) {
          add(r + d, c);
          if (r === start && !b[r + 2 * d][c]) add(r + 2 * d, c, { dbl: true });
        }
        for (const dc of [-1, 1]) if (inside(r + d, c + dc) && b[r + d][c + dc]) add(r + d, c + dc);
        for (const e of ctx.eps) {
          if (e.color === col) continue;
          if (e.pr === r && Math.abs(e.pc - c) === 1 && e.r === r + d && e.c === e.pc && !b[e.r][e.c] && b[e.pr][e.pc] === `${e.color}p`) {
            moves.push({ fr: r, fc: c, tr: e.r, tc: e.c, cap: b[e.pr][e.pc], kingHit: false, ep: [e.pr, e.pc] });
          }
        }
      } else if (kind === 'n' || kind === 'k') {
        for (const [dr, dc] of kind === 'n' ? KNIGHT : KING) if (inside(r + dr, c + dc)) add(r + dr, c + dc);
        const row = col === 'w' ? 7 : 0;
        if (kind === 'k' && r === row && c === 4 && !attacked(b, foe, r, 4)) {
          const safe = (tc: number) => !attacked(b, foe, row, tc);
          if (ctx.castle[`${col}K`] && b[row][7] === `${col}r` && !b[row][5] && !b[row][6] && safe(5) && safe(6) && !nearKing(b, foe, row, 6)) {
            moves.push({ fr: r, fc: 4, tr: row, tc: 6, cap: null, kingHit: false, castle: 'K' });
          }
          if (ctx.castle[`${col}Q`] && b[row][0] === `${col}r` && !b[row][1] && !b[row][2] && !b[row][3] && safe(3) && safe(2) && !nearKing(b, foe, row, 2)) {
            moves.push({ fr: r, fc: 4, tr: row, tc: 2, cap: null, kingHit: false, castle: 'Q' });
          }
        }
      } else {
        const dirs = kind === 'r' ? STRAIGHT : kind === 'b' ? DIAGONAL : KING;
        for (const [dr, dc] of dirs) {
          for (let tr = r + dr, tc = c + dc; inside(tr, tc) && add(tr, tc); tr += dr, tc += dc);
        }
      }
    }
  }
  return moves;
}

export interface Outcome {
  kind: 'hit' | 'move';
  piece: Piece;
  /** Whose king was hit. */
  victim?: Color;
  cap: Piece | null;
  promo: boolean;
}

/** Plays the move on the board and updates castling rights. The caller keeps the en passant list. */
export function applyMove(b: Board, m: Move, ctx: Context | null): Outcome {
  const p = b[m.fr][m.fc]!;
  if (m.kingHit) {
    // The king stays where it is and the attacker is gone.
    b[m.fr][m.fc] = null;
    return { kind: 'hit', piece: p, victim: colorOf(b[m.tr][m.tc]!), cap: null, promo: false };
  }
  if (m.ep) b[m.ep[0]][m.ep[1]] = null;
  b[m.tr][m.tc] = p;
  b[m.fr][m.fc] = null;
  if (m.castle) {
    const [from, to] = m.castle === 'K' ? [7, 5] : [0, 3];
    b[m.fr][to] = b[m.fr][from];
    b[m.fr][from] = null;
  }
  const promo = kindOf(p) === 'p' && (m.tr === 0 || m.tr === 7);
  if (promo) b[m.tr][m.tc] = `${colorOf(p)}q`;
  if (ctx) {
    const rights = ctx.castle;
    if (kindOf(p) === 'k') rights[`${colorOf(p)}K`] = rights[`${colorOf(p)}Q`] = false;
    for (const [r, c] of [[m.fr, m.fc], [m.tr, m.tc]]) {
      if (r === 7 && c === 0) rights.wQ = false;
      if (r === 7 && c === 7) rights.wK = false;
      if (r === 0 && c === 0) rights.bQ = false;
      if (r === 0 && c === 7) rights.bK = false;
    }
  }
  return { kind: 'move', piece: p, cap: m.cap, promo };
}

export function toFEN(b: Board, side: Color, ctx: Context): string {
  const rows = b.map((row) =>
    row
      .map((p) => (p ? (colorOf(p) === 'w' ? kindOf(p).toUpperCase() : kindOf(p)) : '1'))
      .join('')
      .replace(/1+/g, (gap) => String(gap.length)),
  );
  let rights = '';
  if (ctx.castle.wK && b[7][4] === 'wk' && b[7][7] === 'wr') rights += 'K';
  if (ctx.castle.wQ && b[7][4] === 'wk' && b[7][0] === 'wr') rights += 'Q';
  if (ctx.castle.bK && b[0][4] === 'bk' && b[0][7] === 'br') rights += 'k';
  if (ctx.castle.bQ && b[0][4] === 'bk' && b[0][0] === 'br') rights += 'q';
  const ep = genMoves(b, side, ctx).find((m) => m.ep);
  return `${rows.join('/')} ${side} ${rights || '-'} ${ep ? square(ep.tr, ep.tc) : '-'} 0 1`;
}

export function uciToMove(moves: Move[], uci: string | null): Move | null {
  if (!uci || uci.length < 4) return null;
  return moves.find((m) => square(m.fr, m.fc) + square(m.tr, m.tc) === uci.slice(0, 4)) ?? null;
}

/** The simple AI, for when Stockfish is not there. */
export function simplePick(b: Board, col: Color, ctx: Context): Move | null {
  let best: Move | null = null;
  let top = -Infinity;
  for (const m of genMoves(b, col, ctx)) {
    const value = VAL[kindOf(b[m.fr][m.fc]!)];
    let score = Math.random() * 0.3;
    if (m.cap && !m.kingHit) score += VAL[kindOf(m.cap)] * 10;
    if (m.castle) score += 1.5;
    const after = b.map((row) => row.slice());
    applyMove(after, m, null);
    if (!m.kingHit && attacked(after, opp(col), m.tr, m.tc)) score -= value * 8;
    if (attacked(b, opp(col), m.fr, m.fc)) score += value * 4;
    if (score > top) {
      top = score;
      best = m;
    }
  }
  return best;
}

/** Hits the king with the cheapest piece that can. */
export function pickKingHit(b: Board, col: Color, ctx: Context): Move | null {
  const cost = (m: Move) => VAL[kindOf(b[m.fr][m.fc]!)];
  return genMoves(b, col, ctx).filter((m) => m.kingHit).sort((x, y) => cost(x) - cost(y))[0] ?? null;
}

const DECK: [CardType, number, number][] = [
  ['num', 1, 8],
  ['num', 2, 8],
  ['num', 3, 6],
  ['reverse', 0, 3],
  ['skip', 0, 3],
  ['wild', 0, 3],
  ['heal', 0, 2],
  ['revive', 0, 3],
];

export function buildDeck(): Card[] {
  const deck = DECK.flatMap(([type, n, count]) => Array.from({ length: count }, () => ({ type, n })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** Empty squares for a revived piece: the back rank, or the second rank for a pawn. */
export function reviveSquares(b: Board, col: Color, kind: Kind): [number, number][] {
  const row = kind === 'p' ? (col === 'w' ? 6 : 1) : col === 'w' ? 7 : 0;
  return b[row].flatMap((p, c) => (p ? [] : [[row, c] as [number, number]]));
}

/** Lost pieces that have a square to come back to, the most valuable first. */
export const revivable = (b: Board, col: Color, lost: Kind[]) =>
  [...new Set(lost)].filter((k) => reviveSquares(b, col, k).length > 0).sort((x, y) => VAL[y] - VAL[x]);

const HOME: Partial<Record<Kind, number[]>> = { q: [3], r: [0, 7], b: [2, 5], n: [1, 6] };

export function pickRevive(b: Board, col: Color, lost: Kind[]): { kind: Kind; at: [number, number] } | null {
  const kind = revivable(b, col, lost)[0];
  if (!kind) return null;
  const free = reviveSquares(b, col, kind);
  const home = (HOME[kind] ?? []).map((c) => free.find((s) => s[1] === c)).find(Boolean);
  return { kind, at: home ?? free.sort((x, y) => Math.abs(x[1] - 3.5) - Math.abs(y[1] - 3.5))[0] };
}
