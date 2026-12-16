"use client";

import { useRouter } from "next/navigation";
import { AdminLoginForm } from "./admin";

export function ConnexionForm({ target }: { target: string }) {
  const router = useRouter();
  return (
    <AdminLoginForm
      onSuccess={(session) => {
        router.replace(session.pending ? "/compte" : target);
        router.refresh();
      }}
    />
  );
}
