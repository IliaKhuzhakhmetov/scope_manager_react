import { describe, expect, test, vi } from 'vitest';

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
  test('reuses the shared singleton per class and keeps subclass singletons isolated', () => {
    expect(ScopeManager.instance).toBe(ScopeManager.instance);
    expect(TestScopeManager.instance).toBe(TestScopeManager.instance);
    expect(TestScopeManager.instance).toBeInstanceOf(TestScopeManager);
    expect(TestScopeManager.instance).not.toBe(ScopeManager.instance);
    expect(ScopeManager.test()).not.toBe(ScopeManager.test());
  });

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

  test('throws when registering the same scope factory twice', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()));

    manager.registerScopeFactory(
      featureAType,
      (resolver) => new TestFeatureAScope(resolver),
    );

    expect(() =>
      manager.registerScopeFactory(
        featureAType,
        (resolver) => new TestFeatureAScope(resolver),
      ),
    ).toThrow(/already registered/);
  });

  test('uses the anonymous fallback label in errors for constructor scope types', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()));
    const anonymousScopeType = class extends BaseFeatureScope {
      public constructor(...args: unknown[]) {
        super(args[0] as ScopeResolver);
      }
    };

    Object.defineProperty(anonymousScopeType, 'name', {
      configurable: true,
      value: '',
    });

    manager.registerScopeFactory(
      anonymousScopeType,
      (resolver) => new anonymousScopeType(resolver),
    );

    expect(() =>
      manager.registerScopeFactory(
        anonymousScopeType,
        (resolver) => new anonymousScopeType(resolver),
      ),
    ).toThrow(/\[anonymous scope type\]/);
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

  test('does not create the same scope twice for duplicate subscriptions', async () => {
    const manager = ScopeManager.test();
    const factorySpy = vi.fn(
      (resolver: ScopeResolver) => new TestFeatureAScope(resolver),
    );
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [new ScopeBinding(featureAType, factorySpy)],
    });

    const subscriber = {};
    manager.subscribeToScope(featureAType, subscriber);
    manager.subscribeToScope(featureAType, subscriber);

    expect(factorySpy).toHaveBeenCalledTimes(1);
  });

  test('throws when subscribing to a scope without a registered factory', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()));

    expect(() => manager.subscribeToScope(featureAType, {})).toThrow(
      /No scope factory registered/,
    );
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

  test('resolves a tagged feature scope by tag', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });

    manager.subscribeToScope(featureAType, {}, { tag: 'room-a' });

    expect(manager.getScope(featureAType, { tag: 'room-a' })).toBeInstanceOf(
      TestFeatureAScope,
    );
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

  test('ignores unsubscription for a subscriber that was never attached', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });

    const subscriber = {};
    manager.subscribeToScope(featureAType, subscriber);
    const scope = manager.getScope(featureAType);

    expect(() =>
      manager.unsubscribeFromScope(featureAType, {}),
    ).not.toThrow();
    expect(manager.getScope(featureAType)).toBe(scope);
  });

  test('ignores unsubscription when a scope type has no subscriber bucket', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });

    expect(() =>
      manager.unsubscribeFromScope(featureAType, {}),
    ).not.toThrow();
  });

  test('ignores unsubscription when the scope type exists under a different tag', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });

    manager.subscribeToScope(featureAType, {}, { tag: 'room-a' });

    expect(() =>
      manager.unsubscribeFromScope(featureAType, {}, { tag: 'room-b' }),
    ).not.toThrow();
    expect(
      manager.getScope(featureAType, { tag: 'room-a' }),
    ).toBeInstanceOf(TestFeatureAScope);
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

  test('returns the root scope and rejects tags for it', async () => {
    const manager = ScopeManager.test();
    const root = new TestRootScope();
    await manager.init(new RootBinding(testRootType, root));

    expect(manager.getScope(testRootType)).toBe(root);
    expect(() => manager.getScope(testRootType, { tag: 'tag' })).toThrow(
      /does not support tags/,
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

  test('returns early when observability mode is unchanged', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()));

    expect(() =>
      manager.setObservability({ isObservable: true }),
    ).not.toThrow();
    expect(() =>
      manager.setObservability({ isObservable: true }),
    ).not.toThrow();
  });

  test('defaults to observable mode when NODE_ENV is missing', async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    delete process.env.NODE_ENV;

    try {
      const manager = ScopeManager.test();
      await manager.init(new RootBinding(testRootType, new TestRootScope()), {
        featureBindings: [
          new ScopeBinding(
            featureAType,
            (resolver) => new TestFeatureAScope(resolver),
          ),
        ],
      });

      manager.subscribeToScope(featureAType, {});

      expect(manager.scopesPublisher.getValue().size).toBe(1);
      expect(manager.subscribersPublisher.getValue().size).toBe(1);
    } finally {
      if (previousNodeEnv === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousNodeEnv;
      }
    }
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

  test('keeps a scope alive until the last subscriber leaves', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });

    const subscriberA = {};
    const subscriberB = {};
    manager.subscribeToScope(featureAType, subscriberA);
    manager.subscribeToScope(featureAType, subscriberB);
    const scope = manager.getScope(featureAType) as TestFeatureAScope;

    manager.unsubscribeFromScope(featureAType, subscriberA);

    expect(manager.getScope(featureAType)).toBe(scope);
    expect(scope.isDisposed).toBe(false);

    manager.unsubscribeFromScope(featureAType, subscriberB);

    expect(scope.isDisposed).toBe(true);
  });

  test('dispose clears observability listeners without breaking scope cleanup', async () => {
    const manager = ScopeManager.test();
    await manager.init(new RootBinding(testRootType, new TestRootScope()), {
      featureBindings: [
        new ScopeBinding(featureAType, (resolver) => new TestFeatureAScope(resolver)),
      ],
    });
    manager.setObservability({ isObservable: true });

    const listener = vi.fn();
    manager.scopesPublisher.subscribe(listener);
    manager.subscribeToScope(featureAType, {});

    expect(listener).toHaveBeenCalledTimes(1);

    manager.dispose();

    expect(() => manager.scopesPublisher.setValue(new Map())).not.toThrow();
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

  public override dispose(): void {
    if (this.disposed) {
      return;
    }

    this.isDisposed = true;
    super.dispose();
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

class TestScopeManager extends ScopeManager {}
