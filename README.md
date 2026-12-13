# AiSalesman

ForgeHype's AI sales agent for social-commerce shops: one AI assistant that answers customers on
Facebook, Instagram, WhatsApp and the website, takes orders in the chat, and hands a chat to the
shop's team when it doesn't know the answer. Built to become a multi-tenant SaaS.

This repository holds two things:

- [`demo/`](demo/): the **clickable demo** (front end only), built on the Power Ladies boutique portal.
- [`platform/`](platform/): the **real product**, starting with the unified inbox for Messenger, Instagram,
  comments and website chat. Setup steps are in [`platform/README.md`](platform/README.md); the database is in [`supabase/`](supabase/).

The planning material lives in the links under [docs](docs/).

## Open the demo

Open `demo/index.html` in a browser. Nothing to install.

Every screen has a **Storefront** button and an **Interfaces ▾** menu to move between:

| Side | Screen | What it shows |
| --- | --- | --- |
| Customer | Storefront | Collection, product page with sizes, bag, checkout |
| Customer | Chat with the assistant | Prices, sizes, photos, voice notes, ordering inside the chat |
| Customer | Order tracking | Status steps that move when the seller updates the order |
| Seller | Overview | Sales, AI results, chats that need you, recent orders |
| Seller | Inbox | All channels, AI handoffs, take over, suggested replies |
| Seller | Orders | Approve, send to courier, hold, cancel, CSV export |
| Seller | AI training | **Enter how the AI answers**: saved replies, shop facts, rules, practice |
| Seller | AI agent | Type or speak a task, confirm, undo |

What you change is kept in that browser. *Interfaces ▾ → Reset demo data* starts over.

## Folders

```
demo/
  index.html
  css/            base.css (original portal styles), app.css (added screens)
  js/             data, AI logic, storefront, customer chat, seller studio (one file per area)
  assets/images/
    brand/        logo
    banners/      storefront banners
    products/     AI-styled product photos, one per product code (A101.webp ... A132.webp)
    shop-photos/  the boutique's own post screenshots ("Shop photo" view)
docs/             how the demo AI decides replies, roadmap, links to the plans and screen designs
tools/            build a single-file copy, image extraction, browser tests
```

## Single-file copy

To share the demo as one file (images inlined, about 9.5 MB):

```
python3 tools/build_single_file.py demo "dist/Power Ladies Demo.html"
```

`dist/` is not committed.

## Tests

```
pip install playwright && playwright install chromium
python3 tools/test_logic.py        # assistant, orders, agent, saved data
python3 tools/screenshot_flows.py  # screenshots of every screen into ./shots
```

## What is simulated

The assistant is rule-based (no AI model yet). Sales figures, courier records, AI credit,
voice-note transcripts, screenshot matching, courier booking and broadcasts are demo data.
The shop's name, address, phone and photos are Power Ladies' own.
