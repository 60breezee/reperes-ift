"use client";

import { useRouter } from "next/navigation";
import { AdminLoginForm } from "./admin";

export function ConnexionForm({ target }: { target: string }) {
  const router = useRouter();
  return (
    <AdminLoginForm
      onSuccess={() => {
        router.replace(target);
        router.refresh();
      }}
    />
  );
}
