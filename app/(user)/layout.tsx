/** @format */

import { redirect } from "next/navigation";
import DashboardNav from "@/features/dashboard/layouts/nav";
import { requireUser } from "@/lib/session";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();

  if (!user.onboardingComplete) {
    redirect("/setup");
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <DashboardNav />
      <main className="max-w-6xl mx-auto px-3 py-8">{children}</main>
    </div>
  );
}
