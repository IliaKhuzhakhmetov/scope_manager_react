# scope-manager
<!-- coverage-badge:start -->
![Coverage](https://img.shields.io/badge/coverage-100%25-brightgreen)
<!-- coverage-badge:end -->

`scope-manager-react` helps organize dependencies by lifetime.

Use it when:

- some dependencies should live for the whole app lifetime
- some dependencies should exist only while a screen, route, modal, or tab is mounted
- feature-specific dependencies should be created and disposed automatically

This repository contains two packages:

- `scope-manager-core`: lifecycle engine without React
- `scope-manager-react`: React integration with hooks, components, and `ReactScopeManager`

For React apps, `scope-manager-react` is the usual entry point.

The React layer is client-only. Use hooks and subscriber components only in client-rendered trees.

# Lifecycle Model

There are two scope types:

- `RootScope`: initialized once and lives for the whole app lifetime
- `FeatureScope`: created on first subscription and disposed automatically after the last subscriber leaves

If your scope contract is an interface, create a runtime token with `createScopeToken(...)`.

```ts
// src/di/scope-tokens.ts
import { createScopeToken } from 'scope-manager-react';

import type { IAppScope } from './app-scope';
import type { IProfileScope } from '../features/profile/di/profile-scope';

export const appScopeType = createScopeToken<IAppScope>('IAppScope');
export const profileScopeType = createScopeToken<IProfileScope>('IProfileScope');
```

`ScopeManager` handles lifecycle in the core package. `ReactScopeManager` keeps the same rules and adds the React bridge.

# Quick Start

Most apps follow this order: define scopes, register them, wrap the app, then resolve scopes in UI.

### 1. Create RootScope

Put app-wide dependencies into one root scope.

```ts
// src/di/app-scope.ts
import type { RootScope } from 'scope-manager-react';
import { ApiClient } from '../shared/api-client';

export interface IAppScope extends RootScope {
  readonly apiClient: ApiClient;
}

export class AppScope implements IAppScope {
  public readonly apiClient = {} as ApiClient;

  public async init(): Promise<void> {}
}
```

### 2. Create FeatureScope

Put feature-specific dependencies into a feature scope.

```ts
// src/features/profile/di/profile-scope.ts
import {
  BaseFeatureScope,
  type FeatureScope,
  type ScopeResolver,
} from 'scope-manager-react';

import { ProfileController } from '../controllers/profile-controller';
import { appScopeType } from '../../../di/scope-tokens';

export interface IProfileScope extends FeatureScope {
  readonly controller: ProfileController;
}

export class ProfileScope extends BaseFeatureScope implements IProfileScope {
  public readonly controller: ProfileController;

  public constructor(resolver: ScopeResolver) {
    super(resolver);

    const appScope = resolver.getScope(appScopeType);
    this.controller = new ProfileController(appScope.apiClient);
  }
}
```

If a field should create a new instance on every access, use a getter:

```ts
// src/features/profile/di/profile-scope.ts
import {
  BaseFeatureScope,
  type FeatureScope,
  type ScopeResolver,
} from 'scope-manager-react';

import type { IAppScope } from '../../../di/app-scope';
import { ProfileController } from '../controllers/profile-controller';
import { appScopeType } from '../../../di/scope-tokens';

export interface IProfileScope extends FeatureScope {
  readonly controller: ProfileController;
}

export class ProfileScope extends BaseFeatureScope implements IProfileScope {
  private readonly appScope: IAppScope;

  public constructor(resolver: ScopeResolver) {
    super(resolver);
    this.appScope = resolver.getScope(appScopeType);
  }

  public get controller(): ProfileController {
    return new ProfileController(this.appScope.apiClient);
  }
}
```

### 3. Register Scopes

Initialize the root scope and register feature scope factories before rendering the app.

```ts
// src/di/register-dependencies.ts
import {
  ReactScopeManager,
  RootBinding,
  ScopeBinding,
} from 'scope-manager-react';

import { AppScope } from './app-scope';
import { appScopeType, profileScopeType } from './scope-tokens';
import { ProfileScope } from '../features/profile/di/profile-scope';

export const scopeManager = ReactScopeManager.instance;

export async function registerDependencies(): Promise<void> {
  await scopeManager.init(
    new RootBinding(appScopeType, new AppScope()),
    {
      featureBindings: [
        new ScopeBinding(
          profileScopeType,
          (resolver) => new ProfileScope(resolver),
        ),
      ],
    },
  );
}
```

### 4. Provide ScopeManager To React

Wrap the application with `Scopes`.

```tsx
// src/main.tsx
import React from 'react';
import ReactDOM from 'react-dom/client';

import { Scopes } from 'scope-manager-react';

import { App } from './app/app';
import { registerDependencies, scopeManager } from './di/register-dependencies';

await registerDependencies();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Scopes resolver={scopeManager}>
      <App />
    </Scopes>
  </React.StrictMode>,
);
```

### 5. Resolve Scopes In UI

Use the hooks API in client-rendered React trees:

- `useRootScope(token)` resolves a root scope immediately
- `useFeatureScope(token, { tag })` subscribes to one feature scope
- `useFeatureScopes({...})` subscribes to several feature scopes at once
- `ScopeSubscriber` subscribes to one feature scope with render props
- `TaggedScopeSubscriber` subscribes to one tagged feature scope with render props
- `MultiScopeSubscriber` subscribes to several feature scopes with render props

`useFeatureScope(...)` and `useFeatureScopes(...)` return `null` on the first render, because the subscription is attached in an effect.

Resolve a root scope directly:

```tsx
// src/app/header.tsx
import { useRootScope } from 'scope-manager-react';

import { appScopeType } from '../di/scope-tokens';

export function Header() {
  const appScope = useRootScope(appScopeType);

  return <UserMenu onRefresh={() => appScope.apiClient.get('/me')} />;
}
```

Resolve a feature scope while the UI is mounted:

```tsx
// src/features/profile/ui/profile-screen.tsx
import { useFeatureScope } from 'scope-manager-react';

import { profileScopeType } from '../../../di/scope-tokens';

export function ProfileScreen() {
  const scope = useFeatureScope(profileScopeType);

  if (!scope) {
    return null;
  }

  return <ProfileView controller={scope.controller} />;
}
```

The same feature scope can be resolved through a wrapper component:

```tsx
// src/features/profile/ui/profile-screen.tsx
import { ScopeSubscriber } from 'scope-manager-react';

import { profileScopeType } from '../../../di/scope-tokens';

export function ProfileScreen() {
  return (
    <ScopeSubscriber scopeType={profileScopeType}>
      {(scope) => <ProfileView controller={scope.controller} />}
    </ScopeSubscriber>
  );
}
```

If you work with tagged scope instances, use `tag` in the hook or `TaggedScopeSubscriber` in render-prop mode:

```tsx
// src/features/chat/ui/chat-room.tsx
import { useFeatureScope } from 'scope-manager-react';

import { chatRoomScopeType } from '../../../di/scope-tokens';

type ChatRoomProps = {
  roomId: string;
};

export function ChatRoom({ roomId }: ChatRoomProps) {
  const scope = useFeatureScope(chatRoomScopeType, { tag: roomId });

  if (!scope) {
    return null;
  }

  return <ChatRoomView scope={scope} />;
}
```

```tsx
// src/features/chat/ui/chat-room.tsx
import { TaggedScopeSubscriber } from 'scope-manager-react';

import { chatRoomScopeType } from '../../../di/scope-tokens';

type ChatRoomProps = {
  roomId: string;
};

export function ChatRoom({ roomId }: ChatRoomProps) {
  return (
    <TaggedScopeSubscriber scopeType={chatRoomScopeType} tag={roomId}>
      {(scope) => <ChatRoomView scope={scope} />}
    </TaggedScopeSubscriber>
  );
}
```

If one screen needs several scopes, use the hook or `MultiScopeSubscriber`:

```tsx
// src/features/dashboard/ui/dashboard-screen.tsx
import { useFeatureScopes } from 'scope-manager-react';

import { profileScopeType, notificationsScopeType } from '../../../di/scope-tokens';

export function DashboardScreen() {
  const scopes = useFeatureScopes({
    profile: { scopeType: profileScopeType },
    notifications: { scopeType: notificationsScopeType },
  });

  if (!scopes) {
    return null;
  }

  return (
    <DashboardView
      profileController={scopes.profile.controller}
      notificationsController={scopes.notifications.controller}
    />
  );
}
```

```tsx
// src/features/dashboard/ui/dashboard-screen.tsx
import { MultiScopeSubscriber } from 'scope-manager-react';

import { profileScopeType, notificationsScopeType } from '../../../di/scope-tokens';

export function DashboardScreen() {
  return (
    <MultiScopeSubscriber
      scopes={{
        profile: { scopeType: profileScopeType },
        notifications: { scopeType: notificationsScopeType },
      }}
    >
      {({ profile, notifications }) => (
        <DashboardView
          profileController={profile.controller}
          notificationsController={notifications.controller}
        />
      )}
    </MultiScopeSubscriber>
  );
}
```

# Common Patterns

### One FeatureScope Depends On Another

Use `bindWith(...)` when one feature scope depends on another feature scope. Bound scopes are released automatically when the owner scope is disposed.

```ts
// src/features/checkout/di/checkout-scope.ts
import {
  BaseFeatureScope,
  type FeatureScope,
  type ScopeResolver,
} from 'scope-manager-react';

import { cartScopeType } from '../../../di/scope-tokens';
import type { ICartScope } from '../../cart/di/cart-scope';

export interface ICheckoutScope extends FeatureScope {
  readonly cartScope: ICartScope;
}

export class CheckoutScope extends BaseFeatureScope implements ICheckoutScope {
  public readonly cartScope: ICartScope;

  public constructor(resolver: ScopeResolver) {
    super(resolver);
    this.cartScope = this.bindWith(cartScopeType);
  }
}
```

### Cleanup In FeatureScope

If a scope owns disposable resources, override `dispose()` and always call `super.dispose()`.

```ts
// src/features/upload/di/upload-scope.ts
import {
  BaseFeatureScope,
  type FeatureScope,
} from 'scope-manager-react';

import { UploadController } from '../controllers/upload-controller';

export interface IUploadScope extends FeatureScope {}

export class UploadScope extends BaseFeatureScope implements IUploadScope {
  private readonly controller = new UploadController();

  public override dispose(): void {
    this.controller.abort();
    super.dispose();
  }
}
```

### Several Instances Of The Same FeatureScope

Use `tag` when you need several live instances of the same scope type. Tags support `string | number | symbol`.

```tsx
// src/features/chat/ui/chat-room.tsx
import { useFeatureScope } from 'scope-manager-react';

import { chatRoomScopeType } from '../../../di/scope-tokens';

type ChatRoomProps = {
  roomId: string;
};

export function ChatRoom({ roomId }: ChatRoomProps) {
  const scope = useFeatureScope(chatRoomScopeType, { tag: roomId });

  if (!scope) {
    return null;
  }

  return <ChatRoomView scope={scope} />;
}
```

# Observability

`ScopeManager` can publish the list of active scopes and subscribers for debugging.

Enable observability:

```ts
// src/main.tsx
scopeManager.setObservability({ isObservable: true });
```

Then use:

- `subscribersPublisher` to observe subscribers
- `scopesPublisher` to observe active scopes
- `ObservingInfo` to render a simple debug panel

```tsx
// src/debug/debug-panel.tsx
import { ObservingInfo } from 'scope-manager-react';

import { scopeManager } from '../di/register-dependencies';

export function DebugPanel() {
  return <ObservingInfo observer={scopeManager} />;
}
```
