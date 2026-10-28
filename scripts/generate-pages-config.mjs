import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

// The build must name its backend explicitly; the locally generated config is gitignored.
const rawUrl = process.env.INPUT_SERVER_URL?.trim();
if (!rawUrl) {
  throw new Error('Set the FLIP7_SERVER_URL repository variable or the server_url workflow input.');
}
function origin(value) {
  const url = new URL(value.trim());
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) {
    throw new Error('Server URLs must be HTTPS origins, or HTTP localhost origins.');
  }
  return url.origin;
}
const serverUrl = origin(rawUrl);
const trustedServerUrls = [...new Set((process.env.INPUT_TRUSTED_SERVERS || '')
  .split(',').map(s => s.trim()).filter(Boolean).map(origin))];
const config = {
  serverUrl,
  trustedServerUrls,
  features: { allowServerUrlOverride: process.env.INPUT_ALLOW_OVERRIDE === 'true' },
};
const path = 'client/public/assets/runtime-config.json';
mkdirSync(dirname(path), { recursive: true });
writeFileSync(path, JSON.stringify(config, null, 2) + '\n');
