import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import test from 'node:test';
import { inspectPort, listenOnPort, portConflictMessage } from '../backend/src/utils/serverPort';

async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  return address.port;
}

async function close(server: Server): Promise<void> {
  if (!server.listening) return;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

test('occupied non-HumanityBridge ports are reported without stopping their owner', async () => {
  const owner = createServer((_request, response) => response.writeHead(404).end());
  const port = await listen(owner);
  try {
    assert.equal(await inspectPort(port, '127.0.0.1'), 'occupied');
    assert.match(portConflictMessage(port), new RegExp(`Port ${port} is already in use`));
    const duplicate = createServer();
    assert.equal(await listenOnPort(duplicate, port, '127.0.0.1'), 'occupied');
    assert.equal(owner.listening, true);
  } finally {
    await close(owner);
  }
});

test('an active HumanityBridge instance is detected and left running', async () => {
  const owner = createServer((request, response) => {
    if (request.url === '/api/health/live') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ success: true, data: { status: 'alive' } }));
      return;
    }
    response.writeHead(404).end();
  });
  const port = await listen(owner);
  try {
    assert.equal(await inspectPort(port, '127.0.0.1'), 'humanitybridge');
    const duplicate = createServer();
    assert.equal(await listenOnPort(duplicate, port, '127.0.0.1'), 'humanitybridge');
    assert.equal(owner.listening, true);
  } finally {
    await close(owner);
  }
});
