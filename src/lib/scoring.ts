import type {
  AccentKey,
  BonusType,
  CompletedMatch,
  DominoState,
  GameMode,
  Participant,
  RoundEntry,
} from '../types/domino';

export const BONUS_LABELS: Record<BonusType, string> = {
  pase: 'Pase',
  capicua: 'Capicúa',
  chuchazo: 'Chuchazo',
};

export const ACCENT_CSS_VAR: Record<AccentKey, string> = {
  sapphire: 'var(--accent-sapphire)',
  champagne: 'var(--accent-champagne)',
  jade: 'var(--accent-jade)',
  rose: 'var(--accent-rose)',
};

export function createParticipants(
  mode: GameMode,
  playerCount: 2 | 3 | 4,
): Participant[] {
  if (mode === 'pairs') {
    return [
      { id: 'team-1', name: 'Nosotros', colorKey: 'sapphire', seriesWins: 0 },
      { id: 'team-2', name: 'Ellos', colorKey: 'champagne', seriesWins: 0 },
    ];
  }

  const defaults: Participant[] = [
    { id: 'player-1', name: 'Jugador 1', colorKey: 'sapphire', seriesWins: 0 },
    { id: 'player-2', name: 'Jugador 2', colorKey: 'champagne', seriesWins: 0 },
    { id: 'player-3', name: 'Jugador 3', colorKey: 'jade', seriesWins: 0 },
    { id: 'player-4', name: 'Jugador 4', colorKey: 'rose', seriesWins: 0 },
  ];

  return defaults.slice(0, playerCount);
}

export function computeScores(
  participants: Participant[],
  rounds: RoundEntry[],
): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const participant of participants) {
    scores[participant.id] = 0;
  }
  for (const round of rounds) {
    if (round.participantId in scores) {
      scores[round.participantId] += round.points;
    }
  }
  return scores;
}

export interface TimelineEntry {
  round: RoundEntry;
  handNumber: number;
  participant: Participant;
  runningTotal: number;
}

export function computeRoundTimeline(
  participants: Participant[],
  rounds: RoundEntry[],
): TimelineEntry[] {
  const participantMap = new Map(participants.map((p) => [p.id, p]));
  const running: Record<string, number> = {};
  for (const p of participants) {
    running[p.id] = 0;
  }

  const timeline: TimelineEntry[] = [];
  rounds.forEach((round, index) => {
    const participant = participantMap.get(round.participantId);
    if (!participant) return;
    running[round.participantId] =
      (running[round.participantId] ?? 0) + round.points;
    timeline.push({
      round,
      handNumber: index + 1,
      participant,
      runningTotal: running[round.participantId],
    });
  });

  return timeline;
}

export function detectWinner(
  participants: Participant[],
  scores: Record<string, number>,
  targetScore: number | null,
): Participant | null {
  if (targetScore === null || targetScore <= 0) return null;

  const qualified = participants.filter(
    (p) => (scores[p.id] ?? 0) >= targetScore,
  );
  if (qualified.length === 0) return null;

  let winner = qualified[0];
  for (let i = 1; i < qualified.length; i += 1) {
    const candidate = qualified[i];
    if ((scores[candidate.id] ?? 0) > (scores[winner.id] ?? 0)) {
      winner = candidate;
    }
  }
  return winner;
}

export function isZapato(
  winnerId: string | null,
  participants: Participant[],
  scores: Record<string, number>,
): boolean {
  if (!winnerId || participants.length < 2) return false;
  return participants.every(
    (p) => p.id === winnerId || (scores[p.id] ?? 0) === 0,
  );
}

export function getLeadingIds(
  participants: Participant[],
  scores: Record<string, number>,
): string[] {
  let maxScore = 0;
  for (const p of participants) {
    const val = scores[p.id] ?? 0;
    if (val > maxScore) maxScore = val;
  }
  if (maxScore === 0) return [];
  return participants
    .filter((p) => (scores[p.id] ?? 0) === maxScore)
    .map((p) => p.id);
}

export function getRemainingPoints(
  score: number,
  targetScore: number | null,
): number | null {
  if (targetScore === null || targetScore <= 0) return null;
  return Math.max(0, targetScore - score);
}

export function formatTableSummary(
  participants: Participant[],
  scores: Record<string, number>,
  hasRounds: boolean,
): string {
  const allZero = participants.every((p) => (scores[p.id] ?? 0) === 0);
  if (!hasRounds && allZero) return '';
  if (participants.length === 2) {
    return `${scores[participants[0].id] ?? 0}–${scores[participants[1].id] ?? 0}`;
  }
  return participants.map((p) => scores[p.id] ?? 0).join('·');
}

function buildMatchSnapshot(
  matchId: string,
  state: DominoState,
  winner: Participant,
  scores: Record<string, number>,
  completedAt: number,
): CompletedMatch {
  return {
    id: matchId,
    mode: state.settings.mode,
    targetScore: state.settings.targetScore,
    winnerId: winner.id,
    winnerName: winner.name,
    scores: state.participants.map((p) => ({
      participantId: p.id,
      name: p.name,
      colorKey: p.colorKey,
      score: scores[p.id] ?? 0,
    })),
    handsCount: state.rounds.length,
    isZapato: isZapato(winner.id, state.participants, scores),
    completedAt,
  };
}

export function reconcileVictoryState(
  state: DominoState,
  now: number = Date.now(),
  idFactory: () => string = () =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `match-${now}-${Math.random().toString(36).slice(2, 8)}`,
): DominoState {
  const scores = computeScores(state.participants, state.rounds);
  const winner = detectWinner(
    state.participants,
    scores,
    state.settings.targetScore,
  );

  // Case 1: Winner reached, no recorded match yet
  if (winner && state.activeMatchId === null) {
    const matchId = idFactory();
    const match = buildMatchSnapshot(matchId, state, winner, scores, now);
    return {
      ...state,
      participants: state.participants.map((p) =>
        p.id === winner.id ? { ...p, seriesWins: p.seriesWins + 1 } : p,
      ),
      matchHistory: [match, ...state.matchHistory],
      activeMatchId: matchId,
      victoryDismissed: false,
    };
  }

  // Case 2: Winner exists and activeMatchId already recorded — update snapshot & reconcile winner change
  if (winner && state.activeMatchId !== null) {
    const existing = state.matchHistory.find(
      (m) => m.id === state.activeMatchId,
    );
    if (!existing) {
      const match = buildMatchSnapshot(
        state.activeMatchId,
        state,
        winner,
        scores,
        now,
      );
      return {
        ...state,
        participants: state.participants.map((p) =>
          p.id === winner.id ? { ...p, seriesWins: p.seriesWins + 1 } : p,
        ),
        matchHistory: [match, ...state.matchHistory],
      };
    }

    const updatedMatch = buildMatchSnapshot(
      existing.id,
      state,
      winner,
      scores,
      existing.completedAt,
    );
    const winnerChanged = existing.winnerId !== winner.id;
    return {
      ...state,
      participants: winnerChanged
        ? state.participants.map((p) => {
            if (p.id === existing.winnerId) {
              return { ...p, seriesWins: Math.max(0, p.seriesWins - 1) };
            }
            if (p.id === winner.id) {
              return { ...p, seriesWins: p.seriesWins + 1 };
            }
            return p;
          })
        : state.participants,
      matchHistory: state.matchHistory.map((m) =>
        m.id === existing.id ? updatedMatch : m,
      ),
    };
  }

  // Case 3: Winner dropped below target (undo / delete / edit / higher target) — revert series win & remove snapshot
  if (!winner && state.activeMatchId !== null) {
    const existing = state.matchHistory.find(
      (m) => m.id === state.activeMatchId,
    );
    return {
      ...state,
      participants: existing
        ? state.participants.map((p) =>
            p.id === existing.winnerId
              ? { ...p, seriesWins: Math.max(0, p.seriesWins - 1) }
              : p,
          )
        : state.participants,
      matchHistory: state.matchHistory.filter(
        (m) => m.id !== state.activeMatchId,
      ),
      activeMatchId: null,
      victoryDismissed: false,
    };
  }

  return state;
}
