# Changelog

## 0.2.0

### Breaking

- `BaseFeatureScope` no longer exposes `onDispose()`.
- If a feature scope owns disposable resources, override `dispose()` and always call `super.dispose()`.

### Changed

- Simplified and rewrote `README.md` to focus on the core lifecycle model and the main integration flow.
- Reduced code samples to the minimum needed to explain scope contracts and dependency wiring.
- Added examples for getter-based factory fields in feature scopes.
- Added side-by-side UI usage examples for hooks and wrapper components:
  `ScopeSubscriber`, `TaggedScopeSubscriber`, and `MultiScopeSubscriber`.
