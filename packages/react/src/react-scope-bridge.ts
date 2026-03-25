import type {
  DependencyScope,
  FeatureScope,
  ScopeRefOptions,
  ScopeTag,
  ScopeType,
} from 'scope-manager-core';
import type { ScopeResolver } from 'scope-manager-core';

/**
 * Configuration for a single feature scope subscription handled by the React
 * integration layer.
 */
export interface MultiScopeBinding<S extends FeatureScope = FeatureScope> {
  /**
   * Scope token to keep alive while the React subscriber is attached.
   */
  readonly scopeType: ScopeType<S>;

  /**
   * Optional tag used to address a specific instance of the scope.
   */
  readonly tag?: ScopeTag;
}

/**
 * Named scope bindings accepted by React hooks and subscriber components.
 */
export type MultiScopeBindings = Record<string, MultiScopeBinding<FeatureScope>>;

/**
 * Resolved scope map returned from `useFeatureScopes(...)`.
 */
export type ResolvedMultiScopes<TBindings extends MultiScopeBindings> = {
  [K in keyof TBindings]: TBindings[K] extends MultiScopeBinding<infer S>
    ? S
    : never;
};

/**
 * React-facing handle that models one logical subscriber for a feature scope.
 *
 * The hook layer decides when to attach or detach the handle. The handle
 * itself only forwards those transitions to the core resolver.
 */
export interface FeatureScopeHandle<S extends FeatureScope = FeatureScope> {
  /**
   * Attaches this subscriber to its feature scope.
   */
  attach(): void;

  /**
   * Detaches this subscriber from its feature scope.
   */
  detach(): void;

  /**
   * Resolves the active scope after the handle has been attached.
   */
  getScope(): S;
}

/**
 * React-facing handle that groups several feature-scope subscriptions into one
 * attach/detach boundary.
 */
export interface MultiScopeHandle<TBindings extends MultiScopeBindings> {
  /**
   * Attaches all configured feature-scope subscriptions.
   */
  attach(): void;

  /**
   * Detaches all configured feature-scope subscriptions.
   *
   * Detach happens in reverse order to mirror nested acquisition semantics.
   */
  detach(): void;

  /**
   * Resolves all active scopes after the handle has been attached.
   */
  getScopes(): ResolvedMultiScopes<TBindings>;
}

/**
 * Bridge API consumed by the React hooks and subscriber components.
 *
 * The bridge exposes root-scope resolution plus handle creation for
 * subscription-based feature scopes.
 */
export interface ReactScopeBridge {
  getScope<S extends DependencyScope>(
    scopeType: ScopeType<S>,
    options?: ScopeRefOptions,
  ): S;

  createScopeHandle<S extends FeatureScope>(
    scopeType: ScopeType<S>,
    options?: ScopeRefOptions,
  ): FeatureScopeHandle<S>;

  createScopesHandle<const TBindings extends MultiScopeBindings>(
    bindings: TBindings,
  ): MultiScopeHandle<TBindings>;
}

/**
 * Adapts a core resolver to the React bridge API.
 *
 * `ReactScopeManager` already implements the bridge directly, but this helper
 * keeps `<Scopes resolver={...}>` compatible with any plain `ScopeResolver`.
 */
export function createReactScopeBridge(
  resolver: ScopeResolver | ReactScopeBridge,
): ReactScopeBridge {
  if (isReactScopeBridge(resolver)) {
    return resolver;
  }

  return {
    getScope<S extends DependencyScope>(
      scopeType: ScopeType<S>,
      options?: ScopeRefOptions,
    ): S {
      return resolver.getScope(scopeType, options);
    },
    createScopeHandle<S extends FeatureScope>(
      scopeType: ScopeType<S>,
      options?: ScopeRefOptions,
    ): FeatureScopeHandle<S> {
      return createScopeHandle(resolver, scopeType, options);
    },
    createScopesHandle<const TBindings extends MultiScopeBindings>(
      bindings: TBindings,
    ): MultiScopeHandle<TBindings> {
      return createScopesHandle(resolver, bindings);
    },
  };
}

/**
 * Creates a React-facing handle for a single feature scope without altering
 * the lifecycle semantics owned by the core resolver.
 */
export function createScopeHandle<S extends FeatureScope>(
  resolver: ScopeResolver,
  scopeType: ScopeType<S>,
  options?: ScopeRefOptions,
): FeatureScopeHandle<S> {
  const subscriber = {};

  return {
    attach(): void {
      resolver.subscribeToScope(scopeType, subscriber, options);
    },
    detach(): void {
      resolver.unsubscribeFromScope(scopeType, subscriber, options);
    },
    getScope(): S {
      return resolver.getScope(scopeType, options);
    },
  };
}

/**
 * Creates a grouped React-facing handle for several feature scopes.
 */
export function createScopesHandle<const TBindings extends MultiScopeBindings>(
  resolver: ScopeResolver,
  bindings: TBindings,
): MultiScopeHandle<TBindings> {
  const entries = Object.entries(bindings) as unknown as ScopeEntries<TBindings>;
  const handles = entries.map(([scopeName, binding]) => {
    const handle = createScopeHandle(
      resolver,
      binding.scopeType,
      createScopeRefOptions(binding.tag),
    );

    return [scopeName, handle] as const;
  });

  return {
    attach(): void {
      for (const [, handle] of handles) {
        handle.attach();
      }
    },
    detach(): void {
      for (let index = handles.length - 1; index >= 0; index -= 1) {
        const [, handle] = handles[index];
        handle.detach();
      }
    },
    getScopes(): ResolvedMultiScopes<TBindings> {
      const resolvedScopes = {} as ResolvedMultiScopes<TBindings>;

      for (const [scopeName, handle] of handles) {
        resolvedScopes[scopeName] =
          handle.getScope() as ResolvedMultiScopes<TBindings>[typeof scopeName];
      }

      return resolvedScopes;
    },
  };
}

type ScopeEntries<TBindings extends MultiScopeBindings> = Array<
  {
    [K in keyof TBindings]: readonly [K, TBindings[K]];
  }[keyof TBindings]
>;

function createScopeRefOptions(tag?: ScopeTag): ScopeRefOptions | undefined {
  if (tag === undefined) {
    return undefined;
  }

  return { tag };
}

function isReactScopeBridge(
  resolver: ScopeResolver | ReactScopeBridge,
): resolver is ReactScopeBridge {
  return (
    'createScopeHandle' in resolver &&
    'createScopesHandle' in resolver &&
    typeof resolver.createScopeHandle === 'function' &&
    typeof resolver.createScopesHandle === 'function'
  );
}
