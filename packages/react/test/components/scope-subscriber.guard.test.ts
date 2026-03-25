import { afterEach, describe, expect, test, vi } from 'vitest';

import { createScopeToken, type FeatureScope } from 'scope-manager-core';

interface MockFeatureScope extends FeatureScope {
  readonly value: string;
}

interface SecondaryFeatureScope extends FeatureScope {
  readonly count: number;
}

const mockFeatureScopeType = createScopeToken<MockFeatureScope>(
  'GuardMockFeatureScope',
);
const secondaryFeatureScopeType = createScopeToken<SecondaryFeatureScope>(
  'GuardSecondaryFeatureScope',
);

afterEach(() => {
  vi.resetModules();
  vi.doUnmock('react');
  vi.doUnmock('../../src/components/scopes');
});

describe('scope-subscriber stale cleanup guards', () => {
  test('useFeatureScope cleanup keeps a newer handle snapshot intact', async () => {
    const oldHandle = {
      attach: vi.fn(),
      detach: vi.fn(),
      getScope: vi.fn(),
    };
    const newerHandle = {
      attach: vi.fn(),
      detach: vi.fn(),
      getScope: vi.fn(),
    };
    const stateHarness = createStateHarness();

    vi.doMock('react', () => createReactHarness(stateHarness));
    vi.doMock('../../src/components/scopes', () => ({
      useScopes: () => ({
        createScopeHandle: () => oldHandle,
      }),
    }));

    const { useFeatureScope } = await import('../../src/components/scope-subscriber');

    useFeatureScope(mockFeatureScopeType);
    stateHarness.setCurrentState(newerHandle);
    stateHarness.runLastCleanup();

    expect(oldHandle.detach).toHaveBeenCalledTimes(1);
    expect(stateHarness.currentState).toBe(newerHandle);
  });

  test('useFeatureScopes cleanup keeps a newer grouped handle snapshot intact', async () => {
    const oldHandle = {
      attach: vi.fn(),
      detach: vi.fn(),
      getScopes: vi.fn(),
    };
    const newerHandle = {
      attach: vi.fn(),
      detach: vi.fn(),
      getScopes: vi.fn(),
    };
    const stateHarness = createStateHarness();

    vi.doMock('react', () => createReactHarness(stateHarness));
    vi.doMock('../../src/components/scopes', () => ({
      useScopes: () => ({
        createScopesHandle: () => oldHandle,
      }),
    }));

    const { useFeatureScopes } = await import('../../src/components/scope-subscriber');

    useFeatureScopes({
      profile: { scopeType: mockFeatureScopeType },
      notifications: { scopeType: secondaryFeatureScopeType, tag: 'room-a' },
    });
    stateHarness.setCurrentState(newerHandle);
    stateHarness.runLastCleanup();

    expect(oldHandle.detach).toHaveBeenCalledTimes(1);
    expect(stateHarness.currentState).toBe(newerHandle);
  });
});

function createStateHarness() {
  const cleanups: Array<() => void> = [];
  let currentState: unknown = null;

  return {
    get currentState(): unknown {
      return currentState;
    },
    useState<T>(initialState: T): [T, (nextState: T | ((current: T) => T)) => void] {
      currentState = initialState;

      return [
        initialState,
        (nextState) => {
          currentState =
            typeof nextState === 'function'
              ? (nextState as (current: T) => T)(currentState as T)
              : nextState;
        },
      ];
    },
    useLayoutEffect(effect: () => void | (() => void)): void {
      const cleanup = effect();

      if (cleanup) {
        cleanups.push(cleanup);
      }
    },
    runLastCleanup(): void {
      const cleanup = cleanups.pop();

      if (!cleanup) {
        throw new Error('Expected a cleanup callback to be registered.');
      }

      cleanup();
    },
    setCurrentState(nextState: unknown): void {
      currentState = nextState;
    },
  };
}

function createReactHarness(
  stateHarness: ReturnType<typeof createStateHarness>,
) {
  return {
    useLayoutEffect: (effect: () => void | (() => void)) =>
      stateHarness.useLayoutEffect(effect),
    useMemo: <T,>(factory: () => T) => factory(),
    useState: <T,>(initialState: T) => stateHarness.useState(initialState),
  };
}
