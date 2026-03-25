import { describe, expect, test, vi } from 'vitest';

import {
  BaseFeatureScope,
  createScopeToken,
  type DependencyScope,
  type FeatureScope,
  type ScopeRefOptions,
  type ScopeType,
} from '../../src/base/dependency-scope';
import type { ScopeResolver } from '../../src/base/scope-resolver';

interface MockFeatureScope extends FeatureScope {}

const mockFeatureScopeType = createScopeToken<MockFeatureScope>(
  'MockFeatureScope',
);

describe('BaseFeatureScope', () => {
  test('bindWith subscribes and returns the resolved scope', () => {
    const dependency = { dispose: vi.fn() } satisfies MockFeatureScope;
    const subscribeSpy = vi.fn();
    const unsubscribeSpy = vi.fn();
    const getScopeSpy = vi.fn(() => dependency);
    const resolver: ScopeResolver = createResolver({
      subscribeSpy,
      unsubscribeSpy,
      getScopeSpy,
    });
    const scope = new TestFeatureScope(resolver);

    const result = scope.bindDependency(mockFeatureScopeType);

    expect(subscribeSpy).toHaveBeenCalledWith(
      mockFeatureScopeType,
      scope,
      undefined,
    );
    expect(getScopeSpy).toHaveBeenCalledWith(mockFeatureScopeType, undefined);
    expect(result).toBe(dependency);
  });

  test('unbindFrom unsubscribes from the resolver', () => {
    const subscribeSpy = vi.fn();
    const unsubscribeSpy = vi.fn();
    const getScopeSpy = vi.fn();
    const resolver: ScopeResolver = createResolver({
      subscribeSpy,
      unsubscribeSpy,
      getScopeSpy,
    });
    const scope = new TestFeatureScope(resolver);

    scope.unbindDependency(mockFeatureScopeType);

    expect(unsubscribeSpy).toHaveBeenCalledWith(
      mockFeatureScopeType,
      scope,
      undefined,
    );
  });

  test('dispose automatically unsubscribes from previously bound scopes', () => {
    const dependency = { dispose: vi.fn() } satisfies MockFeatureScope;
    const subscribeSpy = vi.fn();
    const unsubscribeSpy = vi.fn();
    const getScopeSpy = vi.fn(() => dependency);
    const resolver: ScopeResolver = createResolver({
      subscribeSpy,
      unsubscribeSpy,
      getScopeSpy,
    });
    const scope = new TestFeatureScope(resolver);

    scope.bindDependency(mockFeatureScopeType);
    scope.dispose();

    expect(unsubscribeSpy).toHaveBeenCalledWith(
      mockFeatureScopeType,
      scope,
      undefined,
    );
  });

  test('unbindFrom forgets an existing tagged binding', () => {
    const dependency = { dispose: vi.fn() } satisfies MockFeatureScope;
    const subscribeSpy = vi.fn();
    const unsubscribeSpy = vi.fn();
    const getScopeSpy = vi.fn(() => dependency);
    const resolver: ScopeResolver = createResolver({
      subscribeSpy,
      unsubscribeSpy,
      getScopeSpy,
    });
    const scope = new TestFeatureScope(resolver);

    scope.bindDependency(mockFeatureScopeType, { tag: 'room-a' });
    scope.unbindDependency(mockFeatureScopeType, { tag: 'room-a' });
    scope.dispose();

    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
    expect(unsubscribeSpy).toHaveBeenCalledWith(
      mockFeatureScopeType,
      scope,
      { tag: 'room-a' },
    );
  });

  test('tracks duplicate bindings only once for cleanup', () => {
    const dependency = { dispose: vi.fn() } satisfies MockFeatureScope;
    const subscribeSpy = vi.fn();
    const unsubscribeSpy = vi.fn();
    const getScopeSpy = vi.fn(() => dependency);
    const resolver: ScopeResolver = createResolver({
      subscribeSpy,
      unsubscribeSpy,
      getScopeSpy,
    });
    const scope = new TestFeatureScope(resolver);

    scope.bindDependency(mockFeatureScopeType, { tag: 'room-a' });
    scope.bindDependency(mockFeatureScopeType, { tag: 'room-a' });
    scope.dispose();

    expect(subscribeSpy).toHaveBeenCalledTimes(2);
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
  });

  test('allows overridden dispose to fail after cleanup and remain idempotent', () => {
    const dependency = { dispose: vi.fn() } satisfies MockFeatureScope;
    const unsubscribeSpy = vi.fn();
    const resolver: ScopeResolver = createResolver({
      subscribeSpy: vi.fn(),
      unsubscribeSpy,
      getScopeSpy: vi.fn(() => dependency),
    });
    const scope = new ThrowingFeatureScope(resolver);

    scope.bindDependency(mockFeatureScopeType);

    expect(() => scope.dispose()).toThrow('dispose failed');
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
    expect(scope.disposeCalls).toBe(1);

    expect(() => scope.dispose()).not.toThrow();
    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
    expect(scope.disposeCalls).toBe(1);
  });
});

class TestFeatureScope extends BaseFeatureScope {
  public constructor(resolver: ScopeResolver) {
    super(resolver);
  }

  public bindDependency<S extends FeatureScope>(
    scopeType: ReturnType<typeof createScopeToken<S>>,
    options?: ScopeRefOptions,
  ): S {
    return this.bindWith(scopeType, options);
  }

  public unbindDependency<S extends FeatureScope>(
    scopeType: ReturnType<typeof createScopeToken<S>>,
    options?: ScopeRefOptions,
  ): void {
    this.unbindFrom(scopeType, options);
  }
}

class ThrowingFeatureScope extends TestFeatureScope {
  public disposeCalls = 0;

  public override dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposeCalls += 1;
    super.dispose();
    throw new Error('dispose failed');
  }
}

function createResolver({
  subscribeSpy,
  unsubscribeSpy,
  getScopeSpy,
}: {
  subscribeSpy: ReturnType<typeof vi.fn>;
  unsubscribeSpy: ReturnType<typeof vi.fn>;
  getScopeSpy: ReturnType<typeof vi.fn>;
}): ScopeResolver {
  return {
    subscribeToScope<S extends FeatureScope>(
      scopeType: ScopeType<S>,
      subscriber: object,
      options?: ScopeRefOptions,
    ): void {
      subscribeSpy(scopeType, subscriber, options);
    },
    unsubscribeFromScope<S extends FeatureScope>(
      scopeType: ScopeType<S>,
      subscriber: object,
      options?: ScopeRefOptions,
    ): void {
      unsubscribeSpy(scopeType, subscriber, options);
    },
    getScope<S extends DependencyScope>(
      scopeType: ScopeType<S>,
      options?: ScopeRefOptions,
    ): S {
      return getScopeSpy(scopeType, options) as S;
    },
  };
}
