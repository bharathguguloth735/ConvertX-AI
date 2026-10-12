import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SocialAuthButtons, GoogleIcon, FacebookIcon } from '../SocialButtons';

describe('SocialButtons components', () => {
  it('renders Google and Facebook buttons', () => {
    const handleGoogle = vi.fn();
    const handleFacebook = vi.fn();

    render(<SocialAuthButtons onGoogleAuth={handleGoogle} onFacebookAuth={handleFacebook} />);

    const googleBtn = screen.getByText('Google');
    const facebookBtn = screen.getByText('Facebook');

    expect(googleBtn).toBeInTheDocument();
    expect(facebookBtn).toBeInTheDocument();

    fireEvent.click(googleBtn);
    expect(handleGoogle).toHaveBeenCalledTimes(1);

    fireEvent.click(facebookBtn);
    expect(handleFacebook).toHaveBeenCalledTimes(1);
  });

  it('renders standalone icons without crashing', () => {
    const { container: gContainer } = render(<GoogleIcon />);
    expect(gContainer.querySelector('svg')).toBeInTheDocument();

    const { container: fContainer } = render(<FacebookIcon />);
    expect(fContainer.querySelector('svg')).toBeInTheDocument();
  });
});
