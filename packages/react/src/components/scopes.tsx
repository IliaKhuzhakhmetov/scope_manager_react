import {
  createContext,
  type PropsWithChildren,
  useMemo,
  useContext,
  type ReactElement,
} from 'react';

import type {
  DependencyScope,
  ScopeRefOptions,
  ScopeResolver,
  ScopeType,
} from 'scope-manager-core';

import {
  createReactScopeBridge,
  type ReactScopeBridge,
} from '../react-scope-bridge';
import { ReactScopeManager } from '../react-scope-manager';

/**
 * React context that carries the active scope resolver.
 *
 * The React integration layer is intended for client-only trees because
 * feature scope subscriptions rely on effects.
 */
export const ScopesContext = createContext<ReactScopeBridge | null>(null);

/**
 * Props for the `Scopes` provider.
 */
export interface ScopesProps extends PropsWithChildren {
  /**
   * Resolver exposed to the subtree.
   *
   * Defaults to `ReactScopeManager.instance`, but passing an explicit resolver
   * keeps the tree more predictable in tests and isolated app setups.
   */
  readonly resolver?: ScopeResolver | ReactScopeBridge;
}

/**
 * Makes a scope resolver available to all descendant React components.
 *
 * This provider must wrap any subtree that uses `useRootScope(...)`,
 * `useFeatureScope(...)`, `useFeatureScopes(...)`, or the subscriber
 * components.
 */
export function Scopes({
  children,
  resolver = ReactScopeManager.instance,
}: ScopesProps): ReactElement {
  const bridge = useMemo(() => createReactScopeBridge(resolver), [resolver]);

  return (
    <ScopesContext.Provider value={bridge}>{children}</ScopesContext.Provider>
  );
}

/**
 * Returns the current scope resolver from React context.
 *
 * Throws when called outside `<Scopes>`.
 */
export function useScopes(): ReactScopeBridge {
  const resolver = useContext(ScopesContext);

  if (!resolver) {
    throw new Error(
      'Scopes provider not found. Make sure your component tree is wrapped with <Scopes>.',
    );
  }

  return resolver;
}

/**
 * Resolves a root scope from the current resolver.
 *
 * Use this for app-wide dependencies that are initialized during bootstrap and
 * do not require a subscription-based lifetime.
 */
export function useRootScope<S extends DependencyScope>(
  scopeType: ScopeType<S>,
): S {
  return useScopes().getScope(scopeType);
}

/**
 * Resolves a scope from the current resolver.
 *
 * Prefer `useRootScope(...)` for new code. `useScope(...)` remains as a
 * compatibility alias for previously written code.
 */
export function useScope<S extends DependencyScope>(
  scopeType: ScopeType<S>,
  options?: ScopeRefOptions,
): S {
  return useScopes().getScope(scopeType, options);
}
