/** @format */

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";

export default async function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();

  if (user.onboardingComplete) {
    redirect("/dashboard");
  }

  return <>{children}</>;
}
