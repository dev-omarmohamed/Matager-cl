"use client";

import { AuthRouteGate } from "@/components/auth/AuthRouteGate";

export default function RegisterPage() {
  return <AuthRouteGate mode="signup" />;
}
