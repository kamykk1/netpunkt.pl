# Project memory

## Product intent & audience

- Cashback & rewards platform (Polish-language UI) where users earn points/cashback from partner transactions, offerwall completions, and internal triggers.
- Features include: contests with loan rankings, games, daily bonus, cashback withdrawal, shop/store integration via postback, coupon synchronization.
- Audience: end users earning rewards; merchants/networks sending server postbacks.

## Brand personality & voice

- Professional, security-conscious tone; user-facing language is Polish.
- Communication is direct and technical when reporting fixes/status.

## Visual design & UX direction

- Stack: Vite + React (JSX), Tailwind CSS, Lucide React icons.
- Aesthetic goal: production-worthy, polished, non-generic (per `.bolt/prompt`).
- No extra UI theme/icon packages beyond Lucide React unless explicitly requested.
- Admin panel organized into tabs; cashback engine tab contains auto-sync card with API/programs section grouping all network token fields.

## Decisions, constraints & rationale

- **Database**: Supabase (inferred from RLS, postbacks, server functions). Security hardened:
  - Contest rankings expose public login/pseudonym only — email PII leak closed.
  - Point-awarding functions restricted to server-only execution (postbacks/triggers); not client-callable.
  - Game & contest functions restricted to authenticated users.
  - Post-audit: all ERROR-level issues resolved; remaining warnings are intentional.
- **Cashback system**: verified functional; tables empty and ready; postback key and redirect/postback functions active.
- **Affiliate network integrations**:
  - **Admitad**: fully automated — fetches all connected programs; no manual ID entry needed.
  - **Awin & TradeDoubler**: partially automated — require manual program ID lists because their APIs don't expose "all my connected shops" in one endpoint.
  - **TradeDoubler tokens**: uses separate tokens per system (API for links/programs, VOUCHERS for coupons). Admin panel now has dedicated fields for both. Vouchers token found in TradeDoubler: Account → Manage tokens → system VOUCHERS.
  - New programs always land as **inactive** in the catalog until manually published, so full automation doesn't flood the visible catalog.
  - Coupons from TradeDoubler appear as "Do zatwierdzenia" (pending approval) after sync with valid VOUCHERS token.
- **Admin panel token fields location**: Cashback engine tab → "Auto-synchronizacja sklepów i kuponów" card → "Dane API i programy" section. Contains: Admitad, MyLead, Awin, TradeDoubler (API + VOUCHERS).
- **Deploy**: site builds without errors and is published/live; migrations applied to database.

## Open questions & assumptions

- Pending user decision: automate Awin & TradeDoubler program-list fetching (user asked; assistant proposed, awaiting confirmation).
- Proposed next step (not yet confirmed): CSV import for partner-network transactions that don't send postbacks.
- Assumed Supabase as backend based on RLS/server-function patterns; confirm if different.
- Assumption: public login/pseudonym field exists and is populated for all users (needed for ranking display).