import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import VideoActionsMenu from '../VideoActionsMenu';

describe('VideoActionsMenu', () => {
  const setup = () => {
    const onEdit = jest.fn();
    const onDelete = jest.fn();
    const onCardClick = jest.fn();
    render(
      <div onClick={onCardClick}>
        <VideoActionsMenu videoTitle="My video" onEdit={onEdit} onDelete={onDelete} />
      </div>
    );
    return { onEdit, onDelete, onCardClick };
  };

  it('opens the menu without triggering the video card click', () => {
    const { onCardClick } = setup();

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More actions for My video' }));

    expect(screen.getByRole('menu', { name: 'Actions for My video' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More actions for My video' })).toHaveAttribute('aria-expanded', 'true');
    expect(onCardClick).not.toHaveBeenCalled();
  });

  it('runs the chosen action and closes the menu', () => {
    const { onEdit, onDelete, onCardClick } = setup();

    fireEvent.click(screen.getByRole('button', { name: 'More actions for My video' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit details' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'More actions for My video' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete video' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onCardClick).not.toHaveBeenCalled();
  });

  it('hides View analytics when no handler is given', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'More actions for My video' }));
    expect(screen.queryByRole('menuitem', { name: 'View analytics' })).not.toBeInTheDocument();
  });

  it('opens the analytics page from the menu', () => {
    const onViewAnalytics = jest.fn();
    const onCardClick = jest.fn();
    render(
      <div onClick={onCardClick}>
        <VideoActionsMenu
          videoTitle="My video"
          onEdit={jest.fn()}
          onDelete={jest.fn()}
          onViewAnalytics={onViewAnalytics}
        />
      </div>
    );

    fireEvent.click(screen.getByRole('button', { name: 'More actions for My video' }));
    const items = screen.getAllByRole('menuitem').map((item) => item.textContent);
    expect(items).toEqual(['Edit details', 'View analytics', 'Delete video']);

    fireEvent.click(screen.getByRole('menuitem', { name: 'View analytics' }));
    expect(onViewAnalytics).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(onCardClick).not.toHaveBeenCalled();
  });

  it('closes when clicking outside or pressing Escape', () => {
    setup();
    const toggle = screen.getByRole('button', { name: 'More actions for My video' });

    fireEvent.click(toggle);
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.click(toggle);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
