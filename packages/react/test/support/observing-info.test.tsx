import { act, render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import {
  BaseFeatureScope,
  ObservingInfo,
  RootBinding,
  ScopeBinding,
  ScopeManager,
  createScopeToken,
  type FeatureScope,
  type RootScope,
  type ScopeResolver,
} from '../../src';

interface TestRootContract extends RootScope {}

interface TestFeatureContract extends FeatureScope {}

const rootType = createScopeToken<TestRootContract>('TestRootScope');
const featureType = createScopeToken<TestFeatureContract>('TestFeatureScope');

describe('ObservingInfo', () => {
  test('shows active scopes and subscribers', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(rootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureType, (resolver) => new TestFeatureScope(resolver)),
      ],
    });
    manager.setObservability({ isObservable: true });

    const { rerender } = render(<ObservingInfo observer={manager} />);

    expect(screen.getByText('No subscribers')).toBeInTheDocument();
    expect(screen.getByText('No active scopes')).toBeInTheDocument();

    act(() => {
      manager.subscribeToScope(featureType, 'ScopeSub' as unknown as object);
    });
    rerender(<ObservingInfo observer={manager} />);

    expect(screen.getAllByText('TestFeatureScope')).toHaveLength(2);
    expect(screen.getByText('ScopeSub')).toBeInTheDocument();

    act(() => {
      manager.unsubscribeFromScope(featureType, 'ScopeSub' as unknown as object);
    });
    rerender(<ObservingInfo observer={manager} />);

    expect(screen.getByText('No subscribers')).toBeInTheDocument();
    expect(screen.getByText('No active scopes')).toBeInTheDocument();

    act(() => {
      manager.subscribeToScope(featureType, 'ScopeSub2' as unknown as object, {
        tag: 'scope-tag',
      });
    });
    rerender(<ObservingInfo observer={manager} />);

    expect(screen.getAllByText('scope-tag')).toHaveLength(2);
    expect(screen.getByText('ScopeSub2')).toBeInTheDocument();
  });

  test('shows constructor-based scope tokens using the class name', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(rootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(
          ClassBasedFeatureScope,
          (resolver) => new ClassBasedFeatureScope(resolver),
        ),
      ],
    });
    manager.setObservability({ isObservable: true });

    const { rerender } = render(<ObservingInfo observer={manager} />);

    act(() => {
      manager.subscribeToScope(
        ClassBasedFeatureScope,
        'CtorSub' as unknown as object,
      );
    });
    rerender(<ObservingInfo observer={manager} />);

    expect(screen.getAllByText('ClassBasedFeatureScope')).toHaveLength(2);
    expect(screen.getByText('CtorSub')).toBeInTheDocument();
  });
});

class TestRootScope implements TestRootContract {
  public async init(): Promise<void> {}
}

class TestFeatureScope extends BaseFeatureScope implements TestFeatureContract {
  public constructor(resolver: ScopeResolver) {
    super(resolver);
  }
}

class ClassBasedFeatureScope
  extends BaseFeatureScope
  implements TestFeatureContract
{
  public constructor(...args: unknown[]) {
    super(args[0] as ScopeResolver);
  }
}
