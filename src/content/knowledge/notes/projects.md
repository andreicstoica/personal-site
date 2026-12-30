---
type: note
title: "Projects"
description: "His selected projects from the Fractal AI accelerator and freelance work, one section each."
resource: /
---

Selected projects, newest cluster from the Fractal AI accelerator (2025) and freelance work. Each project has a page on this site.

## Daybook
resource: /projects/daybook

A private iPhone journal for a few quiet minutes, morning and evening (2026). Mornings choose up to three intentions. Evenings record a mood and a reflection. Each day pairs a quote with a photograph that suits it, the season, and the time of day. Entries stay on the phone and it works offline. Built with Swift, SwiftUI, and SwiftData. Suggested questions come from Apple's on-device model. It is not on the App Store.

## Smeed
resource: /projects/smeed

A podcast and audiobook player for his iPhone, inspired by Overcast (2026). Smart Speed shortens the pauses between words at any playback speed and shows the real speed as it changes. Voice Boost and a softer "s" can be set per show or book. It has downloads, bookmarks, and an Up Next queue. Built with Swift, SwiftUI, and AVAudioEngine, with a Bun and SQLite server he hosts at home for syncing. It is not on the App Store.

## Refract
resource: /projects/refract

The journal that collaborates with you to go deeper. Refract engages with writing in real time, asking questions that spark reflection, then highlights themes afterward. Built with the AI SDK, embeddings, browser text-area APIs, and React/Next.js. Live: https://lab.andrei.bio/projects/refract. GitHub: https://github.com/andreicstoica/refract

He describes two AI features that don't require prompting, a writing-first UI, and contextual responses. Hard parts were keeping the writer in control, making the conversation feel supportive, and balancing latency so nudges aren't stale. Implementation notes: Next.js App Router, Framer Motion and GSAP, Vercel AI SDK, a custom DOM-mirror over an infinite text area, an engine that watches topic, punctuation, and time before nudging, and clustered embeddings that get labeled into themes.

## Courtly
resource: /projects/courtly

A tennis site and app that generates customized AI training routines. Personalized plans, adaptive difficulty, and collectible medals for NYC courts. React Native, Expo, React, tRPC, the AI SDK, and three.js. GitHub: https://github.com/andreicstoica/tennis-coach-mobile. Short video: https://youtube.com/shorts/HFRVCUYEce0

Workout generation used structured model output. The app shares a web client, uses geolocation for court badges, and renders 3D badges in three.js. Auth is JWT with refresh rotation. Type-safe mobile/web APIs go through tRPC and Zod.

## Blob Game
resource: /projects/blob-game

A clicker game in TypeScript and React. Players grow a blob by clicking and buying upgrades. Multiple upgrade paths, achievements, and visual feedback. Also described on his resume as Blob Must Grow, inspired by Cookie Clicker and Universal Paperclips. Demo: https://sublobination.netlify.app/. GitHub: https://github.com/andreicstoica/blob-game

Features: debounced click tracking, an achievement engine, and a canvas blob with procedural growth. Hard parts were high-frequency clicks (requestAnimationFrame), an exponential economy, and keeping feedback smooth without blocking the UI. State sits in a custom useGameState reducer. Deployed on Netlify.

## Algos, Visualized
resource: /projects/algos-visualized

Interactive visualizations of Quick Sort, Dijkstra's, and convex hull, using Framer Motion, CSS, and canvas. Demo: https://algos-visualized.vercel.app/. GitHub: https://github.com/andreicstoica/algos-visualized

Step-by-step walkthroughs. The hard part was lining animation timelines up with algorithm steps and choosing useful state snapshots. Quick sort uses Framer Motion. Dijkstra and convex hull render on canvas. TypeScript generics share visualization pieces.

## Daily Tarot
resource: /projects/tarot-chat

A daily tarot reading chat for reflecting on a draw. React, Next.js, shadcn, and the Vercel AI SDK. GitHub: https://github.com/andreicstoica/t3-chat-app

Streaming replies, saved conversations, a profile, image upload, and session cookies. Hard parts were streaming text without layout jump, upload validation, and chat-history queries.

## Stance Health
resource: /projects/stance-health

Chronic health therapy, med-tech. React, TypeScript, Node.js, FastAPI, Google Cloud, GSAP, and Chakra UI. Demo: https://mystance.co/

Freelance rebuild of the patient landing and results pages, with a mobile focus. A hero form replaced a separate top-of-funnel page. He simplified nearby-zip ranking and cites much faster results-page loads. HIPAA constraint: form data goes to the server as a UUID. Onboarding state accepts both the hero form and the older page.

## Holdfast Network
resource: /projects/holdfast-network

A platform for aquaculture researchers to collaborate on physical resources, including formatted PDFs for NOAA requirements. React, TypeScript, MapLibre, Tailwind, tRPC, and Zod. Regional maps cluster while zooming. Auth has varying authorization. Document export supports continued funding. The audience includes researchers who are not deeply technical.
