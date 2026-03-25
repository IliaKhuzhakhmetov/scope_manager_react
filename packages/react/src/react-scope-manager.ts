import type {
  FeatureScope,
  ScopeRefOptions,
  ScopeType,
} from 'scope-manager-core';
import { ScopeManager } from 'scope-manager-core';

import {
  createScopeHandle,
  createScopesHandle,
  type FeatureScopeHandle,
  type MultiScopeBindings,
  type MultiScopeHandle,
  type ReactScopeBridge,
} from './react-scope-bridge';

/**
 * React-focused adapter over the core `ScopeManager`.
 *
 * This adapter does not introduce React lifecycle semantics into the core. It
 * only creates attach/detach handles that React hooks can drive from effects.
 */
export class ReactScopeManager
  extends ScopeManager
  implements ReactScopeBridge
{
  public static override get instance(): ReactScopeManager {
    return this.getOrCreateSharedInstance();
  }

  public static override test(): ReactScopeManager {
    return new this();
  }

  public createScopeHandle<S extends FeatureScope>(
    scopeType: ScopeType<S>,
    options?: ScopeRefOptions,
  ): FeatureScopeHandle<S> {
    return createScopeHandle(this, scopeType, options);
  }

  public createScopesHandle<const TBindings extends MultiScopeBindings>(
    bindings: TBindings,
  ): MultiScopeHandle<TBindings> {
    return createScopesHandle(this, bindings);
  }
}
