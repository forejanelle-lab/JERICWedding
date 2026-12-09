"use client";

import Link from "next/link";
import { EditImage } from "@/components/site/EditImage";
import { EditText } from "@/components/site/EditText";
import { PageHeader, SectionWrap } from "@/components/site/PageHeader";
import { AREA_PICKS, PLACES, TRAVEL_CHECKS } from "@/lib/hub/content";
import { useHub } from "@/lib/hub/store";
import { mapsUrl } from "@/lib/hub/utils";
import { useI18n } from "@/lib/i18n/LanguageProvider";

const picks = AREA_PICKS.flatMap((id) => {
  const place = PLACES.find((item) => item.id === id);
  return place ? [place] : [];
});

export default function ThingsToDoPage() {
  const { state, savePlace } = useHub();
  const { t, has } = useI18n();
  const saved = state.savedPlaces ?? [];
  const done = TRAVEL_CHECKS.filter((item) => saved.includes(`check-${item.id}`)).length;

  return (
    <main className="pt-[calc(4.75rem+env(safe-area-inset-top))] md:pt-[3.4rem]">
      <SectionWrap className="bg-ivory !py-8 md:!py-10">
        <PageHeader
          compact
          editId="todo"
          eyebrow="Before you fly"
          title="To do"
          description="A few outings near the venue, and a checklist if you're coming from abroad."
        />

        <div className="mx-auto mt-8 grid min-w-0 max-w-6xl gap-10 lg:grid-cols-2 lg:gap-14">
          <section className="min-w-0">
            <EditText id="todo.area" as="h2" className="font-serif text-2xl font-light tracking-[0.08em] uppercase">
              Nearby
            </EditText>
            <ul className="mt-4 divide-y divide-taupe/15 rounded-2xl border border-taupe/15 bg-cream">
              {picks.map((place) => (
                <li key={place.id} className="flex gap-4 p-4">
                  <div className="relative h-16 w-20 shrink-0 overflow-hidden rounded-xl">
                    <EditImage id={`todo.${place.id}.image`} src={place.image} alt="" fill className="object-cover" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <EditText id={`todo.${place.id}.name`} as="h2" className="font-serif text-lg leading-tight">
                        {place.name}
                      </EditText>
                      <EditText id={`todo.${place.id}.distance`} as="p" className="shrink-0 font-sans text-[0.6rem] uppercase tracking-[0.14em] text-taupe">
                        {place.distance}
                      </EditText>
                    </div>
                    <EditText id={`todo.${place.id}.description`} as="p" multiline className="mt-1 font-sans text-sm leading-snug text-charcoal/65">
                      {place.description}
                    </EditText>
                    <a
                      href={mapsUrl(place.mapQuery)}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-block font-sans text-[0.6rem] uppercase tracking-[0.16em] text-olive"
                    >
                      {t("ui.map")}
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="min-w-0">
            <div className="flex items-baseline justify-between gap-4">
              <EditText id="todo.checks" as="h2" className="font-serif text-2xl font-light tracking-[0.08em] uppercase">
                Coming from abroad
              </EditText>
              <p className="font-sans text-[0.62rem] uppercase tracking-[0.16em] text-taupe">
                {t("todo.progress", { n: done, total: TRAVEL_CHECKS.length })}
              </p>
            </div>
            <EditText id="todo.checksLead" as="p" multiline className="mt-2 font-sans text-sm text-charcoal/60">
              Tap a line when it's done. Your checks stay on this device.
            </EditText>
            <ul className="mt-4 divide-y divide-taupe/15 rounded-2xl border border-taupe/15 bg-cream">
              {TRAVEL_CHECKS.map((item) => {
                const id = `check-${item.id}`;
                const checked = saved.includes(id);
                const label = has(`todo.check.${item.id}`) ? t(`todo.check.${item.id}`) : item.text;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={checked}
                      onClick={() => savePlace(id)}
                      className="flex w-full min-w-0 items-start gap-3 px-4 py-3 text-left"
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          checked ? "border-olive bg-olive text-ivory" : "border-taupe/40 text-transparent"
                        }`}
                        aria-hidden
                      >
                        <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M3.5 8.5 6.5 11.5 12.5 4.5" />
                        </svg>
                      </span>
                      <span className={`min-w-0 flex-1 font-sans text-sm leading-snug ${checked ? "text-charcoal/45 line-through" : "text-charcoal"}`}>
                        {label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-4 font-sans text-[0.62rem] uppercase tracking-[0.16em]">
              <Link href="/rsvp" className="text-olive">
                RSVP
              </Link>
              <span className="mx-2 text-taupe/50">·</span>
              <Link href="/travel" className="text-olive">
                {t("nav.travel")}
              </Link>
              <span className="mx-2 text-taupe/50">·</span>
              <Link href="/rides" className="text-olive">
                {t("nav.rides")}
              </Link>
            </p>
          </section>
        </div>
      </SectionWrap>
    </main>
  );
}
