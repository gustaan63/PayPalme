"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, ArrowLeftRight, History, Bell, Settings } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

const items = [
  { href: "/", label: "Home", icon: Home },
  { href: "/transfer", label: "Transfer", icon: ArrowLeftRight },
  { href: "/history", label: "History", icon: History },
  { href: "/alerts", label: "Alerts", icon: Bell },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function BottomNav() {
  const pathname = usePathname();
  const { unreadNotificationCount } = useAuth();

  return (
    <nav className="fixed inset-x-0 bottom-4 z-50 mx-auto w-[calc(100%-2rem)] max-w-md">
      <ul className="flex items-center justify-between rounded-full border border-white/10 bg-[#1a1a1a] p-1.5 shadow-xl">
        {items.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                className={`flex flex-col items-center gap-1 rounded-full py-2 text-[11px] font-medium text-white transition-colors ${
                  active ? "bg-[#3d3d3d]" : "hover:bg-white/5"
                }`}
              >
                <span className="relative">
                  <Icon size={22} strokeWidth={1.8} />
                  {href === "/alerts" && unreadNotificationCount > 0 && (
                    <span className="absolute -right-2 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white">
                      {unreadNotificationCount > 99 ? "99+" : unreadNotificationCount}
                    </span>
                  )}
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
