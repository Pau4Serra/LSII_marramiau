import { getRecommendations, getSessionSeed, shuffleVideos } from '../videoOrder';
import { Video } from '../../types/video';

const makeVideos = (count: number): Video[] =>
  Array.from({ length: count }, (_, index) => ({ id: `video-${index + 1}`, title: `Video ${index + 1}` }));

const ids = (videos: Video[]) => videos.map((video) => video.id);

describe('shuffleVideos', () => {
  it('keeps every video exactly once', () => {
    const videos = makeVideos(30);
    const shuffled = shuffleVideos(videos, 42);

    expect(shuffled).toHaveLength(30);
    expect([...ids(shuffled)].sort()).toEqual([...ids(videos)].sort());
  });

  it('returns the same order for the same seed even if the backend changes the order', () => {
    const videos = makeVideos(30);
    const reversed = [...videos].reverse();

    expect(ids(shuffleVideos(reversed, 7))).toEqual(ids(shuffleVideos(videos, 7)));
  });

  it('does not keep the backend order and changes with a different seed', () => {
    const videos = makeVideos(30);

    expect(ids(shuffleVideos(videos, 1))).not.toEqual(ids(videos));
    expect(ids(shuffleVideos(videos, 1))).not.toEqual(ids(shuffleVideos(videos, 2)));
  });

  it('uses one seed for the whole page load by default', () => {
    const videos = makeVideos(20);

    expect(ids(shuffleVideos(videos))).toEqual(ids(shuffleVideos(videos, getSessionSeed())));
  });

  it('does not modify the original list', () => {
    const videos = makeVideos(10);
    const copy = [...videos];
    shuffleVideos(videos, 3);

    expect(videos).toEqual(copy);
  });
});

describe('getRecommendations', () => {
  const videos: Video[] = [
    { id: 1, title: 'Current', categories: ['MUSIC'] },
    { id: 2, title: 'Food', categories: ['FOOD'] },
    { id: 3, title: 'Music A', categories: ['MUSIC'] },
    { id: 4, title: 'Sports', categories: ['SPORTS'] },
    { id: 5, title: 'Music B', categories: ['GAMING', 'MUSIC'] },
    { id: 6, title: 'No category' },
  ];

  it('puts same-category videos first, excludes the current one and fills with the rest', () => {
    const result = getRecommendations(videos, '1', ['MUSIC'], 20, 11);

    expect(result).toHaveLength(5);
    expect(ids(result.slice(0, 2)).sort()).toEqual([3, 5]);
    expect(ids(result.slice(2)).sort()).toEqual([2, 4, 6]);
  });

  it('respects the limit, keeping same-category videos', () => {
    const result = getRecommendations(videos, 1, ['MUSIC'], 3, 11);

    expect(result).toHaveLength(3);
    expect(ids(result.slice(0, 2)).sort()).toEqual([3, 5]);
  });

  it('only uses random videos when the current video has no categories', () => {
    const result = getRecommendations(videos, 1, undefined, 20, 11);

    expect(ids(result).sort()).toEqual([2, 3, 4, 5, 6]);
  });

  it('is stable for the same video and seed', () => {
    expect(getRecommendations(videos, 1, ['FOOD'], 20, 5)).toEqual(
      getRecommendations([...videos].reverse(), 1, ['FOOD'], 20, 5)
    );
  });
});
