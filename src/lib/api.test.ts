import { api } from '@/lib/api';
import { authClient } from '@/lib/auth-client';

jest.mock('@/lib/auth-client', () => ({ authClient: { $store: { notify: jest.fn() } } }));

const answer = (status: number, body: string) =>
  jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue({ status, json: async () => JSON.parse(body) } as Response);

afterEach(() => jest.restoreAllMocks());

test('returns the result', async () => {
  const fetch = answer(200, '{"result":[1]}');
  expect(await api('listCategories', {})).toEqual([1]);
  expect(fetch.mock.calls[0][1]?.body).toBe('{"action":"listCategories","input":{}}');
});

test('throws the message from the server, and checks the session after a 401', async () => {
  answer(400, '{"error":"Isi nominal"}');
  await expect(api('listCategories', {})).rejects.toThrow('Isi nominal');
  expect(authClient.$store.notify).not.toHaveBeenCalled();
  answer(401, '{"error":"Kamu belum masuk"}');
  await expect(api('listCategories', {})).rejects.toThrow('Kamu belum masuk');
  expect(authClient.$store.notify).toHaveBeenCalledWith('$sessionSignal');
});

test('explains a lost connection and an answer that is not JSON', async () => {
  jest.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
  await expect(api('listCategories', {})).rejects.toThrow('Server tidak bisa dihubungi');
  answer(504, '<html>');
  await expect(api('listCategories', {})).rejects.toThrow('Server tidak bisa dihubungi');
});
