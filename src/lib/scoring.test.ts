import { describe, expect, it } from 'vitest';
import {
  computeRoundTimeline,
  computeScores,
  createParticipants,
  detectWinner,
  formatTableSummary,
  getLeadingIds,
  getRemainingPoints,
  isZapato,
  reconcileVictoryState,
} from './scoring';
import { createInitialState, dominoReducer } from '../hooks/useDominoStore';

describe('scoring engine', () => {
  it('computes scores accurately in pairs mode with bonuses', () => {
    const participants = createParticipants('pairs', 2);
    const rounds = [
      { id: 'r1', participantId: 'team-1', points: 45, timestamp: 1 },
      {
        id: 'r2',
        participantId: 'team-2',
        points: 48,
        bonus: 'capicua' as const,
        timestamp: 2,
      },
      {
        id: 'r3',
        participantId: 'team-1',
        points: 30,
        bonus: 'pase' as const,
        timestamp: 3,
      },
    ];

    const scores = computeScores(participants, rounds);
    expect(scores['team-1']).toBe(75);
    expect(scores['team-2']).toBe(48);
  });

  it('computes scores accurately for 2, 3, and 4 individual players', () => {
    for (const count of [2, 3, 4] as const) {
      const players = createParticipants('individual', count);
      expect(players).toHaveLength(count);
      const rounds = players.map((p, i) => ({
        id: `r-${i}`,
        participantId: p.id,
        points: (i + 1) * 15,
        timestamp: i,
      }));
      const scores = computeScores(players, rounds);
      players.forEach((p, i) => {
        expect(scores[p.id]).toBe((i + 1) * 15);
      });
    }
  });

  it('detects winners across configurable targets and returns null in Libre mode', () => {
    const participants = createParticipants('pairs', 2);
    const scores = { 'team-1': 152, 'team-2': 98 };

    expect(detectWinner(participants, scores, 100)?.id).toBe('team-1');
    expect(detectWinner(participants, scores, 150)?.id).toBe('team-1');
    expect(detectWinner(participants, scores, 200)).toBeNull();
    expect(detectWinner(participants, scores, null)).toBeNull();
    expect(getRemainingPoints(152, 200)).toBe(48);
    expect(getRemainingPoints(210, 200)).toBe(0);
    expect(getRemainingPoints(152, null)).toBeNull();
  });

  it('detects zapato accurately in pairs and individual modes', () => {
    const pairs = createParticipants('pairs', 2);
    expect(isZapato('team-1', pairs, { 'team-1': 200, 'team-2': 0 })).toBe(
      true,
    );
    expect(isZapato('team-1', pairs, { 'team-1': 200, 'team-2': 15 })).toBe(
      false,
    );

    const four = createParticipants('individual', 4);
    expect(
      isZapato('player-3', four, {
        'player-1': 0,
        'player-2': 0,
        'player-3': 205,
        'player-4': 0,
      }),
    ).toBe(true);
    expect(
      isZapato('player-3', four, {
        'player-1': 0,
        'player-2': 10,
        'player-3': 205,
        'player-4': 0,
      }),
    ).toBe(false);
  });

  it('computes running totals in timeline after editing or deleting middle rounds', () => {
    const participants = createParticipants('pairs', 2);
    const rounds = [
      { id: 'r1', participantId: 'team-1', points: 40, timestamp: 1 },
      { id: 'r2', participantId: 'team-2', points: 25, timestamp: 2 },
      { id: 'r3', participantId: 'team-1', points: 35, timestamp: 3 },
    ];
    const timeline = computeRoundTimeline(participants, rounds);
    expect(timeline.map((t) => t.runningTotal)).toEqual([40, 25, 75]);

    const afterDelete = computeRoundTimeline(
      participants,
      rounds.filter((r) => r.id !== 'r1'),
    );
    expect(afterDelete.map((t) => [t.handNumber, t.runningTotal])).toEqual([
      [1, 25],
      [2, 35],
    ]);
  });

  it('returns leading participant IDs and handles ties and zero scores', () => {
    const pairs = createParticipants('pairs', 2);
    expect(getLeadingIds(pairs, { 'team-1': 0, 'team-2': 0 })).toEqual([]);
    expect(getLeadingIds(pairs, { 'team-1': 60, 'team-2': 60 })).toEqual([
      'team-1',
      'team-2',
    ]);
    expect(getLeadingIds(pairs, { 'team-1': 85, 'team-2': 60 })).toEqual([
      'team-1',
    ]);
  });

  it('reconciles victory state, prevents duplicate series wins, and reverts cleanly on undo', () => {
    let state = createInitialState();
    state = dominoReducer(state, {
      type: 'ADD_ROUND',
      participantId: 'team-1',
      points: 180,
    });
    expect(state.activeMatchId).toBeNull();
    expect(state.participants[0].seriesWins).toBe(0);

    // Cross 200 -> victory recorded once
    state = dominoReducer(state, {
      type: 'ADD_ROUND',
      participantId: 'team-1',
      points: 30,
      bonus: 'pase',
    });
    expect(state.activeMatchId).not.toBeNull();
    expect(state.matchHistory).toHaveLength(1);
    expect(state.matchHistory[0].isZapato).toBe(true);
    expect(state.participants[0].seriesWins).toBe(1);

    // Editing score still above 200 keeps single match record and seriesWins = 1
    const firstRoundId = state.rounds[0].id;
    state = dominoReducer(state, {
      type: 'EDIT_ROUND',
      roundId: firstRoundId,
      points: 190,
    });
    expect(state.matchHistory).toHaveLength(1);
    expect(state.participants[0].seriesWins).toBe(1);
    expect(state.matchHistory[0].scores[0].score).toBe(220);

    // Undo last round -> drops to 190 -> victory & series win reverted cleanly
    state = dominoReducer(state, { type: 'UNDO_LAST_ROUND' });
    expect(state.activeMatchId).toBeNull();
    expect(state.matchHistory).toHaveLength(0);
    expect(state.participants[0].seriesWins).toBe(0);

    // Direct reconcileVictoryState idempotency check
    const rechecked = reconcileVictoryState(state);
    expect(rechecked).toEqual(state);
  });

  it('formats table summaries for empty, pairs, and individual tables', () => {
    const pairs = createParticipants('pairs', 2);
    expect(formatTableSummary(pairs, { 'team-1': 0, 'team-2': 0 }, false)).toBe(
      '',
    );
    expect(
      formatTableSummary(pairs, { 'team-1': 120, 'team-2': 85 }, true),
    ).toBe('120–85');

    const three = createParticipants('individual', 3);
    expect(
      formatTableSummary(
        three,
        { 'player-1': 45, 'player-2': 30, 'player-3': 15 },
        true,
      ),
    ).toBe('45·30·15');
  });
});
