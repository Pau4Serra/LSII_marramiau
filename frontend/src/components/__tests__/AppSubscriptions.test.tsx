import axios from 'axios';
import { fireEvent, render, screen } from '@testing-library/react';
import App from '../../App';

jest.mock('axios');

it('navigates from the account menu to the followed channels page', async () => {
  localStorage.clear();
  window.history.replaceState({}, '', '/');
  jest.mocked(axios.get).mockImplementation((url: string) => {
    if (url.endsWith('/startup/status')) return Promise.resolve({ data: { ready: true } });
    if (url.endsWith('/users/me'))
      return Promise.resolve({
        data: { id: 'viewer', name: 'Viewer', channelName: 'Viewer', email: 'v@example.test', subscribers: 0 },
      });
    if (url.endsWith('/users/me/subscriptions'))
      return Promise.resolve({ data: { channels: [], page: 0, size: 20, totalElements: 0, totalPages: 0 } });
    return Promise.resolve({ status: 200, data: [] });
  });
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Open account menu' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Subscriptions' }));
  expect(await screen.findByRole('heading', { name: 'Subscriptions' })).toBeInTheDocument();
  expect(await screen.findByText(/You haven’t subscribed/)).toBeInTheDocument();
  expect(window.location.pathname).toBe('/subscriptions');
});
