import { createServer, type Server } from 'node:http';
import type { Db } from './db/client';
import { createApi } from './graphql';

export function createApp(db: Db): Server {
  const api = createApi(db);
  return createServer((request, response) => {
    // Hosting providers poll this, so it must not wake the database.
    if (request.url === '/health') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ ok: true }));
      return;
    }
    void api(request, response);
  });
}
