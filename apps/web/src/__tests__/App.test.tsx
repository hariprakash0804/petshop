import { render, screen } from '@testing-library/react';
import { App } from '../App';

describe('App foundation', () => {
  it('renders PetShop 2.0 navigation brand', async () => {
    render(<App />);
    const matches = await screen.findAllByText(/PetShop 2\.0/i, {}, { timeout: 5000 });
    expect(matches.length).toBeGreaterThan(0);
  });
});
