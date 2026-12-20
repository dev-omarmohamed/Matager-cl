"use client";

import { AuthRouteGate } from "@/components/auth/AuthRouteGate";

export default function LoginPage() {
  return <AuthRouteGate mode="signin" />;
}
