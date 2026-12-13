'use client';
import { useActionState, useState } from 'react';
import { signIn, signUp, type FormState } from './actions';

export function LoginForm() {
  const [creating, setCreating] = useState(false);
  const [inState, inAction, inPending] = useActionState<FormState, FormData>(signIn, {});
  const [upState, upAction, upPending] = useActionState<FormState, FormData>(signUp, {});
  const state = creating ? upState : inState;
  const pending = creating ? upPending : inPending;

  return (
    <>
      <h1>{creating ? 'Create your account' : 'Sign in'}</h1>
      <form action={creating ? upAction : inAction}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input className="input" id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            className="input"
            id="password"
            name="password"
            type="password"
            autoComplete={creating ? 'new-password' : 'current-password'}
            minLength={creating ? 8 : undefined}
            required
          />
        </div>
        {state.error && <p className="notice error" role="alert">{state.error}</p>}
        {state.notice && <p className="notice ok" role="status">{state.notice}</p>}
        <button className="btn primary" disabled={pending}>
          {pending ? 'One moment…' : creating ? 'Create account' : 'Sign in'}
        </button>
      </form>
      <button type="button" className="linkbtn" onClick={() => setCreating(!creating)}>
        {creating ? 'I already have an account' : 'New shop? Create an account'}
      </button>
    </>
  );
}
