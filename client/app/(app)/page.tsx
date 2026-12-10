"use client";

import Link from "next/link";
import {
  Bell,
  Landmark,
  ArrowRight,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Coins,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import ProfileAvatar from "@/components/ProfileAvatar";
import { formatMoney } from "@/lib/format";

function ProgressRing({ value }: { value: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <svg
      width="56"
      height="56"
      viewBox="0 0 56 56"
      className="shrink-0 -rotate-90"
    >
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        stroke="#d4e6fa"
        strokeWidth="5"
      />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        stroke="#2c6fc4"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - value)}
      />
    </svg>
  );
}

export default function HomePage() {
  const { user, profileImage } = useAuth();
  const currency = user.wallet?.currency ?? "USD";
  const balance = user.wallet?.balance ?? 0;

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <Link
          href="/settings"
          className="flex h-14 w-14 items-center justify-center rounded-full"
          aria-label="Open profile settings"
        >
          <ProfileAvatar
            name={user.name}
            profileImage={profileImage}
            className="h-full w-full text-lg"
          />
        </Link>
        <span className="text-xl font-extrabold tracking-tight text-navy"></span>
        <Link
          href="/alerts"
          className="relative flex h-14 w-14 items-center justify-center rounded-full bg-white shadow-sm"
          aria-label="Alerts"
        >
          <Bell size={24} />
        </Link>
      </header>

      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-white p-4 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-pale text-navy">
            <Landmark size={22} />
          </div>
          <p className="mt-4 text-sm text-gray-500">PayPal balance</p>
          <p className="mt-1 whitespace-nowrap text-xl font-bold tracking-tight">
            {formatMoney(0, currency)}
          </p>
        </div>

        <div className="rounded-3xl bg-white p-4 shadow-sm">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-pale text-navy">
            <Landmark size={22} />
          </div>
          <p className="mt-4 text-sm text-gray-500">Money on Hold</p>
          <p className="mt-1 whitespace-nowrap text-xl font-bold tracking-tight">
            {formatMoney(balance / 100, currency)}
          </p>
          <Link
            href="/transfer"
            className="mt-4 inline-block text-base font-semibold text-link"
          >
            Transfer
          </Link>
        </div>
      </section>

      <Link
        href="/settings"
        className="flex items-center gap-4 rounded-3xl bg-white p-4 shadow-sm"
      >
        <ProgressRing value={1} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold">{user.name}</p>
          <p className="truncate text-sm text-gray-500">
            {user.role === "ADMIN" ? "Admin account" : "Manage your account"}
          </p>
        </div>
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-100">
          <ArrowRight size={20} />
        </span>
      </Link>

      {user.role === "ADMIN" && (
        <Link
          href="/admin"
          className="flex items-center gap-3 rounded-3xl bg-white p-4 font-semibold text-navy shadow-sm"
        >
          <ShieldCheck size={22} />
          Admin account controls
          <ArrowRight className="ml-auto" size={20} />
        </Link>
      )}

      <section className="rounded-3xl bg-white p-5 shadow-sm">
        <h2 className="text-xl font-semibold">Send money</h2>
        <div className="mt-5 flex gap-6">
          <Link href="/transfer" className="flex flex-col items-center gap-2">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-pale text-navy">
              <Plus size={28} />
            </span>
            <span className="text-sm">New</span>
          </Link>
          <Link href="/transfer" className="flex flex-col items-center gap-2">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-pale text-navy">
              <Search size={26} />
            </span>
            <span className="text-sm">Find by email</span>
          </Link>
          <Link href="/crypto" className="flex flex-col items-center gap-2">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-pale text-navy">
              <Coins size={26} />
            </span>
            <span className="text-sm">Crypto</span>
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <Link
            href="/transfer"
            className="flex items-center justify-center gap-2 rounded-full bg-navy py-4 text-lg font-semibold text-white"
          >
            <Send size={20} />
            Send
          </Link>
          <Link
            href="/history"
            className="flex items-center justify-center rounded-full bg-navy py-4 text-lg font-semibold text-white"
          >
            History
          </Link>
        </div>
      </section>
    </div>
  );
}
