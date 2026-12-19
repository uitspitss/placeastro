/** 上流のサービスの障害。値にせず throw し、アプリ共通の onError が 502 にする */
export class UpstreamError extends Error {
  override name = 'UpstreamError';
}
