"use client";

import { useEffect, useState } from "react";
import { ApiError, apiRequest } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import { useAuth } from "@/components/AuthProvider";

type Transaction = {
  id: string;
  amount: number;
  currency: string;
  receiverAmount: number;
  receiverCurrency: string;
  type: "TRANSFER" | "TOP_UP" | "CRYPTO_DEPOSIT";
  note: string | null;
  status: string;
  createdAt: string;
  senderId: string;
  receiverId: string;
  sender: { id: string; name: string; email: string };
  receiver: { id: string; name: string; email: string };
};

export default function HistoryPage() {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<Transaction[]>("/transfers")
      .then((result) => {
        if (active) setTransactions(result);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof ApiError || cause instanceof Error
              ? cause.message
              : "Could not load transaction history",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">History</h1>
        <p className="mt-1 text-sm text-gray-500">
          Your latest sent and received transfers
        </p>
      </header>

      {loading && <p className="text-sm text-gray-500">Loading history…</p>}
      {error && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-red-700">
          {error}
        </p>
      )}
      {!loading && !error && transactions.length === 0 && (
        <div className="rounded-3xl bg-white p-5 text-center shadow-sm">
          <p className="font-semibold">No transfers yet</p>
          <p className="mt-1 text-sm text-gray-500">
            Completed transfers will appear here.
          </p>
        </div>
      )}

      <ul className="space-y-3">
        {transactions.map((transaction) => {
          const topUp = transaction.type === "TOP_UP";
          const cryptoDeposit = transaction.type === "CRYPTO_DEPOSIT";
          const sent = !topUp && !cryptoDeposit && transaction.senderId === user.id;
          const otherParty = sent ? transaction.receiver : transaction.sender;
          const displayedAmount = sent
            ? transaction.amount
            : transaction.receiverAmount;
          const displayedCurrency = sent
            ? transaction.currency
            : transaction.receiverCurrency;
          return (
            <li
              key={transaction.id}
              className="flex items-center justify-between gap-3 rounded-3xl bg-white p-4 shadow-sm"
            >
              <div className="min-w-0">
                <p className="font-semibold">
                  {topUp
                    ? "Balance transfer"
                    : cryptoDeposit
                      ? "Crypto deposit confirmed"
                      : `${sent ? "Sent to" : "Received from"} ${otherParty.name}`}
                </p>
                {!topUp && !cryptoDeposit && (
                  <p className="truncate text-sm text-gray-500">
                    {otherParty.email}
                  </p>
                )}
                {!topUp && transaction.note && (
                  <p className="mt-1 truncate text-sm text-gray-600">
                    {transaction.note}
                  </p>
                )}
                <p className="mt-1 text-xs text-gray-400">
                  {new Date(transaction.createdAt).toLocaleString()}
                </p>
              </div>
              <p
                className={`shrink-0 font-bold ${
                  sent ? "text-gray-900" : "text-green-700"
                }`}
              >
                {sent ? "−" : "+"}
                {formatMoney(displayedAmount / 100, displayedCurrency)}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
