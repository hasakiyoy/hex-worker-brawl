import { music } from './score.js';

// The unbundled, static-server entry uses this native module worker. Vite
// substitutes its inline worker constructor for the production and dev builds.
export default function NativeRenderer() {
  return new Worker(import.meta.url, { type: 'module' });
}
if (typeof document === 'undefined') {
  self.onmessage = ({ data: scene }) => {
    const samples = music(scene);
    self.postMessage(samples, [samples.buffer]);
  };
}
