import {
  type ReactElement,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import type {
  FeatureScope,
  ScopeRefOptions,
  ScopeTag,
  ScopeType,
} from '../base/dependency-scope';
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
 * Configuration for a single scope inside `MultiScopeSubscriber` and
 * `useFeatureScopes(...)`.
 */
export interface MultiScopeBinding<S extends FeatureScope = FeatureScope> {
  /**
   * Scope token to keep alive while the multi-subscriber is mounted.
   */
  readonly scopeType: ScopeType<S>;

  /**
   * Optional tag used to address a specific instance of the scope.
   */
  readonly tag?: ScopeTag;
}

/**
 * Named scope bindings accepted by `MultiScopeSubscriber` and
 * `useFeatureScopes(...)`.
 */
export type MultiScopeBindings = Record<string, MultiScopeBinding<FeatureScope>>;

/**
 * Resolved scope map returned from `useFeatureScopes(...)` and passed into the
 * `MultiScopeSubscriber` render function.
 */
export type ResolvedMultiScopes<TBindings extends MultiScopeBindings> = {
  [K in keyof TBindings]: TBindings[K] extends MultiScopeBinding<infer S>
    ? S
    : never;
};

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
  const resolver = useScopes();
  const subscriberRef = useRef<object>({});
  const tag = options?.tag;
  const [readySnapshot, setReadySnapshot] = useState<{
    readonly resolver: typeof resolver;
    readonly scopeType: ScopeType<S>;
    readonly tag?: ScopeTag;
  } | null>(null);

  useLayoutEffect(() => {
    const subscriber = subscriberRef.current;
    const scopeOptions = createScopeRefOptions(tag);
    resolver.subscribeToScope(scopeType, subscriber, scopeOptions);

    setReadySnapshot({
      resolver,
      scopeType,
      tag,
    });

    return () => {
      resolver.unsubscribeFromScope(scopeType, subscriber, scopeOptions);
    };
  }, [resolver, scopeType, tag]);

  const isReady =
    readySnapshot !== null &&
    readySnapshot.resolver === resolver &&
    readySnapshot.scopeType === scopeType &&
    Object.is(readySnapshot.tag, tag);

  if (!isReady) {
    return null;
  }

  return resolver.getScope(scopeType, createScopeRefOptions(tag));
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
  const resolver = useScopes();
  const subscriberRef = useRef<object>({});
  const entries = Object.entries(scopes) as unknown as ScopeEntries<TBindings>;
  const dependencyList = entries.flatMap(([scopeName, binding]) => [
    scopeName,
    binding.scopeType,
    binding.tag,
  ]);
  const [readySnapshot, setReadySnapshot] = useState<{
    readonly entries: ReadonlyArray<{
      readonly scopeName: PropertyKey;
      readonly scopeType: ScopeType<FeatureScope>;
      readonly tag?: ScopeTag;
    }>;
    readonly resolver: typeof resolver;
  } | null>(null);

  useLayoutEffect(() => {
    const subscriber = subscriberRef.current;

    for (const [, binding] of entries) {
      resolver.subscribeToScope(
        binding.scopeType,
        subscriber,
        createScopeRefOptions(binding.tag),
      );
    }

    // The hook intentionally becomes ready only after all subscriptions commit.
    setReadySnapshot({
      resolver,
      entries: entries.map(([scopeName, binding]) => ({
        scopeName,
        scopeType: binding.scopeType,
        tag: binding.tag,
      })),
    });

    return () => {
      for (let index = entries.length - 1; index >= 0; index -= 1) {
        const [, binding] = entries[index];
        resolver.unsubscribeFromScope(
          binding.scopeType,
          subscriber,
          createScopeRefOptions(binding.tag),
        );
      }
    };
    // The scope list is intentionally dynamic and validated via runtime
    // snapshot matching instead of static dependency analysis.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolver, ...dependencyList]);

  const isReady =
    readySnapshot !== null &&
    readySnapshot.resolver === resolver &&
    isMatchingScopeEntries(readySnapshot.entries, entries);

  if (!isReady) {
    return null;
  }

  const resolvedScopes = {} as ResolvedMultiScopes<TBindings>;

  for (const [scopeName, binding] of entries) {
    resolvedScopes[scopeName] = resolver.getScope(
      binding.scopeType,
      createScopeRefOptions(binding.tag),
    ) as ResolvedMultiScopes<TBindings>[typeof scopeName];
  }

  return resolvedScopes;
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

function isMatchingScopeEntries<TBindings extends MultiScopeBindings>(
  snapshot: ReadonlyArray<{
    readonly scopeName: PropertyKey;
    readonly scopeType: ScopeType<FeatureScope>;
    readonly tag?: ScopeTag;
  }>,
  entries: ScopeEntries<TBindings>,
): boolean {
  if (snapshot.length !== entries.length) {
    return false;
  }

  return snapshot.every((snapshotEntry, index) => {
    const [scopeName, binding] = entries[index];

    return (
      snapshotEntry.scopeName === scopeName &&
      snapshotEntry.scopeType === binding.scopeType &&
      Object.is(snapshotEntry.tag, binding.tag)
    );
  });
}
