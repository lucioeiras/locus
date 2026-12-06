import { mapSettledLimited } from '@/lib/library/concurrency';
import { createReloadCoordinator } from '@/lib/library/reloads';

it('bounds I/O and preserves input order around failures', async () => {
  let active = 0;
  let maximum = 0;
  const result = await mapSettledLimited(
    [0, 1, 2, 3, 4],
    async (value) => {
      maximum = Math.max(maximum, ++active);
      await Promise.resolve();
      active--;
      if (value === 2) throw new Error('invalid file');
      return value;
    },
    2
  );
  expect(maximum).toBe(2);
  expect(result.map((entry) => (entry.status === 'fulfilled' ? entry.value : 'invalid'))).toEqual([
    0,
    1,
    'invalid',
    3,
    4,
  ]);
});

it('coalesces a burst into the current read and one trailing read', async () => {
  const refresh = createReloadCoordinator<string>();
  let release!: (value: string) => void;
  const read = jest
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          release = resolve;
        })
    )
    .mockResolvedValue('latest');
  const first = refresh('library', read);
  await Promise.resolve();
  const second = refresh('library', read);
  const third = refresh('library', read);
  expect(first).toBe(second);
  expect(second).toBe(third);
  release('old');
  await expect(first).resolves.toBe('latest');
  expect(read).toHaveBeenCalledTimes(2);
});

it('keeps sources independent and retries after failure', async () => {
  const refresh = createReloadCoordinator<string>();
  await expect(
    refresh('one', async () => {
      throw new Error('read');
    })
  ).rejects.toThrow('read');
  await expect(refresh('two', async () => 'two')).resolves.toBe('two');
  await expect(refresh('one', async () => 'recovered')).resolves.toBe('recovered');
});
