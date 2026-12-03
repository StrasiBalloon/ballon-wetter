import { J, clearCookie } from '../../../lib/auth.js';
export async function onRequest() { return J({ ok: true }, 200, { 'set-cookie': clearCookie }) }
