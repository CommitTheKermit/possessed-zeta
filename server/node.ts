/** relay 를 이 컴퓨터의 Node 서버로 띄운다. 수파베이스에서는 필요 없다. */
import { createServer } from 'node:http';
import { text } from 'node:stream/consumers';
import type { Handler } from './relay.ts';

export const nodeServer = (handle: Handler) =>
  createServer(async (incoming, outgoing) => {
    const request = new Request(`http://localhost${incoming.url}`, {
      method: incoming.method,
      headers: { origin: incoming.headers.origin ?? '' },
      body: incoming.method === 'POST' ? await text(incoming) : null,
    });
    const response = await handle(request);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(await response.text());
  });
