import { startServer } from './backend/src/bootstrap.ts';

startServer().catch((error: unknown) => {
  console.error('HumanityBridge SS startup failed:', error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
