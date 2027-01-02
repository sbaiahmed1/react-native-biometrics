/** NitroUI's side of what `index.tsx` needs from the framework. React Native's is `/src/host.ts`. */
export { Platform } from 'nitro-ui-core';

export interface EventSubscription {
  remove(): void;
}

/** Stands in for the native events in an app that was not rebuilt after installing the library. */
export const DeviceEventEmitter = {
  addListener(_event: string, _listener: unknown): EventSubscription {
    return { remove() {} };
  },
};
