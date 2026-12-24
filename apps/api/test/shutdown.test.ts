import { createServer, type Server } from 'node:http';
import { type AddressInfo, connect } from 'node:net';
import { expect, test } from 'vitest';
import { stopServer } from '../src/server';

async function started(server: Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, resolve));
  return (server.address() as AddressInfo).port;
}

test('a connection that asks nothing cannot keep a stopping API half alive', async () => {
  const server = createServer();
  const socket = connect(await started(server), '127.0.0.1');
  await new Promise((resolve) => server.once('connection', resolve));
  const closed = new Promise((resolve) => socket.once('close', resolve));
  await stopServer(server, 50);
  await closed;
});

test('an answer that is being written is still sent', async () => {
  const server = createServer((_request, response) => {
    void stopServer(server, 5_000);
    setTimeout(() => response.end('done'), 100);
  });
  const answer = await fetch(`http://127.0.0.1:${await started(server)}`);
  expect(await answer.text()).toBe('done');
});
