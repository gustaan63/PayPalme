# API

## Local setup

1. Copy `.env.example` to `.env` and set `DATABASE_URL`, a long random
   `JWT_SECRET`, and the email that should receive the admin role in
   `ADMIN_EMAIL`.
2. Install dependencies with `npm install`.
3. Generate the Prisma client and apply migrations to your development
   database:

   ```sh
   npx prisma generate
   npx prisma migrate dev
   ```

4. Start the API with `npm run dev`.

The configured admin email is promoted to the `ADMIN` role when that account
signs up or next logs in. Configure it before creating the admin account. Public
signup cannot assign an admin role.

This is a demo ledger: regular signups start with a $0 balance. The configured
admin receives a one-time $100,000.00 balance. Existing admin accounts receive
that balance the first time they Log In after the migration; sign out and back
in after applying it. A database marker prevents later logins from funding the
wallet again. Transfers move integer cents between wallets and do not
move real money.

Admins can search for an account by email and place or remove an account hold.
Held users can still Log In and view the app, but outgoing transfers are
blocked. The hold notice is shown across authenticated app pages and includes
the admin's optional message.

Admins can also add a chosen amount of demo balance to their own wallet from
the admin controls. Each top-up is recorded in transaction history. Top-ups
are demo ledger entries and do not represent real money.

Admins can configure public crypto receiving addresses by asset and network.
Users can submit the amount and transaction ID for a deposit request, which
remains pending for manual review. These addresses can receive real,
irreversible transfers; never enter wallet seed phrases or private keys. Admins
must verify each transaction independently on the correct network and manually
enter the account-currency amount to credit. The app does not verify on-chain
payments or calculate exchange rates. Confirmed credits are recorded in the
wallet and transaction history.

The client also needs `NEXT_PUBLIC_API_URL=http://localhost:5000` in its
environment (see `client/.env.example`).

Transfers between different wallet currencies use a fixed 1:1 demo conversion:
the numeric amount debited from the sender is the numeric amount credited to
the recipient in their currency. No live rate or fee is applied. Transfers
involving JPY require a whole-number amount and are rejected rather than
silently rounded. Transaction history stores the sender and recipient amounts
and currencies separately.

Users may change their wallet currency at any time. The numeric balance stays
unchanged under the same 1:1 demo rule, and historical transactions retain
their original currencies. Changing to JPY is rejected if the current balance
contains a fractional JPY unit; the app never silently rounds a wallet balance.

The Alerts page stores notifications for profile and profile-photo changes,
sent and received transfers, demo wallet top-ups, and crypto deposit submission
or review. Unread alerts are counted in the navigation and can be marked read.
