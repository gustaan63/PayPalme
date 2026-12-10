"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ApiError, apiRequest } from "@/lib/api";
import { formatMoney, parseMoneyToMinorUnits } from "@/lib/format";
import { useAuth } from "@/components/AuthProvider";

type Recipient = {
  id: string;
  name: string;
  email: string;
  wallet: { currency: string };
};

type Transfer = {
  id: string;
  amount: number;
  currency: string;
  receiverAmount: number;
  receiverCurrency: string;
};

const inputClass =
  "w-full rounded-2xl border border-gray-200 bg-white px-5 py-4 text-base shadow-sm outline-none focus:border-navy focus:ring-2 focus:ring-navy/20";

export default function TransferPage() {
  const { user, refreshUser } = useAuth();
  const [email, setEmail] = useState("");
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [sending, setSending] = useState(false);

  const currency = user.wallet?.currency ?? "USD";

  async function findRecipient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setError(null);
    setRecipient(null);
    setSearching(true);
    try {
      const result = await apiRequest<Recipient>(
        `/users/lookup?email=${encodeURIComponent(email)}`,
      );
      setRecipient(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not find account");
    } finally {
      setSearching(false);
    }
  }

  async function sendTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    setError(null);
    if (!recipient) {
      setError("Find and confirm the recipient before sending");
      return;
    }
    const amountInMinorUnits = parseMoneyToMinorUnits(amount, currency);
    if (amountInMinorUnits === null) {
      setError(
        currency === "JPY"
          ? "Enter a whole-number amount for a JPY wallet"
          : "Enter an amount greater than zero with no more than 2 decimals",
      );
      return;
    }
    if (
      recipient.wallet.currency === "JPY" &&
      amountInMinorUnits % 100 !== 0
    ) {
      setError("Transfers to JPY wallets must be whole-number amounts");
      return;
    }
    if (amountInMinorUnits > (user.wallet?.balance ?? 0)) {
      setError("The amount is greater than your available balance");
      return;
    }

    setSending(true);
    try {
      const transfer = await apiRequest<Transfer>("/transfers", {
        method: "POST",
        body: JSON.stringify({
          recipientEmail: recipient.email,
          amount: amountInMinorUnits,
          note,
        }),
      });
      await refreshUser();
      setAmount("");
      setNote("");
      setMessage(
        `You sent ${formatMoney(transfer.amount / 100, transfer.currency)}. ${recipient.name} receives ${formatMoney(transfer.receiverAmount / 100, transfer.receiverCurrency)}.`,
      );
    } catch (cause) {
      setError(
        cause instanceof ApiError || cause instanceof Error
          ? cause.message
          : "Transfer could not be completed",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Send money</h1>
        <p className="mt-1 text-sm text-gray-500">
          Available balance:{" "}
          <span className="font-semibold text-gray-900">
            {formatMoney((user.wallet?.balance ?? 0) / 100, currency)}
          </span>
        </p>
      </header>

      {user.onHold ? (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-800">
          Transfers are unavailable while your account is on hold.
        </p>
      ) : (
        <>
      <form onSubmit={findRecipient} className="space-y-4 rounded-3xl bg-white p-5 shadow-sm">
        <div>
          <label htmlFor="recipient-email" className="mb-2 block font-semibold">
            Recipient email
          </label>
          <input
            id="recipient-email"
            className={inputClass}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setRecipient(null);
            }}
            placeholder="name@example.com"
          />
        </div>
        <button
          type="submit"
          disabled={searching}
          className="w-full rounded-full border border-navy py-3 font-semibold text-navy disabled:opacity-60"
        >
          {searching ? "Searching…" : "Find recipient"}
        </button>

        {recipient && (
          <div className="rounded-2xl bg-pale/60 p-4">
            <p className="text-sm text-gray-500">Sending to</p>
            <p className="font-semibold">{recipient.name}</p>
            <p className="text-sm text-gray-600">{recipient.email}</p>
            <p className="mt-1 text-xs text-gray-600">
              Their wallet currency: {recipient.wallet.currency}
            </p>
          </div>
        )}
      </form>

      {recipient && (
        <form
          onSubmit={sendTransfer}
          className="space-y-4 rounded-3xl bg-white p-5 shadow-sm"
        >
          <div>
            <label htmlFor="amount" className="mb-2 block font-semibold">
              Amount ({currency})
            </label>
            <input
              id="amount"
              className={inputClass}
              type="number"
              min={currency === "JPY" ? "1" : "0.01"}
              step={currency === "JPY" ? "1" : "0.01"}
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder={currency === "JPY" ? "0" : "0.00"}
            />
            {amount && recipient && (
              <p className="mt-2 text-sm text-gray-600">
                {(() => {
                  const amountInMinorUnits = parseMoneyToMinorUnits(amount, currency);
                  if (amountInMinorUnits === null) {
                    return currency === "JPY"
                      ? "Enter a whole-number amount for JPY."
                      : "Enter a valid amount.";
                  }
                  if (
                    recipient.wallet.currency === "JPY" &&
                    amountInMinorUnits % 100 !== 0
                  ) {
                    return "JPY wallets accept whole-number amounts only.";
                  }
                  return `Recipient receives ${formatMoney(
                    amountInMinorUnits / 100,
                    recipient.wallet.currency,
                  )} .`;
                })()}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="note" className="mb-2 block font-semibold">
              Note (optional)
            </label>
            <input
              id="note"
              className={inputClass}
              maxLength={160}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="What is this for?"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="w-full rounded-full bg-navy py-4 text-lg font-semibold text-white disabled:opacity-60"
          >
            {sending ? "Sending…" : "Confirm and send"}
          </button>
        </form>
      )}

      {message && (
        <p role="status" className="rounded-2xl bg-green-50 p-4 text-green-800">
          {message}{" "}
          <Link href="/history" className="font-semibold underline">
            View history
          </Link>
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-700">
          {error}
        </p>
      )}
        </>
      )}
    </div>
  );
}
