import type { Breadcrumb, ErrorEvent, sentry } from '@sentry/hono/cloudflare';

type SentryOptions = Exclude<
  Parameters<typeof sentry>[1],
  (...args: never) => unknown
>;
type TransactionEvent = Parameters<
  NonNullable<SentryOptions['beforeSendTransaction']>
>[0];

// drizzle は失敗したクエリの値をメッセージの `params: ` 以降に並べる。
// セッションの検索ならトークンが入る。値は改行を含みうるので末尾まで落とす
const redact = (text: string) =>
  text.replace(/\bparams: [\s\S]*/, 'params: [redacted]');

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

/** Better Auth が失敗を console に出すので、console 由来の breadcrumb にも値が入る */
export function redactBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  const { arguments: _, ...data } = breadcrumb.data ?? {};
  return {
    ...breadcrumb,
    data,
    message: breadcrumb.message && redact(breadcrumb.message),
  };
}
