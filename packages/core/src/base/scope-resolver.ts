import type {
  DependencyScope,
  FeatureScope,
  ScopeRefOptions,
  ScopeType,
} from './dependency-scope';

/**
 * Runtime API used by React hooks, subscribers, and feature scopes to interact
 * with active dependency scopes.
 */
export interface ScopeResolver {
  /**
   * Marks the provided owner object as requiring the specified feature scope.
   *
   * When the first subscriber appears for a `(scopeType, tag)` pair, the
   * resolver creates that feature scope on demand.
   */
  subscribeToScope<S extends FeatureScope>(
    scopeType: ScopeType<S>,
    subscriber: object,
    options?: ScopeRefOptions,
  ): void;

  /**
   * Releases a previously registered requirement on the specified feature scope.
   *
   * When the last subscriber disappears for a `(scopeType, tag)` pair, the
   * resolver disposes the feature scope and removes it from the active set.
   */
  unsubscribeFromScope<S extends FeatureScope>(
    scopeType: ScopeType<S>,
    subscriber: object,
    options?: ScopeRefOptions,
  ): void;

  /**
   * Resolves the requested scope instance.
   *
   * Root scopes can be resolved immediately. Feature scopes must already be
   * active for the given `(scopeType, tag)` pair, usually because a React hook,
   * subscriber component, or another feature scope subscribed to them first.
   */
  getScope<S extends DependencyScope>(
    scopeType: ScopeType<S>,
    options?: ScopeRefOptions,
  ): S;
}
