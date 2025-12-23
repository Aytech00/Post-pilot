/** @format */

"use client";

import React, { useMemo, useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Settings, Menu, X, LogOut } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import Image from "next/image";
import { requireUser } from "@/lib/session";
type NavItem = {
  label: string;
  href: string;
};

export default function DashboardNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);


 
  
   const { 
        data: session, 
        isPending,
        error, 
        refetch 
    } = authClient.useSession() 

 
  
    const router = useRouter();

  const navItems: NavItem[] = useMemo(
    () => [
      { label: "Overview", href: "/dashboard" },
      { label: "Calendar", href: "/dashboard/calendar" },
      { label: "Queue", href: "/dashboard/queue" },
      { label: "Style Guide", href: "/dashboard/style-guide" },
      { label: "Integrations", href: "/dashboard/integrations" },
    ],
    []
  );

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard";
    return pathname === href || pathname.startsWith(href + "/");
  };

  const handleLogout = async () => {
    await authClient.signOut();
    setDropdownOpen(false);
    router.push("/sign-in");
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <nav className="bg-white border-b border-gray-200 sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-4 sm:px-3 py-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 sm:gap-8 min-w-0">
            <Link
              href="/dashboard"
              className="shrink-0"
              onClick={() => setOpen(false)}
            >
              <span className="text-4xl font-bold text-purple-600">
                PostPilot
              </span>
            </Link>

            <div className="hidden md:flex items-center gap-2 bg-gray-100 p-1">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-5 py-2 text-sm font-medium transition-all ${
                    isActive(item.href)
                      ? "bg-white text-purple-600 shadow-sm"
                      : "text-gray-600 hover:text-gray-900"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-3">
            <Link
              href="/dashboard/profile"
              className="p-2 hover:bg-gray-100 transition-all"
              aria-label="Settings"
              title="Settings"
              onClick={() => setOpen(false)}
            >
              <Settings className="w-5 h-5 text-gray-600" />
            </Link>

            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                className="flex items-center gap-2 p-2 cursor-pointer transition-all"
                onClick={() => setDropdownOpen(!dropdownOpen)}
                aria-label="User menu"
              >
                {session?.user.image ? (
                  <Image
                    src={session.user.image}
                    alt={session.user.name || "User"}
                    width={32}
                    height={32}
                    className="w-8 h-8 object-cover"
                    unoptimized
                  />
                ) : (
                  <div className="w-8 h-8 bg-purple-600 flex items-center justify-center text-white font-medium">
                    {session?.user.name?.charAt(0).toUpperCase() || "U"}
                  </div>
                )}
              </button>
              {dropdownOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white border border-gray-200 shadow-lg">
                  <div className="px-4 py-3 border-b border-gray-200">
                    <p className="text-sm font-medium text-gray-900">
                      {session?.user.name}
                    </p>
                    <p className="text-sm text-gray-500 truncate">
                      {session?.user.email}
                    </p>
                  </div>
                  <button
                    onClick={handleLogout}
                    className="w-full flex cursor-pointer items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-all"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Log out</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              className="md:hidden p-2 hover:bg-gray-100 transition-all"
              onClick={() => setOpen((v) => !v)}
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
            >
              {open ? (
                <X className="w-5 h-5 text-gray-700" />
              ) : (
                <Menu className="w-5 h-5 text-gray-700" />
              )}
            </button>
          </div>
        </div>

        <div
          className={`md:hidden overflow-hidden transition-all ${
            open ? "max-h-96 mt-4" : "max-h-0"
          }`}
        >
          <div className="bg-gray-50 border border-gray-200 p-2">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`block px-4 py-3 text-sm font-medium transition-all ${
                  isActive(item.href)
                    ? "bg-white text-purple-600 shadow-sm"
                    : "text-gray-700 hover:bg-white"
                }`}
              >
                {item.label}
              </Link>
            ))}

            <div className="h-px bg-gray-200 my-2" />

            <Link
              href="/dashboard/profile"
              onClick={() => setOpen(false)}
              className={`block px-4 py-3 text-sm font-medium transition-all ${
                isActive("/dashboard/settings")
                  ? "bg-white text-purple-600 shadow-sm"
                  : "text-gray-700 hover:bg-white"
              }`}
            >
              Settings
            </Link>
          </div>
        </div>
      </div>
    </nav>
  );
}
