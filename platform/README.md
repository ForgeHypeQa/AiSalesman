# AiSalesman platform

The real product (the clickable mock-up lives in [`../demo`](../demo)). This first slice is the
**unified inbox**: one list for Messenger, Instagram messages, Facebook comments, Instagram
comments and website chat, for many shops at once.

Built with Next.js (hosted on Vercel) and Supabase (database, sign-in, live updates).

## What works in this slice

| Area | What it does |
| --- | --- |
| Sign-in and shops | Email and password sign-in. A new account names its shop and becomes its owner. |
| Website chat | Each shop gets a chat button to paste into any website. Visitor messages land in the inbox; staff replies show in the visitor's chat window. |
| Messenger and Instagram messages | Received through Meta's webhook, shown as threads, answered from the inbox. Replies sent from Meta Business Suite or the phone appear too. |
| Facebook and Instagram comments | One thread per customer per post. Reply publicly under the comment, or send one private message. Edits and removals are reflected. |
| Connect Facebook and Instagram | Facebook Login flow that stores each Page's token, switches on its webhooks and adds the linked Instagram account. A page already connected to another shop is refused. |
| Connection health | When Meta rejects a page's token, the channel is marked "Connection lost" and the inbox shows a reconnect banner. |
| Shop separation | Row-level security on every table: a signed-in user can only read their own shop. Page tokens are readable by the server only. |

Not in this slice yet: AI replies, orders, catalog, WhatsApp, inviting team members, sending photos.

## Folders

```
platform/
  app/
    (studio)/inbox      the inbox screen
    (studio)/channels   connect Facebook/Instagram, website chat code
    login, onboarding   sign-in and shop setup
    widget/[key]        the chat window shown inside the website button
    api/webhooks/meta   where Meta delivers messages and comments
    api/meta            "Connect Facebook" round trip
    api/inbox           list, thread, reply (for the inbox screen)
    api/webchat         messages from website visitors
  lib/
    meta/               reading webhooks, signature check, Graph API calls
    inbox/              filing messages, sending replies
    supabase/           database clients (user, server-only admin, browser)
    webchat/            visitor identity
  public/widget.js      the script shops paste into their website
  tests/                unit tests
supabase/
  migrations/           the database (tables, security rules, functions)
  tests/                database tests
tools/test_database.sh  runs the database tests on a throwaway local Postgres
```

## How a message travels

1. A customer writes on Messenger, Instagram, a post, or the website chat.
2. Meta calls `/api/webhooks/meta` (website chat calls `/api/webchat/...`). The signature is checked.
3. `lib/meta/normalize.ts` turns Meta's four payload shapes into one small shape.
4. The database function `ingest_message` files it: finds the shop by page id, creates the contact
   and thread if needed, and ignores a delivery it has already seen.
5. The inbox screen updates (Supabase Realtime, with a timer as a safety net).
6. Staff reply. `/api/inbox/.../reply` checks they belong to the shop, sends through Meta's Graph API,
   and records the reply, or records why Meta refused it.

## Setting it up

### 1. Supabase
1. Create a project.
2. Run `supabase/migrations/20261213000000_unified_inbox.sql` (SQL editor, or `supabase db push`).
3. Authentication → Sign In / Providers: keep Email on. Authentication → URL Configuration: set the site URL to the app's address.
4. Copy the project URL, the publishable key and the secret key.

### 2. Vercel
1. Import this repository and set **Root Directory** to `platform`.
2. Add the environment variables from [`.env.example`](.env.example).

At this point sign-in, shops and website chat work. Facebook and Instagram need step 3.

### 3. Meta app
1. At developers.facebook.com create an app (type **Business**) owned by the business portfolio.
2. Add the products **Messenger**, **Instagram**, **Webhooks** and **Facebook Login for Business**.
3. Webhooks, callback URL: `https://YOUR-APP/api/webhooks/meta`. Verify token: the value of `META_VERIFY_TOKEN`.
   - Object **Page**: subscribe to `messages`, `messaging_postbacks`, `message_echoes`, `feed`.
   - Object **Instagram**: subscribe to `messages`, `comments`, `live_comments`.
4. Facebook Login for Business → Settings → Valid OAuth redirect URIs: `https://YOUR-APP/api/meta/callback`.
5. Put the app ID and app secret into `META_APP_ID` and `META_APP_SECRET`.
6. Until App Review is passed, only people added under **App roles** can connect a page. Add the page admins there for the pilot.

Permissions the connect flow asks for: `pages_show_list`, `pages_messaging`, `pages_manage_metadata`,
`pages_read_engagement`, `pages_read_user_content`, `pages_manage_engagement`, `instagram_basic`,
`instagram_manage_messages`, `instagram_manage_comments`, `business_management`.

## Running it on your computer

```
cd platform
cp .env.example .env.local    # fill in the Supabase values
npm install
npm run dev                   # http://localhost:3000
```

## Tests

```
cd platform && npm test          # webhook reading, signatures, reply routing (36 tests)
./tools/test_database.sh         # tables, functions and shop separation on a local Postgres (53 checks)
```

## What has and has not been proven

- **Proven by tests:** webhook parsing for all four kinds of activity, signature checks, which Graph
  API call each reply makes, the database functions, and that one shop cannot read another's data.
- **Checked by rendering the screens** (desktop and phone) against sample data: inbox, thread, comment
  replies, channels page, chat button and chat window.
- **Not yet run against live services:** the app talking to a real Supabase project, and the Meta
  connect flow, live webhooks and live sends. These need the Supabase project and the Meta app to exist.
