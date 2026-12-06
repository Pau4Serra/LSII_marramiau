import { render, screen } from '@testing-library/react';
import LogoLoader from '../LogoLoader';

describe('LogoLoader', () => {
  it('renders the ProTube logo as three separate pieces', () => {
    const { container } = render(<LogoLoader />);

    const logo = screen.getByTestId('logo-loader');
    expect(logo.tagName.toLowerCase()).toBe('svg');
    expect(container.querySelectorAll('.logo-loader__piece')).toHaveLength(3);
  });

  it('is decorative so screen readers only read the loading status', () => {
    render(<LogoLoader />);

    const logo = screen.getByTestId('logo-loader');
    expect(logo).toHaveAttribute('aria-hidden', 'true');
    expect(logo).toHaveAttribute('focusable', 'false');
  });

  it('gives every piece its own outward offset for the split animation', () => {
    const { container } = render(<LogoLoader />);

    const offsets = Array.from(container.querySelectorAll<SVGPolygonElement>('.logo-loader__piece')).map(
      (piece) => `${piece.style.getPropertyValue('--dx')},${piece.style.getPropertyValue('--dy')}`
    );
    expect(new Set(offsets).size).toBe(3);
  });

  it('scales with the size prop and keeps the logo aspect ratio', () => {
    render(<LogoLoader size={140} />);

    const logo = screen.getByTestId('logo-loader');
    expect(logo).toHaveAttribute('width', '140');
    expect(logo).toHaveAttribute('height', '160');
  });
});
