import type {
  FeatureScope,
  ScopeInstanceTag,
  ScopeType,
} from './dependency-scope';

/**
 * Listener function called after a publisher value changes.
 */
export type PublisherListener = () => void;

/**
 * Read-only publisher with subscription-based change notifications.
 *
 * This is a minimal observable primitive used by `ScopeManager` to expose
 * debugging snapshots.
 */
export interface ReadonlyPublisher<T> {
  /**
   * Returns the current published snapshot.
   */
  getValue(): T;

  /**
   * Subscribes to future publisher updates.
   *
   * Returns an unsubscribe function that removes the listener.
   */
  subscribe(listener: PublisherListener): () => void;
}

/**
 * Snapshot of subscribers grouped by scope type and tag.
 *
 * Untagged scope instances use `undefined` as the internal tag key.
 */
export type SubscribersSnapshot = ReadonlyMap<
  ScopeType<FeatureScope>,
  ReadonlyMap<ScopeInstanceTag, ReadonlySet<object>>
>;

/**
 * Snapshot of active feature scopes grouped by scope type and tag.
 *
 * Untagged scope instances use `undefined` as the internal tag key.
 */
export type ScopesSnapshot = ReadonlyMap<
  ScopeType<FeatureScope>,
  ReadonlyMap<ScopeInstanceTag, FeatureScope>
>;

/**
 * Debug observer API that exposes active scopes and their subscribers.
 */
export interface ScopeObserver {
  /**
   * Enables or disables snapshot publishing.
   *
   * When observability is disabled, both publishers expose empty snapshots.
   */
  setObservability(options: { isObservable: boolean }): void;

  /**
   * Publishes the current subscriber graph.
   */
  readonly subscribersPublisher: ReadonlyPublisher<SubscribersSnapshot>;

  /**
   * Publishes the current active feature scopes.
   */
  readonly scopesPublisher: ReadonlyPublisher<ScopesSnapshot>;
}

/**
 * Mutable publisher implementation used internally by `ScopeManager`.
 */
export class ValuePublisher<T> implements ReadonlyPublisher<T> {
  private value: T;

  private readonly listeners = new Set<PublisherListener>();

  /**
   * Creates a publisher with an initial value.
   */
  public constructor(initialValue: T) {
    this.value = initialValue;
  }

  /**
   * Returns the current publisher value.
   */
  public getValue(): T {
    return this.value;
  }

  /**
   * Replaces the current publisher value and notifies listeners immediately.
   */
  public setValue(value: T): void {
    this.value = value;
    for (const listener of this.listeners) {
      listener();
    }
  }

  /**
   * Subscribes to future publisher updates.
   */
  public subscribe(listener: PublisherListener): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Removes all listeners from this publisher.
   *
   * This does not alter the currently stored value.
   */
  public dispose(): void {
    this.listeners.clear();
  }
}
