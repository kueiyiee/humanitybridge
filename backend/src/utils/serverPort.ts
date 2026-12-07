import { createServer, type Server } from 'node:net';

export type PortStatus = 'available' | 'humanitybridge' | 'occupied';

type ErrnoError = Error & { code?: string };

function isAddressInUse(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error &&
    (error as ErrnoError).code === 'EADDRINUSE');
}

async function respondsAsHumanityBridge(port: number): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 750);
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/health/live`, {
      signal: controller.signal,
    });
    if (!response.ok) return false;
    const payload = await response.json() as {
      success?: boolean;
      data?: { status?: string };
    };
    return payload.success === true && payload.data?.status === 'alive';
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function inspectPort(port: number, host = '0.0.0.0'): Promise<PortStatus> {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid development server port: ${port}. Expected a port from 1 to 65535.`);
  }

  const probe = createServer();
  try {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error) => reject(error);
      probe.once('error', onError);
      probe.listen(port, host, () => {
        probe.removeListener('error', onError);
        resolve();
      });
    });
  } catch (error) {
    if (!isAddressInUse(error)) {
      throw new Error(`Could not check whether port ${port} is available: ${
        error instanceof Error ? error.message : String(error)
      }`);
    }
    return await respondsAsHumanityBridge(port) ? 'humanitybridge' : 'occupied';
  }

  await new Promise<void>((resolve, reject) => {
    probe.close((error) => error ? reject(error) : resolve());
  });
  return 'available';
}

export async function listenOnPort(server: Server, port: number, host = '0.0.0.0'): Promise<PortStatus> {
  try {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error) => reject(error);
      server.once('error', onError);
      server.listen(port, host, () => {
        server.removeListener('error', onError);
        resolve();
      });
    });
    return 'available';
  } catch (error) {
    if (!isAddressInUse(error)) throw error;
    return await respondsAsHumanityBridge(port) ? 'humanitybridge' : 'occupied';
  }
}

export function portConflictMessage(port: number): string {
  return `Port ${port} is already in use by another process. No process was stopped. Inspect the listener and retry; HumanityBridge SS expects http://localhost:${port}.`;
}
