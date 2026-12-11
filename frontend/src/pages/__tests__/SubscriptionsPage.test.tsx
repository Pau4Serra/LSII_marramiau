import axios from 'axios';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import SubscriptionsPage from '../SubscriptionsPage';

jest.mock('axios');
const user = { id: 'viewer', name: 'Viewer', channelName: 'Viewer', email: 'v@example.test', subscribers: 0 };
const channel = { id: 'channel', channelName: 'Followed channel', subscribers: 1200, pictureUrl: null };
const page = (index = 0) => ({ channels: [channel], page: index, size: 20, totalElements: 21, totalPages: 2 });

beforeEach(() => {
  jest.resetAllMocks();
  window.history.replaceState({}, '', '/subscriptions');
});

it('requests login without fetching private data when logged out', () => {
  const login = jest.fn();
  render(<SubscriptionsPage onLoginClick={login} />);
  fireEvent.click(screen.getAllByRole('button', { name: 'Log in' })[1]);
  expect(login).toHaveBeenCalledTimes(1);
  expect(axios.get).not.toHaveBeenCalled();
});

it('loads public channel cards, pages forward and back, and opens a channel', async () => {
  jest.mocked(axios.get).mockImplementation((_url, config) => Promise.resolve({ data: page(config?.params.page) }));
  render(<SubscriptionsPage user={user} />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading subscriptions');
  const link = await screen.findByRole('link', { name: /Followed channel/ });
  expect(link).toHaveAttribute('href', '/channels/channel');
  expect(screen.getByText('1.2 K subscribers')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument();
  expect(axios.get).toHaveBeenLastCalledWith('other/users/me/subscriptions', {
    params: { page: 1, size: 20 },
    withCredentials: true,
  });
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
  await screen.findByText('Page 1 of 2');
  fireEvent.click(screen.getByRole('link', { name: /Followed channel/ }));
  expect(window.location.pathname).toBe('/channels/channel');
});

it('explains how to follow channels when there are no subscriptions', async () => {
  jest.mocked(axios.get).mockResolvedValue({ data: { ...page(), channels: [], totalElements: 0, totalPages: 0 } });
  render(<SubscriptionsPage user={user} />);
  expect(await screen.findByText(/You haven’t subscribed/)).toBeInTheDocument();
  expect(screen.queryByRole('navigation', { name: 'Subscription pages' })).not.toBeInTheDocument();
});

it('retries failed requests and renders singular counts', async () => {
  jest
    .mocked(axios.get)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({
      data: { ...page(), channels: [{ ...channel, subscribers: 1 }], totalElements: 1, totalPages: 1 },
    });
  render(<SubscriptionsPage user={user} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load your subscriptions.');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('1 subscriber')).toBeInTheDocument();
  expect(screen.getByText('1 channel followed')).toBeInTheDocument();
});

it('discards the previous account data and ignores its pending response', async () => {
  let resolve!: (value: { data: ReturnType<typeof page> }) => void;
  jest
    .mocked(axios.get)
    .mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    )
    .mockResolvedValueOnce({ data: { ...page(), channels: [], totalElements: 0, totalPages: 0 } });
  const { rerender } = render(<SubscriptionsPage user={user} />);
  rerender(<SubscriptionsPage user={{ ...user, id: 'other' }} />);
  await screen.findByText(/You haven’t subscribed/);
  await act(async () => {
    resolve({ data: page() });
  });
  expect(screen.queryByText('Followed channel')).not.toBeInTheDocument();
  await waitFor(() => expect(axios.get).toHaveBeenCalledTimes(2));
});
