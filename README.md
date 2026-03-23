# scope-manager-react

`scope-manager-react` is a lightweight lifecycle manager for dependency scopes in React applications. It helps group dependencies by lifetime, creates feature scopes on demand, and disposes them automatically when they are no longer needed.

# Overview

This package is useful when you want to separate dependencies into:

- app-wide dependencies that should live for the whole application lifetime
- feature-specific dependencies that should exist only while a screen, route, modal, or tab is mounted

The package does not force a particular architecture inside a scope. A scope can hold services, repositories, use cases, stores, coordinators, or any other objects you want to group by lifetime.

The React integration layer is client-only. Feature scope subscriptions are established in React effects, so hooks such as `useFeatureScope(...)` and UI helpers such as `ScopeSubscriber` should be used only in client-rendered trees.

# Core Concepts

### DependencyScope

`DependencyScope` is a group of dependencies that share the same lifecycle. There are two kinds of scopes:

- `RootScope`: initialized once, lives for the whole app lifetime, and is never destroyed
- `FeatureScope`: created on demand and destroyed when it is no longer needed

### Scope Tokens

TypeScript interfaces do not exist at runtime, so each scope contract needs an explicit token created with `createScopeToken(...)`.

```ts
// src/di/scope-tokens.ts
import { createScopeToken } from 'scope-manager-react';

import type { IAppScope } from './app-scope';
import type { IProfileScope } from '../features/profile/di/profile-scope';

export const appScopeType = createScopeToken<IAppScope>('IAppScope');
export const profileScopeType = createScopeToken<IProfileScope>('IProfileScope');
```

### ScopeManager

`ScopeManager` is the central class responsible for scope lifecycle.

Rules are simple:

- when the first subscriber for a feature scope appears, `ScopeManager` creates that scope
- when the last subscriber disappears, `ScopeManager` calls `dispose()` and removes that scope

# How To Use

### 1. Create RootScope

Create a class that implements `RootScope`. It should hold app-wide dependencies.

```ts
// src/di/app-scope.ts
import type { RootScope } from 'scope-manager-react';

export class ApiClient {
  public async get(url: string): Promise<unknown> {
    return fetch(url).then((response) => response.json());
  }
}

export class SessionStore {
  private token: string | null = null;

  public setToken(token: string): void {
    this.token = token;
  }

  public clear(): void {
    this.token = null;
  }
}

export interface IAppScope extends RootScope {
  readonly apiClient: ApiClient;
  readonly sessionStore: SessionStore;
}

export class AppScope implements IAppScope {
  public readonly apiClient = new ApiClient();

  public readonly sessionStore = new SessionStore();

  public async init(): Promise<void> {}
}
```

### 2. Create FeatureScope

Create a class that implements `FeatureScope` for feature-specific dependencies.

```ts
// src/features/profile/di/profile-scope.ts
import {
  BaseFeatureScope,
  type FeatureScope,
  type ScopeResolver,
} from 'scope-manager-react';

import { appScopeType } from '../../../di/scope-tokens';

export class LoadProfileUseCase {
  public constructor(
    private readonly apiClient: { get(url: string): Promise<unknown> },
  ) {}

  public execute(): Promise<unknown> {
    return this.apiClient.get('/profile');
  }
}

export interface IProfileScope extends FeatureScope {
  readonly loadProfileUseCase: LoadProfileUseCase;
}

export class ProfileScope extends BaseFeatureScope implements IProfileScope {
  public readonly loadProfileUseCase: LoadProfileUseCase;

  public constructor(resolver: ScopeResolver) {
    super(resolver);

    const appScope = resolver.getScope(appScopeType);
    this.loadProfileUseCase = new LoadProfileUseCase(appScope.apiClient);
  }
}
```

### 3. Initialize ScopeManager

Before rendering the app, initialize `ScopeManager` with the root scope and register feature scopes.

```ts
// src/di/register-dependencies.ts
import {
  RootBinding,
  ScopeBinding,
  ScopeManager,
} from 'scope-manager-react';

import { AppScope } from './app-scope';
import { appScopeType, profileScopeType } from './scope-tokens';
import { ProfileScope } from '../features/profile/di/profile-scope';

export const scopeManager = ScopeManager.instance;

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

### 4. Expose ScopeManager To React

Wrap your app with `Scopes`.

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

### React Hooks API

After `Scopes` is mounted, the preferred React API is hook-first:

- `useRootScope(token)` resolves an app-wide root scope without creating a subscription
- `useFeatureScope(token, { tag })` subscribes to one feature scope for the mounted lifetime of the component
- `useFeatureScopes({...})` subscribes to several feature scopes together and returns them as one object

```tsx
import {
  useFeatureScope,
  useFeatureScopes,
  useRootScope,
} from 'scope-manager-react';

const appScope = useRootScope(appScopeType);
const profileScope = useFeatureScope(profileScopeType);
const dashboardScopes = useFeatureScopes({
  profile: { scopeType: profileScopeType },
  notifications: { scopeType: notificationsScopeType },
});
```

`useFeatureScope(...)` and `useFeatureScopes(...)` return `null` during the initial render before the effect subscribes to the scope.

### 5. Resolve From UI

`RootScope` does not require a subscription. Resolve it directly with `useRootScope(...)`.

```tsx
// src/app/header.tsx
import { useRootScope } from 'scope-manager-react';

import { appScopeType } from '../di/scope-tokens';

export function Header() {
  const appScope = useRootScope(appScopeType);

  return <UserMenu onLogout={() => appScope.sessionStore.clear()} />;
}
```

Feature scopes should stay alive while the corresponding UI is mounted. For hook-based code, use `useFeatureScope(...)`.

```tsx
// src/features/profile/ui/profile-screen.tsx
import { useFeatureScope } from 'scope-manager-react';

import { profileScopeType } from '../../../di/scope-tokens';

export function ProfileScreen() {
  const scope = useFeatureScope(profileScopeType);

  if (!scope) {
    return null;
  }

  return <ProfileView loadProfile={scope.loadProfileUseCase.execute} />;
}
```

If you prefer render props, `ScopeSubscriber` provides the same lifecycle behavior.

```tsx
// src/features/profile/ui/profile-screen.tsx
import { ScopeSubscriber } from 'scope-manager-react';

import { profileScopeType } from '../../../di/scope-tokens';

export function ProfileScreen() {
  return (
    <ScopeSubscriber scopeType={profileScopeType}>
      {(scope) => <ProfileView loadProfile={scope.loadProfileUseCase.execute} />}
    </ScopeSubscriber>
  );
}
```

# Working With Multiple Scopes

There are three common cases.

### Several Scopes In UI

If one screen needs several feature scopes, prefer `useFeatureScopes(...)` or `MultiScopeSubscriber`. The hook is a good default for hook-based components.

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
      loadProfile={scopes.profile.loadProfileUseCase.execute}
      loadNotifications={scopes.notifications.loadNotificationsUseCase.execute}
    />
  );
}
```

`MultiScopeSubscriber` remains available when you prefer render props.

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
          loadProfile={profile.loadProfileUseCase.execute}
          loadNotifications={notifications.loadNotificationsUseCase.execute}
        />
      )}
    </MultiScopeSubscriber>
  );
}
```

You can still nest `ScopeSubscriber` manually when you need conditional composition, but `MultiScopeSubscriber` is usually more readable for the common "screen needs several scopes" case.

### One FeatureScope Depends On Another FeatureScope

If one feature scope internally depends on another feature scope, use `bindWith(...)` from `BaseFeatureScope`. Bound feature scopes are released automatically when the owning scope is disposed.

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

If a scope owns its own resources in addition to bound scopes, override `protected onDispose(): void`.

```ts
export class UploadScope extends BaseFeatureScope implements IUploadScope {
  private readonly controller = new AbortController();

  protected override onDispose(): void {
    this.controller.abort();
  }
}
```

### Several Instances Of The Same Scope

If you need several instances of the same scope type, use `tag`. Tags are limited to `string | number | symbol`.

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

For debugging purposes, `ScopeManager` can publish information about active scopes and subscribers.

Enable observability:

```ts
// src/main.tsx
scopeManager.setObservability({ isObservable: true });
```

Then use:

- `subscribersPublisher` to observe current subscribers
- `scopesPublisher` to observe current active scopes
- `ObservingInfo` to render a simple debug panel

```tsx
// src/debug/debug-panel.tsx
import { ObservingInfo } from 'scope-manager-react';

import { scopeManager } from '../di/register-dependencies';

export function DebugPanel() {
  return <ObservingInfo observer={scopeManager} />;
}
```

# Example: Login

Below is a concrete login example. The first file defines the feature scope and wires dependencies together. The second file shows how the screen uses that scope.

```ts
// src/features/login/di/login-scope.ts
import {
  BaseFeatureScope,
  type FeatureScope,
  type ScopeResolver,
} from 'scope-manager-react';

import type { AuthApi, SessionStore } from '../../../di/app-scope';
import { appScopeType } from '../../../di/scope-tokens';

export class LoginUseCase {
  public constructor(
    private readonly authApi: AuthApi,
    private readonly sessionStore: SessionStore,
  ) {}

  public async execute(email: string, password: string): Promise<void> {
    const token = await this.authApi.login(email, password);
    this.sessionStore.setToken(token);
  }
}

export interface ILoginScope extends FeatureScope {
  readonly loginUseCase: LoginUseCase;
}

export class LoginScope extends BaseFeatureScope implements ILoginScope {
  public readonly loginUseCase: LoginUseCase;

  public constructor(resolver: ScopeResolver) {
    super(resolver);

    const appScope = resolver.getScope(appScopeType);
    this.loginUseCase = new LoginUseCase(
      appScope.authApi,
      appScope.sessionStore,
    );
  }
}
```

```tsx
// src/features/login/ui/login-screen.tsx
import { useState } from 'react';

import { useFeatureScope } from 'scope-manager-react';

import { loginScopeType } from '../../../di/scope-tokens';

type LoginScreenProps = {
  onSuccess(): void;
};

export function LoginScreen({ onSuccess }: LoginScreenProps) {
  const [email, setEmail] = useState('demo@site.com');
  const [password, setPassword] = useState('123456');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const scope = useFeatureScope(loginScopeType);

  if (!scope) {
    return null;
  }

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setIsSubmitting(true);

        try {
          await scope.loginUseCase.execute(email, password);
          onSuccess();
        } finally {
          setIsSubmitting(false);
        }
      }}
    >
      <input value={email} onChange={(e) => setEmail(e.target.value)} />
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Signing in...' : 'Sign in'}
      </button>
    </form>
  );
}
```

```tsx
// src/app/app.tsx
import { useState } from 'react';

import { LoginScreen } from '../features/login/ui/login-screen';

function HomeScreen() {
  return <h1>You are logged in</h1>;
}

export function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  return isLoggedIn ? (
    <HomeScreen />
  ) : (
    <LoginScreen onSuccess={() => setIsLoggedIn(true)} />
  );
}
```

# Notes

- TypeScript cannot recover generic interface types at runtime, so this package uses explicit scope tokens
- `registerScopeBinding()` is the preferred way to register feature scopes
- `useRootScope()`, `useFeatureScope()`, and `useFeatureScopes()` are the preferred React hooks
- `ScopeSubscriber` and `MultiScopeSubscriber` remain available as render-prop wrappers around the same lifecycle
- `bindWith()` subscriptions are cleaned up automatically by `BaseFeatureScope`
