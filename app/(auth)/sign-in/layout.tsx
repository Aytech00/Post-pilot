/** @format */

import DashboardNav from "@/features/dashboard/layouts/nav";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <main className="max-w-6xl mx-auto px-6 py-12">{children}</main>
    </div>
  );
}
