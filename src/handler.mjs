// AWS Lambda entry point behind an Amazon API Gateway HTTP API.
// /api/* goes to the JSON API; every other path serves the single-page web app.
import { readFileSync } from 'node:fs';
import { handle } from './core.mjs';
import { dynamoStore } from './store-dynamo.mjs';

const html = readFileSync(new URL('./public/index.html', import.meta.url), 'utf8');
const store = dynamoStore(process.env.TABLE_NAME);

const securityHeaders = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
};

export const handler = async (event) => {
  const method = event.requestContext?.http?.method || 'GET';
  const path = event.rawPath || '/';

  if (!path.startsWith('/api/')) {
    return {
      statusCode: 200,
      headers: { ...securityHeaders, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' },
      body: html,
    };
  }

  let body = event.body;
  if (body && event.isBase64Encoded) body = Buffer.from(body, 'base64').toString('utf8');
  const res = await handle({ method, path, headers: event.headers || {}, body, store });
  return {
    statusCode: res.status,
    headers: { ...securityHeaders, 'content-type': 'application/json', 'cache-control': 'no-store' },
    body: JSON.stringify(res.body),
  };
};
