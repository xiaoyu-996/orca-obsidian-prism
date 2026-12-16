// Barrel & serializer for all 6 Track B 300Hz Optical & Physical Channels.
// Each channel factory is pure, self-contained ESM that works both in Node tests and when serialized into Orca's browser runtime.

import { createGlassSkinChannel } from './glass-skin.mjs';
import { createWebglAuroraChannel } from './webgl-aurora.mjs';
import { createLandingRippleChannel } from './landing-ripple.mjs';
import { createRimRefractionChannel } from './rim-refraction.mjs';
import { createStreamInkChannel } from './stream-ink.mjs';
import { createSmoothCaretChannel } from './smooth-caret.mjs';

export {
  createGlassSkinChannel,
  createWebglAuroraChannel,
  createLandingRippleChannel,
  createRimRefractionChannel,
  createStreamInkChannel,
  createSmoothCaretChannel,
};

export const OPTICS_CHANNELS = Object.freeze([
  Object.freeze({ id: 'glass-skin', factory: createGlassSkinChannel }),
  Object.freeze({ id: 'webgl-aurora', factory: createWebglAuroraChannel }),
  Object.freeze({ id: 'landing-ripple', factory: createLandingRippleChannel }),
  Object.freeze({ id: 'rim-refraction', factory: createRimRefractionChannel }),
  Object.freeze({ id: 'stream-ink', factory: createStreamInkChannel }),
  Object.freeze({ id: 'smooth-caret', factory: createSmoothCaretChannel }),
]);

/**
 * Emits all 6 optical channel factories as self-contained browser JS source.
 */
export function serializeOpticsFactories() {
  const entries = OPTICS_CHANNELS.map(
    ({ id, factory }) => `  { id: ${JSON.stringify(id)}, create: ${factory.toString()} }`
  );
  return `const OPTICS_FACTORIES = [\n${entries.join(',\n')}\n];`;
}
