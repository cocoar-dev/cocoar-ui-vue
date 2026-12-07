import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { serveMcp, type McpTool } from './rpc';

const tools: McpTool[] = [
  { name: 'echo', description: 'Says it back.', inputSchema: { type: 'object' }, run: (args) => ({ said: args.text }) },
  { name: 'fail', description: 'Fails.', inputSchema: { type: 'object' }, run: () => { throw new Error('No page is open.'); } },
  {
    name: 'slow', description: 'Takes a moment.', inputSchema: { type: 'object' },
    run: async (args) => { await new Promise((done) => setTimeout(done, 20)); return args.n; },
  },
];

/** Sends the lines, ends the input, and gives back what the server wrote. */
interface Answer {
  id: number | null;
  result: { protocolVersion: string; tools: unknown[]; content: unknown[]; isError?: boolean };
  error: { code: number; message: string };
}

async function talk(lines: (string | object)[]): Promise<(Answer & Answer[])[]> {
  const input = new PassThrough();
  const output = new PassThrough();
  const written: Buffer[] = [];
  output.on('data', (chunk: Buffer) => written.push(chunk));
  const served = serveMcp({ name: 'test', version: '1.2.3', instructions: 'Use echo.' }, tools, input, output);
  for (const line of lines) input.write(`${typeof line === 'string' ? line : JSON.stringify(line)}\n`);
  input.end();
  await served;
  return Buffer.concat(written).toString('utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

const request = (id: number, method: string, params?: object) => ({ jsonrpc: '2.0', id, method, params });

describe('the protocol', () => {
  it('introduces itself in the version the client asked for, or its newest', async () => {
    const [known, unknown] = await talk([
      request(1, 'initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'c', version: '1' } }),
      request(2, 'initialize', { protocolVersion: '1999-01-01' }),
    ]);
    expect(known).toEqual({
      jsonrpc: '2.0', id: 1,
      result: {
        protocolVersion: '2024-11-05', capabilities: { tools: {} },
        serverInfo: { name: 'test', version: '1.2.3' }, instructions: 'Use echo.',
      },
    });
    expect(unknown.result.protocolVersion).toBe('2025-06-18');
  });

  it('lists its tools without what runs them', async () => {
    const [list] = await talk([request(1, 'tools/list')]);
    expect(list.result.tools).toEqual(tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })));
  });

  it('answers a ping, says nothing to a notification, and refuses what it does not know', async () => {
    const answers = await talk([
      request(1, 'ping'),
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', method: 'notifications/unknown' },
      request(2, 'resources/list'),
    ]);
    expect(answers).toEqual([
      { jsonrpc: '2.0', id: 1, result: {} },
      { jsonrpc: '2.0', id: 2, error: { code: -32601, message: 'Method "resources/list" is not supported.' } },
    ]);
  });

  it('survives what is not a request', async () => {
    const answers = await talk([
      '{ not json', '', '5', { jsonrpc: '2.0', id: 9, result: {} }, { id: 4 }, '[]',
      { jsonrpc: '2.0', id: null, method: 'ping' }, request(5, 'ping'),
    ]);
    expect(answers).toEqual([
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'The message is not JSON.' } },
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Not a request.' } },
      { jsonrpc: '2.0', id: 4, error: { code: -32600, message: 'Not a request.' } },
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'An empty batch.' } },
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'The id of a request is a string or a number.' } },
      { jsonrpc: '2.0', id: 5, result: {} },
    ]);
  });

  it('runs nothing for a message without an id, also where it names a tool', async () => {
    let ran = 0;
    const input = new PassThrough();
    const output = new PassThrough();
    const written: Buffer[] = [];
    output.on('data', (chunk: Buffer) => written.push(chunk));
    const served = serveMcp({ name: 'test', version: '1' }, [
      { name: 'count', description: '', inputSchema: {}, run: () => { ran += 1; } },
    ], input, output);
    input.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'tools/call', params: { name: 'count' } })}\n`);
    input.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'ping' })}\n`);
    input.end(`${JSON.stringify({ jsonrpc: '2.0', id: 'a', method: 'tools/call', params: { name: 'count' } })}\r\n`);
    await served;
    expect(ran).toBe(1);
    expect(Buffer.concat(written).toString('utf8').trim().split('\n')).toHaveLength(1);
  });

  it('answers a batch as a batch, without the notifications in it', async () => {
    const [batch, onlyNotes] = await talk([
      [request(1, 'ping'), { jsonrpc: '2.0', method: 'notifications/initialized' }, request(0, 'tools/call', { name: 'echo', arguments: { text: 'x' } })],
      [{ jsonrpc: '2.0', method: 'notifications/initialized' }],
      request(7, 'ping'),
    ]);
    expect(batch.map((answer) => answer.id)).toEqual([1, 0]);
    // A batch of notifications gets no answer at all: the next line is the ping's.
    expect(onlyNotes).toEqual({ jsonrpc: '2.0', id: 7, result: {} });
  });

  it('goes on when the client stopped reading', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const served = serveMcp({ name: 'test', version: '1' }, tools, input, output);
    output.destroy(new Error('EPIPE'));
    input.end(`${JSON.stringify(request(1, 'ping'))}\n`);
    await expect(served).resolves.toBeUndefined();
  });
});

describe('calling a tool', () => {
  it('gives the answer as text the model reads', async () => {
    const [answer] = await talk([request(1, 'tools/call', { name: 'echo', arguments: { text: 'hi' } })]);
    expect(answer.result).toEqual({ content: [{ type: 'text', text: '{\n  "said": "hi"\n}' }] });
  });

  it('gives a failure of the tool as a result that says why, not as a protocol error', async () => {
    const [answer] = await talk([request(1, 'tools/call', { name: 'fail' })]);
    expect(answer.result).toEqual({ content: [{ type: 'text', text: 'No page is open.' }], isError: true });
  });

  it('refuses a tool it does not have and arguments that are no object', async () => {
    const [unknown, wrong] = await talk([
      request(1, 'tools/call', { name: 'eval', arguments: {} }),
      request(2, 'tools/call', { name: 'echo', arguments: ['x'] }),
    ]);
    expect(unknown.error).toEqual({ code: -32602, message: 'Unknown tool "eval".' });
    expect(wrong.error.code).toBe(-32602);
  });

  it('runs the calls one after the other, in the order they came', async () => {
    const answers = await talk([
      request(1, 'tools/call', { name: 'slow', arguments: { n: 1 } }),
      request(2, 'tools/call', { name: 'echo', arguments: { text: 'after' } }),
      request(3, 'tools/call', { name: 'slow', arguments: { n: 3 } }),
    ]);
    expect(answers.map((answer) => answer.id)).toEqual([1, 2, 3]);
  });
});
