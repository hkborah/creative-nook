/**
 * Tiny structured logger for the frontend. All diagnostics go through this
 * module (JSON entries) instead of calling console.* directly in components.
 */
type LogLevel = 'info' | 'warn' | 'error';

function write(level: LogLevel, message: string, context?: unknown): void {
  const entry = JSON.stringify({
    level,
    message,
    time: new Date().toISOString(),
    context,
  });
  if (level === 'error') console.error(entry);
  else if (level === 'warn') console.warn(entry);
  else console.info(entry);
}

export const logger = {
  info: (message: string, context?: unknown) => write('info', message, context),
  warn: (message: string, context?: unknown) => write('warn', message, context),
  error: (message: string, context?: unknown) => write('error', message, context),
};
