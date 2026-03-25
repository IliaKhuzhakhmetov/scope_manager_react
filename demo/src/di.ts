import {
  BaseFeatureScope,
  ReactScopeManager,
  RootBinding,
  ScopeBinding,
  createScopeToken,
  type FeatureScope,
  type RootScope,
  type ScopeResolver,
} from 'scope-manager-react';

type ProfileCard = {
  readonly detail: string;
  readonly summary: string;
  readonly title: string;
};

type NotificationItem = {
  readonly level: 'calm' | 'loud' | 'signal';
  readonly message: string;
};

export interface IDemoAppScope extends RootScope {
  readonly atmosphereLabel: string;
  readonly intro: string;
  readonly suggestedRooms: readonly string[];

  createNotificationFeed(): readonly NotificationItem[];
  createProfileCard(): ProfileCard;
  createRoomTranscript(): readonly string[];
  createSpotlightNotes(): readonly string[];
}

export interface ISpotlightScope extends FeatureScope {
  readonly accentChip: string;
  readonly heading: string;
  readonly instanceId: string;
  readonly notes: readonly string[];
}

export interface IProfileScope extends FeatureScope {
  readonly card: ProfileCard;
  readonly instanceId: string;
}

export interface INotificationsScope extends FeatureScope {
  readonly instanceId: string;
  readonly items: readonly NotificationItem[];
  readonly unreadCount: number;
}

export interface ISharedScope extends FeatureScope {
  readonly instanceId: string;
  readonly retentionRule: string;
  readonly summary: string;
}

export interface IRoomScope extends FeatureScope {
  readonly instanceId: string;
  readonly transcript: readonly string[];
}

export const appScopeType = createScopeToken<IDemoAppScope>('IDemoAppScope');

export const spotlightScopeType =
  createScopeToken<ISpotlightScope>('ISpotlightScope');

export const profileScopeType =
  createScopeToken<IProfileScope>('IProfileScope');

export const notificationsScopeType =
  createScopeToken<INotificationsScope>('INotificationsScope');

export const sharedScopeType = createScopeToken<ISharedScope>('ISharedScope');

export const roomScopeType = createScopeToken<IRoomScope>('IRoomScope');

export const demoScopeManager = ReactScopeManager.instance;

let didRegister = false;

export async function registerDemoDependencies(): Promise<void> {
  if (didRegister) {
    return;
  }

  await demoScopeManager.init(
    new RootBinding(appScopeType, new DemoAppScope()),
    {
      featureBindings: [
        new ScopeBinding(
          spotlightScopeType,
          (resolver) => new SpotlightScope(resolver),
        ),
        new ScopeBinding(
          profileScopeType,
          (resolver) => new ProfileScope(resolver),
        ),
        new ScopeBinding(
          notificationsScopeType,
          (resolver) => new NotificationsScope(resolver),
        ),
        new ScopeBinding(sharedScopeType, (resolver) => new SharedScope(resolver)),
        new ScopeBinding(roomScopeType, (resolver) => new RoomScope(resolver)),
      ],
    },
  );

  demoScopeManager.setObservability({ isObservable: true });
  didRegister = true;
}

class DemoAppScope implements IDemoAppScope {
  public readonly atmosphereLabel = 'Scope Patterns';

  public readonly intro =
    'Read the demo top to bottom: one scope, multiple scopes in one callback, shared lifetime across several subscribers, then tagged scope instances.';

  public readonly suggestedRooms = ['aurora', 'ember', 'signal'];

  public async init(): Promise<void> {}

  public createNotificationFeed(): readonly NotificationItem[] {
    return [
      {
        level: 'signal',
        message: 'One MultiScopeSubscriber callback receives both scopes.',
      },
      {
        level: 'loud',
        message: 'Unmounting this panel disposes both feature scopes.',
      },
      {
        level: 'calm',
        message: 'The monitor shows profile and notifications separately.',
      },
    ];
  }

  public createProfileCard(): ProfileCard {
    return {
      title: 'Profile data',
      summary: 'Provides user panel data for the render.',
      detail: 'Joined with notifications inside one callback.',
    };
  }

  public createRoomTranscript(): readonly string[] {
    return [
      'Each room tag keeps its own scope instance.',
      'Closing one room does not affect the others.',
      'The monitor lists tagged rooms as separate entries.',
    ];
  }

  public createSpotlightNotes(): readonly string[] {
    return [
      'Mounted through one ScopeSubscriber.',
      'Unmounting disposes the feature scope.',
      'Mounting again creates a new instance id.',
    ];
  }
}

class SpotlightScope extends BaseFeatureScope implements ISpotlightScope {
  public readonly accentChip = 'single scope';

  public readonly heading = 'Fresh instance on every mount.';

  public readonly instanceId = createInstanceId('spotlight');

  public readonly notes: readonly string[];

  public constructor(resolver: ScopeResolver) {
    super(resolver);

    const appScope = resolver.getScope(appScopeType);
    this.notes = appScope.createSpotlightNotes();
  }
}

class ProfileScope extends BaseFeatureScope implements IProfileScope {
  public readonly card: ProfileCard;

  public readonly instanceId = createInstanceId('profile');

  public constructor(resolver: ScopeResolver) {
    super(resolver);

    const appScope = resolver.getScope(appScopeType);
    this.card = appScope.createProfileCard();
  }
}

class NotificationsScope
  extends BaseFeatureScope
  implements INotificationsScope
{
  public readonly instanceId = createInstanceId('notifications');

  public readonly items: readonly NotificationItem[];

  public readonly unreadCount: number;

  public constructor(resolver: ScopeResolver) {
    super(resolver);

    const appScope = resolver.getScope(appScopeType);
    this.items = appScope.createNotificationFeed();
    this.unreadCount = this.items.length;
  }
}

class SharedScope extends BaseFeatureScope implements ISharedScope {
  public readonly instanceId = createInstanceId('shared');

  public readonly retentionRule =
    'This instance stays alive while at least one subscriber is still mounted.';

  public readonly summary =
    'Both cards subscribe to the same scope type, so they share one instance id.';

  public constructor(resolver: ScopeResolver) {
    super(resolver);
  }
}

class RoomScope extends BaseFeatureScope implements IRoomScope {
  public readonly instanceId = createInstanceId('room');

  public readonly transcript: readonly string[];

  public constructor(resolver: ScopeResolver) {
    super(resolver);

    const appScope = resolver.getScope(appScopeType);
    this.transcript = appScope.createRoomTranscript();
  }
}

function createInstanceId(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 7)}`;
}
