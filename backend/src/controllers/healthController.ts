import type { Request, Response } from 'express';
import { checkDatabaseConnection, getDbDiagnostics } from '../database/index';

export function liveHealth(_req: Request, res: Response) {
  return res.status(200).json({ success: true, data: { status: 'alive' } });
}

export async function readyHealth(_req: Request, res: Response) {
  try {
    await checkDatabaseConnection();
    return res.status(200).json({
      success: true,
      data: {
        status: 'ready',
        database: getDbDiagnostics(),
        timestamp: new Date().toISOString(),
      },
    });
  } catch {
    return res.status(503).json({
      success: false,
      data: {
        status: 'not_ready',
        database: { status: 'disconnected' },
        timestamp: new Date().toISOString(),
      },
    });
  }
}

export async function health(_req: Request, res: Response) {
  try {
    await checkDatabaseConnection();
    return res.status(200).json({
      success: true,
      message: 'HumanityBridge SS API healthy',
      data: {
        status: 'ok',
        timestamp: new Date().toISOString(),
        database: getDbDiagnostics(),
      },
    });
  } catch {
    return res.status(503).json({
      success: false,
      message: 'HumanityBridge SS API is not ready',
      data: {
        status: 'unavailable',
        timestamp: new Date().toISOString(),
      },
    });
  }
}
