import axios from 'axios';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import SubscribeButton from '../SubscribeButton';

jest.mock('axios');
const user = { id: 'viewer', name: 'Viewer', channelName: 'Viewer', email: 'v@example.test', subscribers: 0 };
const url = 'other/users/channel/subscription';
const state = (subscribed: boolean, subscribers = 10) => ({
  data: { subscribedByCurrentUser: subscribed, subscribers },
});

beforeEach(() => {
  jest.resetAllMocks();
});

it('loads persistent state, subscribes and unsubscribes using server totals', async () => {
  jest.mocked(axios.get).mockResolvedValue(state(false));
  jest.mocked(axios.put).mockResolvedValue(state(true, 11));
  jest.mocked(axios.delete).mockResolvedValue(state(false, 10));
  const onSubscribersChange = jest.fn();
  const view = render(<SubscribeButton channelId="channel" user={user} onSubscribersChange={onSubscribersChange} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Subscribe' }));
  expect(await screen.findByRole('button', { name: 'Subscribed' })).toHaveAttribute('aria-pressed', 'true');
  expect(onSubscribersChange).toHaveBeenLastCalledWith(11);
  expect(axios.put).toHaveBeenCalledWith(url, null, { withCredentials: true });
  fireEvent.click(screen.getByRole('button', { name: 'Subscribed' }));
  expect(await screen.findByRole('button', { name: 'Subscribe' })).toHaveAttribute('aria-pressed', 'false');
  expect(onSubscribersChange).toHaveBeenLastCalledWith(10);
  expect(axios.delete).toHaveBeenCalledWith(url, { withCredentials: true });
  view.unmount();
  jest.mocked(axios.get).mockResolvedValue(state(true, 12));
  render(<SubscribeButton channelId="channel" user={user} />);
  expect(await screen.findByRole('button', { name: 'Subscribed' })).toBeInTheDocument();
});

it('requests login for guests and hides the control on the own channel', () => {
  const login = jest.fn();
  const { rerender } = render(<SubscribeButton channelId="channel" onLoginClick={login} />);
  fireEvent.click(screen.getByRole('button', { name: 'Subscribe' }));
  expect(login).toHaveBeenCalledTimes(1);
  expect(axios.get).not.toHaveBeenCalled();
  expect(axios.put).not.toHaveBeenCalled();
  rerender(<SubscribeButton channelId={user.id} user={user} />);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});

it('allows retrying status loading after a network error', async () => {
  jest.mocked(axios.get).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(state(true));
  render(<SubscribeButton channelId="channel" user={user} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load subscription status.');
  expect(screen.getByRole('button', { name: 'Subscribe' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByRole('button', { name: 'Subscribed' })).toBeEnabled();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('keeps state on failed writes and lets the user retry', async () => {
  jest.mocked(axios.get).mockResolvedValue(state(false));
  jest.mocked(axios.put).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(state(true));
  render(<SubscribeButton channelId="channel" user={user} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Subscribe' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not update subscription.');
  expect(screen.getByRole('button', { name: 'Subscribe' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Subscribe' }));
  expect(await screen.findByRole('button', { name: 'Subscribed' })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('starts login when the session expires during a write', async () => {
  jest.mocked(axios.get).mockResolvedValue(state(false));
  jest.mocked(axios.put).mockRejectedValue({ response: { status: 401 } });
  jest.mocked(axios.isAxiosError).mockReturnValue(true);
  const login = jest.fn();
  render(<SubscribeButton channelId="channel" user={user} onLoginClick={login} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Subscribe' }));
  await waitFor(() => expect(login).toHaveBeenCalledTimes(1));
});

it('disables the control during a write and ignores duplicate clicks', async () => {
  jest.mocked(axios.get).mockResolvedValue(state(false));
  let resolve!: (value: ReturnType<typeof state>) => void;
  jest.mocked(axios.put).mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  render(<SubscribeButton channelId="channel" user={user} />);
  const button = await screen.findByRole('button', { name: 'Subscribe' });
  fireEvent.click(button);
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(axios.put).toHaveBeenCalledTimes(1);
  await act(async () => {
    resolve(state(true));
  });
  expect(screen.getByRole('button', { name: 'Subscribed' })).toBeEnabled();
});

it('ignores a stale status response after navigating to another channel', async () => {
  let resolve!: (value: ReturnType<typeof state>) => void;
  jest
    .mocked(axios.get)
    .mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    )
    .mockResolvedValue(state(false, 2));
  const count = jest.fn();
  const { rerender } = render(<SubscribeButton channelId="old" user={user} onSubscribersChange={count} />);
  rerender(<SubscribeButton channelId="new" user={user} onSubscribersChange={count} />);
  await screen.findByRole('button', { name: 'Subscribe' });
  await act(async () => {
    resolve(state(true, 999));
  });
  expect(count).toHaveBeenLastCalledWith(2);
  expect(screen.queryByRole('button', { name: 'Subscribed' })).not.toBeInTheDocument();
});

it('ignores writes that finish after switching accounts', async () => {
  jest.mocked(axios.get).mockResolvedValue(state(false));
  let resolve!: (value: ReturnType<typeof state>) => void;
  jest.mocked(axios.put).mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  const count = jest.fn();
  const { rerender } = render(<SubscribeButton channelId="channel" user={user} onSubscribersChange={count} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Subscribe' }));
  rerender(<SubscribeButton channelId="channel" user={{ ...user, id: 'other' }} onSubscribersChange={count} />);
  await screen.findByRole('button', { name: 'Subscribe' });
  count.mockClear();
  await act(async () => {
    resolve(state(true, 99));
  });
  expect(count).not.toHaveBeenCalled();
  expect(screen.queryByRole('button', { name: 'Subscribed' })).not.toBeInTheDocument();
});
