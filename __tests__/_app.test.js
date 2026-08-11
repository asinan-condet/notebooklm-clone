import { render, screen } from '@testing-library/react';
import App from '../pages/_app';

describe('App', () => {
  it('renders the page component with its props', () => {
    function Page({ label }) {
      return <p>{label}</p>;
    }

    render(<App Component={Page} pageProps={{ label: 'page content' }} />);

    expect(screen.getByText('page content')).toBeInTheDocument();
  });
});
