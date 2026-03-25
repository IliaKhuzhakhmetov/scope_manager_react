import type {
  DependencyScope,
  FeatureScope,
  RootScope,
  ScopeInstanceTag,
  ScopeRefOptions,
  ScopeType,
} from './base/dependency-scope';
import type {
  ScopeFactory,
  ScopeRegistry,
  ScopeRegistryInitOptions,
} from './base/scope-registry';
import { RootBinding, ScopeBinding } from './base/scope-registry';
import type {
  ScopeObserver,
  ScopesSnapshot,
  SubscribersSnapshot,
} from './base/scope-observer';
import { ValuePublisher } from './base/scope-observer';
import type { ScopeResolver } from './base/scope-resolver';

/**
 * Central lifecycle manager for root and feature scopes.
 *
 * It combines three public roles:
 * - `ScopeRegistry` for bootstrap-time registration
 * - `ScopeResolver` for runtime resolution and subscription
 * - `ScopeObserver` for debug-time observability
 */
export class ScopeManager
  implements ScopeRegistry, ScopeResolver, ScopeObserver
{
  private static readonly sharedInstances = new WeakMap<
    ScopeManagerClass<ScopeManager>,
    ScopeManager
  >();

  private readonly scopeFactories = new Map<
    ScopeType<FeatureScope>,
    ScopeFactory<FeatureScope>
  >();

  private readonly subscribers = new Map<
    ScopeType<FeatureScope>,
    Map<ScopeInstanceTag, Set<object>>
  >();

  private readonly scopes = new Map<
    ScopeType<FeatureScope>,
    Map<ScopeInstanceTag, FeatureScope>
  >();

  private readonly subscribersState = new ValuePublisher<SubscribersSnapshot>(
    new Map(),
  );

  private readonly scopesState = new ValuePublisher<ScopesSnapshot>(new Map());

  private rootType?: ScopeType<RootScope>;

  private rootScope?: RootScope;

  private isInit = false;

  private isObservable = isDevelopmentEnvironment();

  /**
   * Returns the shared application-wide scope manager instance.
   *
   * This is convenient for simple apps and demos. Passing an explicit instance
   * into `<Scopes resolver={...}>` is usually easier to reason about in tests.
   */
  public static get instance(): ScopeManager {
    return this.getOrCreateSharedInstance();
  }

  /**
   * Creates an isolated scope manager instance intended for tests and other
   * scenarios where a shared singleton would be undesirable.
   */
  public static test(): ScopeManager {
    return new this();
  }

  public constructor() {}

  /**
   * Publishes the current subscriber graph when observability is enabled.
   */
  public get subscribersPublisher(): ValuePublisher<SubscribersSnapshot> {
    return this.subscribersState;
  }

  /**
   * Publishes the current active feature scopes when observability is enabled.
   */
  public get scopesPublisher(): ValuePublisher<ScopesSnapshot> {
    return this.scopesState;
  }

  /**
   * Initializes the manager with a root scope and optional feature bindings.
   *
   * This method must be called exactly once before any registration,
   * resolution, or subscription happens.
   */
  public async init<S extends RootScope>(
    rootBinding: RootBinding<S>,
    options?: ScopeRegistryInitOptions,
  ): Promise<void> {
    if (this.isInit) {
      throw new Error(
        'ScopeManager is already initialized. Please ensure that you do not call init() multiple times.',
      );
    }

    await rootBinding.scope.init();

    this.rootType = rootBinding.scopeType;
    this.rootScope = rootBinding.scope;
    this.isInit = true;

    for (const binding of options?.featureBindings ?? []) {
      this.registerScopeBinding(binding);
    }
  }

  /**
   * Registers a feature scope binding.
   *
   * Equivalent to calling `registerScopeFactory(binding.scopeType, binding.factory)`.
   */
  public registerScopeBinding<S extends FeatureScope>(
    binding: ScopeBinding<S>,
  ): void {
    this.registerScopeFactory(binding.scopeType, binding.factory);
  }

  /**
   * Registers a feature scope factory directly.
   *
   * The factory is stored until the first subscriber for the matching
   * `(scopeType, tag)` pair appears.
   */
  public registerScopeFactory<S extends FeatureScope>(
    scopeType: ScopeType<S>,
    factory: ScopeFactory<S>,
  ): void {
    this.assertIsInitialized();

    if (this.scopeFactories.has(scopeType as ScopeType<FeatureScope>)) {
      throw new Error(
        `A scope factory for ${describeScopeType(scopeType)} is already registered. Please ensure that you do not register the same scope factory multiple times.`,
      );
    }

    this.scopeFactories.set(
      scopeType as ScopeType<FeatureScope>,
      factory as ScopeFactory<FeatureScope>,
    );
  }

  /**
   * Marks the subscriber as requiring the specified feature scope.
   *
   * If this is the first subscriber for the given `(scopeType, tag)` pair, the
   * manager creates the feature scope immediately via its registered factory.
   */
  public subscribeToScope<S extends FeatureScope>(
    scopeType: ScopeType<S>,
    subscriber: object,
    options?: ScopeRefOptions,
  ): void {
    this.assertIsInitialized();
    this.assertExternalSubscriber(subscriber);

    const registeredScopeType = scopeType as ScopeType<FeatureScope>;
    const tag = options?.tag;
    const scopeSubscribers =
      this.subscribers.get(registeredScopeType) ??
      new Map<ScopeInstanceTag, Set<object>>();
    const tagSubscribers = scopeSubscribers.get(tag) ?? new Set<object>();
    const isNewSubscriber = !tagSubscribers.has(subscriber);

    tagSubscribers.add(subscriber);
    scopeSubscribers.set(tag, tagSubscribers);
    this.subscribers.set(registeredScopeType, scopeSubscribers);

    if (isNewSubscriber && !this.scopes.get(registeredScopeType)?.has(tag)) {
      const factory = this.scopeFactories.get(registeredScopeType);
      if (!factory) {
        throw new Error(
          `No scope factory registered for ${describeScopeType(scopeType)}. Please register it before subscribing to this scope.`,
        );
      }

      const scopeGroup =
        this.scopes.get(registeredScopeType) ??
        new Map<ScopeInstanceTag, FeatureScope>();
      scopeGroup.set(tag, factory(this));
      this.scopes.set(registeredScopeType, scopeGroup);
    }

    this.updateObservability();
  }

  /**
   * Releases the subscriber's requirement on the specified feature scope.
   *
   * If this was the last subscriber for the given `(scopeType, tag)` pair, the
   * manager disposes the feature scope immediately.
   */
  public unsubscribeFromScope<S extends FeatureScope>(
    scopeType: ScopeType<S>,
    subscriber: object,
    options?: ScopeRefOptions,
  ): void {
    this.assertIsInitialized();
    this.assertExternalSubscriber(subscriber);

    const registeredScopeType = scopeType as ScopeType<FeatureScope>;
    const tag = options?.tag;
    const scopeSubscribers = this.subscribers.get(registeredScopeType);
    const tagSubscribers = scopeSubscribers?.get(tag);

    if (!tagSubscribers || !tagSubscribers.delete(subscriber)) {
      return;
    }

    if (tagSubscribers.size === 0) {
      scopeSubscribers?.delete(tag);
      if (scopeSubscribers?.size === 0) {
        this.subscribers.delete(registeredScopeType);
      }

      const scopeGroup = this.scopes.get(registeredScopeType);
      const scope = scopeGroup?.get(tag);

      scopeGroup?.delete(tag);
      if (scopeGroup?.size === 0) {
        this.scopes.delete(registeredScopeType);
      }

      scope?.dispose();
    }

    this.updateObservability();
  }

  /**
   * Resolves the requested scope instance.
   *
   * Root scopes are always available after `init()`. Feature scopes are only
   * available while they are active, which usually means they already have at
   * least one subscriber.
   */
  public getScope<S extends DependencyScope>(
    scopeType: ScopeType<S>,
    options?: ScopeRefOptions,
  ): S {
    this.assertIsInitialized();
    const requestedScopeType = scopeType as ScopeType<DependencyScope>;

    if (this.rootType === requestedScopeType) {
      if (options?.tag !== undefined) {
        throw new Error(
          'RootScope does not support tags. Please request it without a tag.',
        );
      }

      return this.rootScope as unknown as S;
    }

    const scope = this.scopes.get(
      requestedScopeType as unknown as ScopeType<FeatureScope>,
    )?.get(options?.tag);
    if (!scope) {
      throw new Error(
        `Requested scope ${describeScopeType(scopeType)} is not created. Please subscribe to it before calling getScope().`,
      );
    }

    return scope as unknown as S;
  }

  /**
   * Enables or disables observability mode.
   *
   * Disabling observability clears the published snapshots but does not affect
   * active scopes or subscribers.
   */
  public setObservability(options: { isObservable: boolean }): void {
    if (options.isObservable === this.isObservable) {
      return;
    }

    this.isObservable = options.isObservable;

    if (!this.isObservable) {
      this.subscribersState.setValue(new Map());
      this.scopesState.setValue(new Map());
      return;
    }

    this.updateObservability();
  }

  /**
   * Disposes internal publishers created by this manager.
   *
   * This only clears observability listeners. It does not dispose the root
   * scope or any active feature scopes.
   */
  public dispose(): void {
    this.subscribersState.dispose();
    this.scopesState.dispose();
  }

  private assertExternalSubscriber(subscriber: object): void {
    if (subscriber === this) {
      throw new Error(
        'All subscriptions on behalf of ScopeManager itself are managed internally. Please use another object to subscribe.',
      );
    }
  }

  private assertIsInitialized(): void {
    if (!this.isInit) {
      throw new Error(
        'ScopeManager is not initialized. Please call init() before attempting to use ScopeManager.',
      );
    }
  }

  private updateObservability(): void {
    if (!this.isObservable) {
      return;
    }

    this.scopesState.setValue(cloneScopesSnapshot(this.scopes));
    this.subscribersState.setValue(cloneSubscribersSnapshot(this.subscribers));
  }

  protected static getOrCreateSharedInstance<TManager extends ScopeManager>(
    this: ScopeManagerClass<TManager>,
  ): TManager {
    const managerClass = this as unknown as ScopeManagerClass<ScopeManager>;
    const existing = ScopeManager.sharedInstances.get(managerClass) as
      | TManager
      | undefined;

    if (existing) {
      return existing;
    }

    const created = new this();
    ScopeManager.sharedInstances.set(managerClass, created);
    return created;
  }
}

type ScopeManagerClass<TManager extends ScopeManager> = new () => TManager;

function cloneScopesSnapshot(
  scopes: Map<ScopeType<FeatureScope>, Map<ScopeInstanceTag, FeatureScope>>,
): ScopesSnapshot {
  const snapshot = new Map<
    ScopeType<FeatureScope>,
    ReadonlyMap<ScopeInstanceTag, FeatureScope>
  >();

  for (const [scopeType, scopedInstances] of scopes.entries()) {
    snapshot.set(scopeType, new Map(scopedInstances));
  }

  return snapshot;
}

function cloneSubscribersSnapshot(
  subscribers: Map<ScopeType<FeatureScope>, Map<ScopeInstanceTag, Set<object>>>,
): SubscribersSnapshot {
  const snapshot = new Map<
    ScopeType<FeatureScope>,
    ReadonlyMap<ScopeInstanceTag, ReadonlySet<object>>
  >();

  for (const [scopeType, taggedSubscribers] of subscribers.entries()) {
    const taggedSnapshot = new Map<ScopeInstanceTag, ReadonlySet<object>>();
    for (const [tag, subscriberSet] of taggedSubscribers.entries()) {
      taggedSnapshot.set(tag, new Set(subscriberSet));
    }
    snapshot.set(scopeType, taggedSnapshot);
  }

  return snapshot;
}

function describeScopeType(scopeType: ScopeType<DependencyScope>): string {
  if (typeof scopeType === 'function') {
    return scopeType.name || '[anonymous scope type]';
  }

  return scopeType.description;
}

function isDevelopmentEnvironment(): boolean {
  if (typeof process !== 'undefined' && process.env.NODE_ENV) {
    return process.env.NODE_ENV !== 'production';
  }

  return true;
}
