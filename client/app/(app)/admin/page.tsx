"use client";

import { FormEvent, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import CryptoDepositAdmin from "@/components/CryptoDepositAdmin";
import { ApiError, apiRequest } from "@/lib/api";
import { formatMoney, parseMoneyToMinorUnits } from "@/lib/format";

type AdminAccount = {
  id: string;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
  onHold: boolean;
  holdMessage: string | null;
  wallet: { balance: number; currency: string } | null;
};

type TopUpTransaction = {
  id: string;
  amount: number;
  currency: string;
};

const inputClass =
  "w-full rounded-2xl border border-gray-200 bg-white px-5 py-4 text-base shadow-sm outline-none focus:border-navy focus:ring-2 focus:ring-navy/20";

export default function AdminPage() {
  const { user, refreshUser } = useAuth();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [topUpAmount, setTopUpAmount] = useState("");
  const [account, setAccount] = useState<AdminAccount | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [topUpSaving, setTopUpSaving] = useState(false);

  if (user.role !== "ADMIN") {
    return (
      <section className="rounded-3xl bg-white p-5 shadow-sm">
        <h1 className="text-2xl font-bold">Admin access required</h1>
        <p className="mt-2 text-gray-600">
          This page is only available to the configured administrator.
        </p>
      </section>
    );
  }

  async function findAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAccount(null);
    setError(null);
    setNotice(null);
    setSearching(true);
    try {
      const result = await apiRequest<AdminAccount>(
        `/admin/users?email=${encodeURIComponent(email)}`,
      );
      setAccount(result);
      setMessage(result.holdMessage ?? "");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not find that account",
      );
    } finally {
      setSearching(false);
    }
  }

  async function updateHold() {
    if (!account) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const updated = await apiRequest<AdminAccount>(
        `/admin/users/${encodeURIComponent(account.id)}/hold`,
        {
          method: "PATCH",
          body: JSON.stringify({
            onHold: !account.onHold,
            message,
          }),
        },
      );
      setAccount(updated);
      setMessage(updated.holdMessage ?? "");
      setNotice(
        updated.onHold
          ? `${updated.name}'s account is now on hold.`
          : `${updated.name}'s account hold has been removed.`,
      );
      if (updated.id === user.id) await refreshUser();
    } catch (cause) {
      setError(
        cause instanceof ApiError || cause instanceof Error
          ? cause.message
          : "Could not update the account hold",
      );
    } finally {
      setSaving(false);
    }
  }

  async function topUpAdminWallet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const amount = parseMoneyToMinorUnits(
      topUpAmount,
      user.wallet?.currency ?? "USD",
    );
    if (amount === null) {
      setError(
        user.wallet?.currency === "JPY"
          ? "Enter a whole-number top-up amount"
          : "Enter an amount greater than zero with no more than 2 decimals",
      );
      return;
    }

    setTopUpSaving(true);
    try {
      const transaction = await apiRequest<TopUpTransaction>(
        "/admin/wallet/top-up",
        {
          method: "POST",
          body: JSON.stringify({ amount }),
        },
      );
      setTopUpAmount("");
      setNotice(
        `${formatMoney(transaction.amount / 100, transaction.currency)} was added to your demo wallet.`,
      );
      try {
        await refreshUser();
      } catch {
        setError("Top-up succeeded, but the balance could not refresh. Reload the page to see it.");
      }
    } catch (cause) {
      setError(
        cause instanceof ApiError || cause instanceof Error
          ? cause.message
          : "Could not top up the admin wallet",
      );
    } finally {
      setTopUpSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Admin account controls</h1>
        <p className="mt-1 text-sm text-gray-500">
          Top up your demo wallet or manage a user account.
        </p>
      </header>

      <form
        onSubmit={topUpAdminWallet}
        className="space-y-4 rounded-3xl bg-white p-5 shadow-sm"
      >
        <div>
          <h2 className="text-lg font-bold">Top up your admin wallet</h2>
          <p className="mt-1 text-sm text-gray-500">
            Current balance:{" "}
            <span className="font-semibold text-gray-900">
              {formatMoney(
                (user.wallet?.balance ?? 0) / 100,
                user.wallet?.currency ?? "USD",
              )}
            </span>
          </p>
        </div>
        <div>
          <label htmlFor="admin-top-up" className="mb-2 block font-semibold">
            Amount ({user.wallet?.currency ?? "USD"})
          </label>
          <input
            id="admin-top-up"
            className={inputClass}
            type="number"
            min="0.01"
            step={user.wallet?.currency === "JPY" ? "1" : "0.01"}
            required
            value={topUpAmount}
            onChange={(event) => setTopUpAmount(event.target.value)}
            placeholder="0.00"
          />
        </div>
        <button
          type="submit"
          disabled={topUpSaving}
          className="w-full rounded-full bg-navy py-4 text-lg font-semibold text-white disabled:opacity-60"
        >
          {topUpSaving ? "Adding demo balance…" : "Add demo balance"}
        </button>
        <p className="text-xs text-gray-500">
          This creates demo ledger balance only; it does not add real money.
        </p>
      </form>

      <form
        onSubmit={findAccount}
        className="space-y-4 rounded-3xl bg-white p-5 shadow-sm"
      >
        <div>
          <label htmlFor="account-email" className="mb-2 block font-semibold">
            Account email
          </label>
          <input
            id="account-email"
            className={inputClass}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@example.com"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="w-full rounded-full bg-navy py-3 font-semibold text-white disabled:opacity-60"
        >
          {searching ? "Searching…" : "Find account"}
        </button>
      </form>

      {account && (
        <section className="space-y-4 rounded-3xl bg-white p-5 shadow-sm">
          <div>
            <p className="text-lg font-bold">{account.name}</p>
            <p className="text-sm text-gray-500">{account.email}</p>
            <p className="mt-2 text-sm text-gray-600">
              {account.role === "ADMIN" ? "Admin account" : "User account"}
              {" · "}
              Balance:{" "}
              {formatMoney(
                (account.wallet?.balance ?? 0) / 100,
                account.wallet?.currency ?? "USD",
              )}
            </p>
            <p
              className={`mt-2 text-sm font-semibold ${
                account.onHold ? "text-red-700" : "text-green-700"
              }`}
            >
              {account.onHold ? "Account on hold" : "Account active"}
            </p>
          </div>

          {!account.onHold && (
            <div>
              <label htmlFor="hold-message" className="mb-2 block font-semibold">
                Notice shown to the user (optional)
              </label>
              <textarea
                id="hold-message"
                className={inputClass}
                rows={3}
                maxLength={250}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="You can't send money while this hold is active. Contact support for help."
              />
            </div>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={() => void updateHold()}
            className={`w-full rounded-full py-4 text-lg font-semibold text-white disabled:opacity-60 ${
              account.onHold ? "bg-green-700" : "bg-red-800"
            }`}
          >
            {saving
              ? "Updating…"
              : account.onHold
                ? "Remove account hold"
                : "Place account on hold"}
          </button>
        </section>
      )}

      {notice && (
        <p role="status" className="rounded-2xl bg-green-50 p-4 text-green-800">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-700">
          {error}
        </p>
      )}

      <CryptoDepositAdmin />
    </div>
  );
}
