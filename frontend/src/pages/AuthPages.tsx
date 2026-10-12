// DocuFlow AI — Auth Pages Facade
// Re-exports modularized authentication pages for backwards compatibility.
export {
  LoginPage,
  RegisterPage,
  OAuthCallbackPage,
  VerifyEmailPage,
  GoogleIcon,
  FacebookIcon,
  SocialAuthButtons,
} from './auth';

export { default } from './auth/LoginPage';
