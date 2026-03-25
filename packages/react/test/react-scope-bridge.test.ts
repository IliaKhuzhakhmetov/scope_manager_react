import { describe, expect, test, vi } from 'vitest';

import {
  createReactScopeBridge,
  createScopeHandle,
  createScopesHandle,
  createScopeToken,
  type DependencyScope,
  type FeatureScope,
  type ReactScopeBridge,
  type ScopeRefOptions,
  type ScopeResolver,
  type ScopeType,
} from '../src';

interface MockFeatureScope extends FeatureScope {
  readonly value: string;
}

interface SecondaryFeatureScope extends FeatureScope {
  readonly count: number;
}

const mockFeatureScopeType = createScopeToken<MockFeatureScope>(
  'BridgeMockFeatureScope',
);
const secondaryFeatureScopeType = createScopeToken<SecondaryFeatureScope>(
  'BridgeSecondaryFeatureScope',
);

describe('react-scope-bridge', () => {
  test('returns the same object when the resolver already implements the bridge', () => {
    const bridge = createBridge();

    expect(createReactScopeBridge(bridge)).toBe(bridge);
  });

  test('adapts resolver-like objects even if bridge-shaped fields are malformed', () => {
    const scope = { dispose: vi.fn(), value: 'bridge-value' } satisfies MockFeatureScope;
    const subscribeSpy = vi.fn();
    const unsubscribeSpy = vi.fn();
    const getScopeSpy = vi.fn(
      (_scopeType: ScopeType<DependencyScope>, _options?: ScopeRefOptions) => scope,
    );
    const resolver = {
      createScopeHandle: 'broken',
      createScopesHandle: 'broken',
      getScope<S extends DependencyScope>(
        scopeType: ScopeType<S>,
        options?: ScopeRefOptions,
      ): S {
        return getScopeSpy(scopeType, options) as unknown as S;
      },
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
    } as unknown as ScopeResolver | ReactScopeBridge;

    const bridge = createReactScopeBridge(resolver);
    const handle = bridge.createScopeHandle(mockFeatureScopeType, { tag: 'room-a' });

    expect(bridge).not.toBe(resolver);

    handle.attach();
    expect(handle.getScope()).toBe(scope);
    handle.detach();

    expect(subscribeSpy).toHaveBeenCalledWith(
      mockFeatureScopeType,
      expect.any(Object),
      { tag: 'room-a' },
    );
    expect(unsubscribeSpy).toHaveBeenCalledWith(
      mockFeatureScopeType,
      expect.any(Object),
      { tag: 'room-a' },
    );
  });

  test('creates grouped handles that attach in order and detach in reverse order', () => {
    const profileScope = {
      dispose: vi.fn(),
      value: 'Ada',
    } satisfies MockFeatureScope;
    const notificationsScope = {
      dispose: vi.fn(),
      count: 3,
    } satisfies SecondaryFeatureScope;
    const events: string[] = [];
    const resolver = createResolver({
      getScopeSpy: vi.fn((scopeType: ScopeType<DependencyScope>) => {
        if (scopeType === mockFeatureScopeType) {
          return profileScope;
        }

        return notificationsScope;
      }),
      subscribeSpy: vi.fn((scopeType: ScopeType<FeatureScope>, _subscriber: object, options?: ScopeRefOptions) => {
        events.push(`subscribe:${describeScope(scopeType)}:${String(options?.tag)}`);
      }),
      unsubscribeSpy: vi.fn((scopeType: ScopeType<FeatureScope>, _subscriber: object, options?: ScopeRefOptions) => {
        events.push(`unsubscribe:${describeScope(scopeType)}:${String(options?.tag)}`);
      }),
    });

    const handle = createScopesHandle(resolver, {
      profile: { scopeType: mockFeatureScopeType },
      notifications: { scopeType: secondaryFeatureScopeType, tag: 'primary' },
    });

    handle.attach();
    expect(handle.getScopes()).toEqual({
      profile: profileScope,
      notifications: notificationsScope,
    });

    handle.detach();

    expect(events).toEqual([
      'subscribe:BridgeMockFeatureScope:undefined',
      'subscribe:BridgeSecondaryFeatureScope:primary',
      'unsubscribe:BridgeSecondaryFeatureScope:primary',
      'unsubscribe:BridgeMockFeatureScope:undefined',
    ]);
  });

  test('creates single-scope handles that resolve tagged and untagged options', () => {
    const scope = { dispose: vi.fn(), value: 'single' } satisfies MockFeatureScope;
    const resolver = createResolver({
      getScopeSpy: vi.fn(() => scope),
      subscribeSpy: vi.fn(),
      unsubscribeSpy: vi.fn(),
    });

    const untaggedHandle = createScopeHandle(resolver, mockFeatureScopeType);
    const taggedHandle = createScopeHandle(resolver, mockFeatureScopeType, {
      tag: 'room-a',
    });

    untaggedHandle.attach();
    taggedHandle.attach();
    expect(untaggedHandle.getScope()).toBe(scope);
    expect(taggedHandle.getScope()).toBe(scope);
    taggedHandle.detach();
    untaggedHandle.detach();
  });
});

function createBridge(): ReactScopeBridge {
  const resolver = createResolver();

  return {
    getScope: resolver.getScope,
    createScopeHandle: (scopeType, options) =>
      createScopeHandle(resolver, scopeType, options),
    createScopesHandle: (bindings) => createScopesHandle(resolver, bindings),
  };
}

function createResolver({
  subscribeSpy = vi.fn(),
  unsubscribeSpy = vi.fn(),
  getScopeSpy = vi.fn(),
}: {
  subscribeSpy?: ReturnType<typeof vi.fn>;
  unsubscribeSpy?: ReturnType<typeof vi.fn>;
  getScopeSpy?: ReturnType<typeof vi.fn>;
} = {}): ScopeResolver {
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

function describeScope(scopeType: ScopeType<FeatureScope>): string {
  return typeof scopeType === 'function' ? scopeType.name : scopeType.description;
}
