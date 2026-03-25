import { describe, expect, test } from 'vitest';

import {
  BaseFeatureScope,
  ReactScopeManager,
  RootBinding,
  ScopeBinding,
  ScopeManager,
  createScopeToken,
  type FeatureScope,
  type RootScope,
  type ScopeResolver,
} from '../src';

interface TestRootContract extends RootScope {}

interface TestFeatureContract extends FeatureScope {
  readonly isDisposed: boolean;
}

interface SecondaryFeatureContract extends FeatureScope {
  readonly label: string;
}

const rootType = createScopeToken<TestRootContract>('ReactTestRoot');
const featureType = createScopeToken<TestFeatureContract>('ReactTestFeature');
const secondaryFeatureType =
  createScopeToken<SecondaryFeatureContract>('ReactSecondaryFeature');

describe('ReactScopeManager', () => {
  test('instance and test keep the subclass type', () => {
    expect(ReactScopeManager.instance).toBeInstanceOf(ReactScopeManager);
    expect(ReactScopeManager.instance).not.toBe(ScopeManager.instance);
    expect(ReactScopeManager.test()).toBeInstanceOf(ReactScopeManager);
  });

  test('scope handles attach and detach without changing core lifecycle semantics', async () => {
    const manager = ReactScopeManager.test();
    await manager.init(new RootBinding(rootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureType, (resolver) => new TestFeatureScope(resolver)),
      ],
    });

    const handle = manager.createScopeHandle(featureType, { tag: 'room-a' });

    expect(() => handle.getScope()).toThrow(/not created/);

    handle.attach();
    const scope = handle.getScope();

    expect(scope).toBeInstanceOf(TestFeatureScope);
    expect(manager.getScope(featureType, { tag: 'room-a' })).toBe(scope);

    handle.detach();

    expect(scope.isDisposed).toBe(true);
    expect(() => handle.getScope()).toThrow(/not created/);
  });

  test('multi-scope handles attach, resolve, and detach together', async () => {
    const manager = ReactScopeManager.test();
    await manager.init(new RootBinding(rootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureType, (resolver) => new TestFeatureScope(resolver)),
        new ScopeBinding(
          secondaryFeatureType,
          (resolver) => new SecondaryFeatureScope(resolver),
        ),
      ],
    });

    const handle = manager.createScopesHandle({
      feature: { scopeType: featureType },
      secondary: { scopeType: secondaryFeatureType, tag: 'room-a' },
    });

    handle.attach();
    const scopes = handle.getScopes();

    expect(scopes.feature).toBeInstanceOf(TestFeatureScope);
    expect(scopes.secondary).toBeInstanceOf(SecondaryFeatureScope);

    handle.detach();

    expect(scopes.feature.isDisposed).toBe(true);
    expect(scopes.secondary.label).toBe('secondary');
    expect(() => handle.getScopes()).toThrow(/not created/);
  });
});

class TestRootScope implements TestRootContract {
  public async init(): Promise<void> {}
}

class TestFeatureScope
  extends BaseFeatureScope
  implements TestFeatureContract
{
  public isDisposed = false;

  public constructor(resolver: ScopeResolver) {
    super(resolver);
  }

  public override dispose(): void {
    if (this.disposed) {
      return;
    }

    this.isDisposed = true;
    super.dispose();
  }
}

class SecondaryFeatureScope
  extends BaseFeatureScope
  implements SecondaryFeatureContract
{
  public readonly label = 'secondary';

  public constructor(resolver: ScopeResolver) {
    super(resolver);
  }
}
