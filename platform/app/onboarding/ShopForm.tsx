'use client';
import { useActionState } from 'react';
import { createShop } from './actions';

export function ShopForm() {
  const [state, action, pending] = useActionState(createShop, {});
  return (
    <form action={action}>
      <div className="field">
        <label htmlFor="name">Shop name</label>
        <input className="input" id="name" name="name" placeholder="Power Ladies Boutique" required maxLength={120} />
      </div>
      {state.error && <p className="notice error" role="alert">{state.error}</p>}
      <button className="btn primary" disabled={pending}>{pending ? 'Creating…' : 'Create shop'}</button>
    </form>
  );
}
