/** @format */
"use server"
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";

export const getSession = cache(async () => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  return session;
});

export const requireAuth = cache(async () => {
  const session = await getSession();

  if (!session) {
    redirect("/sign-in");
  }

  return session;
});

export const getUser = cache(async () => {
  const session = await getSession();
  return session?.user ?? null;
});

export const requireUser = cache(async () => {
  const session = await requireAuth();
  return session.user;
});
