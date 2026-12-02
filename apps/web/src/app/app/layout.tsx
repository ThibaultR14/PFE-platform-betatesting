import { t } from "@microbeta/i18n";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/auth";
import { requireOwner } from "@/server/session";

/** Espace porteur : réservé aux porteurs connectés (vérifié en BDD à chaque rendu). */
export default async function OwnerLayout({ children }: { children: ReactNode }) {
  const owner = await requireOwner();

  async function signOutAction() {
    "use server";
    await signOut({ redirectTo: "/" });
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-6">
          <nav aria-label={t("web.header.nav")} className="flex items-center gap-6">
            <Link href="/app" className="font-semibold">
              {t("app.name")}
            </Link>
            <Link href="/app" className="text-sm text-slate-600 hover:text-slate-900">
              {t("web.header.campaigns")}
            </Link>
          </nav>
          <div className="flex items-center gap-3">
            {owner.avatarUrl ? (
              <Image
                src={owner.avatarUrl}
                alt={t("web.header.avatarAlt", { name: owner.name })}
                width={32}
                height={32}
                className="rounded-full"
              />
            ) : null}
            <span className="text-sm font-medium" data-testid="owner-name">
              {owner.name}
            </span>
            <form action={signOutAction}>
              <button
                type="submit"
                className="rounded-md px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                {t("web.header.signOut")}
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
