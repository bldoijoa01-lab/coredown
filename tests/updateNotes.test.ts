import { describe, expect, it } from 'vitest';
import { UPDATE_NOTES, unseenNotes } from '../src/client/updateNotes';

describe('update notes', () => {
  it('keeps ids unique and newest first', () => {
    const ids = UPDATE_NOTES.map((note) => note.id);
    expect(ids).toEqual([...new Set(ids)].sort((a, b) => b - a));
  });
  it('shows only notes newer than the last seen one', () => {
    expect(unseenNotes(0)).toHaveLength(UPDATE_NOTES.length);
    expect(unseenNotes(1).map((note) => note.id)).not.toContain(1);
    expect(unseenNotes(UPDATE_NOTES[0].id)).toEqual([]);
  });
});
