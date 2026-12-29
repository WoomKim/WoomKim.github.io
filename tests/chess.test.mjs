// Checks the rules of Uno Chess.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as rules from '../src/scripts/chess/rules.ts';

const empty = () => Array.from({ length: 8 }, () => new Array(8).fill(null));
const place = (pieces) => {
  const board = empty();
  for (const [at, piece] of Object.entries(pieces)) board[8 - at[1]][rules.FILES.indexOf(at[0])] = piece;
  return board;
};
const names = (moves) => moves.map((m) => rules.square(m.fr, m.fc) + rules.square(m.tr, m.tc));

test('the first position is the usual one', () => {
  const board = rules.initialBoard();
  assert.equal(rules.toFEN(board, 'w', rules.newContext()), 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  assert.equal(rules.genMoves(board, 'w').length, 20);
  assert.equal(rules.genMoves(board, 'b').length, 20);
});

test('hitting a king removes the attacker and leaves the king', () => {
  const board = place({ e1: 'wk', e8: 'bk', e4: 'wr', a4: 'wq' });
  const hit = rules.pickKingHit(board, 'w', rules.newContext());
  assert.equal(names([hit])[0], 'e4e8', 'the cheapest attacker goes');
  assert.deepEqual(rules.applyMove(board, hit, null), { kind: 'hit', piece: 'wr', victim: 'b', cap: null, promo: false });
  assert.equal(board[0][4], 'bk');
  assert.equal(board[4][4], null);
});

test('kings never stand next to each other', () => {
  const moves = names(rules.genMoves(place({ e4: 'wk', e6: 'bk' }), 'w'));
  assert.ok(!moves.some((m) => m.endsWith('5')));
  assert.equal(moves.length, 5);
});

test('castling works, but not through an attacked square', () => {
  const pieces = { e1: 'wk', h1: 'wr', a1: 'wr', a8: 'bk' };
  const castles = (extra) => rules.genMoves(place({ ...pieces, ...extra }), 'w').filter((m) => m.castle).map((m) => m.castle);
  assert.deepEqual(castles({}), ['K', 'Q']);
  assert.deepEqual(castles({ f8: 'br' }), ['Q']);
  assert.deepEqual(castles({ e8: 'br' }), []);
  const board = place(pieces);
  const ctx = rules.newContext();
  rules.applyMove(board, rules.genMoves(board, 'w', ctx).find((m) => m.castle === 'K'), ctx);
  assert.equal(board[7][5], 'wr');
  assert.equal(board[7][6], 'wk');
  assert.equal(ctx.castle.wQ, false);
});

test('en passant takes the pawn beside, and pawns become queens', () => {
  const board = place({ e1: 'wk', e8: 'bk', d5: 'wp', c5: 'bp', a7: 'wp' });
  const ctx = { ...rules.newContext(), eps: [{ r: 2, c: 2, pr: 3, pc: 2, color: 'b', t: 0 }] };
  assert.match(rules.toFEN(board, 'w', ctx), / c6 0 1$/);
  const moves = rules.genMoves(board, 'w', ctx);
  assert.equal(rules.applyMove(board, moves.find((m) => m.ep), ctx).cap, 'bp');
  assert.equal(board[3][2], null);
  assert.equal(rules.applyMove(board, rules.uciToMove(moves, 'a7a8q'), ctx).promo, true);
  assert.equal(board[0][0], 'wq');
});

test('the deck has 36 cards', () => {
  const count = {};
  for (const { type } of rules.buildDeck()) count[type] = (count[type] ?? 0) + 1;
  assert.deepEqual(count, { ...count, num: 22, reverse: 3, skip: 3, wild: 3, heal: 2, revive: 3 });
  assert.equal(rules.buildDeck().length, 36);
});

test('revived pieces go to the first row, and pawns to the second', () => {
  const board = rules.initialBoard();
  assert.equal(rules.pickRevive(board, 'w', ['q', 'p']), null, 'no room');
  board[7][3] = null;
  board[6][0] = null;
  assert.deepEqual(rules.reviveSquares(board, 'w', 'p'), [[6, 0]]);
  assert.deepEqual(rules.pickRevive(board, 'w', ['p', 'n', 'q']), { kind: 'q', at: [7, 3] });
  assert.deepEqual(rules.revivable(board, 'w', ['p', 'n', 'n']), ['n', 'p']);
});
