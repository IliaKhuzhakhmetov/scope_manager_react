import {
  type ReactElement,
  type ReactNode,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';

import type {
  FeatureScope,
  ScopeRefOptions,
  ScopeTag,
  ScopeType,
} from 'scope-manager-core';

import type {
  MultiScopeBindings,
  ResolvedMultiScopes,
} from '../react-scope-bridge';
import { useScopes } from './scopes';

/**
 * Options for hooks that keep a feature scope alive while a component is
 * mounted.
 */
export interface FeatureScopeHookOptions extends ScopeRefOptions {}

/**
 * Props for a render-prop subscriber tied to the mounted lifetime of a React
 * subtree.
 */
export interface ScopeSubscriberProps<S extends FeatureScope> {
  /**
   * Scope token to keep alive while this component is mounted.
   */
  readonly scopeType: ScopeType<S>;

  /**
   * Optional tag used to address a specific instance of the scope.
   */
  readonly tag?: ScopeTag;

  /**
   * Render function that receives the active scope instance after subscription
   * setup completes.
   */
  readonly children: (scope: S) => ReactNode;
}

/**
 * Props for a tagged scope subscriber.
 */
export interface TaggedScopeSubscriberProps<S extends FeatureScope>
  extends Omit<ScopeSubscriberProps<S>, 'tag'> {
  /**
   * Required tag used to address a specific instance of the scope.
   */
  readonly tag: ScopeTag;
}

/**
 * Props for a subscriber that keeps several feature scopes alive together.
 */
export interface MultiScopeSubscriberProps<
  TBindings extends MultiScopeBindings,
> {
  /**
   * Named scope bindings that should stay alive while this component is mounted.
   */
  readonly scopes: TBindings;

  /**
   * Render function that receives all resolved scopes.
   */
  readonly children: (scopes: ResolvedMultiScopes<TBindings>) => ReactNode;
}

/**
 * Resolves a feature scope after subscribing to it for the lifetime of the
 * current component.
 *
 * This hook is client-only because subscriptions are established in an effect.
 * It returns `null` during the initial render before the effect commits.
 *
 * If `options.tag` changes, the hook unsubscribes from the previous tagged
 * instance and subscribes to the new one.
 */
export function useFeatureScope<S extends FeatureScope>(
  scopeType: ScopeType<S>,
  options?: FeatureScopeHookOptions,
): S | null {
  const tag = options?.tag;
  const scopes = useScopes();
  const handle = useMemo(
    () => scopes.createScopeHandle(scopeType, createScopeRefOptions(tag)),
    [scopes, scopeType, tag],
  );
  const [activeHandle, setActiveHandle] = useState<typeof handle | null>(null);

  useLayoutEffect(() => {
    handle.attach();
    setActiveHandle(handle);

    return () => {
      setActiveHandle((currentHandle) =>
        currentHandle === handle ? null : currentHandle,
      );
      handle.detach();
    };
  }, [handle]);

  if (activeHandle !== handle) {
    return null;
  }

  return handle.getScope();
}

/**
 * Resolves several feature scopes together after subscribing to all of them for
 * the lifetime of the current component.
 *
 * This hook is client-only because subscriptions are established in an effect.
 * It returns `null` during the initial render before the effect commits.
 *
 * The returned object preserves the same property names as the `scopes`
 * argument.
 */
export function useFeatureScopes<const TBindings extends MultiScopeBindings>(
  scopes: TBindings,
): ResolvedMultiScopes<TBindings> | null {
  const scopeBridge = useScopes();
  const entries = Object.entries(scopes) as unknown as ScopeEntries<TBindings>;
  const dependencyList = entries.flatMap(([scopeName, binding]) => [
    scopeName,
    binding.scopeType,
    binding.tag,
  ]);
  const handle = useMemo(
    () => scopeBridge.createScopesHandle(scopes),
    // The scope list is intentionally dynamic and keyed by runtime bindings
    // instead of the object identity of `scopes`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scopeBridge, ...dependencyList],
  );
  const [activeHandle, setActiveHandle] = useState<typeof handle | null>(null);

  useLayoutEffect(() => {
    handle.attach();
    setActiveHandle(handle);

    return () => {
      setActiveHandle((currentHandle) =>
        currentHandle === handle ? null : currentHandle,
      );
      handle.detach();
    };
  }, [handle]);

  if (activeHandle !== handle) {
    return null;
  }

  return handle.getScopes();
}

/**
 * Render-prop wrapper around `useFeatureScope(...)`.
 *
 * Keeps a feature scope alive while the rendered subtree remains mounted.
 */
export function ScopeSubscriber<S extends FeatureScope>(
  props: ScopeSubscriberProps<S>,
): ReactElement {
  const scope = useFeatureScope(props.scopeType, { tag: props.tag });

  if (!scope) {
    return <></>;
  }

  return <>{props.children(scope)}</>;
}

/**
 * Tagged render-prop wrapper around `useFeatureScope(...)`.
 *
 * Keeps a tagged feature scope alive while the rendered subtree remains
 * mounted.
 */
export function TaggedScopeSubscriber<S extends FeatureScope>(
  props: TaggedScopeSubscriberProps<S>,
): ReactElement {
  const scope = useFeatureScope(props.scopeType, { tag: props.tag });

  if (!scope) {
    return <></>;
  }

  return <>{props.children(scope)}</>;
}

/**
 * Render-prop wrapper around `useFeatureScopes(...)`.
 *
 * Keeps several feature scopes alive while the rendered subtree remains
 * mounted.
 */
export function MultiScopeSubscriber<const TBindings extends MultiScopeBindings>({
  scopes,
  children,
}: MultiScopeSubscriberProps<TBindings>): ReactElement {
  const resolvedScopes = useFeatureScopes(scopes);

  if (!resolvedScopes) {
    return <></>;
  }

  return <>{children(resolvedScopes)}</>;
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
