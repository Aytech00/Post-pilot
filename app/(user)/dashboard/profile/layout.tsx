/** @format */
import Link from "next/link";

export default function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-6">
      <aside className="w-full max-w-[280px] shrink-0">
        <div className="bg-white border border-gray-200  p-4 sticky top-6">
          <p className="text-sm font-semibold text-gray-900">Profile</p>
          <p className="text-xs text-gray-500 mt-1">
            Manage your account and settings.
          </p>

          <nav className="mt-4 space-y-1">
            <SidebarLink href="/dashboard/profile">Overview</SidebarLink>
            <SidebarLink href="/dashboard/profile/settings">
              Settings
            </SidebarLink>
            <SidebarLink href="/dashboard/profile/settings/ai">
              AI Config
            </SidebarLink>
            <SidebarLink href="/dashboard/profile/settings/billing">
              Billing
            </SidebarLink>
          </nav>
        </div>
      </aside>

      {/* Content */}
      <main className="flex-1 min-w-0">{children}</main>
    </div>
  );
}

function SidebarLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="block px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 hover:text-gray-900 transition"
    >
      {children}
    </Link>
  );
}
