import { t, type fr } from "@microbeta/i18n";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ASSIGNMENT_STATUSES, TESTER_STATUSES } from "@/components/status";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToastDemo } from "./toast-demo";
import { CornerThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: `${t("web.design.title")} · ${t("app.name")}` };

const COLORS = [
  "primary",
  "primary-hover",
  "background",
  "card",
  "foreground",
  "muted-foreground",
  "success",
  "warning",
  "destructive",
  "neutral",
  "border",
] as const;

const BUTTON_VARIANTS = [
  ["default", "button"],
  ["secondary", "secondary"],
  ["outline", "outline"],
  ["ghost", "ghost"],
  ["destructive", "destructive"],
  ["link", "link"],
] as const;

type SectionId = keyof typeof fr.web.design.sections;

function Section({ id, children }: { id: SectionId; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-xl font-semibold">
        {t(`web.design.sections.${id}`)}
      </h2>
      {children}
    </section>
  );
}

export default function DesignPage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-12 px-6 py-12">
      <CornerThemeToggle />
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">{t("web.design.title")}</h1>
        <p className="text-muted-foreground">{t("web.design.intro")}</p>
      </header>

      <Section id="colors">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {COLORS.map((color) => (
            <li key={color} className="flex items-center gap-3">
              <span
                className="size-10 shrink-0 rounded-lg border"
                style={{ backgroundColor: `var(--${color})` }}
              />
              <code className="font-mono text-xs">--{color}</code>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="typography">
        <div className="flex flex-col gap-2">
          <p className="text-3xl font-semibold">{t("web.design.sample.heading")} · 30</p>
          <p className="text-2xl font-semibold">{t("web.design.sample.heading")} · 24</p>
          <p className="text-xl font-semibold">{t("web.design.sample.heading")} · 20</p>
          <p className="text-base font-medium">{t("web.design.sample.heading")} · 16</p>
          <p className="text-sm">{t("web.design.sample.body")}</p>
          <p className="text-xs text-muted-foreground">{t("web.design.sample.small")}</p>
          <p className="font-mono text-sm">{t("web.design.sample.code")}</p>
        </div>
      </Section>

      <Section id="buttons">
        <div className="flex flex-wrap items-center gap-2">
          {BUTTON_VARIANTS.map(([variant, key]) => (
            <Button key={variant} variant={variant}>
              {t(`web.design.sample.${key}`)}
            </Button>
          ))}
          <Button disabled>{t("web.design.sample.disabled")}</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm">{t("web.design.sample.button")}</Button>
          <Button>{t("web.design.sample.button")}</Button>
          <Button size="lg">{t("web.design.sample.button")}</Button>
        </div>
      </Section>

      <Section id="fields">
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="design-name">{t("web.design.sample.label")}</Label>
            <Input id="design-name" placeholder={t("web.design.sample.placeholder")} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="design-disabled">{t("web.design.sample.disabled")}</Label>
            <Input id="design-disabled" disabled placeholder={t("web.design.sample.placeholder")} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="design-description">{t("web.design.sample.textareaLabel")}</Label>
            <Textarea
              id="design-description"
              placeholder={t("web.design.sample.textareaPlaceholder")}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="design-invalid">{t("web.design.sample.invalidLabel")}</Label>
            <Input
              id="design-invalid"
              aria-invalid
              aria-describedby="design-invalid-hint"
              defaultValue="covoit.example"
            />
            <p id="design-invalid-hint" className="text-xs text-destructive-text">
              {t("web.design.sample.invalidHint")}
            </p>
          </div>
        </div>
      </Section>

      <Section id="cards">
        <Card className="max-w-sm">
          <CardHeader>
            <CardTitle>{t("web.design.sample.cardTitle")}</CardTitle>
            <CardDescription>{t("web.design.sample.cardDescription")}</CardDescription>
          </CardHeader>
          <CardContent>{t("web.design.sample.cardBody")}</CardContent>
          <CardFooter>
            <Button size="sm">{t("web.design.sample.link")}</Button>
          </CardFooter>
        </Card>
      </Section>

      <Section id="badges">
        <div className="flex flex-wrap gap-2">
          <Badge>{t("web.design.sample.badge")}</Badge>
          <Badge variant="secondary">{t("web.design.sample.badge")}</Badge>
          <Badge variant="outline">{t("web.design.sample.badge")}</Badge>
          <Badge variant="destructive">{t("web.design.sample.badge")}</Badge>
        </div>
      </Section>

      <Section id="testerStatus">
        <div className="flex flex-wrap gap-2" data-testid="tester-statuses">
          {TESTER_STATUSES.map((status) => (
            <StatusBadge key={status} kind="tester" status={status} />
          ))}
        </div>
      </Section>

      <Section id="assignmentStatus">
        <div className="flex flex-wrap gap-2" data-testid="assignment-statuses">
          {ASSIGNMENT_STATUSES.map((status) => (
            <StatusBadge key={status} kind="assignment" status={status} />
          ))}
        </div>
      </Section>

      <Section id="dialog">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="destructive" className="self-start">
              {t("web.design.sample.dialogOpen")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("web.design.sample.dialogTitle")}</DialogTitle>
              <DialogDescription>{t("web.design.sample.dialogBody")}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">{t("web.design.sample.secondary")}</Button>
              </DialogClose>
              <DialogClose asChild>
                <Button variant="destructive">{t("web.design.sample.dialogConfirm")}</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Section>

      <Section id="toast">
        <ToastDemo />
      </Section>
    </main>
  );
}
