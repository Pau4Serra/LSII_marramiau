import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import CategoryFilter from '../CategoryFilter';

const categories = [
  { code: 'MUSIC', label: 'Music' },
  { code: 'GAMING', label: 'Gaming' },
  { code: 'FILM_AND_ANIMATION', label: 'Film & Animation' },
];

describe('CategoryFilter', () => {
  it('renders one pill per category, none selected by default', () => {
    render(<CategoryFilter categories={categories} selected={null} onSelect={jest.fn()} />);

    expect(screen.getByRole('group', { name: 'Filter videos by category' })).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(3);
    screen.getAllByRole('button').forEach((pill) => expect(pill).toHaveAttribute('aria-pressed', 'false'));
    expect(screen.getByRole('button', { name: 'Film & Animation' })).toBeInTheDocument();
  });

  it('selects a category when an unselected pill is clicked', () => {
    const onSelect = jest.fn();
    render(<CategoryFilter categories={categories} selected={null} onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('button', { name: 'Gaming' }));
    expect(onSelect).toHaveBeenCalledWith('GAMING');
  });

  it('marks only the selected pill and deselects it on a second click', () => {
    const onSelect = jest.fn();
    render(<CategoryFilter categories={categories} selected="MUSIC" onSelect={onSelect} />);

    const music = screen.getByRole('button', { name: 'Music' });
    expect(music).toHaveAttribute('aria-pressed', 'true');
    expect(music).toHaveClass('category-pill--selected');
    expect(screen.getByRole('button', { name: 'Gaming' })).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(music);
    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it('switches to another category instead of selecting two', () => {
    const onSelect = jest.fn();
    render(<CategoryFilter categories={categories} selected="MUSIC" onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('button', { name: 'Gaming' }));
    expect(onSelect).toHaveBeenCalledWith('GAMING');
  });

  it('renders nothing when there are no categories', () => {
    const { container } = render(<CategoryFilter categories={[]} selected={null} onSelect={jest.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
