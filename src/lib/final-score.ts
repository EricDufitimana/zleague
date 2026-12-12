export interface FinalScoreMatch {
  id: number;
  sport_type: string;
  team_a_id: number;
  team_b_id: number;
  group_id?: number | null;
}

export function finalScoreResult(match: FinalScoreMatch, a: number, b: number,
  penalty: { team_a: number; team_b: number } | null) {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 0 || b < 0) {
    throw new Error('Both final scores must be non-negative whole numbers.');
  }
  if (a === b && match.sport_type !== 'football') throw new Error('This match cannot finish tied.');
  if (a === b && !(match.group_id != null && penalty === null)) {
    if (!penalty || !Number.isSafeInteger(penalty.team_a) || !Number.isSafeInteger(penalty.team_b) ||
      penalty.team_a < 0 || penalty.team_b < 0 || penalty.team_a === penalty.team_b) {
      throw new Error('Enter a decisive penalty shootout score.');
    }
  }
  const winner = a === b ? penalty ? penalty.team_a > penalty.team_b ? match.team_a_id : match.team_b_id : null
    : a > b ? match.team_a_id : match.team_b_id;
  return { match_id: match.id, team_a_score: a, team_b_score: b, winner_id: winner,
    penalty_score: a === b ? penalty : null, status: 'played', statistics_not_recorded: true };
}
