import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import NoSearchResults from '../NoSearchResults';

describe('NoSearchResults component', () => {
  it('renders the title, the hint and the illustration', () => {
    render(<NoSearchResults />);
    expect(screen.getByRole('heading', { name: 'No videos found' })).toBeInTheDocument();
    expect(screen.getByText(/Try searching again with different words/)).toBeInTheDocument();
    expect(screen.getByTestId('no-search-results-icon')).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('shows the searched term when a query is given', () => {
    render(<NoSearchResults query="  gatitos voladores  " />);
    expect(screen.getByText(/We couldn't find any results for/)).toBeInTheDocument();
    expect(screen.getByText('"gatitos voladores"')).toBeInTheDocument();
  });

  it('does not show the searched term line when the query is empty', () => {
    render(<NoSearchResults query="   " />);
    expect(screen.queryByText(/We couldn't find any results for/)).not.toBeInTheDocument();
  });
});

describe('NoSearchResults with a category', () => {
  it('explains that the selected category has no videos', () => {
    render(<NoSearchResults category="Music" />);
    expect(screen.getByText(/There are no videos in/)).toHaveTextContent('There are no videos in Music yet.');
    expect(screen.getByText('Try another category or clear the filter.')).toBeInTheDocument();
  });

  it('mentions both the query and the category', () => {
    render(<NoSearchResults query="cats" category="Music" />);
    expect(screen.getByText(/We couldn't find any results for/)).toHaveTextContent(
      'We couldn\'t find any results for "cats" in Music'
    );
    expect(screen.getByText(/Try searching again/)).toBeInTheDocument();
  });
});
