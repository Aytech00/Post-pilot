/** @format */

export type PublishErrorKind =
  | "validation" // content can't be published as written
  | "not_connected" // no usable integration for this platform
  | "needs_reauth" // token expired / revoked: user must reconnect
  | "insufficient_permissions" // connected, but write permission missing/denied
  | "rate_limited"
  | "provider_error" // provider rejected or failed the request
  | "network"; // no response (timeout / connection error)

export class PublishError extends Error {
  kind: PublishErrorKind;
  retryAfterSeconds?: number;
  // True when the provider may have created the post even though we saw an
  // error (timeouts, malformed success responses). Retrying could duplicate it.
  ambiguous: boolean;

  constructor(
    kind: PublishErrorKind,
    message: string,
    opts: { retryAfterSeconds?: number; ambiguous?: boolean } = {}
  ) {
    super(message);
    this.name = "PublishError";
    this.kind = kind;
    this.retryAfterSeconds = opts.retryAfterSeconds;
    this.ambiguous = opts.ambiguous ?? false;
  }
}
