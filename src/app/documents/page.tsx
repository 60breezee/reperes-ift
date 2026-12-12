import { redirect } from "next/navigation";

/** Les documents sont regroupés dans « Impact & comptes rendus ». */
export default function DocumentsPage() {
  redirect("/impact");
}
