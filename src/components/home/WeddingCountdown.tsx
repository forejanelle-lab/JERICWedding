"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/lib/i18n/LanguageProvider";

/** Midnight at the start of September 5, 2027 in Italy (CEST, UTC+2). */
const WEDDING_DAY = Date.parse("2027-09-05T00:00:00+02:00");
const DAY_MS = 24 * 60 * 60 * 1000;

type Remaining = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  phase: "counting" | "today" | "past";
};

function remaining(now: number): Remaining {
  if (now >= WEDDING_DAY + DAY_MS) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, phase: "past" };
  }
  if (now >= WEDDING_DAY) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, phase: "today" };
  }
  const total = Math.floor((WEDDING_DAY - now) / 1000);
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
    phase: "counting",
  };
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

export function WeddingCountdown() {
  const { t } = useI18n();
  const [clock, setClock] = useState<Remaining | null>(null);

  useEffect(() => {
    const tick = () => setClock(remaining(Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const units = [
    { value: clock ? String(clock.days) : "–", label: t("home.countdown.days") },
    { value: clock ? pad(clock.hours) : "–", label: t("home.countdown.hours") },
    { value: clock ? pad(clock.minutes) : "–", label: t("home.countdown.minutes") },
    { value: clock ? pad(clock.seconds) : "–", label: t("home.countdown.seconds") },
  ];
  const arrived =
    clock?.phase === "today" ? t("home.countdown.today") : clock?.phase === "past" ? t("home.countdown.past") : "";

  return (
    <section className="mt-5" aria-label={arrived || t("home.countdown.until")}>
      {arrived ? (
        <p className="font-sans text-[0.72rem] uppercase tracking-[0.16em] text-[#77736C] md:text-[0.62rem] md:tracking-[0.2em]">
          {arrived}
        </p>
      ) : (
        <div className="flex gap-5 md:gap-6">
          {units.map((unit) => (
            <div key={unit.label}>
              <p className="font-serif text-[1.65rem] font-light tabular-nums leading-none text-[#2D3B2D] md:text-3xl">
                {unit.value}
              </p>
              <p className="mt-1.5 font-sans text-[0.58rem] uppercase tracking-[0.16em] text-[#77736C]">{unit.label}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
