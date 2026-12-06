import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { EditVideoDialog } from '../VideoManageDialogs';

const video = {
  id: 'video-1',
  title: 'My video',
  description: 'Old description',
  thumbnail: '/media/video-1/thumbnail.webp',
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
    URL.createObjectURL = jest.fn(() => 'blob:new-thumbnail');
    URL.revokeObjectURL = jest.fn();
  });

  it('shows the current thumbnail and saves without a new one by default', () => {
    const { onSave } = renderDialog();

    expect(screen.getByRole('img', { name: 'Current thumbnail' })).toHaveAttribute(
      'src',
      'development/video-1/thumbnail.webp'
    );
    expect(screen.getByLabelText('Choose a new WEBP thumbnail')).toHaveAttribute('accept', 'image/webp');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSave).toHaveBeenCalledWith({ title: 'My video', description: 'Old description', thumbnail: null });
  });

  it('opens the file picker from the Change thumbnail button', () => {
    renderDialog();
    const input = screen.getByLabelText('Choose a new WEBP thumbnail') as HTMLInputElement;
    const click = jest.spyOn(input, 'click');

    fireEvent.click(screen.getByRole('button', { name: 'Change thumbnail' }));

    expect(click).toHaveBeenCalledTimes(1);
  });

  it('previews a chosen WEBP image and sends it on save', () => {
    const { onSave } = renderDialog();
    const file = webp();

    chooseThumbnail(file);

    expect(screen.getByRole('img', { name: 'New thumbnail preview' })).toHaveAttribute('src', 'blob:new-thumbnail');
    expect(screen.getByText('cover.webp')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSave).toHaveBeenCalledWith({ title: 'My video', description: 'Old description', thumbnail: file });
  });

  it('can go back to the current thumbnail before saving', () => {
    const { onSave } = renderDialog();
    chooseThumbnail(webp());

    fireEvent.click(screen.getByRole('button', { name: 'Keep current thumbnail' }));

    expect(screen.getByRole('img', { name: 'Current thumbnail' })).toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:new-thumbnail');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ thumbnail: null }));
  });

  it('rejects images that are not WEBP', () => {
    const { onSave } = renderDialog();

    chooseThumbnail(new File(['png'], 'cover.png', { type: 'image/png' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Only WEBP images can be used as thumbnails.');
    expect(screen.getByRole('img', { name: 'Current thumbnail' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ thumbnail: null }));
  });

  it('shows a placeholder when the video has no thumbnail', () => {
    renderDialog({ video: { id: 'video-2', title: 'No image' } });

    expect(screen.getByText('No thumbnail')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('disables the thumbnail controls while saving', () => {
    renderDialog({ saving: true });

    expect(screen.getByRole('button', { name: 'Change thumbnail' })).toBeDisabled();
    expect(screen.getByLabelText('Choose a new WEBP thumbnail')).toBeDisabled();
  });
});
