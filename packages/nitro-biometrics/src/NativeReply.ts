import type { AnyJSON } from 'nitro-core';

/** The code and message the shared core rejected with. */
export interface NativeError {
  code: string;
  message: string;
}

/** How a call to the core ended. Nitro rejections carry only a message, so `error.code` comes back as a value. */
export interface NativeReply {
  /** `undefined` at run time when the core resolved with nothing or rejected. Nitrogen cannot generate `value?: AnyJSON`. */
  value: AnyJSON;
  error?: NativeError;
}
