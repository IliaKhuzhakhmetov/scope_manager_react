import { describe, expect, test } from 'vitest';

import {
  BaseFeatureScope,
  RootBinding,
  ScopeBinding,
  ScopeManager,
  createScopeToken,
  type FeatureScope,
  type RootScope,
  type ScopeResolver,
} from '../src';

interface TestRootContract extends RootScope {
  readonly isInit: boolean;
}

interface TestFeatureAContract extends FeatureScope {}

interface TestFeatureBContract extends FeatureScope {}

const testRootType = createScopeToken<TestRootContract>('TestRoot');
const featureAType = createScopeToken<TestFeatureAContract>('TestFeatureA');
const featureBType = createScopeToken<TestFeatureBContract>('TestFeatureB');

describe('ScopeManager', () => {
  test('throws if init was not called', () => {
    const manager = ScopeManager.test();

    expect(() => manager.getScope(featureAType)).toThrow(
      /ScopeManager is not initialized/,
    );
  });

  test('calls root initialization during init', async () => {
    const manager = ScopeManager.test();
    const root = new TestRootScope();

    expect(root.isInit).toBe(false);

    await manager.init(new RootBinding(testRootType, root));

    expect(root.isInit).toBe(true);
  });

  test('throws if initialized more than once', async () => {
    const manager = ScopeManager.test();
    const root = new TestRootScope();

    await manager.init(new RootBinding(testRootType, root));

    await expect(
      manager.init(new RootBinding(testRootType, root)),
    ).rejects.toThrow(/already initialized/);
  });

  test('registers feature bindings passed to init', async () => {
    const manager = ScopeManager.test();

    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
        new ScopeBinding(featureBType, (resolver) => new TestFeatureBScope(resolver)),
      ],
    });

    const subscriber = {};
    manager.subscribeToScope(featureAType, subscriber);
    manager.subscribeToScope(featureBType, subscriber);

    expect(manager.getScope(featureAType)).toBeInstanceOf(TestFeatureAScope);
    expect(manager.getScope(featureBType)).toBeInstanceOf(TestFeatureBScope);
  });

  test('registerScopeFactory registers a feature scope factory', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()));

    manager.registerScopeFactory(
      featureAType,
      (resolver) => new TestFeatureAScope(resolver),
    );

    const subscriber = {};
    manager.subscribeToScope(featureAType, subscriber);

    expect(manager.getScope(featureAType)).toBeInstanceOf(TestFeatureAScope);
  });

  test('registerScopeBinding registers a feature scope factory', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()));

    manager.registerScopeBinding(
      new ScopeBinding(featureBType, (resolver) => new TestFeatureBScope(resolver)),
    );

    const subscriber = {};
    manager.subscribeToScope(featureBType, subscriber);

    expect(manager.getScope(featureBType)).toBeInstanceOf(TestFeatureBScope);
  });

  test('stores subscribers after subscription without a tag', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });
    manager.setObservability({ isObservable: true });

    const subscriber = {};
    manager.subscribeToScope(featureAType, subscriber);

    const subscribers = manager.subscribersPublisher.getValue();
    expect(subscribers.size).toBe(1);
    expect(subscribers.get(featureAType)?.get(undefined)?.has(subscriber)).toBe(
      true,
    );
  });

  test('stores subscribers after subscription with a tag', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });
    manager.setObservability({ isObservable: true });

    const subscriber = {};
    manager.subscribeToScope(featureAType, subscriber, { tag: 'tag' });

    const subscribers = manager.subscribersPublisher.getValue();
    expect(subscribers.get(featureAType)?.get('tag')?.has(subscriber)).toBe(true);
  });

  test('creates scope on first subscription', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });

    manager.subscribeToScope(featureAType, {});

    expect(manager.getScope(featureAType)).toBeInstanceOf(TestFeatureAScope);
  });

  test('throws if a feature scope is requested before subscription', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });

    expect(() => manager.getScope(featureAType)).toThrow(/not created/);
  });

  test('removes a subscriber after unsubscription', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });
    manager.setObservability({ isObservable: true });

    const subscriber = {};
    manager.subscribeToScope(featureAType, subscriber);
    expect(manager.subscribersPublisher.getValue().size).toBe(1);

    manager.unsubscribeFromScope(featureAType, subscriber);

    expect(manager.subscribersPublisher.getValue().size).toBe(0);
  });

  test('throws if subscribing on behalf of ScopeManager itself', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });

    expect(() => manager.subscribeToScope(featureAType, manager)).toThrow(
      /managed internally/,
    );
  });

  test('publishes updates when observability becomes enabled', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });

    manager.setObservability({ isObservable: false });

    const subscriber = {};
    manager.subscribeToScope(featureAType, subscriber);

    expect(manager.subscribersPublisher.getValue().size).toBe(0);
    expect(manager.scopesPublisher.getValue().size).toBe(0);

    manager.setObservability({ isObservable: true });

    expect(manager.subscribersPublisher.getValue().size).toBe(1);
    expect(manager.scopesPublisher.getValue().size).toBe(1);
  });

  test('disposes a scope after the last subscriber leaves', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });

    const subscriber = {};
    manager.subscribeToScope(featureAType, subscriber);
    const scope = manager.getScope(featureAType) as TestFeatureAScope;

    manager.unsubscribeFromScope(featureAType, subscriber);

    expect(scope.isDisposed).toBe(true);
  });
});

class TestRootScope implements TestRootContract {
  public isInit = false;

  public async init(): Promise<void> {
    this.isInit = true;
  }
}

class TestFeatureAScope
  extends BaseFeatureScope
  implements TestFeatureAContract
{
  public isDisposed = false;

  public constructor(resolver: ScopeResolver) {
    super(resolver);
  }

  protected override onDispose(): void {
    this.isDisposed = true;
  }
}

class TestFeatureBScope
  extends BaseFeatureScope
  implements TestFeatureBContract
{
  public constructor(resolver: ScopeResolver) {
    super(resolver);
  }
}
