// Every runtime the contract runs in has these; its tsconfig loads no platform lib. A React Native
// app must polyfill crypto.getRandomValues.
declare const crypto: { getRandomValues<T extends Uint8Array>(array: T): T }
