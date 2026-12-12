'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Loader2, Plus, RefreshCw, Search, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { gradeLabel, type Family } from '@/lib/grades';

interface Player { id: number; first_name: string; last_name: string; family: string; grade: string | null }
const displayName = (name: string) => name.replaceAll('_', ' ');

export function FamilyPlayersDialog({ family, families, onClose }: {
  family: Family; families: Family[]; onClose: () => void;
}) {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [destinations, setDestinations] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | 'add' | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError('');
    try {
      const response = await fetch(`/api/family-players?family_id=${family.id}`, { signal, cache: 'no-store' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not load players.');
      if (!signal?.aborted) setPlayers(data.players ?? []);
    } catch (err) {
      if (!signal?.aborted) setError(err instanceof Error ? err.message : 'Could not load players.');
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [family.id]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const available = useMemo(() => families.filter(f => f.is_active && f.id !== family.id)
    .sort((a, b) => Number(b.grade === family.grade) - Number(a.grade === family.grade) || a.name.localeCompare(b.name)), [families, family.id, family.grade]);
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return players.filter(p => `${p.first_name} ${p.last_name}`.toLowerCase().includes(term))
      .sort((a, b) => a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name));
  }, [players, search]);

  async function save(method: 'POST' | 'PATCH', body: Record<string, unknown>): Promise<Player> {
    const response = await fetch('/api/family-players', {
      method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not save the player.');
    return data.player;
  }

  const move = async (player: Player) => {
    const destination = available.find(f => String(f.id) === destinations[player.id]);
    if (!destination || busy !== null) return;
    setBusy(player.id); setNotice('');
    try {
      await save('PATCH', { player_id: player.id, from_family_id: family.id, family_id: destination.id });
      setPlayers(current => current.filter(p => p.id !== player.id));
      const message = `${player.first_name} ${player.last_name} moved to ${displayName(destination.name)}.`;
      setNotice(message); toast.success(message);
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not move the player.'); }
    finally { setBusy(null); }
  };

  return <Dialog open onOpenChange={open => { if (!open && busy === null) onClose(); }}>
    <DialogContent className="operations-dialog w-[calc(100%_-_2rem)] sm:max-w-3xl max-h-[90dvh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{displayName(family.name)}</DialogTitle>
        <DialogDescription>{gradeLabel(family.grade)} · {family.gender === 'male' ? 'Boys' : 'Girls'} · Family players. Move a player to correct their family; past match results stay the same.</DialogDescription>
      </DialogHeader>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">{loading ? 'Loading players…' : `${players.length} player${players.length === 1 ? '' : 's'}`}</p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={loading || busy !== null} onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
          <Button type="button" size="sm" disabled={!family.is_active || busy !== null} aria-expanded={adding} onClick={() => setAdding(current => !current)}><Plus className="mr-2 h-4 w-4" />Add player</Button>
        </div>
      </div>
      {!family.is_active && <p className="text-sm text-muted-foreground">Reactivate this family to add players. You can still move its players to an active family.</p>}

      {adding && <form className="space-y-4 rounded-lg border p-4" onSubmit={async event => {
        event.preventDefault();
        if (busy !== null || loading) return;
        setBusy('add'); setNotice('');
        try {
          const player = await save('POST', { family_id: family.id, first_name: firstName, last_name: lastName });
          setPlayers(current => [...current, player]);
          setFirstName(''); setLastName(''); setAdding(false); setSearch('');
          const message = `${player.first_name} ${player.last_name} added to ${displayName(family.name)}.`;
          setNotice(message); toast.success(message);
        } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not add the player.'); }
        finally { setBusy(null); }
      }}>
        <fieldset disabled={busy !== null || loading} className="space-y-4">
          <legend className="sr-only">New player in {displayName(family.name)}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="roster-first-name">First name</Label><Input id="roster-first-name" value={firstName} onChange={e => setFirstName(e.target.value)} required maxLength={120} autoFocus /></div>
            <div className="space-y-2"><Label htmlFor="roster-last-name">Last name</Label><Input id="roster-last-name" value={lastName} onChange={e => setLastName(e.target.value)} required maxLength={120} /></div>
          </div>
          <div className="flex gap-2"><Button type="submit" disabled={!firstName.trim() || !lastName.trim()}>{busy === 'add' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Add player</Button><Button type="button" variant="outline" onClick={() => setAdding(false)}>Cancel</Button></div>
        </fieldset>
      </form>}

      <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search players in this family" placeholder="Find a player…" className="pl-9" value={search} onChange={e => setSearch(e.target.value)} /></div>
      <p role="status" className={notice ? 'text-sm text-emerald-700' : 'sr-only'}>{notice}</p>
      {loading ? <div className="flex items-center justify-center gap-2 py-10" role="status"><Loader2 className="h-5 w-5 animate-spin" />Loading players…</div>
        : error ? <div role="alert" className="space-y-3 rounded-lg border p-4"><p>{error}</p><Button variant="outline" onClick={() => void load()}>Try again</Button></div>
        : !visible.length ? <div className="space-y-2 rounded-lg border border-dashed p-8 text-center"><Users className="mx-auto h-7 w-7 text-muted-foreground" /><p>{search ? 'No players match that name.' : 'No players in this family yet.'}</p></div>
        : <ul className="divide-y rounded-lg border" aria-label="Family players">{visible.map(player => <li key={player.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="min-w-0 break-words text-sm font-medium">{player.first_name} {player.last_name}</span>
          <div className="flex min-w-0 gap-2 sm:w-80 sm:shrink-0">
            <select className="min-w-0 flex-1 rounded-md border bg-white px-2 py-2 text-sm" aria-label={`Move ${player.first_name} ${player.last_name} to family`} value={destinations[player.id] ?? ''} disabled={busy !== null || !available.length} onChange={e => setDestinations(current => ({ ...current, [player.id]: e.target.value }))}>
              <option value="">{available.length ? 'Move to family…' : 'No active families available'}</option>
              {available.map(f => <option key={f.id} value={f.id}>{displayName(f.name)} · {gradeLabel(f.grade)} · {f.gender === 'male' ? 'Boys' : 'Girls'}</option>)}
            </select>
            <Button type="button" size="sm" variant="outline" disabled={busy !== null || !destinations[player.id]} onClick={() => void move(player)} aria-label={`Send ${player.first_name} ${player.last_name} to selected family`}>
              {busy === player.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ArrowRight className="mr-2 h-4 w-4" />}Send
            </Button>
          </div>
        </li>)}</ul>}
    </DialogContent>
  </Dialog>;
}
