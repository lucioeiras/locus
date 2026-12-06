import { coordinateLibraryOperation } from '@/lib/library/operations';

it('serializes one library and lets a different library progress', async () => {
  const events: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const first = coordinateLibraryOperation('a', async () => {
    events.push('first');
    await gate;
    events.push('first done');
  });
  const second = coordinateLibraryOperation('a', async () => {
    events.push('second');
  });
  await coordinateLibraryOperation('b', async () => {
    events.push('other library');
  });
  expect(events).toEqual(['first', 'other library']);
  release();
  await Promise.all([first, second]);
  expect(events).toEqual(['first', 'other library', 'first done', 'second']);
});

it('allows retry after rejection', async () => {
  await expect(
    coordinateLibraryOperation('a', async () => {
      throw new Error('write');
    })
  ).rejects.toThrow('write');
  await expect(coordinateLibraryOperation('a', async () => 'retry')).resolves.toBe('retry');
});
