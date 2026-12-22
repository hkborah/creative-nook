/**
 * Minimal structured JSON logger for the Worker. Workers capture
 * `console.*` output, so each call emits a single JSON line with a level,
 * timestamp, message and optional context object.
 */
type LogLevel = 'info' | 'warn' | 'error';

function write(level: LogLevel, message: string, context?: Record<string, unknown>): void {
  const entry = JSON.stringify({
    level,
    message,
    time: new Date().toISOString(),
    ...(context ?? {}),
  });
  if (level === 'error') console.error(entry);
  else if (level === 'warn') console.warn(entry);
  else console.info(entry);
}

export const logger = {
  info: (message: string, context?: Record<string, unknown>) => write('info', message, context),
  warn: (message: string, context?: Record<string, unknown>) => write('warn', message, context),
  error: (message: string, context?: Record<string, unknown>) => write('error', message, context),
};
