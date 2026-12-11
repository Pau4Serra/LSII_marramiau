import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import axios from 'axios';
import UploadPage from '../UploadPage';
import { MAX_VIDEO_SIZE_BYTES, uploadErrorMessage } from '../../utils/uploadErrors';
import { User } from '../../types/user';

jest.mock('axios', () => {
  const actual = jest.requireActual('axios');
  return { __esModule: true, default: { ...actual.default, get: jest.fn(), post: jest.fn() } };
});

const mockedPost = jest.mocked(axios.post);
const mockedGet = jest.mocked(axios.get);

const user: User = {
  id: 'user-1',
  name: 'Taylor',
  channelName: 'Taylor Channel',
  subscribers: 0,
  email: 'taylor@example.com',
};

const props = {
  user,
  onLoginClick: jest.fn(),
  onProfileClick: jest.fn(),
  onSearch: jest.fn(),
  darkMode: false,
  onToggleTheme: jest.fn(),
  onUploaded: jest.fn(),
};

// Captured once, before any spy, so a spy left over from a failed test can never call itself.
const originalCreateElement = document.createElement.bind(document);

const thumbnailBlob = new Blob(['thumbnail'], { type: 'image/webp' });

// Simula un vídeo llegible: duració, mides i un canvas que genera la miniatura WEBP
const mockReadableVideo = (blob: Blob | null = thumbnailBlob) => {
  const ref: { video?: HTMLVideoElement } = {};
  jest.spyOn(document, 'createElement').mockImplementation((tagName, options) => {
    const element = originalCreateElement(tagName, options);
    if (tagName === 'video') {
      ref.video = element as HTMLVideoElement;
      Object.defineProperty(element, 'duration', { configurable: true, value: 83.2 });
      // jsdom reports 0x0 for videos, and the component skips the thumbnail for empty frames.
      Object.defineProperty(element, 'videoWidth', { configurable: true, value: 1280 });
      Object.defineProperty(element, 'videoHeight', { configurable: true, value: 720 });
    }
    if (tagName === 'canvas') {
      Object.defineProperty(element, 'getContext', {
        configurable: true,
        value: () => ({ drawImage: jest.fn() }),
      });
      Object.defineProperty(element, 'toDataURL', {
        configurable: true,
        value: () => 'data:image/jpeg;base64,preview',
      });
      Object.defineProperty(element, 'toBlob', {
        configurable: true,
        value: (callback: BlobCallback) => callback(blob),
      });
    }
    return element;
  });
  return ref;
};

const fillAndSelectVideo = (file = new File(['video-content'], 'sample.mp4', { type: 'video/mp4' })) => {
  fireEvent.change(screen.getByLabelText('Video title'), { target: { value: 'A new video' } });
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Video details' } });
  fireEvent.change(screen.getByLabelText('Choose a video file'), { target: { files: [file] } });
};

const renderUploadPage = async (overrides = props) => {
  render(<UploadPage {...overrides} />);
  await screen.findByRole('option', { name: 'Music' });
};

describe('UploadPage', () => {
  beforeEach(() => {
    URL.createObjectURL = jest.fn(() => 'blob:video-preview');
    URL.revokeObjectURL = jest.fn();
    mockedGet.mockResolvedValue({
      data: [
        { code: 'MUSIC', label: 'Music' },
        { code: 'SPORTS', label: 'Sports' },
      ],
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('lets the user enter video details and extracts duration and thumbnail from the selected file', async () => {
    const media = mockReadableVideo();

    await renderUploadPage();

    expect(screen.getByRole('button', { name: 'Upload video' })).toBeDisabled();
    fillAndSelectVideo();

    expect(screen.getByLabelText('Video title')).toHaveValue('A new video');
    expect(screen.getByLabelText('Description')).toHaveValue('Video details');
    expect(screen.getByText('sample.mp4')).toBeInTheDocument();
    expect(screen.queryByLabelText(/duration/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload video' })).toBeDisabled();

    if (!media.video) throw new Error('Expected a video metadata element');
    fireEvent.loadedMetadata(media.video);
    fireEvent.loadedData(media.video);

    expect(screen.queryByLabelText(/duration/i)).not.toBeInTheDocument();
    expect(document.querySelector<HTMLInputElement>('input[name="duration"]')).toHaveValue('84');
    expect(screen.getByRole('img', { name: 'Video thumbnail preview' })).toHaveAttribute(
      'src',
      'data:image/jpeg;base64,preview'
    );
    expect(screen.getByRole('button', { name: 'Back to profile' }).querySelector('svg')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload video' })).toBeEnabled();
  });

  it('uploads the video, thumbnail and metadata to the backend', async () => {
    const uploaded = { id: 'new-video', title: 'A new video', channelName: 'Taylor' };
    mockedPost.mockResolvedValueOnce({ data: uploaded });
    const media = mockReadableVideo();
    await renderUploadPage();

    fillAndSelectVideo();
    await screen.findByRole('option', { name: 'Music' });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'MUSIC' } });
    fireEvent.change(screen.getByLabelText('Tags'), { target: { value: ' live ' } });
    fireEvent.keyDown(screen.getByLabelText('Tags'), { key: 'Enter', code: 'Enter' });
    fireEvent.change(screen.getByLabelText('Tags'), { target: { value: 'concert' } });
    fireEvent.keyDown(screen.getByLabelText('Tags'), { key: 'Enter', code: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag concert' }));
    if (!media.video) throw new Error('Expected a video metadata element');
    fireEvent.loadedMetadata(media.video);
    fireEvent.loadedData(media.video);
    // jsdom cannot fill the required file input, so the form is submitted directly.
    fireEvent.submit(screen.getByRole('button', { name: 'Upload video' }).closest('form') as HTMLFormElement);

    expect(screen.getByRole('button', { name: 'Uploading...' })).toBeDisabled();
    await waitFor(() => expect(props.onUploaded).toHaveBeenCalledWith(uploaded));

    expect(mockedPost).toHaveBeenCalledWith(
      'other/videos/upload',
      expect.any(FormData),
      expect.objectContaining({ withCredentials: true })
    );
    const formData = mockedPost.mock.calls[0][1] as FormData;
    const file = formData.get('file') as File;
    const thumbnail = formData.get('thumbnail') as File;
    expect(file.name).toBe('sample.mp4');
    expect(file.type).toBe('video/mp4');
    expect(thumbnail.name).toBe('thumbnail.webp');
    expect(thumbnail.type).toBe('image/webp');
    const metadata = formData.get('metadata') as Blob;
    expect(metadata.type).toBe('application/json');
    // jsdom's Blob has no text(), so it is read with FileReader.
    const metadataText = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(metadata);
    });
    expect(JSON.parse(metadataText)).toEqual({
      title: 'A new video',
      duration: 84,
      meta: { description: 'Video details', categories: ['MUSIC'], tags: ['live'] },
    });
  });

  it('lets the user replace the default thumbnail with a WEBP image', async () => {
    const uploaded = { id: 'new-video', title: 'A new video', channelName: 'Taylor' };
    mockedPost.mockResolvedValueOnce({ data: uploaded });
    const media = mockReadableVideo();
    const inputClick = jest.spyOn(HTMLInputElement.prototype, 'click');
    await renderUploadPage();

    fillAndSelectVideo();
    if (!media.video) throw new Error('Expected a video metadata element');
    fireEvent.loadedMetadata(media.video);
    fireEvent.loadedData(media.video);

    fireEvent.click(screen.getByRole('button', { name: 'Choose a WEBP thumbnail' }));
    expect(inputClick).toHaveBeenCalled();
    const thumbnailFile = new File(['custom-thumbnail'], 'custom.webp', { type: 'image/webp' });
    fireEvent.change(document.getElementById('upload-thumbnail-file') as HTMLInputElement, {
      target: { files: [thumbnailFile] },
    });

    expect(screen.getByRole('img', { name: 'Video thumbnail preview' })).toHaveAttribute('src', 'blob:video-preview');
    fireEvent.submit(screen.getByRole('button', { name: 'Upload video' }).closest('form') as HTMLFormElement);

    await waitFor(() => expect(props.onUploaded).toHaveBeenCalledWith(uploaded));
    const formData = mockedPost.mock.calls[0][1] as FormData;
    const thumbnail = formData.get('thumbnail') as File;
    expect(thumbnail.name).toBe('custom.webp');
    expect(thumbnail.type).toBe('image/webp');
    const thumbnailText = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(thumbnail);
    });
    expect(thumbnailText).toBe('custom-thumbnail');
  });

  it('shows an error and lets the user retry when the upload fails', async () => {
    mockedPost.mockRejectedValueOnce(
      Object.assign(new Error('Payload too large'), {
        isAxiosError: true,
        response: { status: 413 },
      })
    );
    const media = mockReadableVideo();
    await renderUploadPage();

    fillAndSelectVideo();
    if (!media.video) throw new Error('Expected a video metadata element');
    fireEvent.loadedMetadata(media.video);
    fireEvent.loadedData(media.video);
    // jsdom cannot fill the required file input, so the form is submitted directly.
    fireEvent.submit(screen.getByRole('button', { name: 'Upload video' }).closest('form') as HTMLFormElement);

    expect(await screen.findByRole('alert')).toHaveTextContent('This video is too large. The maximum size is 100 MB.');
    expect(props.onUploaded).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Upload video' })).toBeEnabled();
  });

  it('rejects videos larger than 100 MB before uploading', async () => {
    mockReadableVideo();
    await renderUploadPage();
    const bigFile = new File(['video-content'], 'big.mp4', { type: 'video/mp4' });
    Object.defineProperty(bigFile, 'size', { value: MAX_VIDEO_SIZE_BYTES + 1 });

    fillAndSelectVideo(bigFile);

    expect(screen.getByRole('alert')).toHaveTextContent('This video is too large. The maximum size is 100 MB.');
    expect(screen.queryByText('big.mp4')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload video' })).toBeDisabled();
  });

  it('rejects empty video files', async () => {
    mockReadableVideo();
    await renderUploadPage();

    fillAndSelectVideo(new File([], 'empty.mp4', { type: 'video/mp4' }));

    expect(screen.getByRole('alert')).toHaveTextContent('This file is empty. Please choose another video.');
  });

  it('explains which fields are missing while the upload button is disabled', async () => {
    await renderUploadPage();

    expect(screen.getByText('To upload, add a video file, a title and a description.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Video title'), { target: { value: 'A new video' } });
    expect(screen.getByText('To upload, add a video file and a description.')).toBeInTheDocument();
  });

  it('limits the title to 255 characters', async () => {
    await renderUploadPage();

    expect(screen.getByLabelText('Video title')).toHaveAttribute('maxLength', '255');
    fireEvent.change(screen.getByLabelText('Video title'), { target: { value: 'a'.repeat(255) } });
    expect(screen.getByText('Titles can be up to 255 characters.')).toBeInTheDocument();
  });

  it('sends the XHR header so an expired session answers 401 instead of a redirect', async () => {
    mockedPost.mockResolvedValueOnce({ data: { id: 'video-1' } });
    const media = mockReadableVideo();
    await renderUploadPage();

    fillAndSelectVideo();
    if (!media.video) throw new Error('Expected a video metadata element');
    fireEvent.loadedMetadata(media.video);
    fireEvent.loadedData(media.video);
    fireEvent.submit(screen.getByRole('button', { name: 'Upload video' }).closest('form') as HTMLFormElement);

    await waitFor(() => expect(mockedPost).toHaveBeenCalled());
    const config = mockedPost.mock.calls[mockedPost.mock.calls.length - 1][2];
    expect(config?.headers).toEqual(expect.objectContaining({ 'X-Requested-With': 'XMLHttpRequest' }));
    expect(config?.onUploadProgress).toEqual(expect.any(Function));
  });

  it('rejects files that are not MP4 videos', async () => {
    mockReadableVideo();
    await renderUploadPage();

    fillAndSelectVideo(new File(['video-content'], 'clip.mov', { type: 'video/quicktime' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Only MP4 videos can be uploaded.');
    expect(screen.queryByText('clip.mov')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Upload video' })).toBeDisabled();
  });

  it('shows an error when a WEBP thumbnail cannot be created', async () => {
    const media = mockReadableVideo(null);
    await renderUploadPage();

    fillAndSelectVideo();
    if (!media.video) throw new Error('Expected a video metadata element');
    fireEvent.loadedMetadata(media.video);
    fireEvent.loadedData(media.video);

    expect(screen.getByRole('alert')).toHaveTextContent('Could not create a thumbnail for this video.');
    expect(screen.getByRole('button', { name: 'Upload video' })).toBeDisabled();
  });

  it('asks the user to log in before uploading', async () => {
    const media = mockReadableVideo();
    await renderUploadPage({ ...props, user: null });

    expect(screen.getByRole('status')).toHaveTextContent('Log in to upload videos.');
    fillAndSelectVideo();
    if (!media.video) throw new Error('Expected a video metadata element');
    fireEvent.loadedMetadata(media.video);
    fireEvent.loadedData(media.video);

    expect(screen.getByRole('button', { name: 'Upload video' })).toBeDisabled();
  });

  it('shows an error when the selected file duration cannot be read', async () => {
    let mediaElement: HTMLVideoElement | undefined;
    jest.spyOn(document, 'createElement').mockImplementation((tagName, options) => {
      const element = originalCreateElement(tagName, options);
      if (tagName === 'video') {
        mediaElement = element as HTMLVideoElement;
        Object.defineProperty(mediaElement, 'duration', { configurable: true, value: Number.NaN });
      }
      return element;
    });

    await renderUploadPage();
    fireEvent.change(screen.getByLabelText('Choose a video file'), {
      target: { files: [new File(['video-content'], 'sample.mp4', { type: 'video/mp4' })] },
    });

    if (!mediaElement) throw new Error('Expected a video metadata element');
    fireEvent.loadedMetadata(mediaElement);

    expect(screen.getByRole('alert')).toHaveTextContent('Could not read the duration');
    expect(screen.queryByLabelText(/duration/i)).not.toBeInTheDocument();
    expect(document.querySelector<HTMLInputElement>('input[name="duration"]')).toHaveValue('');
  });
});

describe('uploadErrorMessage', () => {
  const httpError = (status?: number) =>
    Object.assign(new Error('Request failed'), {
      isAxiosError: true,
      response: status === undefined ? undefined : { status },
    });

  it.each([
    [401, 'Your session has expired. Please log in again to upload videos.'],
    [403, 'Your session has expired. Please log in again to upload videos.'],
    [404, 'Your account could not be found. Please log in again.'],
    [400, 'Some video details are not valid. Please check the title, category and tags.'],
    [413, 'This video is too large. The maximum size is 100 MB.'],
    [415, 'Only MP4 videos with a WEBP thumbnail can be uploaded.'],
    [500, 'Something went wrong on the server while saving your video. Please try again later.'],
    [502, 'The media server did not respond. Please try again later.'],
    [503, 'Video storage is not available right now. Please try again later.'],
    [504, 'The media server did not respond. Please try again later.'],
    [418, 'Your video could not be uploaded. Please try again.'],
  ])('maps HTTP %i to a readable message', (status, message) => {
    expect(uploadErrorMessage(httpError(status))).toBe(message);
  });

  it('reports a server that cannot be reached', () => {
    expect(uploadErrorMessage(httpError())).toBe('Could not reach the server. Check your connection and try again.');
  });

  it('reports when the browser is offline', () => {
    const onLine = jest.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    expect(uploadErrorMessage(httpError())).toBe('You are offline. Check your internet connection and try again.');
    onLine.mockRestore();
  });

  it('falls back to a generic message for unexpected errors', () => {
    expect(uploadErrorMessage(new Error('boom'))).toBe('Your video could not be uploaded. Please try again.');
  });
});
