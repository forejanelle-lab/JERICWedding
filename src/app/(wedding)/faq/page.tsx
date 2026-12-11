"use client";

import { useState } from "react";
import { PageHeader, SectionWrap } from "@/components/site/PageHeader";
import { EditText } from "@/components/site/EditText";
import { canEditWebsite } from "@/lib/hub/access";
import { FAQ_ITEMS } from "@/lib/hub/content";
import { useHub } from "@/lib/hub/store";
import { useI18n } from "@/lib/i18n/LanguageProvider";

function faqHideId(index: number) {
  return `faq.item.${index}`;
}

export default function FaqPage() {
  const { state, hideSiteItem, showSiteItem } = useHub();
  const { t } = useI18n();
  const admin = canEditWebsite(state);
  const hidden = state.siteHidden ?? [];
  const [open, setOpen] = useState<number | null>(0);
  const items = FAQ_ITEMS.map((item, index) => ({ item, index, hidden: hidden.includes(faqHideId(index)) })).filter(
    (entry) => admin || !entry.hidden,
  );

  return (
    <main className="pt-[calc(4.75rem+env(safe-area-inset-top))] md:pt-28">
      <SectionWrap className="bg-ivory">
        <PageHeader editId="faq" eyebrow="Practicalities" title="FAQ" />
        <div className="mx-auto mt-12 max-w-3xl divide-y divide-taupe/20">
          {items.map(({ item, index, hidden: removed }) => {
            const isOpen = open === index;
            return (
              <div key={faqHideId(index)} className={`relative py-6 ${removed ? "opacity-55" : ""}`}>
                {admin ? (
                  <button
                    type="button"
                    className="absolute right-0 top-6 z-[2] rounded-full bg-[#2D3B2D] px-3 py-1.5 font-sans text-[0.52rem] uppercase tracking-[0.16em] text-[#F9F7F2]"
                    onClick={() => {
                      const id = faqHideId(index);
                      if (removed) showSiteItem(id);
                      else hideSiteItem(id);
                    }}
                  >
                    {removed ? t("ui.restore") : t("ui.delete")}
                  </button>
                ) : null}
                <button
                  type="button"
                  className={`flex w-full items-start justify-between gap-6 text-left ${admin ? "pr-24" : ""}`}
                  onClick={() => setOpen(isOpen ? null : index)}
                  aria-expanded={isOpen}
                >
                  <EditText id={`faq.${index}.question`} as="span" className="font-sans text-sm leading-snug tracking-normal text-charcoal md:text-[0.8rem] md:uppercase md:tracking-[0.16em]">
                    {item.question}
                  </EditText>
                  <span className={`text-taupe ${isOpen ? "rotate-45" : ""}`}>+</span>
                </button>
                {isOpen ? (
                  <EditText id={`faq.${index}.answer`} as="p" multiline className="mt-4 max-w-xl font-sans text-sm leading-relaxed text-charcoal/70">
                    {item.answer}
                  </EditText>
                ) : null}
              </div>
            );
          })}
        </div>
      </SectionWrap>
    </main>
  );
}
