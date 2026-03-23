import type { ScopeResolver } from './scope-resolver';

declare const scopeTokenBrand: unique symbol;

/**
 * Public tag type used to distinguish multiple instances of the same feature
 * scope.
 */
export type ScopeTag = string | number | symbol;

/**
 * Internal tag representation used to address both tagged and untagged scopes.
 *
 * User code supplies only `ScopeTag`; the resolver uses `undefined` internally
 * to represent the untagged instance.
 */
export type ScopeInstanceTag = ScopeTag | undefined;

/**
 * Additional parameters used when resolving or subscribing to a scope.
 */
export interface ScopeRefOptions {
  /**
   * Optional tag that points to a specific instance of the scope.
   *
   * The same `scopeType` can have several live instances as long as they use
   * different tags.
   */
  readonly tag?: ScopeTag;
}

/**
 * Marker interface for all dependency scopes managed by the package.
 */
export interface DependencyScope {}

/**
 * App-wide scope that is initialized once and then lives for the entire app
 * lifetime.
 */
export interface RootScope extends DependencyScope {
  /**
   * Runs asynchronous initialization before the scope becomes available for
   * resolution.
   */
  init(): Promise<void>;
}

/**
 * On-demand scope that exists while at least one subscriber requires it.
 */
export interface FeatureScope extends DependencyScope {
  /**
   * Releases resources owned by the feature scope.
   *
   * Feature scopes are disposed automatically when their last subscriber
   * disappears.
   */
  dispose(): void;
}

/**
 * Runtime token used to identify a scope contract.
 */
export interface ScopeToken<S extends DependencyScope = DependencyScope> {
  /**
   * Stable identity used as the map key inside the scope manager.
   */
  readonly id: symbol;

  /**
   * Human-readable label shown in errors and observability output.
   */
  readonly description: string;

  /**
   * Type-only marker that preserves the relationship between the runtime token
   * and the scope contract it addresses.
   */
  readonly [scopeTokenBrand]?: S;
}

/**
 * Class constructor that can also act as a runtime scope token.
 */
export type ScopeConstructor<S extends DependencyScope> = abstract new (
  ...args: unknown[]
) => S;

/**
 * Runtime identifier used to register, resolve, and observe a scope.
 *
 * You can use either an explicit token created with `createScopeToken(...)` or
 * a class constructor when the scope contract itself exists at runtime.
 */
export type ScopeType<S extends DependencyScope> =
  | ScopeToken<S>
  | ScopeConstructor<S>;

/**
 * Creates a stable runtime token for an interface-based scope contract.
 *
 * This is the usual choice when the public scope contract is defined as a
 * TypeScript interface.
 */
export function createScopeToken<S extends DependencyScope>(
  description: string,
): ScopeToken<S> {
  return {
    id: Symbol(description),
    description,
  };
}

/**
 * Base implementation of a feature scope that can safely depend on other
 * feature scopes.
 *
 * Scopes bound through `bindWith(...)` are tracked automatically and released
 * when this scope is disposed.
 */
export abstract class BaseFeatureScope implements FeatureScope {
  private readonly boundScopes: Array<{
    readonly options?: ScopeRefOptions;
    readonly scopeType: ScopeType<FeatureScope>;
  }> = [];

  private hasBeenDisposed = false;

  /**
   * Resolver used to bind this scope to other scopes and resolve root scopes.
   */
  protected readonly resolver: ScopeResolver;

  /**
   * Creates the base feature scope wrapper.
   */
  protected constructor(resolver: ScopeResolver) {
    this.resolver = resolver;
  }

  /**
   * Subscribes this scope to another feature scope and returns the active
   * instance.
   *
   * The binding is remembered automatically and will be cleaned up when this
   * scope is disposed.
   */
  protected bindWith<S extends FeatureScope>(
    scopeType: ScopeType<S>,
    options?: ScopeRefOptions,
  ): S {
    this.resolver.subscribeToScope(scopeType, this, options);
    this.rememberBoundScope(scopeType, options);
    return this.resolver.getScope(scopeType, options);
  }

  /**
   * Releases a previously acquired feature scope before this scope itself is
   * disposed.
   */
  protected unbindFrom<S extends FeatureScope>(
    scopeType: ScopeType<S>,
    options?: ScopeRefOptions,
  ): void {
    this.resolver.unsubscribeFromScope(scopeType, this, options);
    this.forgetBoundScope(scopeType, options);
  }

  /**
   * Releases resources owned directly by this scope.
   *
   * Override this hook instead of `dispose()` when your scope owns timers,
   * controllers, subscriptions, or other disposable resources.
   */
  protected onDispose(): void {}

  /**
   * Releases resources owned by this scope and automatically detaches all
   * feature-scope bindings created through `bindWith(...)`.
   */
  public dispose(): void {
    if (this.hasBeenDisposed) {
      return;
    }

    this.hasBeenDisposed = true;

    let disposeError: unknown;

    try {
      this.onDispose();
    } catch (error) {
      disposeError = error;
    } finally {
      this.unbindAll();
    }

    if (disposeError) {
      throw disposeError;
    }
  }

  private rememberBoundScope<S extends FeatureScope>(
    scopeType: ScopeType<S>,
    options?: ScopeRefOptions,
  ): void {
    if (this.hasBoundScope(scopeType, options)) {
      return;
    }

    this.boundScopes.push({
      scopeType: scopeType as ScopeType<FeatureScope>,
      options,
    });
  }

  private forgetBoundScope<S extends FeatureScope>(
    scopeType: ScopeType<S>,
    options?: ScopeRefOptions,
  ): void {
    const bindingIndex = this.boundScopes.findIndex(
      (binding) =>
        binding.scopeType === scopeType && isSameScopeOptions(binding.options, options),
    );

    if (bindingIndex === -1) {
      return;
    }

    this.boundScopes.splice(bindingIndex, 1);
  }

  private hasBoundScope<S extends FeatureScope>(
    scopeType: ScopeType<S>,
    options?: ScopeRefOptions,
  ): boolean {
    return this.boundScopes.some(
      (binding) =>
        binding.scopeType === scopeType && isSameScopeOptions(binding.options, options),
    );
  }

  private unbindAll(): void {
    const boundScopes = [...this.boundScopes];
    this.boundScopes.length = 0;

    for (let index = boundScopes.length - 1; index >= 0; index -= 1) {
      const binding = boundScopes[index];
      this.resolver.unsubscribeFromScope(binding.scopeType, this, binding.options);
    }
  }
}

function isSameScopeOptions(
  left?: ScopeRefOptions,
  right?: ScopeRefOptions,
): boolean {
  return Object.is(left?.tag, right?.tag);
}
