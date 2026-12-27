import { auth } from '../services/firebase';

/**
 * Fetches an AI API route, attaching the signed-in user's Firebase ID token
 * in `Authorization: Bearer <token>` when available.
 *
 * When signed out, proceeds without an Authorization header so the app keeps
 * working seamlessly while `REQUIRE_AUTH=false` on the server.
 */
export async function aiFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  const currentUser = auth.currentUser;

  if (currentUser) {
    try {
      const idToken = await currentUser.getIdToken();
      if (idToken) {
        headers.set('Authorization', `Bearer ${idToken}`);
      }
    } catch {
      // Fall through without token if refresh fails while offline
    }
  }

  return fetch(input, {
    ...init,
    headers,
  });
}

/**
 * Builds the WebSocket URL for `/live-ws`, appending `?token=<idToken>`
 * when the user is signed in to Firebase.
 */
export async function getLiveWsUrl(): Promise<string> {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const base = `${protocol}//${window.location.host}/live-ws`;
  const currentUser = auth.currentUser;

  if (currentUser) {
    try {
      const idToken = await currentUser.getIdToken();
      if (idToken) {
        return `${base}?token=${encodeURIComponent(idToken)}`;
      }
    } catch {
      // Fall through without token
    }
  }

  return base;
}
