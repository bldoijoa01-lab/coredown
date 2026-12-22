import { describe, expect, it } from 'vitest';
import { MAX_MAP_PINS, togglePin, type MapPin } from '../src/client/ui/mapPins';

describe('map pins', () => {
  it('adds a pin, removes a nearby one and keeps only the newest', () => {
    let pins: MapPin[] = togglePin([], { x: 10, y: 10 }, 4);
    expect(pins).toEqual([{ x: 10, y: 10 }]);
    expect(togglePin(pins, { x: 12, y: 10 }, 4)).toEqual([]);
    for (let i = 1; i <= MAX_MAP_PINS; i++) pins = togglePin(pins, { x: i * 50, y: 0 }, 4);
    expect(pins).toHaveLength(MAX_MAP_PINS);
    expect(pins[0]).toEqual({ x: 50, y: 0 });
  });
});
