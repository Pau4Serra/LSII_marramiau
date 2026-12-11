import axios from 'axios';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useAllVideos } from '../useAllVideos';
import { shuffleVideos } from '../utils/videoOrder';

jest.mock('axios');

const apiVideos = Array.from({ length: 12 }, (_, index) => ({ id: index + 1, title: `Video ${index + 1}` }));
const ids = (videos: { id: string | number }[]) => videos.map((video) => video.id);

describe('useAllVideos ordering', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows the home videos in a random order that stays the same after reloading the list', async () => {
    // El backend retorna la llista en un altre ordre la segona vegada (com passa després d'un like)
    jest
      .mocked(axios.get)
      .mockResolvedValueOnce({ status: 200, data: apiVideos })
      .mockResolvedValueOnce({ status: 200, data: [...apiVideos].reverse() });

    const { result } = renderHook(() => useAllVideos());
    await waitFor(() => expect(result.current.value).toHaveLength(12));
    const firstOrder = ids(result.current.value);

    expect(firstOrder).toEqual(ids(shuffleVideos(apiVideos)));

    await act(async () => {
      await result.current.searchVideos('');
    });

    expect(ids(result.current.value)).toEqual(firstOrder);
  });

  it('keeps the backend order for search results', async () => {
    jest
      .mocked(axios.get)
      .mockResolvedValueOnce({ status: 200, data: apiVideos })
      .mockResolvedValueOnce({ status: 200, data: apiVideos });

    const { result } = renderHook(() => useAllVideos());
    await waitFor(() => expect(result.current.value).toHaveLength(12));

    await act(async () => {
      await result.current.searchVideos('video');
    });

    expect(ids(result.current.value)).toEqual(ids(apiVideos));
  });

  it('keeps the categories of each video', async () => {
    jest
      .mocked(axios.get)
      .mockResolvedValueOnce({ status: 200, data: [{ id: 1, title: 'Song', categories: ['MUSIC'] }] });

    const { result } = renderHook(() => useAllVideos());

    await waitFor(() => expect(result.current.value).toEqual([expect.objectContaining({ categories: ['MUSIC'] })]));
  });

  it('keeps the channel id so the card can link to the channel page', async () => {
    jest.mocked(axios.get).mockResolvedValueOnce({
      status: 200,
      data: [{ id: 1, title: 'Song', channelId: 'channel-1', channelName: 'Marc Travels' }],
    });

    const { result } = renderHook(() => useAllVideos());

    await waitFor(() =>
      expect(result.current.value).toEqual([
        expect.objectContaining({ channelId: 'channel-1', channelName: 'Marc Travels' }),
      ])
    );
  });
});
