import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import axios from 'axios';
import { EditVideoDialog } from '../VideoManageDialogs';

jest.mock('axios');
const mockedGet = jest.mocked(axios.get);

const video = {
  id: 'video-1',
  title: 'My video',
  description: 'Old description',
  thumbnail: '/media/video-1/thumbnail.webp',
  categories: ['MUSIC'],
  tags: ['live'],
};

const webp = () => new File(['webp-bytes'], 'cover.webp', { type: 'image/webp' });

const renderDialog = (overrides: Partial<Parameters<typeof EditVideoDialog>[0]> = {}) => {
  const props = { video, saving: false, error: '', onSave: jest.fn(), onCancel: jest.fn(), ...overrides };
  render(<EditVideoDialog {...props} />);
  return props;
};

const chooseThumbnail = (file: File) =>
  fireEvent.change(screen.getByLabelText('Choose a new WEBP thumbnail'), { target: { files: [file] } });

describe('EditVideoDialog thumbnail', () => {
  beforeEach(() => {
    mockedGet.mockResolvedValue({
      data: [
        { code: 'MUSIC', label: 'Music' },
        { code: 'SPORTS', label: 'Sports' },
      ],
    });
    URL.createObjectURL = jest.fn(() => 'blob:new-thumbnail');
    URL.revokeObjectURL = jest.fn();
  });

  it('shows the current thumbnail and metadata and saves them by default', async () => {
    const { onSave } = renderDialog();

    expect(screen.getByRole('img', { name: 'Current thumbnail' })).toHaveAttribute(
      'src',
      'development/video-1/thumbnail.webp'
    );
    expect(screen.getByLabelText('Choose a new WEBP thumbnail')).toHaveAttribute('accept', 'image/webp');
    await screen.findByRole('option', { name: 'Music' });
    expect(screen.getByLabelText('Category')).toHaveValue('MUSIC');
    expect(screen.getByText('live')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSave).toHaveBeenCalledWith({
      title: 'My video',
      description: 'Old description',
      categories: ['MUSIC'],
      tags: ['live'],
      thumbnail: null,
    });
  });

  it('lets the owner change the category and add or remove tags', async () => {
    const { onSave } = renderDialog();

    await screen.findByRole('option', { name: 'Sports' });
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'SPORTS' } });
    fireEvent.change(screen.getByLabelText('Tags'), { target: { value: 'new tag' } });
    fireEvent.keyDown(screen.getByLabelText('Tags'), { key: 'Enter', code: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag live' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ categories: ['SPORTS'], tags: ['new tag'] }));
  });

  it('opens the file picker from the Change thumbnail button', async () => {
    renderDialog();
    await screen.findByRole('option', { name: 'Music' });
    const input = screen.getByLabelText('Choose a new WEBP thumbnail') as HTMLInputElement;
    const click = jest.spyOn(input, 'click');

    fireEvent.click(screen.getByRole('button', { name: 'Change thumbnail' }));

    expect(click).toHaveBeenCalledTimes(1);
  });

  it('previews a chosen WEBP image and sends it on save', async () => {
    const { onSave } = renderDialog();
    await screen.findByRole('option', { name: 'Music' });
    const file = webp();

    chooseThumbnail(file);

    expect(screen.getByRole('img', { name: 'New thumbnail preview' })).toHaveAttribute('src', 'blob:new-thumbnail');
    expect(screen.getByText('cover.webp')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSave).toHaveBeenCalledWith({
      title: 'My video',
      description: 'Old description',
      categories: ['MUSIC'],
      tags: ['live'],
      thumbnail: file,
    });
  });

  it('can go back to the current thumbnail before saving', async () => {
    const { onSave } = renderDialog();
    await screen.findByRole('option', { name: 'Music' });
    chooseThumbnail(webp());

    fireEvent.click(screen.getByRole('button', { name: 'Keep current thumbnail' }));

    expect(screen.getByRole('img', { name: 'Current thumbnail' })).toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:new-thumbnail');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ thumbnail: null }));
  });

  it('rejects images that are not WEBP', async () => {
    const { onSave } = renderDialog();
    await screen.findByRole('option', { name: 'Music' });

    chooseThumbnail(new File(['png'], 'cover.png', { type: 'image/png' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Only WEBP images can be used as thumbnails.');
    expect(screen.getByRole('img', { name: 'Current thumbnail' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ thumbnail: null }));
  });

  it('shows a placeholder when the video has no thumbnail', async () => {
    renderDialog({ video: { id: 'video-2', title: 'No image' } });
    await screen.findByRole('option', { name: 'Music' });

    expect(screen.getByText('No thumbnail')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('disables the thumbnail controls while saving', async () => {
    renderDialog({ saving: true });
    await screen.findByRole('option', { name: 'Music' });

    expect(screen.getByRole('button', { name: 'Change thumbnail' })).toBeDisabled();
    expect(screen.getByLabelText('Choose a new WEBP thumbnail')).toBeDisabled();
  });
});
