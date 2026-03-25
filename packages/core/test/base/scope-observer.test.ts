import { describe, expect, test, vi } from 'vitest';

import { ValuePublisher } from '../../src/base/scope-observer';

describe('ValuePublisher', () => {
  test('subscribes, unsubscribes, and clears listeners on dispose', () => {
    const publisher = new ValuePublisher(1);
    const firstListener = vi.fn();
    const secondListener = vi.fn();

    const unsubscribeFirst = publisher.subscribe(firstListener);
    publisher.subscribe(secondListener);

    publisher.setValue(2);

    expect(publisher.getValue()).toBe(2);
    expect(firstListener).toHaveBeenCalledTimes(1);
    expect(secondListener).toHaveBeenCalledTimes(1);

    unsubscribeFirst();
    publisher.setValue(3);

    expect(firstListener).toHaveBeenCalledTimes(1);
    expect(secondListener).toHaveBeenCalledTimes(2);

    publisher.dispose();
    publisher.setValue(4);

    expect(firstListener).toHaveBeenCalledTimes(1);
    expect(secondListener).toHaveBeenCalledTimes(2);
    expect(publisher.getValue()).toBe(4);
  });
});
