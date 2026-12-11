import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import VideoCard, { formatViews, formatDuration, formatTimeAgo } from '../VideoCard';

describe('VideoCard component', () => {
  it('renders placeholder when no video is provided', () => {
    const { container } = render(<VideoCard />);
    expect(container.querySelector('.video-card--placeholder')).toBeInTheDocument();
    expect(container.querySelector('.video-thumbnail-placeholder')).toBeInTheDocument();
    expect(container.querySelector('.video-title-placeholder')).toBeInTheDocument();
  });

  it('renders video details with thumbnail, channel, formatted views and duration', () => {
    const mockClick = jest.fn();
    const mockVideo = {
      id: 1,
      title: 'Amazing Video',
      thumbnail: 'https://example.com/thumb.jpg',
      channelName: 'ProTube Channel',
      viewsCount: 1200,
      duration: 125,
    };

    render(<VideoCard video={mockVideo} onClick={mockClick} />);

    expect(screen.getByText('Amazing Video')).toBeInTheDocument();
    expect(screen.getByText('ProTube Channel')).toBeInTheDocument();
    expect(screen.getByText('1.2 K views')).toBeInTheDocument();
    expect(screen.getByText('2:05')).toBeInTheDocument();

    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', 'https://example.com/thumb.jpg');

    const card = screen.getByRole('button');
    fireEvent.click(card);
    expect(mockClick).toHaveBeenCalledWith(mockVideo);

    fireEvent.keyDown(card, { key: 'Enter' });
    expect(mockClick).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(card, { key: ' ' });
    expect(mockClick).toHaveBeenCalledTimes(3);

    fireEvent.keyDown(card, { key: 'ArrowDown' });
    expect(mockClick).toHaveBeenCalledTimes(3);
  });

  it('renders fallback thumbnail when video has no thumbnail and no duration badge if duration is missing', () => {
    const { container } = render(<VideoCard video={{ id: 2, title: 'No Thumb' }} />);
    expect(screen.getByText('No Thumb')).toBeInTheDocument();
    expect(container.querySelector('.video-thumbnail-fallback')).toBeInTheDocument();
    expect(container.querySelector('.video-duration')).not.toBeInTheDocument();
  });

  describe('formatDuration', () => {
    it('formats seconds into minutes:seconds correctly', () => {
      expect(formatDuration(0)).toBe('0:00');
      expect(formatDuration(5)).toBe('0:05');
      expect(formatDuration(45)).toBe('0:45');
      expect(formatDuration(65)).toBe('1:05');
      expect(formatDuration(600)).toBe('10:00');
    });

    it('formats durations over an hour into hours:minutes:seconds', () => {
      expect(formatDuration(3600)).toBe('1:00:00');
      expect(formatDuration(3665)).toBe('1:01:05');
      expect(formatDuration(7322)).toBe('2:02:02');
    });

    it('handles string input and invalid or empty values', () => {
      expect(formatDuration('125')).toBe('2:05');
      expect(formatDuration(undefined)).toBe('');
      expect(formatDuration('')).toBe('');
      expect(formatDuration(-10)).toBe('');
      expect(formatDuration(NaN)).toBe('');
    });
  });

  describe('formatViews', () => {
    it('formats numbers under 1000 without suffix', () => {
      expect(formatViews(0)).toBe('0');
      expect(formatViews(550)).toBe('550');
    });

    it('formats thousands with K suffix', () => {
      expect(formatViews(1000)).toBe('1 K');
      expect(formatViews(1500)).toBe('1.5 K');
      expect(formatViews(85400)).toBe('85.4 K');
    });

    it('formats millions with M suffix', () => {
      expect(formatViews(1000000)).toBe('1 M');
      expect(formatViews(2450000)).toBe('2.5 M');
    });

    it('formats billions with B suffix', () => {
      expect(formatViews(1000000000)).toBe('1 B');
      expect(formatViews(2500000000)).toBe('2.5 B');
    });

    it('handles string input, invalid or empty values', () => {
      expect(formatViews('1500')).toBe('1.5 K');
      expect(formatViews('not-a-number')).toBe('not-a-number');
      expect(formatViews(undefined)).toBe('');
      expect(formatViews('')).toBe('');
    });
  });

  describe('channel link', () => {
    const channelVideo = {
      id: 7,
      title: 'Channel video',
      channelId: 'channel-1',
      channelName: 'Marc Travels',
      viewsCount: 5,
    };

    it('opens the channel page without opening the video', () => {
      const onClick = jest.fn();
      const onPopState = jest.fn();
      window.addEventListener('popstate', onPopState);

      render(<VideoCard video={channelVideo} onClick={onClick} />);
      fireEvent.click(screen.getByRole('link', { name: 'Go to Marc Travels channel' }));

      expect(window.location.pathname).toBe('/channels/channel-1');
      expect(onPopState).toHaveBeenCalled();
      expect(onClick).not.toHaveBeenCalled();

      fireEvent.keyDown(screen.getByRole('link', { name: 'Go to Marc Travels channel' }), { key: 'Enter' });
      expect(onClick).not.toHaveBeenCalled();
      window.removeEventListener('popstate', onPopState);
      window.history.pushState({}, '', '/');
    });

    it('shows plain text when the video has no channel id and can hide the channel', () => {
      const { rerender } = render(<VideoCard video={{ ...channelVideo, channelId: undefined }} />);
      expect(screen.getByText('Marc Travels')).not.toHaveAttribute('role');

      rerender(<VideoCard video={channelVideo} hideChannel />);
      expect(screen.queryByText('Marc Travels')).not.toBeInTheDocument();
    });

    it('shows the upload date when requested', () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-11T12:00:00Z'));
      render(<VideoCard video={{ ...channelVideo, uploadDate: '2026-11-27T12:00:00Z' }} showUploadDate />);
      expect(screen.getByText('2 weeks ago')).toBeInTheDocument();
      jest.useRealTimers();
    });
  });

  describe('formatTimeAgo', () => {
    const now = new Date('2026-12-11T12:00:00Z');
    it('formats relative dates', () => {
      expect(formatTimeAgo('2026-12-11T11:59:30Z', now)).toBe('just now');
      expect(formatTimeAgo('2026-12-11T11:00:00Z', now)).toBe('1 hour ago');
      expect(formatTimeAgo('2026-12-08T12:00:00Z', now)).toBe('3 days ago');
      expect(formatTimeAgo('2026-10-01T12:00:00Z', now)).toBe('2 months ago');
      expect(formatTimeAgo('2024-12-01T12:00:00Z', now)).toBe('2 years ago');
    });
    it('returns an empty string for missing or invalid dates', () => {
      expect(formatTimeAgo(undefined, now)).toBe('');
      expect(formatTimeAgo('not a date', now)).toBe('');
    });
  });
});
