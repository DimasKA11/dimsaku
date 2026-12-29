import { auth } from '@/server/auth';

/** Everything under /api/auth: signing in, signing out, and reading the session. */
export const GET = auth.handler;
export const POST = auth.handler;
