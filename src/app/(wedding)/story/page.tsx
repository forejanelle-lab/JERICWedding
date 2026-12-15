"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Lightbox } from "@/components/site/Interactive";
import { EditText } from "@/components/site/EditText";
import { PhotoTile } from "@/components/site/PhotoTile";
import { OUR_STORY } from "@/lib/hub/content";
import { useHub } from "@/lib/hub/store";
import { useI18n } from "@/lib/i18n/LanguageProvider";

const STORY_VIDEO = "https://player.vimeo.com/video/1120402060?title=0&byline=0&portrait=0";

const PHOTOS = [
  { src: "/images/couple-hero.jpg", caption: "Together" },
  { src: "/images/couple-proposal.jpg", caption: "The yes" },
  { src: "/images/couple-story.jpg", caption: "Golden hour" },
  { src: "/images/casale-bosco.jpg", caption: "The estate" },
];

export default function StoryPage() {
  const { state } = useHub();
  const { t } = useI18n();
  const [lightbox, setLightbox] = useState<number | null>(null);
  const frames = useMemo(
    () =>
      PHOTOS.map((image, index) => ({
        id: `story.frame.${index}`,
        src: state.siteImages[`story.frame.${index}`] ?? image.src,
        caption: state.siteCopy[`story.frame.${index}.caption`] ?? image.caption,
        hidden: state.siteHidden.includes(`story.frame.${index}`),
      })),
    [state.siteCopy, state.siteHidden, state.siteImages],
  );
  const visible = frames.filter((frame) => !frame.hidden);
  const images = visible.map((frame) => ({ src: frame.src, caption: frame.caption }));

  return (
    <main className="px-4 pt-[calc(4.75rem+env(safe-area-inset-top))] pb-8 md:px-10 md:pt-[4.5rem] md:pb-12 lg:px-16">
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <EditText id="story.met.kicker" as="p" className="font-script text-lg italic text-taupe">
              {OUR_STORY.kicker}
            </EditText>
            <EditText id="story.met.title" as="h1" className="font-serif text-3xl font-light tracking-[0.08em] uppercase md:text-4xl">
              {OUR_STORY.title}
            </EditText>
          </div>
          <Link href="/play/know-us" className="pb-1 font-sans text-[0.58rem] uppercase tracking-[0.18em] text-olive">
            {t("story.knowUs")}
          </Link>
        </div>
        <EditText id="story.met.date" as="p" className="mt-3 font-sans text-[0.62rem] uppercase tracking-[0.22em] text-taupe">
          {OUR_STORY.date}
        </EditText>
        <EditText id="story.met.body" as="p" multiline className="mt-4 max-w-xl whitespace-pre-line font-sans text-sm leading-relaxed text-charcoal/70 md:text-base">
          {OUR_STORY.body}
        </EditText>

        <div className="mt-6">
          <div className="mb-2 flex items-baseline justify-between gap-4">
            <EditText id="story.frames" as="h2" className="font-serif text-base font-light tracking-[0.1em] uppercase">
              A few frames
            </EditText>
            <Link href="/photos" className="font-sans text-[0.55rem] uppercase tracking-[0.18em] text-olive">
              All photos
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {PHOTOS.map((image, index) => (
              <PhotoTile
                key={image.src}
                id={`story.frame.${index}`}
                src={image.src}
                caption={image.caption}
                onOpen={() => {
                  const visibleIndex = visible.findIndex((frame) => frame.id === `story.frame.${index}`);
                  if (visibleIndex >= 0) setLightbox(visibleIndex);
                }}
              />
            ))}
          </div>
        </div>

        <figure className="mt-8 overflow-hidden rounded-xl bg-[#2D3B2D]">
          <div className="relative aspect-video w-full">
            <iframe
              src={STORY_VIDEO}
              title="Proposal video"
              className="absolute inset-0 h-full w-full"
              allow="autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>
        </figure>
      </div>

      <Lightbox
        images={images}
        index={lightbox}
        onClose={() => setLightbox(null)}
        onPrev={() => setLightbox((value) => (value === null ? 0 : (value + images.length - 1) % images.length))}
        onNext={() => setLightbox((value) => (value === null ? 0 : (value + 1) % images.length))}
      />
    </main>
  );
}
