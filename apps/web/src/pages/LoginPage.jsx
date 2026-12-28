import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema } from '@boardconnect/shared';
import { Gamepad2, Mail } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.js';
import PasswordField from '../components/PasswordField.jsx';
import Button from '../components/Button.jsx';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const form = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });
  const onSubmit = async (values) => {
    try { await login.mutateAsync(values); navigate(location.state?.from?.pathname || '/dashboard', { replace: true }); }
    catch (error) { form.setError('root', { message: error.message }); }
  };

  return <section className="auth-page"><div className="auth-card"><div className="auth-brand"><span className="brand-mark"><Gamepad2 /></span><span>board<span className="brand-accent">connect</span></span></div><div className="auth-heading"><span className="eyebrow">WELCOME BACK</span><h1>Good to see you.</h1><p>Sign in and get back to the fun.</p></div>
    <form onSubmit={form.handleSubmit(onSubmit)} className="auth-form" noValidate>
      <div className="field-wrap"><label className="field-label" htmlFor="email">Email address</label><div className={`input-shell ${form.formState.errors.email ? 'input-error' : ''}`}><Mail size={17} className="input-leading-icon" /><input id="email" type="email" placeholder="you@example.com" autoComplete="email" {...form.register('email')} /></div>{form.formState.errors.email ? <span className="field-error">{form.formState.errors.email.message}</span> : null}</div>
      <PasswordField register={form.register('password')} error={form.formState.errors.password?.message} />
      {form.formState.errors.root ? <div className="form-alert">{form.formState.errors.root.message}</div> : null}
      <Button type="submit" size="lg" block loading={login.isPending}>Sign in <span aria-hidden="true">→</span></Button>
    </form><p className="auth-switch">New to BoardConnect? <Link to="/register">Create an account</Link></p><p className="auth-footnote">By continuing, you agree to play fair and treat other players with respect.</p>
  </div><div className="auth-side"><div className="auth-side-content"><span className="auth-side-mark">♟</span><p className="auth-side-quote">“The best part of a game is who you play it with.”</p><span className="auth-side-caption">MAKE TIME FOR PLAY</span></div></div></section>;
}
