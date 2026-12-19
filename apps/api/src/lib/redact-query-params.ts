import type { ErrorEvent, sentry } from '@sentry/hono/cloudflare';

type SentryOptions = Exclude<
  Parameters<typeof sentry>[1],
  (...args: never) => unknown
>;
type TransactionEvent = Parameters<
  NonNullable<SentryOptions['beforeSendTransaction']>
>[0];

// drizzle は失敗したクエリの値をメッセージの `params: ` 以降に並べる。
// 認証の検索ならトークンやメールアドレスが入る。値は改行を含みうるので末尾まで落とす
export const redact = (text: string) =>
  text.replace(/\bparams: [\s\S]*/, 'params: [redacted]');

/**
 * エラーをログに出せる文字列にする。Error のまま console に渡すと、
 * drizzle が持つ params プロパティや cause まで展開されて値が出る。
 */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return redact(String(error));
  const frames = error.stack?.match(/^\s+at .*$/gm) ?? [];
  const lines = [`${error.name}: ${redact(error.message)}`, ...frames];
  if (error.cause) lines.push(`[cause] ${describeError(error.cause)}`);
  return lines.join('\n');
}

export function redactEvent(event: ErrorEvent): ErrorEvent {
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = redact(exception.value);
  }
  return event;
}

/** 失敗したスパンの status にはエラーメッセージがそのまま入る */
export function redactTransaction(event: TransactionEvent): TransactionEvent {
  for (const span of [event.contexts?.trace, ...(event.spans ?? [])]) {
    if (span?.status) span.status = redact(span.status);
  }
  return event;
}
