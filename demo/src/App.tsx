import { useMemo, useState, type ReactElement } from 'react';

import {
  MultiScopeSubscriber,
  ObservingInfo,
  ScopeSubscriber,
  Scopes,
  TaggedScopeSubscriber,
  useRootScope,
} from 'scope-manager-react';

import {
  appScopeType,
  demoScopeManager,
  notificationsScopeType,
  profileScopeType,
  roomScopeType,
  sharedScopeType,
  spotlightScopeType,
} from './di';

export function App(): ReactElement {
  return (
    <Scopes resolver={demoScopeManager}>
      <DemoLayout />
    </Scopes>
  );
}

function DemoLayout(): ReactElement {
  const appScope = useRootScope(appScopeType);
  const [showSpotlight, setShowSpotlight] = useState(true);
  const [showWorkspace, setShowWorkspace] = useState(true);
  const [showSubscriberA, setShowSubscriberA] = useState(true);
  const [showSubscriberB, setShowSubscriberB] = useState(true);
  const [rooms, setRooms] = useState<string[]>([]);
  const availableRooms = useMemo(
    () => appScope.suggestedRooms.filter((room) => !rooms.includes(room)),
    [appScope.suggestedRooms, rooms],
  );
  const sharedSubscriberCount =
    Number(showSubscriberA) + Number(showSubscriberB);

  return (
    <div className="shell">
      <div className="backdrop backdrop-a" />
      <div className="backdrop backdrop-b" />

      <main className="layout">
        <section className="stage">
          <header className="hero panel">
            <div className="hero-copy">
              <span className="eyebrow">{appScope.atmosphereLabel}</span>
              <h1>Four scope patterns. One live monitor.</h1>
              <p>{appScope.intro}</p>
            </div>

            <div className="pattern-grid">
              <PatternCard
                index="1"
                title="Mount / Unmount"
                token="ScopeSubscriber"
                body="Mount one feature scope, unmount it, then mount again to get a new instance."
              />
              <PatternCard
                index="2"
                title="Multi Subscription"
                token="MultiScopeSubscriber"
                body="Render one panel from two scopes inside a single subscriber callback."
              />
              <PatternCard
                index="3"
                title="Several Subscribers"
                token="ScopeSubscriber"
                body="Two cards subscribe to the same scope. The instance lives until the last subscriber disappears."
              />
              <PatternCard
                index="4"
                title="Tags"
                token="TaggedScopeSubscriber"
                body="Open several room scopes in parallel by giving each one a different tag."
              />
            </div>
          </header>

          <section className="panel scenario-panel">
            <ScenarioHeader
              index="1"
              title="Mount / Unmount"
              token="ScopeSubscriber"
              body="Toggle a single scope. When you mount it again, the instance id changes."
            />

            <div className="scenario-actions">
              <button
                className="action-button"
                onClick={() => setShowSpotlight((value) => !value)}
                type="button"
              >
                {showSpotlight ? 'Unmount spotlight' : 'Mount spotlight'}
              </button>
              <span
                className={`status-chip${showSpotlight ? ' is-active' : ''}`}
              >
                {showSpotlight ? 'scope mounted' : 'scope unmounted'}
              </span>
            </div>

            {showSpotlight ? (
              <SpotlightPanel />
            ) : (
              <EmptyCard label="Spotlight scope is unmounted. Mount it to create a fresh instance." />
            )}
          </section>

          <section className="panel scenario-panel">
            <ScenarioHeader
              index="2"
              title="Multi Subscription"
              token="MultiScopeSubscriber"
              body="One callback reads both profile and notifications, so one panel is backed by two scopes."
            />

            <div className="scenario-actions">
              <button
                className="action-button"
                onClick={() => setShowWorkspace((value) => !value)}
                type="button"
              >
                {showWorkspace ? 'Unmount multi scope' : 'Mount multi scope'}
              </button>
              <span
                className={`status-chip${showWorkspace ? ' is-active' : ''}`}
              >
                {showWorkspace ? '2 scopes mounted' : 'waiting for subscription'}
              </span>
            </div>

            {showWorkspace ? (
              <WorkspacePanel />
            ) : (
              <EmptyCard label="The multi-scope panel is unmounted. Mount it to subscribe to both scopes again." />
            )}
          </section>

          <section className="panel scenario-panel">
            <ScenarioHeader
              index="3"
              title="Several Subscribers"
              token="ScopeSubscriber"
              body="Both cards subscribe to the same scope type. The scope stays alive until the last subscriber unmounts."
            />

            <div className="scenario-actions">
              <button
                className="action-button"
                onClick={() => setShowSubscriberA((value) => !value)}
                type="button"
              >
                {showSubscriberA ? 'Unmount subscriber A' : 'Mount subscriber A'}
              </button>
              <button
                className="action-button"
                onClick={() => setShowSubscriberB((value) => !value)}
                type="button"
              >
                {showSubscriberB ? 'Unmount subscriber B' : 'Mount subscriber B'}
              </button>
              <span
                className={`status-chip${sharedSubscriberCount > 0 ? ' is-active' : ''}`}
              >
                {formatSubscriberStatus(sharedSubscriberCount)}
              </span>
            </div>

            <div className="subscriber-grid">
              <SharedSubscriberCard
                active={showSubscriberA}
                label="Subscriber A"
              />
              <SharedSubscriberCard
                active={showSubscriberB}
                label="Subscriber B"
              />
            </div>
          </section>

          <section className="panel scenario-panel">
            <ScenarioHeader
              index="4"
              title="Tags"
              token="TaggedScopeSubscriber"
              body="Each room tag creates its own scope instance. Close one room and the others stay alive."
            />

            <div className="room-actions">
              {availableRooms.length === 0 ? (
                <span className="hint-chip">All demo rooms are mounted</span>
              ) : (
                availableRooms.map((room) => (
                  <button
                    key={room}
                    className="action-button"
                    onClick={() => setRooms((value) => [...value, room])}
                    type="button"
                  >
                    Open {room}
                  </button>
                ))
              )}
            </div>

            {rooms.length === 0 ? (
              <EmptyCard label="No tagged rooms are open yet. Open one room to create a tagged scope." />
            ) : (
              <div className="room-grid">
                {rooms.map((room) => (
                  <RoomCard
                    key={room}
                    roomId={room}
                    onClose={() =>
                      setRooms((value) => value.filter((item) => item !== room))
                    }
                  />
                ))}
              </div>
            )}
          </section>
        </section>

        <aside className="monitor panel">
          <div className="monitor-head">
            <span className="eyebrow">Observability</span>
            <h2>Live scope monitor</h2>
            <p>
              <code>ObservingInfo</code> shows which scopes and subscribers are
              active right now.
            </p>
          </div>

          <div className="monitor-surface">
            <ObservingInfo observer={demoScopeManager} />
          </div>
        </aside>
      </main>
    </div>
  );
}

function SpotlightPanel(): ReactElement {
  return (
    <ScopeSubscriber scopeType={spotlightScopeType}>
      {(scope) => (
        <article className="panel-card spotlight-card">
          <div className="card-head">
            <div>
              <span className="eyebrow">Single scope</span>
              <h3>{scope.heading}</h3>
            </div>
            <span className="hint-chip">{scope.accentChip}</span>
          </div>

          <div className="instance-row">
            <span className="badge">instance id</span>
            <code className="scope-id">{scope.instanceId}</code>
          </div>

          <ul className="feature-list">
            {scope.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </article>
      )}
    </ScopeSubscriber>
  );
}

function WorkspacePanel(): ReactElement {
  return (
    <MultiScopeSubscriber
      scopes={{
        profile: { scopeType: profileScopeType },
        notifications: { scopeType: notificationsScopeType },
      }}
    >
      {({ profile, notifications }) => (
        <article className="panel-card workspace-card">
          <div className="card-head">
            <div>
              <span className="eyebrow">Two scopes, one render</span>
              <h3>Profile + notifications</h3>
            </div>
            <span className="badge">{notifications.unreadCount} items</span>
          </div>

          <div className="scope-mini-grid">
            <div className="scope-mini-card">
              <span className="eyebrow">profileScope</span>
              <p className="mini-title">{profile.card.title}</p>
              <p>{profile.card.summary}</p>
              <code className="scope-id">{profile.instanceId}</code>
            </div>

            <div className="scope-mini-card">
              <span className="eyebrow">notificationsScope</span>
              <p className="mini-title">Notification data</p>
              <p>Resolved with profile in the same callback.</p>
              <code className="scope-id">{notifications.instanceId}</code>
            </div>
          </div>

          <div className="notifications-card">
            {notifications.items.map((item) => (
              <div
                key={item.message}
                className={`notification-row level-${item.level}`}
              >
                <span className="notification-dot" />
                <p>{item.message}</p>
              </div>
            ))}
          </div>
        </article>
      )}
    </MultiScopeSubscriber>
  );
}

type SharedSubscriberCardProps = {
  readonly active: boolean;
  readonly label: string;
};

function SharedSubscriberCard({
  active,
  label,
}: SharedSubscriberCardProps): ReactElement {
  if (!active) {
    return (
      <article className="panel-card subscriber-card subscriber-card-empty">
        <div>
          <span className="eyebrow">ScopeSubscriber</span>
          <h3>{label}</h3>
        </div>
        <p>This subscriber is unmounted.</p>
      </article>
    );
  }

  return (
    <ScopeSubscriber scopeType={sharedScopeType}>
      {(scope) => (
        <article className="panel-card subscriber-card">
          <div className="card-head">
            <div>
              <span className="eyebrow">ScopeSubscriber</span>
              <h3>{label}</h3>
            </div>
            <span className="hint-chip">shared scope</span>
          </div>

          <p>{scope.summary}</p>

          <div className="instance-row">
            <span className="badge">instance id</span>
            <code className="scope-id">{scope.instanceId}</code>
          </div>

          <p>{scope.retentionRule}</p>
        </article>
      )}
    </ScopeSubscriber>
  );
}

type RoomCardProps = {
  readonly roomId: string;
  readonly onClose: () => void;
};

function RoomCard({ roomId, onClose }: RoomCardProps): ReactElement {
  return (
    <TaggedScopeSubscriber scopeType={roomScopeType} tag={roomId}>
      {(scope) => (
        <article className="panel-card room-card">
          <div className="room-head">
            <div>
              <span className="eyebrow">Tagged scope</span>
              <h3>Room {roomId}</h3>
            </div>
            <button className="ghost-button" onClick={onClose} type="button">
              Close
            </button>
          </div>

          <div className="room-meta">
            <span className="hint-chip">tag: {roomId}</span>
            <code className="scope-id">{scope.instanceId}</code>
          </div>

          <ul className="feature-list compact">
            {scope.transcript.map((line) => (
              <li key={`${roomId}-${line}`}>{line}</li>
            ))}
          </ul>
        </article>
      )}
    </TaggedScopeSubscriber>
  );
}

type PatternCardProps = {
  readonly body: string;
  readonly index: string;
  readonly title: string;
  readonly token: string;
};

function PatternCard({
  body,
  index,
  title,
  token,
}: PatternCardProps): ReactElement {
  return (
    <article className="pattern-card">
      <div className="pattern-head">
        <span className="pattern-index">{index}</span>
        <code className="pattern-token">{token}</code>
      </div>
      <h2>{title}</h2>
      <p>{body}</p>
    </article>
  );
}

type ScenarioHeaderProps = {
  readonly body: string;
  readonly index: string;
  readonly title: string;
  readonly token: string;
};

function ScenarioHeader({
  body,
  index,
  title,
  token,
}: ScenarioHeaderProps): ReactElement {
  return (
    <div className="scenario-head">
      <div className="scenario-copy">
        <div className="scenario-title-row">
          <span className="scenario-index">{index}</span>
          <div>
            <span className="eyebrow">Scenario</span>
            <h2>{title}</h2>
          </div>
        </div>
        <p>{body}</p>
      </div>
      <code className="scenario-token">{token}</code>
    </div>
  );
}

function EmptyCard({ label }: { readonly label: string }): ReactElement {
  return (
    <article className="panel-card empty-card">
      <span className="eyebrow">Detached</span>
      <p>{label}</p>
    </article>
  );
}

function formatSubscriberStatus(count: number): string {
  if (count === 0) {
    return 'scope released';
  }

  if (count === 1) {
    return '1 subscriber mounted';
  }

  return `${count} subscribers mounted`;
}
