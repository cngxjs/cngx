/**
 * `@cngx/testing/geometry` - assertion helpers for `*.geometry.spec.ts`, which
 * run in a real Chromium rather than jsdom. Browser-only reads over the CSSOM.
 *
 * @module `@cngx/testing/geometry`
 */
export { accessibleName } from './accessible-name';
export { composite, contrastRatio, oklabOf, rasterise, type Oklab, type Rgba } from './colour';
export {
  computedKeyword,
  computedValue,
  containerState,
  gridTracks,
  type ContainerState,
  type GridAxis,
} from './geometry';
export { parkPointer } from './pointer';
