import { render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { describe, expect, test, vi } from 'vitest';

import {
  BaseFeatureScope,
  MultiScopeSubscriber,
  RootBinding,
  ScopeSubscriber,
  ScopeBinding,
  ScopeManager,
  Scopes,
  TaggedScopeSubscriber,
  type DependencyScope,
  createScopeToken,
  type FeatureScope,
  type ScopeRefOptions,
  type RootScope,
  type ScopeType,
  type ScopeResolver,
  useFeatureScope,
  useFeatureScopes,
} from '../../src';

interface MockFeatureScope extends FeatureScope {
  readonly value: string;
}

interface SecondaryFeatureScope extends FeatureScope {
  readonly count: number;
}

interface StrictRootScope extends RootScope {
  readonly isReady: boolean;
}

interface StrictTaggedScope extends FeatureScope {
  readonly label: string;
}

const mockFeatureScopeType = createScopeToken<MockFeatureScope>(
  'MockFeatureScope',
);
const secondaryFeatureScopeType = createScopeToken<SecondaryFeatureScope>(
  'SecondaryFeatureScope',
);
const strictRootScopeType = createScopeToken<StrictRootScope>('StrictRootScope');
const strictTaggedScopeType =
  createScopeToken<StrictTaggedScope>('StrictTaggedScope');

describe('ScopeSubscriber', () => {
  test('subscribes while mounted and unsubscribes after unmount', () => {
    const scope = { dispose: vi.fn(), value: 'value' } satisfies MockFeatureScope;
    const subscribeSpy = vi.fn();
    const unsubscribeSpy = vi.fn();
    const getScopeSpy = vi.fn(() => scope);
    const resolver = createResolver({
      subscribeSpy,
      unsubscribeSpy,
      getScopeSpy,
    });

    const { unmount } = render(
      <Scopes resolver={resolver}>
        <ScopeSubscriber scopeType={mockFeatureScopeType}>
          {(activeScope) => <div>{activeScope.value}</div>}
        </ScopeSubscriber>
      </Scopes>,
    );

    expect(subscribeSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText('value')).toBeInTheDocument();

    unmount();

    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
  });

  test('renders the resolved scope', () => {
    const scope = { dispose: vi.fn(), value: 'resolved' } satisfies MockFeatureScope;
    const subscribeSpy = vi.fn();
    const unsubscribeSpy = vi.fn();
    const getScopeSpy = vi.fn(() => scope);
    const resolver = createResolver({
      subscribeSpy,
      unsubscribeSpy,
      getScopeSpy,
    });

    render(
      <Scopes resolver={resolver}>
        <ScopeSubscriber scopeType={mockFeatureScopeType}>
          {(activeScope) => <div>{activeScope.value}</div>}
        </ScopeSubscriber>
      </Scopes>,
    );

    expect(getScopeSpy).toHaveBeenCalledWith(mockFeatureScopeType, undefined);
    expect(screen.getByText('resolved')).toBeInTheDocument();
  });
});

describe('useFeatureScope', () => {
  test('subscribes while mounted and unsubscribes after unmount', () => {
    const scope = { dispose: vi.fn(), value: 'hook-value' } satisfies MockFeatureScope;
    const subscribeSpy = vi.fn();
    const unsubscribeSpy = vi.fn();
    const getScopeSpy = vi.fn(() => scope);
    const resolver = createResolver({
      subscribeSpy,
      unsubscribeSpy,
      getScopeSpy,
    });

    const { unmount } = render(
      <Scopes resolver={resolver}>
        <ReadFeatureScope />
      </Scopes>,
    );

    expect(subscribeSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText('hook-value')).toBeInTheDocument();
    expect(getScopeSpy).toHaveBeenCalledWith(mockFeatureScopeType, undefined);

    unmount();

    expect(unsubscribeSpy).toHaveBeenCalledTimes(1);
  });

  test('supports tagged feature scopes', () => {
    const scope = { dispose: vi.fn(), value: 'hook-tagged' } satisfies MockFeatureScope;
    const resolver = createResolver({
      getScopeSpy: vi.fn(() => scope),
      subscribeSpy: vi.fn(),
      unsubscribeSpy: vi.fn(),
    });

    render(
      <Scopes resolver={resolver}>
        <ReadTaggedFeatureScope />
      </Scopes>,
    );

    expect(screen.getByText('hook-tagged')).toBeInTheDocument();
  });
});

describe('TaggedScopeSubscriber', () => {
  test('subscribes and unsubscribes with the provided tag', () => {
    const scope = { dispose: vi.fn(), value: 'tagged' } satisfies MockFeatureScope;
    const subscribeSpy = vi.fn();
    const unsubscribeSpy = vi.fn();
    const getScopeSpy = vi.fn(() => scope);
    const resolver = createResolver({
      subscribeSpy,
      unsubscribeSpy,
      getScopeSpy,
    });

    const { unmount } = render(
      <Scopes resolver={resolver}>
        <TaggedScopeSubscriber scopeType={mockFeatureScopeType} tag="test-tag">
          {(activeScope) => <div>{activeScope.value}</div>}
        </TaggedScopeSubscriber>
      </Scopes>,
    );

    expect(subscribeSpy).toHaveBeenCalledWith(
      mockFeatureScopeType,
      expect.any(Object),
      { tag: 'test-tag' },
    );

    unmount();

    expect(unsubscribeSpy).toHaveBeenCalledWith(
      mockFeatureScopeType,
      expect.any(Object),
      { tag: 'test-tag' },
    );
  });
});

describe('MultiScopeSubscriber', () => {
  test('subscribes and unsubscribes all configured scopes', () => {
    const profileScope = {
      dispose: vi.fn(),
      value: 'profile',
    } satisfies MockFeatureScope;
    const notificationsScope = {
      dispose: vi.fn(),
      count: 3,
    } satisfies SecondaryFeatureScope;
    const subscribeSpy = vi.fn();
    const unsubscribeSpy = vi.fn();
    const getScopeSpy = vi.fn((scopeType: ScopeType<DependencyScope>) => {
      if (scopeType === mockFeatureScopeType) {
        return profileScope;
      }

      return notificationsScope;
    });
    const resolver = createResolver({
      subscribeSpy,
      unsubscribeSpy,
      getScopeSpy,
    });

    const { unmount } = render(
      <Scopes resolver={resolver}>
        <MultiScopeSubscriber
          scopes={{
            profile: { scopeType: mockFeatureScopeType },
            notifications: {
              scopeType: secondaryFeatureScopeType,
              tag: 'primary',
            },
          }}
        >
          {({ profile, notifications }) => (
            <div>
              {profile.value}:{notifications.count}
            </div>
          )}
        </MultiScopeSubscriber>
      </Scopes>,
    );

    expect(subscribeSpy).toHaveBeenCalledTimes(2);
    expect(subscribeSpy).toHaveBeenCalledWith(
      mockFeatureScopeType,
      expect.any(Object),
      undefined,
    );
    expect(subscribeSpy).toHaveBeenCalledWith(
      secondaryFeatureScopeType,
      expect.any(Object),
      { tag: 'primary' },
    );
    expect(screen.getByText('profile:3')).toBeInTheDocument();

    unmount();

    expect(unsubscribeSpy).toHaveBeenCalledTimes(2);
    expect(unsubscribeSpy).toHaveBeenCalledWith(
      mockFeatureScopeType,
      expect.any(Object),
      undefined,
    );
    expect(unsubscribeSpy).toHaveBeenCalledWith(
      secondaryFeatureScopeType,
      expect.any(Object),
      { tag: 'primary' },
    );
  });

  test('provides all resolved scopes to children', () => {
    const profileScope = {
      dispose: vi.fn(),
      value: 'Ada',
    } satisfies MockFeatureScope;
    const notificationsScope = {
      dispose: vi.fn(),
      count: 5,
    } satisfies SecondaryFeatureScope;
    const resolver = createResolver({
      getScopeSpy: vi.fn((scopeType: ScopeType<DependencyScope>) => {
        if (scopeType === mockFeatureScopeType) {
          return profileScope;
        }

        return notificationsScope;
      }),
    });

    render(
      <Scopes resolver={resolver}>
        <MultiScopeSubscriber
          scopes={{
            profile: { scopeType: mockFeatureScopeType },
            notifications: { scopeType: secondaryFeatureScopeType },
          }}
        >
          {({ profile, notifications }) => (
            <div>
              {profile.value} has {notifications.count} notifications
            </div>
          )}
        </MultiScopeSubscriber>
      </Scopes>,
    );

    expect(screen.getByText('Ada has 5 notifications')).toBeInTheDocument();
  });
});

describe('useFeatureScopes', () => {
  test('resolves all scopes after subscribing to them', () => {
    const profileScope = {
      dispose: vi.fn(),
      value: 'Grace',
    } satisfies MockFeatureScope;
    const notificationsScope = {
      dispose: vi.fn(),
      count: 8,
    } satisfies SecondaryFeatureScope;
    const subscribeSpy = vi.fn();
    const unsubscribeSpy = vi.fn();
    const getScopeSpy = vi.fn((scopeType: ScopeType<DependencyScope>) => {
      if (scopeType === mockFeatureScopeType) {
        return profileScope;
      }

      return notificationsScope;
    });
    const resolver = createResolver({
      subscribeSpy,
      unsubscribeSpy,
      getScopeSpy,
    });

    const { unmount } = render(
      <Scopes resolver={resolver}>
        <ReadFeatureScopes />
      </Scopes>,
    );

    expect(subscribeSpy).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Grace / 8')).toBeInTheDocument();

    unmount();

    expect(unsubscribeSpy).toHaveBeenCalledTimes(2);
  });

  test('resubscribes when a multi-scope binding changes while mounted', () => {
    const profileScope = {
      dispose: vi.fn(),
      value: 'Grace',
    } satisfies MockFeatureScope;
    const primaryNotificationsScope = {
      dispose: vi.fn(),
      count: 8,
    } satisfies SecondaryFeatureScope;
    const secondaryNotificationsScope = {
      dispose: vi.fn(),
      count: 13,
    } satisfies SecondaryFeatureScope;
    const subscribeSpy = vi.fn();
    const unsubscribeSpy = vi.fn();
    const getScopeSpy = vi.fn(
      (
        scopeType: ScopeType<DependencyScope>,
        options?: ScopeRefOptions,
      ) => {
        if (scopeType === mockFeatureScopeType) {
          return profileScope;
        }

        return options?.tag === 'secondary'
          ? secondaryNotificationsScope
          : primaryNotificationsScope;
      },
    );
    const resolver = createResolver({
      subscribeSpy,
      unsubscribeSpy,
      getScopeSpy,
    });

    const { rerender } = render(
      <Scopes resolver={resolver}>
        <ReadDynamicFeatureScopes tag="primary" />
      </Scopes>,
    );

    expect(screen.getByText('Grace / 8')).toBeInTheDocument();

    rerender(
      <Scopes resolver={resolver}>
        <ReadDynamicFeatureScopes tag="secondary" />
      </Scopes>,
    );

    expect(screen.getByText('Grace / 13')).toBeInTheDocument();
    expect(unsubscribeSpy).toHaveBeenCalledWith(
      secondaryFeatureScopeType,
      expect.any(Object),
      { tag: 'primary' },
    );
    expect(subscribeSpy).toHaveBeenCalledWith(
      secondaryFeatureScopeType,
      expect.any(Object),
      { tag: 'secondary' },
    );
  });
});

describe('StrictMode safety', () => {
  test('does not leak subscriptions when a tagged scope is mounted and removed', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(strictRootScopeType, new TestStrictRoot()), {
      featureBindings: [
        new ScopeBinding(
          strictTaggedScopeType,
          (resolver) => new TestStrictTaggedScope(resolver),
        ),
      ],
    });
    manager.setObservability({ isObservable: true });

    const { unmount } = render(
      <StrictMode>
        <Scopes resolver={manager}>
          <TaggedScopeSubscriber scopeType={strictTaggedScopeType} tag="room-a">
            {(scope) => <div>{scope.label}</div>}
          </TaggedScopeSubscriber>
        </Scopes>
      </StrictMode>,
    );

    expect(screen.getByText('strict-room')).toBeInTheDocument();
    expect(manager.subscribersPublisher.getValue().size).toBe(1);
    expect(manager.scopesPublisher.getValue().size).toBe(1);

    unmount();

    expect(manager.subscribersPublisher.getValue().size).toBe(0);
    expect(manager.scopesPublisher.getValue().size).toBe(0);
  });
});

function createResolver({
  subscribeSpy = vi.fn(),
  unsubscribeSpy = vi.fn(),
  getScopeSpy = vi.fn(),
}: {
  subscribeSpy?: ReturnType<typeof vi.fn>;
  unsubscribeSpy?: ReturnType<typeof vi.fn>;
  getScopeSpy?: ReturnType<typeof vi.fn>;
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

function ReadFeatureScope() {
  const scope = useFeatureScope(mockFeatureScopeType);

  return <div>{scope ? scope.value : 'pending'}</div>;
}

function ReadTaggedFeatureScope() {
  const scope = useFeatureScope(mockFeatureScopeType, { tag: 'room-a' });

  return <div>{scope ? scope.value : 'pending'}</div>;
}

function ReadFeatureScopes() {
  const scopes = useFeatureScopes({
    profile: { scopeType: mockFeatureScopeType },
    notifications: { scopeType: secondaryFeatureScopeType, tag: 'primary' },
  });

  return <div>{scopes ? `${scopes.profile.value} / ${scopes.notifications.count}` : 'pending'}</div>;
}

function ReadDynamicFeatureScopes({ tag }: { readonly tag: string }) {
  const scopes = useFeatureScopes({
    profile: { scopeType: mockFeatureScopeType },
    notifications: { scopeType: secondaryFeatureScopeType, tag },
  });

  return <div>{scopes ? `${scopes.profile.value} / ${scopes.notifications.count}` : 'pending'}</div>;
}

class TestStrictRoot implements StrictRootScope {
  public readonly isReady = true;

  public async init(): Promise<void> {}
}

class TestStrictTaggedScope
  extends BaseFeatureScope
  implements StrictTaggedScope
{
  public readonly label = 'strict-room';

  public constructor(resolver: ScopeResolver) {
    super(resolver);
  }
}
