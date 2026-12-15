"use client";

import { useState } from "react";
import Link from "next/link";
import { EditText } from "@/components/site/EditText";
import { PageHeader, SectionWrap } from "@/components/site/PageHeader";
import { canEditWebsite } from "@/lib/hub/access";
import { FAQ_ITEMS, TRAVEL_CHECKS } from "@/lib/hub/content";
import { useHub } from "@/lib/hub/store";
import { useI18n } from "@/lib/i18n/LanguageProvider";

function faqHideId(index: number) {
  return `faq.item.${index}`;
}

export default function ThingsToDoPage() {
  const { state, savePlace, hideSiteItem, showSiteItem } = useHub();
  const { t, has } = useI18n();
  const admin = canEditWebsite(state);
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
          description="Answers to common questions, and a checklist if you're coming from abroad."
        />

        <div className="mx-auto mt-8 grid min-w-0 max-w-6xl gap-10 lg:grid-cols-2 lg:gap-14">
          <FaqColumn admin={admin} hidden={state.siteHidden ?? []} onHide={hideSiteItem} onShow={showSiteItem} />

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

function FaqColumn({
  admin,
  hidden,
  onHide,
  onShow,
}: {
  admin: boolean;
  hidden: string[];
  onHide: (id: string) => void;
  onShow: (id: string) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState<number | null>(0);
  const items = FAQ_ITEMS.map((item, index) => ({ item, index, hidden: hidden.includes(faqHideId(index)) })).filter(
    (entry) => admin || !entry.hidden,
  );

  return (
    <section id="faq" className="min-w-0">
      <EditText id="faq.title" as="h2" className="font-serif text-2xl font-light tracking-[0.08em] uppercase">
        FAQ
      </EditText>
      <div className="mt-4 divide-y divide-taupe/20 rounded-2xl border border-taupe/15 bg-cream px-4">
        {items.map(({ item, index, hidden: removed }) => {
          const isOpen = open === index;
          return (
            <div key={faqHideId(index)} className={`relative py-4 ${removed ? "opacity-55" : ""}`}>
              {admin ? (
                <button
                  type="button"
                  className="absolute right-0 top-4 z-[2] rounded-full bg-[#2D3B2D] px-3 py-1.5 font-sans text-[0.52rem] uppercase tracking-[0.16em] text-[#F9F7F2]"
                  onClick={() => {
                    const id = faqHideId(index);
                    if (removed) onShow(id);
                    else onHide(id);
                  }}
                >
                  {removed ? t("ui.restore") : t("ui.delete")}
                </button>
              ) : null}
              <button
                type="button"
                className={`flex w-full items-start justify-between gap-4 text-left ${admin ? "pr-20" : ""}`}
                onClick={() => setOpen(isOpen ? null : index)}
                aria-expanded={isOpen}
              >
                <EditText
                  id={`faq.${index}.question`}
                  as="span"
                  className="font-sans text-sm leading-snug tracking-normal text-charcoal"
                >
                  {item.question}
                </EditText>
                <span className={`text-taupe ${isOpen ? "rotate-45" : ""}`}>+</span>
              </button>
              {isOpen ? (
                <EditText
                  id={`faq.${index}.answer`}
                  as="p"
                  multiline
                  className="mt-3 max-w-xl font-sans text-sm leading-relaxed text-charcoal/70"
                >
                  {item.answer}
                </EditText>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
