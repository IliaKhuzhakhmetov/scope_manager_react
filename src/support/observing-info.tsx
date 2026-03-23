import {
  useSyncExternalStore,
  type CSSProperties,
  type ReactElement,
} from 'react';

import type {
  DependencyScope,
  ScopeInstanceTag,
  ScopeType,
} from '../base/dependency-scope';
import type {
  ReadonlyPublisher,
  ScopeObserver,
} from '../base/scope-observer';

const sectionStyle: CSSProperties = {
  border: '1px solid #d9dde6',
  borderRadius: 12,
  padding: 16,
};

/**
 * Props for the `ObservingInfo` debug component.
 */
export interface ObservingInfoProps {
  /**
   * Observer that publishes active scopes and their subscribers.
   */
  readonly observer: ScopeObserver;
}

/**
 * Debug component that renders the current active scopes and subscribers.
 *
 * This component is intended for development tooling and diagnostics rather
 * than production UI.
 */
export function ObservingInfo({
  observer,
}: ObservingInfoProps): ReactElement {
  const subscribers = usePublisherValue(observer.subscribersPublisher);
  const scopes = usePublisherValue(observer.scopesPublisher);

  return (
    <div
      style={{
        display: 'grid',
        gap: 16,
      }}
    >
      <section style={sectionStyle}>
        <strong>Subscribers:</strong>
        {subscribers.size === 0 ? (
          <p>No subscribers</p>
        ) : (
          <div style={{ display: 'grid', gap: 12, marginTop: 12 }}>
            {Array.from(subscribers.entries()).map(([scopeType, taggedSubs]) => (
              <details key={getScopeTypeLabel(scopeType)} open>
                <summary>{getScopeTypeLabel(scopeType)}</summary>
                <ul>
                  {Array.from(taggedSubs.entries()).map(([tag, subscriberSet]) => (
                    <li key={getTagKey(tag)}>
                      <strong>{formatTag(tag)}</strong> ({subscriberSet.size} subs)
                      <ul>
                        {Array.from(subscriberSet.values()).map((subscriber, index) => (
                          <li key={`${String(subscriber)}-${index}`}>
                            {String(subscriber)}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        )}
      </section>

      <section style={sectionStyle}>
        <strong>Scopes:</strong>
        {scopes.size === 0 ? (
          <p>No active scopes</p>
        ) : (
          <div style={{ display: 'grid', gap: 12, marginTop: 12 }}>
            {Array.from(scopes.entries()).map(([scopeType, taggedScopes]) => (
              <details key={getScopeTypeLabel(scopeType)} open>
                <summary>{getScopeTypeLabel(scopeType)}</summary>
                <ul>
                  {Array.from(taggedScopes.entries()).map(([tag, scope]) => (
                    <li key={getTagKey(tag)}>
                      <strong>{formatTag(tag)}</strong>: {scope.constructor.name}
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function usePublisherValue<T>(publisher: ReadonlyPublisher<T>): T {
  return useSyncExternalStore(
    (onStoreChange) => publisher.subscribe(onStoreChange),
    () => publisher.getValue(),
    () => publisher.getValue(),
  );
}

function getScopeTypeLabel(scopeType: ScopeType<DependencyScope>): string {
  return typeof scopeType === 'function' ? scopeType.name : scopeType.description;
}

function formatTag(tag: ScopeInstanceTag): string {
  return tag === undefined ? 'untagged' : String(tag);
}

function getTagKey(tag: ScopeInstanceTag): string {
  return formatTag(tag);
}
