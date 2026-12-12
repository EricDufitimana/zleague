'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { finalScoreResult, type FinalScoreMatch } from '@/lib/final-score';

type Match = FinalScoreMatch & {
  teamA: { name: string }; teamB: { name: string };
  team_a_score?: number | null; team_b_score?: number | null;
  penalty_score?: { team_a: number; team_b: number } | null;
};

export function FinalScoreForm({ match, onSaved, onBusy }: {
  match: Match; onSaved: () => Promise<void>; onBusy: (busy: boolean) => void;
}) {
  const [a, setA] = useState(String(match.team_a_score ?? ''));
  const [b, setB] = useState(String(match.team_b_score ?? ''));
  const [shootout, setShootout] = useState(!!match.penalty_score);
  const [pa, setPa] = useState(String(match.penalty_score?.team_a ?? ''));
  const [pb, setPb] = useState(String(match.penalty_score?.team_b ?? ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tiedFootball = match.sport_type === 'football' && a !== '' && b !== '' && Number(a) === Number(b);
  const needsPenalties = tiedFootball && (match.group_id == null || shootout);

  return <form className="space-y-5 rounded-lg border bg-white p-5" onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true); onBusy(true);
    try {
      const result = finalScoreResult(match, a.trim() === '' ? NaN : Number(a), b.trim() === '' ? NaN : Number(b),
        needsPenalties ? { team_a: pa.trim() === '' ? NaN : Number(pa), team_b: pb.trim() === '' ? NaN : Number(pb) } : null);
      const response = await fetch('/api/matches', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(result) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save the final score.');
      await onSaved();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not save the final score.'); }
    finally { setBusy(false); onBusy(false); }
  }}>
    <div><h2 className="font-semibold">Final score only</h2><p className="text-sm text-gray-600">Save the result when player statistics were not recorded.{match.sport_type === 'volleyball' ? ' Enter the number of sets won.' : ''}</p></div>
    <fieldset disabled={busy} className="space-y-5">
      <legend className="sr-only">Final scores</legend>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="final-score-a">{match.teamA.name.replaceAll('_', ' ')}</Label><Input id="final-score-a" type="number" min="0" step="1" required value={a} onChange={e => setA(e.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="final-score-b">{match.teamB.name.replaceAll('_', ' ')}</Label><Input id="final-score-b" type="number" min="0" step="1" required value={b} onChange={e => setB(e.target.value)} /></div>
      </div>
      {tiedFootball && match.group_id != null && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={shootout} onChange={e => setShootout(e.target.checked)} />Decided by a penalty shootout</label>}
      {needsPenalties && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="final-penalty-a">{match.teamA.name.replaceAll('_', ' ')} penalties</Label><Input id="final-penalty-a" type="number" min="0" step="1" required value={pa} onChange={e => setPa(e.target.value)} /></div>
        <div className="space-y-2"><Label htmlFor="final-penalty-b">{match.teamB.name.replaceAll('_', ' ')} penalties</Label><Input id="final-penalty-b" type="number" min="0" step="1" required value={pb} onChange={e => setPb(e.target.value)} /></div>
      </div>}
      <p className="text-sm text-gray-600">The Individual statistics were not recorded for this game</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save final score'}</Button>
    </fieldset>
  </form>;
}
