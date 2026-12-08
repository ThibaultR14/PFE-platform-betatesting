import { t } from "@microbeta/i18n";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/auth";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { isAdmin } from "@/server/admin";
import { openQuestionCount } from "@/server/inbox";
import { requireOwner } from "@/server/session";

/** Espace porteur : réservé aux porteurs connectés (vérifié en BDD à chaque rendu). */
export default async function OwnerLayout({ children }: { children: ReactNode }) {
  const owner = await requireOwner();
  const [openCount, admin] = await Promise.all([openQuestionCount(owner.id), isAdmin(owner.id)]);

  async function signOutAction() {
    "use server";
    await signOut({ redirectTo: "/" });
  }

  return (
    <div className="min-h-screen">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-6">
          <nav aria-label={t("web.header.nav")} className="flex items-center gap-6">
            <Link href="/app">
              <Logo />
            </Link>
            <Link
              href="/app/campaigns"
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              {t("web.header.campaigns")}
            </Link>
            <Link href="/app/offre" className="text-sm text-muted-foreground hover:text-foreground">
              {t("web.header.plan")}
            </Link>
            <Link
              href="/app/inbox"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
              {t("web.header.inbox")}
              {openCount > 0 ? (
                <span
                  className="rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground tabular-nums"
                  data-testid="inbox-count"
                >
                  <span aria-hidden>{openCount}</span>
                  <span className="sr-only">
                    {t("web.header.inboxCount", { count: openCount })}
                  </span>
                </span>
              ) : null}
            </Link>
            {admin ? (
              <Link href="/admin" className="text-sm text-muted-foreground hover:text-foreground">
                {t("web.admin.link")}
              </Link>
            ) : null}
          </nav>
          <div className="flex items-center gap-3">
            <ThemeToggle />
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
              <Button type="submit" variant="ghost" size="sm">
                {t("web.header.signOut")}
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
