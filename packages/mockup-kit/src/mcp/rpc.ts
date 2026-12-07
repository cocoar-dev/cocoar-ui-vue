import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';

/** A tool as the Model Context Protocol lists it. */
export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /** Returns what the tool answers; a thrown error becomes its error text. */
  run(args: Record<string, unknown>): Promise<unknown> | unknown;
}

export interface McpServerInfo {
  name: string;
  version: string;
  /** What a client tells its model about the server. */
  instructions?: string;
}

/** The protocol versions this server speaks, newest first. */
const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

type Id = string | number;
type Message = Record<string, unknown>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isId = (value: unknown): value is Id => typeof value === 'string' || typeof value === 'number';

/**
 * A Model Context Protocol server over standard input and output: JSON-RPC 2.0, one message
 * per line. It offers tools and nothing else. Resolves when the input ends.
 */
export function serveMcp(info: McpServerInfo, tools: McpTool[], input: Readable, output: Writable): Promise<void> {
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  const failure = (id: Id | null, code: number, message: string): Message => ({ jsonrpc: '2.0', id, error: { code, message } });

  /** The answer to one message, or nothing for a notification and for an answer nobody asked. */
  async function answer(message: unknown): Promise<Message | undefined> {
    if (!isObject(message)) return failure(null, -32600, 'Not a request.');
    if (typeof message.method !== 'string') {
      // An answer to a request this server never made.
      if ('result' in message || 'error' in message) return undefined;
      return failure(isId(message.id) ? message.id : null, -32600, 'Not a request.');
    }
    const { id, method } = message;
    // Without an id it is a notification: nothing is run that would need an answer, and none is given.
    if (id === undefined) return undefined;
    if (!isId(id)) return failure(null, -32600, 'The id of a request is a string or a number.');
    const params = isObject(message.params) ? message.params : {};
    const result = (value: Message): Message => ({ jsonrpc: '2.0', id, result: value });

    switch (method) {
      case 'initialize':
        return result({
          protocolVersion: PROTOCOL_VERSIONS.includes(params.protocolVersion as string) ? params.protocolVersion : PROTOCOL_VERSIONS[0],
          capabilities: { tools: {} },
          serverInfo: { name: info.name, version: info.version },
          ...(info.instructions ? { instructions: info.instructions } : {}),
        });
      case 'ping':
        return result({});
      case 'tools/list':
        return result({ tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
      case 'tools/call': {
        const tool = byName.get(params.name as string);
        if (!tool) return failure(id, -32602, `Unknown tool "${String(params.name)}".`);
        const args = params.arguments ?? {};
        if (!isObject(args)) return failure(id, -32602, 'The arguments of a tool are an object.');
        try {
          const value = await tool.run(args);
          return result({ content: [{ type: 'text', text: JSON.stringify(value ?? null, null, 2) }] });
        } catch (error) {
          // The model reads why a tool failed and can act on it: a result, not a protocol error.
          return result({ content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }], isError: true });
        }
      }
      default:
        return failure(id, -32601, `Method "${method}" is not supported.`);
    }
  }

  /** A line is one message, or a batch of them (protocol 2025-03-26), answered as a batch. */
  async function line(text: string): Promise<Message | Message[] | undefined> {
    let message: unknown;
    try {
      message = JSON.parse(text);
    } catch {
      return failure(null, -32700, 'The message is not JSON.');
    }
    if (!Array.isArray(message)) return answer(message);
    if (message.length === 0) return failure(null, -32600, 'An empty batch.');
    const answers: Message[] = [];
    for (const entry of message) {
      const one = await answer(entry);
      if (one) answers.push(one);
    }
    return answers.length ? answers : undefined;
  }

  return new Promise((resolve) => {
    // A client that is gone cannot be answered: writing to it must not end the process with an error.
    let gone = false;
    output.on('error', () => { gone = true; });
    const lines = createInterface({ input, crlfDelay: Infinity });
    let pending = Promise.resolve();
    lines.on('line', (text) => {
      if (text.trim() === '') return;
      // One after the other: the tools change one page.
      pending = pending.then(async () => {
        const reply = await line(text);
        if (reply && !gone) output.write(`${JSON.stringify(reply)}\n`);
      }).catch(() => {});
    });
    lines.on('close', () => void pending.then(resolve));
  });
}
