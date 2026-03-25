import type {
  FeatureScope,
  RootScope,
  ScopeType,
} from './dependency-scope';
import type { ScopeResolver } from './scope-resolver';

/**
 * Factory function that creates a feature scope when the first subscriber for
 * its `(scopeType, tag)` pair appears.
 */
export type ScopeFactory<S extends FeatureScope> = (
  resolver: ScopeResolver,
) => S;

/**
 * Optional initialization data supplied during `ScopeRegistry.init(...)`.
 */
export interface ScopeRegistryInitOptions {
  /**
   * Feature scope bindings registered immediately after the root scope finishes
   * asynchronous initialization.
   */
  readonly featureBindings?: readonly ScopeBinding<FeatureScope>[];
}

/**
 * Registration API used during application bootstrap.
 */
export interface ScopeRegistry {
  /**
   * Initializes the registry with a root scope and optional feature bindings.
   *
   * The root scope is initialized exactly once via `rootBinding.scope.init()`
   * before the registry starts serving resolutions and subscriptions.
   */
  init<S extends RootScope>(
    rootBinding: RootBinding<S>,
    options?: ScopeRegistryInitOptions,
  ): Promise<void>;

  /**
   * Registers a binding that maps a feature scope token to its factory.
   *
   * This is the preferred way to register feature scopes from user code.
   */
  registerScopeBinding<S extends FeatureScope>(binding: ScopeBinding<S>): void;

  /**
   * Registers a feature scope factory directly for the given runtime token.
   */
  registerScopeFactory<S extends FeatureScope>(
    scopeType: ScopeType<S>,
    factory: ScopeFactory<S>,
  ): void;
}

/**
 * Registration object that connects a feature scope token to its factory.
 */
export class ScopeBinding<S extends FeatureScope> {
  /**
   * Runtime token used to subscribe to and resolve this feature scope.
   */
  public readonly scopeType: ScopeType<S>;

  /**
   * Factory that creates the scope when the first subscriber appears.
   */
  public readonly factory: ScopeFactory<S>;

  /**
   * Creates a feature scope binding.
   */
  public constructor(scopeType: ScopeType<S>, factory: ScopeFactory<S>) {
    this.scopeType = scopeType;
    this.factory = factory;
  }
}

/**
 * Registration object that connects the root scope token to its concrete
 * instance.
 */
export class RootBinding<S extends RootScope> {
  /**
   * Runtime token used to resolve the root scope.
   */
  public readonly scopeType: ScopeType<S>;

  /**
   * Root scope instance that will be initialized exactly once during
   * `ScopeRegistry.init(...)`.
   */
  public readonly scope: S;

  /**
   * Creates a root scope binding.
   */
  public constructor(scopeType: ScopeType<S>, scope: S) {
    this.scopeType = scopeType;
    this.scope = scope;
  }
}
