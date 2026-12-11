import { StrictMode } from 'react';
import axios from 'axios';
import { act, render, screen } from '@testing-library/react';
import App from '../../App';

jest.mock('axios');

const startupUrl = 'other/startup/status';
const readyResponse = { status: 200, data: { ready: true } };
const pendingResponse = { status: 200, data: { ready: false } };
const startupRequests = () => jest.mocked(axios.get).mock.calls.filter(([url]) => url === startupUrl);

describe('App startup recovery', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    localStorage.clear();
    window.history.pushState({}, '', '/');
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  const mockApi = (getStatus: () => Promise<typeof readyResponse>) => {
    jest.mocked(axios.get).mockImplementation((url: string) => {
      if (url === startupUrl) return getStatus();
      if (url.endsWith('/users/me')) return Promise.reject(new Error('Unauthorized'));
      if (url.endsWith('/videos')) {
        return Promise.resolve({ status: 200, data: [{ id: 1, title: 'Recovered video' }] });
      }
      return Promise.resolve({ status: 200, data: [] });
    });
  };

  it.each(['Network Error', 'Request failed with status code 503', 'timeout of 10000ms exceeded'])(
    'recovers from %s without refreshing or showing videos before startup is ready',
    async (message) => {
      const getStatus = jest
        .fn()
        .mockRejectedValueOnce(new Error(message))
        .mockResolvedValueOnce(pendingResponse)
        .mockResolvedValue(readyResponse);
      mockApi(getStatus);

      render(<App />);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1000);
      });

      expect(getStatus).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('status', { name: 'Loading videos' })).toBeInTheDocument();
      expect(axios.get).not.toHaveBeenCalledWith('other/videos');

      await act(async () => {
        await jest.advanceTimersByTimeAsync(200);
      });

      expect(screen.getByText('Recovered video')).toBeInTheDocument();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(getStatus).toHaveBeenCalledTimes(3);

      await act(async () => {
        await jest.advanceTimersByTimeAsync(5000);
      });
      expect(getStatus).toHaveBeenCalledTimes(3);
    }
  );

  it('continues retrying when multiple checks fail, including after a not-ready response', async () => {
    const getStatus = jest
      .fn()
      .mockResolvedValueOnce(pendingResponse)
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValue(readyResponse);
    mockApi(getStatus);

    render(<App />);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2200);
    });

    expect(getStatus).toHaveBeenCalledTimes(4);
    expect(screen.getByText('Recovered video')).toBeInTheDocument();
  });

  it('bounds each request so an unresponsive connection can time out and recover', async () => {
    mockApi(() => Promise.resolve(readyResponse));
    jest.mocked(axios.get).mockImplementationOnce((_url, config) => {
      return new Promise((_resolve, reject) => {
        // Simulate Axios enforcing the configured transport timeout.
        if (config?.timeout) {
          setTimeout(() => reject(new Error('Request timed out')), config.timeout);
        }
      });
    });

    render(<App />);
    expect(startupRequests()[0][1]).toEqual({ timeout: 10000, signal: expect.any(AbortSignal) });

    await act(async () => {
      await jest.advanceTimersByTimeAsync(9999);
    });
    expect(startupRequests()).toHaveLength(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(1001);
    });
    expect(startupRequests()).toHaveLength(2);
    expect(screen.getByText('Recovered video')).toBeInTheDocument();
  });

  it.each(['pending', 'error'])('clears a scheduled retry on unmount after %s', async (state) => {
    const getStatus = jest.fn(() =>
      state === 'error' ? Promise.reject(new Error('Network Error')) : Promise.resolve(pendingResponse)
    );
    mockApi(getStatus);

    const view = render(<App />);
    await act(async () => {});
    view.unmount();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10000);
    });

    expect(getStatus).toHaveBeenCalledTimes(1);
  });

  it.each(['resolve', 'reject'])('aborts in-flight checks and ignores a late %s after unmount', async (outcome) => {
    let resolveStatus!: (response: typeof readyResponse) => void;
    let rejectStatus!: (error: Error) => void;
    const getStatus = jest.fn(
      () =>
        new Promise<typeof readyResponse>((resolve, reject) => {
          resolveStatus = resolve;
          rejectStatus = reject;
        })
    );
    mockApi(getStatus);

    const view = render(<App />);
    const signal = startupRequests()[0][1]?.signal;
    view.unmount();
    expect(signal?.aborted).toBe(true);

    await act(async () => {
      if (outcome === 'resolve') resolveStatus(pendingResponse);
      else rejectStatus(new Error('Cancelled'));
      await jest.advanceTimersByTimeAsync(10000);
    });

    expect(getStatus).toHaveBeenCalledTimes(1);
    expect(axios.get).not.toHaveBeenCalledWith('other/videos');
    expect(console.error).not.toHaveBeenCalled();
  });

  it('restarts safely in Strict Mode and ignores the cancelled effect response', async () => {
    let resolveCancelled!: (response: typeof readyResponse) => void;
    const getStatus = jest
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<typeof readyResponse>((resolve) => {
            resolveCancelled = resolve;
          })
      )
      .mockResolvedValueOnce(pendingResponse)
      .mockResolvedValue(readyResponse);
    mockApi(getStatus);

    render(
      <StrictMode>
        <App />
      </StrictMode>
    );
    expect(startupRequests()[0][1]?.signal?.aborted).toBe(true);
    expect(startupRequests()[1][1]?.signal?.aborted).toBe(false);

    await act(async () => {
      resolveCancelled(readyResponse);
    });
    expect(screen.getByRole('status', { name: 'Loading videos' })).toBeInTheDocument();
    expect(axios.get).not.toHaveBeenCalledWith('other/videos');

    await act(async () => {
      await jest.advanceTimersByTimeAsync(200);
    });
    expect(screen.getByText('Recovered video')).toBeInTheDocument();
  });
});
