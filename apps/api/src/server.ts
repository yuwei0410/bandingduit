import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AiClient } from './ask/client';
import type { AdminConfig } from './auth';
import type { Announcer } from './callback/announce';
import type { Db } from './db/client';
import { createApi } from './graphql';
import { MAX_BODY_BYTES } from './limits';

// Lets a visitor's browser see that its call woke the service. Used only where nothing is secret.
const FOR_BROWSERS = { 'access-control-allow-origin': '*' };

function sendJson(response: ServerResponse, status: number, body: unknown, headers = {}) {
  response.writeHead(status, { 'content-type': 'application/json', ...headers });
  response.end(JSON.stringify(body));
}

/** Reads the whole body, or returns undefined as soon as it is too large. */
function readBody(request: IncomingMessage): Promise<Buffer | undefined> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= MAX_BODY_BYTES) chunks.push(chunk);
      else resolve(undefined); // the rest is read and thrown away
    });
    request.on('end', () => resolve(Buffer.concat(chunks)));
    request.on('error', reject);
  });
}

export function createApp(
  db: Db,
  admin?: AdminConfig,
  announcer?: Announcer,
  ai?: AiClient,
): Server {
  const api = createApi(db, admin, announcer, ai);
  // Safe without a catch: readBody errors are handled below and the GraphQL library answers its own.
  // eslint-disable-next-line @typescript-eslint/no-misused-promises
  return createServer(async (request, response) => {
    // Hosting providers poll this, so it must not wake the database.
    if (request.url === '/health' || (request.url === '/wake' && !ai)) {
      return sendJson(response, 200, { ok: true }, FOR_BROWSERS);
    }
    // Render did not start a sleeping service for calls from our own servers (24 December 2026), but
    // it does for others. So a visitor's browser wakes this API, and from here the AI service.
    if (request.url === '/wake' && ai) {
      response.writeHead(307, { location: ai.healthUrl, 'cache-control': 'no-store', ...FOR_BROWSERS });
      return void response.end();
    }

    if (request.method === 'POST') {
      const body = await readBody(request).catch(() => undefined);
      if (!body) return sendJson(response, 413, { errors: [{ message: 'Request too large.' }] });
      // The GraphQL library uses this instead of reading the request a second time.
      Object.assign(request, { body });
    }
    await api(request, response);
  });
}

/**
 * Stops taking requests, lets running ones finish and then cuts what is left. Without the cut, one
 * open connection that asks nothing keeps the process half alive, and nobody gets an answer.
 */
export function stopServer(server: Server, graceMs = 10_000): Promise<void> {
  return new Promise((resolve) => {
    const cut = setTimeout(() => server.closeAllConnections(), graceMs);
    server.close(() => {
      clearTimeout(cut);
      resolve();
    });
  });
}
