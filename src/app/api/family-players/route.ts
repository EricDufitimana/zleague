import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/utils/supabase/server';

class RequestError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

function id(value: unknown, label: string) {
  if ((typeof value !== 'number' && typeof value !== 'string') || !/^\d+$/.test(String(value)) ||
    !Number.isSafeInteger(Number(value)) || Number(value) < 1) {
    throw new RequestError(`A valid ${label} is required.`, 400);
  }
  return Number(value);
}

async function admin() {
  const session = await createClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user) throw new RequestError('Sign in to manage family players.', 401);
  const db = createAdminClient();
  const { data, error } = await db.from('users').select('role').eq('user_id', user.id).maybeSingle();
  if (error) throw new RequestError('Could not verify admin access.', 500);
  if (data?.role !== 'admin') throw new RequestError('Admin access is required to manage players.', 403);
  return db;
}

async function family(db: ReturnType<typeof createAdminClient>, familyId: number, active = false) {
  const { data, error } = await db.from('families').select('id, name, grade, is_active').eq('id', familyId).maybeSingle();
  if (error) throw new RequestError('Could not load the family.', 500);
  if (!data) throw new RequestError('Family not found.', 404);
  if (active && !data.is_active) throw new RequestError('Choose an active family for this player.', 400);
  return data;
}

function playerGrade(grade: string) {
  const grades: Record<string, string> = { ey: 'Ingabe', s4: 'Ingabo', s5: 'Ijabo', s6: 'Ishami', alumni: 'Ishami' };
  if (!grades[grade]) throw new RequestError('The destination family has an invalid grade.', 400);
  return grades[grade];
}

function name(value: unknown, label: string) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || trimmed.length > 120) throw new RequestError(`${label} must contain between 1 and 120 characters.`, 400);
  return trimmed;
}

function failure(error: unknown) {
  if (error instanceof RequestError) return NextResponse.json({ error: error.message }, { status: error.status });
  if (error instanceof SyntaxError) return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  console.error('Family player request failed:', error);
  return NextResponse.json({ error: 'Could not save changes to the player. Please retry.' }, { status: 500 });
}

const columns = 'id, first_name, last_name, family, grade';

export async function GET(request: NextRequest) {
  try {
    const db = await admin();
    const selected = await family(db, id(new URL(request.url).searchParams.get('family_id'), 'family ID'));
    // Read every page so larger rosters are not silently truncated by Supabase.
    const players = [];
    for (let start = 0; ; start += 1000) {
      const { data, error } = await db.from('players').select(columns).eq('family', selected.name)
        .order('last_name').order('first_name').order('id').range(start, start + 999);
      if (error) throw new RequestError('Could not load players. Please retry.', 500);
      players.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    return NextResponse.json({ players });
  } catch (error) { return failure(error); }
}

export async function POST(request: NextRequest) {
  try {
    const db = await admin();
    const body = await request.json();
    if (!body || typeof body !== 'object') throw new RequestError('Invalid request.', 400);
    const first_name = name(body.first_name, 'First name');
    const last_name = name(body.last_name, 'Last name');
    const selected = await family(db, id(body.family_id, 'family ID'), true);
    const { data, error } = await db.from('players').insert({ first_name, last_name,
      family: selected.name, grade: playerGrade(selected.grade) }).select(columns).single();
    if (error) throw new RequestError('Could not add the player. Please retry.', 500);
    return NextResponse.json({ player: data }, { status: 201 });
  } catch (error) { return failure(error); }
}

export async function PATCH(request: NextRequest) {
  try {
    const db = await admin();
    const body = await request.json();
    if (!body || typeof body !== 'object') throw new RequestError('Invalid request.', 400);
    const playerId = id(body.player_id, 'player ID');
    const source = await family(db, id(body.from_family_id, 'current family ID'));
    const destination = await family(db, id(body.family_id, 'destination family ID'), true);
    if (source.id === destination.id) throw new RequestError('Choose a different family.', 400);
    // Keep the player's ID and all score rows. The source condition prevents stale moves.
    const { data, error } = await db.from('players')
      .update({ family: destination.name, grade: playerGrade(destination.grade) })
      .eq('id', playerId).eq('family', source.name).select(columns).maybeSingle();
    if (error) throw new RequestError('Could not move the player. Please retry.', 500);
    if (!data) throw new RequestError('This player is no longer in this family. Refresh the roster and try again.', 409);
    return NextResponse.json({ player: data });
  } catch (error) { return failure(error); }
}
