"use client";
import { BackLink } from "@/components/ui/back-link";
import { useLocale, useText } from "@/features/i18n/components/locale-provider";
import { LanguageSwitcher } from "@/features/i18n/components/language-switcher";
import { Text } from "@/features/i18n/components/text";

import { useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import Login from "./Login";
import Register from "./Register";

interface AuthContainerProps {
  initialMode: "login" | "register";
  homeHref: string;
  returnTo: string;
}

export default function AuthContainer({
  initialMode,
  homeHref,
  returnTo,
}: AuthContainerProps) {
  const t = useText();
  const locale = useLocale();
  const [isSignup, setIsSignup] = useState(initialMode === "register");
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="action-group justify-between border-b bg-card px-3 py-2 sm:px-6">
        <BackLink href={homeHref} className="flex-1">
          <Text value="Back to Home" />
        </BackLink>
        <LanguageSwitcher locale={locale} label={t("Language")} />
        <ThemeToggle />
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-8">
        <div className="flex items-center justify-center gap-2 text-lg font-semibold">
          <span className="grid size-9 place-items-center rounded-lg bg-primary text-sm text-primary-foreground">
            AG
          </span>
          AG Stores
        </div>
        <div className={isSignup ? "hidden" : "block"}>
          <Login
            returnTo={returnTo}
            onSwitchToSignup={() => setIsSignup(true)}
          />
        </div>
        <div className={isSignup ? "block" : "hidden"}>
          <Register
            returnTo={returnTo}
            onSwitchToLogin={() => setIsSignup(false)}
          />
        </div>
      </main>
    </div>
  );
}
