import axios from 'axios';
import { resolveMediaUrl, updateVideoThumbnail, withCacheBuster } from '../videoThumbnail';

jest.mock('axios');

describe('videoThumbnail utils', () => {
  beforeEach(() => jest.clearAllMocks());

  it('resolves relative media paths and keeps absolute or blob URLs', () => {
    expect(resolveMediaUrl('/media/a/thumbnail.webp')).toBe('development/a/thumbnail.webp');
    expect(resolveMediaUrl('https://cdn.example.com/a.webp')).toBe('https://cdn.example.com/a.webp');
    expect(resolveMediaUrl('blob:preview')).toBe('blob:preview');
  });

  it('adds or replaces the cache-busting version parameter', () => {
    expect(withCacheBuster('/media/a/thumbnail.webp', 1)).toBe('/media/a/thumbnail.webp?v=1');
    expect(withCacheBuster('/media/a/thumbnail.webp?v=1', 2)).toBe('/media/a/thumbnail.webp?v=2');
    expect(withCacheBuster('https://cdn/a.webp?sig=x', 3)).toBe('https://cdn/a.webp?sig=x&v=3');
    expect(withCacheBuster('https://cdn/a.webp?sig=x&v=3', 4)).toBe('https://cdn/a.webp?sig=x&v=4');
    expect(withCacheBuster('https://cdn/a.webp?v=3&sig=x', 5)).toBe('https://cdn/a.webp?sig=x&v=5');
  });

  it('sends the thumbnail as multipart and returns a fresh URL', async () => {
    jest.mocked(axios.patch).mockResolvedValueOnce({ data: { thumbnail: '/media/a/thumbnail.webp' } });
    const file = new File(['webp'], 'cover.webp', { type: 'image/webp' });

    const url = await updateVideoThumbnail('a', file);

    const [endpoint, body, config] = jest.mocked(axios.patch).mock.calls[0];
    expect(endpoint).toBe('other/videos/a/thumbnail');
    expect((body as FormData).get('thumbnail')).toBeInstanceOf(File);
    expect(config).toEqual({ withCredentials: true });
    expect(url).toMatch(/^\/media\/a\/thumbnail\.webp\?v=\d+$/);
  });

  it('falls back to the current URL when the response has no thumbnail', async () => {
    jest.mocked(axios.patch).mockResolvedValueOnce({ data: {} });
    const file = new File(['webp'], '', { type: 'image/webp' });

    await expect(updateVideoThumbnail('a', file, '/media/a/thumbnail.webp')).resolves.toMatch(/\?v=\d+$/);
    expect(((jest.mocked(axios.patch).mock.calls[0][1] as FormData).get('thumbnail') as File).name).toBe(
      'thumbnail.webp'
    );
    jest.mocked(axios.patch).mockResolvedValueOnce({ data: {} });
    await expect(updateVideoThumbnail('a', file)).resolves.toBeUndefined();
  });
});
