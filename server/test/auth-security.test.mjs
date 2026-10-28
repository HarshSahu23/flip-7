import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyAuthToken } from '../dist/auth/firebase-auth.js';

// The server must never accept an unverified identity, even when Firebase is unavailable.
test('rejects client-supplied identity without a token', async () => {
  await assert.rejects(verifyAuthToken(undefined, { uid: 'another-user' }), /AUTHENTICATION_REQUIRED/);
});

test('rejects a fabricated local token without Firebase credentials', async () => {
  const old = {};
  for (const key of ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY']) {
    old[key] = process.env[key];
    delete process.env[key];
  }
  try {
    const token = 'flip7_auth_' + Buffer.from(JSON.stringify({ uid: 'another-user' })).toString('base64');
    await assert.rejects(verifyAuthToken(token), /AUTHENTICATION_UNAVAILABLE/);
  } finally {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
