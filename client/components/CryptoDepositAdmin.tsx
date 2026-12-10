"use client";

import { FormEvent, useEffect, useState } from "react";
import { ApiError, apiRequest } from "@/lib/api";
import { formatMoney, parseMoneyToMinorUnits } from "@/lib/format";

type CryptoAddress = {
  id: string;
  asset: string;
  network: string;
  address: string;
  enabled: boolean;
};

type CryptoDeposit = {
  id: string;
  asset: string;
  network: string;
  depositAddress: string;
  amount: string;
  transactionHash: string;
  status: "PENDING" | "CONFIRMED" | "REJECTED";
  creditedAmount: number | null;
  creditedCurrency: string | null;
  createdAt: string;
  reviewedAt: string | null;
  user: {
    id: string;
    name: string;
    email: string;
    wallet: { currency: string } | null;
  };
};

const inputClass =
  "w-full rounded-2xl border border-gray-200 bg-white px-5 py-4 text-base shadow-sm outline-none focus:border-navy focus:ring-2 focus:ring-navy/20";

export default function CryptoDepositAdmin() {
  const [addresses, setAddresses] = useState<CryptoAddress[]>([]);
  const [deposits, setDeposits] = useState<CryptoDeposit[]>([]);
  const [asset, setAsset] = useState("");
  const [network, setNetwork] = useState("");
  const [address, setAddress] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [creditAmounts, setCreditAmounts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadData() {
    const [availableAddresses, depositRequests] = await Promise.all([
      apiRequest<CryptoAddress[]>("/admin/crypto/addresses"),
      apiRequest<CryptoDeposit[]>("/admin/crypto/deposits"),
    ]);
    setAddresses(availableAddresses);
    setDeposits(depositRequests);
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<CryptoAddress[]>("/admin/crypto/addresses"),
      apiRequest<CryptoDeposit[]>("/admin/crypto/deposits"),
    ])
      .then(([availableAddresses, depositRequests]) => {
        if (!active) return;
        setAddresses(availableAddresses);
        setDeposits(depositRequests);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load crypto deposit settings",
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

  function resetAddressForm() {
    setAsset("");
    setNetwork("");
    setAddress("");
    setEnabled(true);
    setEditingId(null);
  }

  function editAddress(item: CryptoAddress) {
    setAsset(item.asset);
    setNetwork(item.network);
    setAddress(item.address);
    setEnabled(item.enabled);
    setEditingId(item.id);
    setError(null);
    setNotice(null);
  }

  async function saveAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await apiRequest<CryptoAddress>(
        editingId
          ? `/admin/crypto/addresses/${encodeURIComponent(editingId)}`
          : "/admin/crypto/addresses",
        {
          method: editingId ? "PATCH" : "POST",
          body: JSON.stringify({ asset, network, address, enabled }),
        },
      );
      resetAddressForm();
      setNotice("Crypto deposit address saved.");
      try {
        await loadData();
      } catch {
        setError("Address saved, but the address list could not refresh.");
      }
    } catch (cause) {
      setError(
        cause instanceof ApiError || cause instanceof Error
          ? cause.message
          : "Could not save crypto deposit address",
      );
    } finally {
      setSaving(false);
    }
  }

  async function rejectDeposit(id: string) {
    setError(null);
    setNotice(null);
    setRejectingId(id);
    try {
      await apiRequest(`/admin/crypto/deposits/${encodeURIComponent(id)}/reject`, {
        method: "PATCH",
      });
      setNotice("Deposit request rejected.");
      try {
        await loadData();
      } catch {
        setError("Request rejected, but the request list could not refresh.");
      }
    } catch (cause) {
      setError(
        cause instanceof ApiError || cause instanceof Error
          ? cause.message
          : "Could not reject deposit request",
      );
    } finally {
      setRejectingId(null);
    }
  }

  async function confirmDeposit(deposit: CryptoDeposit) {
    setError(null);
    setNotice(null);
    const creditAmount = parseMoneyToMinorUnits(
      creditAmounts[deposit.id] ?? "",
      deposit.user.wallet?.currency ?? "USD",
    );
    if (creditAmount === null) {
      setError("Enter the amount to credit in the user's account currency.");
      return;
    }

    setConfirmingId(deposit.id);
    try {
      const result = await apiRequest<{
        creditedAmount: number;
        creditedCurrency: string;
      }>(`/admin/crypto/deposits/${encodeURIComponent(deposit.id)}/confirm`, {
        method: "PATCH",
        body: JSON.stringify({ creditAmount }),
      });
      setCreditAmounts((current) => ({ ...current, [deposit.id]: "" }));
      setNotice(
        `${formatMoney(result.creditedAmount / 100, result.creditedCurrency)} was credited to ${deposit.user.name}'s account.`,
      );
      try {
        await loadData();
      } catch {
        setError("Deposit was credited, but the request list could not refresh.");
      }
    } catch (cause) {
      setError(
        cause instanceof ApiError || cause instanceof Error
          ? cause.message
          : "Could not confirm deposit",
      );
    } finally {
      setConfirmingId(null);
    }
  }

  return (
    <section className="space-y-4">
      <header>
        <h2 className="text-xl font-bold">Crypto deposits</h2>
        <p className="mt-1 text-sm text-gray-500">
          Configure public receiving addresses and review submitted transaction IDs.
        </p>
      </header>

      <form onSubmit={saveAddress} className="space-y-4 rounded-3xl bg-white p-5 shadow-sm">
        <h3 className="font-bold">
          {editingId ? "Update deposit address" : "Add deposit address"}
        </h3>
        <div>
          <label htmlFor="crypto-asset" className="mb-2 block font-semibold">
            Asset code
          </label>
          <input
            id="crypto-asset"
            className={inputClass}
            required
            minLength={2}
            maxLength={12}
            pattern="[A-Za-z0-9]{2,12}"
            value={asset}
            onChange={(event) => setAsset(event.target.value.toUpperCase())}
            placeholder="BTC, ETH, USDT"
          />
        </div>
        <div>
          <label htmlFor="crypto-network" className="mb-2 block font-semibold">
            Exact network
          </label>
          <input
            id="crypto-network"
            className={inputClass}
            required
            minLength={2}
            maxLength={80}
            value={network}
            onChange={(event) => setNetwork(event.target.value)}
            placeholder="Enter the specific network"
          />
        </div>
        <div>
          <label htmlFor="crypto-address" className="mb-2 block font-semibold">
            Public receiving address
          </label>
          <textarea
            id="crypto-address"
            className={inputClass}
            required
            minLength={8}
            maxLength={250}
            rows={3}
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="Public address only — never enter a seed phrase or private key"
          />
        </div>
        <label className="flex items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
            className="h-5 w-5 accent-[#14256f]"
          />
          Make this deposit method available to users
        </label>
        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-full bg-navy py-3 font-semibold text-white disabled:opacity-60"
          >
            {saving ? "Saving…" : editingId ? "Update address" : "Add address"}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetAddressForm}
              className="rounded-full border border-gray-200 px-5 py-3 font-semibold"
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <section className="space-y-3 rounded-3xl bg-white p-5 shadow-sm">
        <h3 className="font-bold">Configured addresses</h3>
        {loading && <p className="text-sm text-gray-500">Loading…</p>}
        {!loading && addresses.length === 0 && (
          <p className="text-sm text-gray-500">No receiving addresses configured.</p>
        )}
        {addresses.map((item) => (
          <article key={item.id} className="space-y-2 rounded-2xl bg-gray-50 p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold">
                  {item.asset} · {item.network}
                </p>
                <p className="mt-1 break-all font-mono text-xs text-gray-600">
                  {item.address}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                  item.enabled
                    ? "bg-green-100 text-green-800"
                    : "bg-gray-200 text-gray-700"
                }`}
              >
                {item.enabled ? "Active" : "Disabled"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => editAddress(item)}
              className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy shadow-sm"
            >
              Edit
            </button>
          </article>
        ))}
      </section>

      <section className="space-y-3 rounded-3xl bg-white p-5 shadow-sm">
        <div>
          <h3 className="font-bold">Deposit requests</h3>
          <p className="mt-1 text-xs leading-5 text-amber-900">
            Check each transaction ID independently on the correct network before
            confirming a payment. On confirmation, enter the amount to credit in
            the user&apos;s account currency; the app does not calculate an exchange
            rate.
          </p>
        </div>
        {loading && <p className="text-sm text-gray-500">Loading…</p>}
        {!loading && deposits.length === 0 && (
          <p className="text-sm text-gray-500">No deposit requests yet.</p>
        )}
        {deposits.map((deposit) => (
          <article key={deposit.id} className="space-y-2 rounded-2xl bg-gray-50 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold">
                  {deposit.user.name} · {deposit.amount} {deposit.asset}
                </p>
                <p className="break-all text-xs text-gray-500">
                  {deposit.user.email}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                  deposit.status === "PENDING"
                    ? "bg-amber-100 text-amber-900"
                    : deposit.status === "CONFIRMED"
                      ? "bg-green-100 text-green-800"
                      : "bg-red-100 text-red-800"
                }`}
              >
                {deposit.status === "PENDING"
                  ? "Pending"
                  : deposit.status === "CONFIRMED"
                    ? "Confirmed"
                    : "Rejected"}
              </span>
            </div>
            <p className="text-xs text-gray-600">Network: {deposit.network}</p>
            <p className="break-all font-mono text-xs text-gray-600">
              Address: {deposit.depositAddress}
            </p>
            <p className="break-all font-mono text-xs text-gray-600">
              Transaction ID: {deposit.transactionHash}
            </p>
            <p className="text-xs text-gray-400">
              Submitted {new Date(deposit.createdAt).toLocaleString()}
            </p>
            {deposit.status === "CONFIRMED" &&
              deposit.creditedAmount !== null &&
              deposit.creditedCurrency && (
                <p className="text-sm font-semibold text-green-800">
                  Credited{" "}
                  {formatMoney(
                    deposit.creditedAmount / 100,
                    deposit.creditedCurrency,
                  )}
                </p>
              )}
            {deposit.status === "PENDING" && (
              <div className="space-y-3 border-t border-gray-200 pt-3">
                <label
                  htmlFor={`deposit-credit-${deposit.id}`}
                  className="block text-sm font-semibold"
                >
                  Amount to credit (
                  {deposit.user.wallet?.currency ?? "wallet currency"})
                </label>
                <input
                  id={`deposit-credit-${deposit.id}`}
                  className={inputClass}
                  type="number"
                  min="0.01"
                  step={deposit.user.wallet?.currency === "JPY" ? "1" : "0.01"}
                  required
                  value={creditAmounts[deposit.id] ?? ""}
                  onChange={(event) =>
                    setCreditAmounts((current) => ({
                      ...current,
                      [deposit.id]: event.target.value,
                    }))
                  }
                  placeholder="0.00"
                />
                <p className="text-xs leading-5 text-amber-900">
                  Verify the transaction ID, network, destination, amount, and
                  confirmations yourself before crediting.
                </p>
                <div className="flex gap-3">
                  <button
                    type="button"
                    disabled={confirmingId === deposit.id || !deposit.user.wallet}
                    onClick={() => void confirmDeposit(deposit)}
                    className="flex-1 rounded-full bg-green-700 py-3 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {confirmingId === deposit.id
                      ? "Crediting…"
                      : "Confirm and credit"}
                  </button>
                  <button
                    type="button"
                    disabled={
                      rejectingId === deposit.id || confirmingId === deposit.id
                    }
                    onClick={() => void rejectDeposit(deposit.id)}
                    className="rounded-full bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 disabled:opacity-60"
                  >
                    {rejectingId === deposit.id ? "Rejecting…" : "Reject"}
                  </button>
                </div>
              </div>
            )}
          </article>
        ))}
      </section>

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
    </section>
  );
}
