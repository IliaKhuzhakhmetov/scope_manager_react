import { render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, test, vi } from 'vitest';

import {
  Scopes,
  type DependencyScope,
  createScopeToken,
  type FeatureScope,
  type ScopeRefOptions,
  type ScopeType,
  type ScopeResolver,
  useRootScope,
  useScope,
  useScopes,
} from '../../src';

interface MockFeatureScope extends FeatureScope {
  readonly value: string;
}

const mockFeatureScopeType = createScopeToken<MockFeatureScope>(
  'MockFeatureScope',
);

describe('Scopes', () => {
  test('useScopes throws outside the provider', () => {
    expect(() => render(<ReadResolver />)).toThrow(/Scopes provider not found/);
  });

  test('useScopes returns the resolver from context', () => {
    const resolver = createResolver();

    render(
      <Scopes resolver={resolver}>
        <ReadResolver />
      </Scopes>,
    );

    expect(screen.getByText('resolver-found')).toBeInTheDocument();
  });

  test('useScope delegates to the resolver', () => {
    const scope = { dispose: vi.fn(), value: 'scope-value' } satisfies MockFeatureScope;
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
        <ReadScope />
      </Scopes>,
    );

    expect(screen.getByText('scope-value')).toBeInTheDocument();
    expect(getScopeSpy).toHaveBeenCalledWith(mockFeatureScopeType, undefined);
  });

  test('useRootScope resolves the root scope without subscription setup', () => {
    const scope = { dispose: vi.fn(), value: 'root-value' } satisfies MockFeatureScope;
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
        <ReadRootScope />
      </Scopes>,
    );

    expect(screen.getByText('root-value')).toBeInTheDocument();
    expect(getScopeSpy).toHaveBeenCalledWith(mockFeatureScopeType, undefined);
    expect(subscribeSpy).not.toHaveBeenCalled();
    expect(unsubscribeSpy).not.toHaveBeenCalled();
  });
});

function ReadResolver(): ReactElement {
  useScopes();

  return <div>resolver-found</div>;
}

function ReadScope(): ReactElement {
  const scope = useScope(mockFeatureScopeType);

  return <div>{scope.value}</div>;
}

function ReadRootScope(): ReactElement {
  const scope = useRootScope(mockFeatureScopeType);

  return <div>{scope.value}</div>;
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
