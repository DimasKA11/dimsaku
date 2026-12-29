import { createAuthClient } from 'better-auth/react';

/** Signing in and out from the screens. The server side is src/server/auth.ts. */
export const authClient = createAuthClient();
