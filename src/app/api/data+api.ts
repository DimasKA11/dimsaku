import { runAction } from '@/server/actions';
import { auth } from '@/server/auth';

/** The only way to the money data. Which account it belongs to is decided here, by the session. */
export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'Kamu belum masuk' }, { status: 401 });
  return runAction(session.user.id, await request.json().catch(() => null));
}
