<script lang="ts">
  import { onMount, tick } from "svelte";
  import { navigate } from "astro:transitions/client";
  import { modalFocus } from "../../lib/modalFocus";
  import type { GuideChat } from "../../lib/guide/guideChat";
  import {
    turnText,
    type ChatTurn,
    type GuideUIMessage,
  } from "../../lib/guide/chatTypes";
  import {
    CLOSED_DRAWER,
    IDLE_PAGE_FOLLOW,
    beginChatLoad,
    beginSend,
    bumpChatGen,
    closeDrawer,
    expandDrawer,
    failChatLoad,
    failSend,
    finishChatLoad,
    finishSend,
    initialSendMachine,
    isChatLoadFailed,
    isChatStarting,
    isDrawerMinimized,
    isDrawerModal,
    isDrawerOpen,
    isOpeningPage,
    isOpeningTool,
    isPageCallPending,
    isWaitingFollow,
    loadedChat,
    minimizeDrawer,
    openDrawer,
    pageFollowCleanup,
    pendingChatLoad,
    startOpeningPage,
    startWaitingFollow,
    toggleDrawer,
    type DrawerState,
    type PageFollowState,
    type SendMachine,
  } from "../../lib/guide/guideMachines";
  import { revealSection, watchIntent } from "../../lib/guide/guidePage";
  import { PEEK, ThreadScroll } from "../../lib/guide/threadScroll.svelte";
  import { KEEP_MESSAGES, readStoredThread, writeStoredThread } from "../../lib/guide/guideStore";
  import { explorePrompts, starterPrompts } from "../../lib/guide/guidePrompts";
  import { GUIDE_OPEN_PARAM, GUIDE_STORAGE_KEY } from "../../lib/guide/guideState";
  import {
    failureNotice,
    groupTurns,
    pageCard,
    postCard,
    replyView,
    traceSummary,
    type GuideStep,
    type PageCall,
    type PageMove,
    type ReplyView,
  } from "../../lib/guide/guideTurn";
  import { routeByHref } from "../../lib/guide/memorySelect";
  import Icon from "../ui/Icon.svelte";
  import GuidePrompts from "./GuidePrompts.svelte";
  import GuideCard from "./GuideCard.svelte";
  import GuideScene from "./GuideScene.svelte";
  import { bannerLink } from "../../lib/weather/bannerLink.svelte";
  import GuideTrace from "./GuideTrace.svelte";

  const storageKey = GUIDE_STORAGE_KEY;
  /** The route gets the last 9 messages: four exchanges and the new question. */
  const SEND = 9;
  const THINKING: GuideStep = { icon: "lightbulb", label: "Thinking", status: "active" };
  const EMPTY_VIEW: ReplyView = {
    trace: [],
    text: "",
    notices: [],
    page: null,
    posts: [],
    changes: [],
    scene: false,
  };
  /** "Continue exploring" waits until the visitor has had a moment with the
   *  reply, so it reads as an offer, not part of the answer. */
  const EXPLORE_DELAY = 5000;
  /** How long the guide waits after a reply before it moves the page. On a
   *  phone the sheet covers most of the page, so it waits long enough to
   *  read the reply, then gets out of the way. */
  const FOLLOW_DELAY = 900;
  const PHONE_FOLLOW_DELAY = 5000;

  let drawer = $state.raw<DrawerState>(CLOSED_DRAWER);
  const open = $derived(isDrawerOpen(drawer));
  const minimized = $derived(isDrawerMinimized(drawer));
  let phone = $state(false);
  let input = $state("");
  let pagePath = $state("/");
  let hydrated = $state(false);
  let inputRef = $state<HTMLInputElement | null>(null);
  let threadRef = $state<HTMLDivElement | null>(null);
  let rootRef = $state<HTMLDivElement | null>(null);
  let panelRef = $state<HTMLDivElement | null>(null);
  let launchRef = $state<HTMLButtonElement | null>(null);
  let noSlide = $state(false);
  /** At most one automatic follow timer or in-flight page navigation. */
  let pageFollow = $state.raw<PageFollowState>(IDLE_PAGE_FOLLOW);
  /** Page calls the guide carried out, by tool call id. */
  let moved = $state<Record<string, PageMove>>({});

  function toTurns(messages: GuideUIMessage[]): ChatTurn[] {
    const turns: ChatTurn[] = [];
    for (const message of messages.slice(-SEND)) {
      if (message.role !== "user" && message.role !== "assistant") continue;
      const text = turnText(message);
      if (text) turns.push({ role: message.role, text });
    }
    return turns;
  }

  /** The AI SDK is about 34 KB gzipped, and most visitors never open the
   *  guide, so it loads when the panel opens or a message is sent. Until
   *  then a restored thread renders from `stored`. */
  let sendMachine = $state.raw<SendMachine<GuideChat>>(initialSendMachine<GuideChat>());
  const chat = $derived(loadedChat(sendMachine));
  let renderChatMarkdown = $state<typeof import("../../lib/guide/chatMarkdown").renderChatMarkdown | null>(null);
  let renderStreamingChatMarkdown = $state<typeof renderChatMarkdown>(null);
  /** Replaced whole, never mutated, so it stays a plain array. */
  let stored = $state.raw<GuideUIMessage[]>([]);
  /** True from a send until the SDK has loaded and taken the message. */
  const starting = $derived(isChatStarting(sendMachine));
  const loadFailed = $derived(isChatLoadFailed(sendMachine));

  function loadChat(): Promise<GuideChat> {
    const inflight = pendingChatLoad(sendMachine);
    if (inflight) return inflight;
    const loaded = loadedChat(sendMachine);
    if (loaded) return Promise.resolve(loaded);
    const promise = Promise.all([
      import("../../lib/guide/guideChat"),
      import("../../lib/guide/chatMarkdown").then((module) => {
        renderChatMarkdown = module.renderChatMarkdown;
        void module.loadStreamingChatMarkdown()
          .then((render) => {
            renderStreamingChatMarkdown = render;
          })
          .catch(() => {});
      }),
    ]).then(([{ createGuideChat }]) => {
      const instance = createGuideChat({
        messages: stored,
        body: (messages) => ({
          messages: toTurns(messages),
          page: pagePath,
          ...bannerSceneParts(),
        }),
        onFinish: (message, completed) => {
          if (instance.messages.length > KEEP_MESSAGES) {
            instance.messages = instance.messages.slice(-KEEP_MESSAGES);
          }
          if (!completed) return;
          scheduleExplore();
          const page = replyView(message).page;
          if (page) scheduleFollow(page);
        },
      });
      sendMachine = finishChatLoad(sendMachine, instance);
      return instance;
    });
    sendMachine = beginChatLoad(sendMachine, promise);
    // A failed load (offline, or a stale deploy) can be retried by the next send.
    promise.catch(() => {
      sendMachine = failChatLoad(sendMachine, promise);
    });
    return promise;
  }

  const messages = $derived(chat ? chat.messages : stored);
  const status = $derived(chat?.status ?? "ready");
  const sending = $derived(starting || status === "submitted" || status === "streaming");
  const turns = $derived(groupTurns(messages));
  const turnCount = $derived(turns.length);
  const threadScroll = new ThreadScroll({
    thread: () => threadRef,
    hasMessages: () => messages.length > 0,
    sending: () => sending,
    persist: () => persistThread(),
    focusComposer: () => focusComposer(),
  });
  const viewing = $derived(routeByHref(pagePath));
  /** Phones only: the sheet is down to its header so the page shows. */
  let headerHeight = $state(0);
  let barRef = $state<HTMLButtonElement | null>(null);

  function isPhone(): boolean {
    return window.matchMedia("(width < 48rem)").matches;
  }

  /** On a phone, slide the sheet down to its header once the guide moves the
   *  page, so the visitor sees where it went. Focus follows to the bar so it
   *  never sits on a control that is off screen. */
  function minimize(): void {
    const next = minimizeDrawer(drawer, isPhone());
    if (next === drawer) return;
    const focusInside =
      panelRef !== null &&
      document.activeElement instanceof Node &&
      panelRef.contains(document.activeElement);
    drawer = next;
    if (focusInside) void tick().then(() => barRef?.focus());
  }

  function expand(): void {
    drawer = expandDrawer(drawer);
    void tick().then(focusComposer);
  }

  /** What the banner shows, so the guide can name it when asked. */
  function bannerSceneParts() {
    const scene = bannerLink.scene;
    return scene
      ? { scene: { place: scene.place, weather: scene.weather, time: scene.time } }
      : {};
  }

  /** On a phone the sheet covers the banner, so a change from the scene
   *  controls slides the sheet down and scrolls the page up to show it. */
  function showBanner(): void {
    if (!isPhone()) return;
    minimize();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .querySelector("[data-page-scroll]")
      ?.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  }

  /** The bar's status line: where the latest page move stands. */
  const barStatus = $derived.by(() => {
    const last = turns.at(-1)?.reply;
    const page = last ? replyView(last).page : null;
    if (!page) return "Tap to keep chatting";
    const card = pageCard(page.output, {
      pending: isPageCallPending(pageFollow, page.toolCallId),
      moved: moved[page.toolCallId],
      pagePath,
    });
    return card ? `${card.title} · ${card.meta}` : "Tap to keep chatting";
  });

  /** The turn whose reply shows "Continue exploring", once its delay ends. */
  let exploreTurn = $state<string | null>(null);
  let exploreTimer: ReturnType<typeof setTimeout> | undefined;
  /** Follow-ups for the last reply: about writing when it read or cited a
   *  post, else the page it opened or the page the visitor is on, minus
   *  what was already asked. */
  const explore = $derived.by(() => {
    const last = turns.at(-1);
    const view = last?.reply ? replyView(last.reply) : null;
    const usedPosts = last?.reply?.parts.some(
      (part) => part.type === "tool-read_post" || part.type === "data-post",
    );
    const topic = usedPosts ? "writing" : (view?.page?.output.href ?? pagePath);
    const asked = turns.flatMap((turn) => (turn.question ? [turnText(turn.question)] : []));
    return explorePrompts(topic, asked);
  });

  // Outside clicks move focus to the clicked element before this runs, so the
  // focus hand-back below only has to cover closes triggered from inside.
  function closeGuide() {
    const focusWasInside =
      rootRef !== null &&
      document.activeElement instanceof Node &&
      rootRef.contains(document.activeElement);
    drawer = closeDrawer();
    // The launcher is hidden while the guide is open; wait a tick
    // so it is visible and focusable again before handing focus back.
    if (focusWasInside) void tick().then(() => launchRef?.focus());
  }

  /** On touch, focusing the input would raise the keyboard, so focus the
   *  dialog instead and let assistive tech land inside the panel. */
  function focusComposer() {
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (finePointer) inputRef?.focus();
    else panelRef?.focus();
  }

  function scheduleExplore() {
    clearExplore();
    exploreTimer = setTimeout(() => {
      exploreTurn = turns.at(-1)?.id ?? null;
    }, EXPLORE_DELAY);
  }

  function clearExplore() {
    if (exploreTimer) clearTimeout(exploreTimer);
    exploreTimer = undefined;
    exploreTurn = null;
  }

  /** Drops the thread and anything in flight, back to the starter prompts. */
  function newChat() {
    sendMachine = bumpChatGen(sendMachine);
    void chat?.stop();
    cancelPageActivity();
    clearExplore();
    threadScroll.fresh();
    stored = [];
    if (chat) {
      chat.messages = [];
      chat.clearError();
    }
    moved = {};
    input = "";
    drawer = expandDrawer(drawer);
    // The restart button unmounts with the thread; keep focus in the panel.
    focusComposer();
  }

  function sendPrompt(text: string) {
    // The clicked row unmounts with the empty state; keep focus in the panel.
    focusComposer();
    send(text);
  }

  function send(text: string) {
    const message = text.trim();
    if (!message || sending) return;
    cancelFollow();
    clearExplore();
    const gen = sendMachine.gen;
    input = "";
    sendMachine = beginSend(sendMachine);
    void loadChat()
      .then((instance) => {
        if (gen !== sendMachine.gen) return false;
        void instance.sendMessage({ text: message });
        return tick().then(() => true);
      })
      .then((sent) => {
        if (sent && gen === sendMachine.gen) threadScroll.followNewQuestion();
      })
      .catch(() => {
        if (gen !== sendMachine.gen) return;
        // The SDK chunk failed to load (offline, or a stale deploy).
        if (input.trim().length === 0) input = message;
        sendMachine = failSend(sendMachine, gen);
      })
      .finally(() => {
        sendMachine = finishSend(sendMachine, gen);
      });
  }

  /** Waits a beat after the reply, then opens the page or scrolls this one.
   *  Any sign of the visitor doing something else cancels it. */
  function scheduleFollow({ toolCallId, output }: PageCall) {
    const samePage = window.location.pathname === output.href;
    if (!open || (samePage && !output.section)) return;
    cancelPageActivity();
    // Reading or scrolling the thread is not a reason to stay: the panel does
    // not move when the page does. Only the page and the keyboard count.
    const stopIntent = watchIntent(cancelFollow, rootRef);
    const timer = setTimeout(() => {
      const draft = input.trim().length > 0;
      cancelFollow();
      // Never yank the page out from under a question the visitor is typing.
      if (!draft) followNow({ toolCallId, output });
    }, isPhone() ? PHONE_FOLLOW_DELAY : FOLLOW_DELAY);
    pageFollow = startWaitingFollow(toolCallId, () => {
      clearTimeout(timer);
      stopIntent();
    });
  }

  /** Opens the page, or scrolls this one to the section. On another page the
   *  call reads "Opened" only once the new page has loaded. */
  function followNow({ toolCallId, output }: PageCall) {
    const section = output.section;
    minimize();
    cancelPageActivity();
    if (window.location.pathname === output.href) {
      if (section && revealSection(section.id)) {
        moved = { ...moved, [toolCallId]: "scrolled" };
      }
      return;
    }
    const gen = sendMachine.gen;
    let navSettled = false;
    const onLoad = () => {
      if (!isOpeningTool(pageFollow, toolCallId, gen)) {
        document.removeEventListener("astro:page-load", onLoad);
        return;
      }
      if (window.location.pathname !== output.href) {
        if (navSettled) cancelOpening();
        return;
      }
      cancelOpening();
      moved = { ...moved, [toolCallId]: "opened" };
      // SiteLayout resets the page scroll on page-load; reveal after it.
      if (section) requestAnimationFrame(() => revealSection(section.id));
    };
    document.addEventListener("astro:page-load", onLoad);
    pageFollow = startOpeningPage(toolCallId, gen, () => {
      document.removeEventListener("astro:page-load", onLoad);
    });
    // ClientRouter, not a full load: a reload would tear the thread down and
    // rebuild it from storage, dropping scroll and focus for no reason.
    navigate(output.href)
      .then(() => {
        navSettled = true;
        if (
          isOpeningTool(pageFollow, toolCallId, gen) &&
          window.location.pathname !== output.href
        ) {
          cancelOpening();
        }
      })
      .catch(() => {
        if (isOpeningTool(pageFollow, toolCallId, gen)) cancelOpening();
      });
  }

  /** A plain click on a page card does what the guide does: open the page
   *  and mark the section. A modified click keeps the browser's behavior. */
  function openCard(event: MouseEvent, call: PageCall) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    cancelFollow();
    followNow(call);
  }

  const onSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    send(input);
  };

  const onWindowKeydown = (event: KeyboardEvent) => {
    if (!open || event.key !== "Escape") return;
    closeGuide();
  };

  function cancelPageActivity(): void {
    pageFollowCleanup(pageFollow)?.();
    pageFollow = IDLE_PAGE_FOLLOW;
  }

  function cancelFollow(): void {
    if (!isWaitingFollow(pageFollow)) return;
    cancelPageActivity();
  }

  function cancelOpening(): void {
    if (!isOpeningPage(pageFollow)) return;
    cancelPageActivity();
  }

  /** `/chat` redirects here with `?chat=1`, so this can arrive on any
   *  navigation now that the island persists instead of remounting. */
  function onPageLoad(): void {
    pagePath = window.location.pathname;
    openFromUrl();
  }

  /** A plain click on an `#ask-andrei` link opens the guide in place. */
  function onAskAndreiLink(event: MouseEvent): void {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    const node = event.target;
    if (!(node instanceof Element)) return;
    const link = node.closest("a[href='#ask-andrei']");
    if (!(link instanceof HTMLAnchorElement)) return;
    event.preventDefault();
    if (open) expand();
    else drawer = openDrawer();
  }

  function openFromUrl(): void {
    const url = new URL(window.location.href);
    if (url.searchParams.get(GUIDE_OPEN_PARAM) !== "1") return;
    drawer = openDrawer();
    url.searchParams.delete(GUIDE_OPEN_PARAM);
    // Keep Astro's history metadata: it tracks the index it needs to tell a
    // push from a traverse, and replacing it with {} breaks that.
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }

  onMount(() => {
    let alive = true;
    const phoneQuery = window.matchMedia("(width < 48rem)");
    const updatePhone = () => { phone = phoneQuery.matches; };
    updatePhone();
    phoneQuery.addEventListener("change", updatePhone);
    // BotID's challenge lets /api/chat tell this browser from a script
    // (botGuard.ts). It runs in the background long before a first question.
    // The challenge route exists only on Vercel (vercel.json).
    if (import.meta.env.PROD)
      void import("botid/client/core").then(({ initBotId }) =>
        initBotId({ protect: [{ path: "/api/chat", method: "POST" }] }),
      );
    // Only hydration restores onto an already-styled element (the drawer is
    // open in the markup), so the slide is suppressed just for that frame.
    // Persisting the island means later navigations keep the same element, and
    // this flag never has to come back.
    noSlide = true;
    const saved = readStoredThread(sessionStorage, storageKey);
    if (saved) {
      stored = saved.messages;
      moved = saved.moved;
      drawer = saved.open ? openDrawer() : closeDrawer();
      threadScroll.restoring(saved.scroll);
      // A restored reply is not new; its follow-ups show without the wait.
      const last = groupTurns(saved.messages).at(-1);
      if (last?.reply) exploreTurn = last.id;
    } else {
      threadScroll.fresh();
    }
    onPageLoad();
    // The island no longer remounts, so mount-time work that navigation can
    // invalidate has to re-arm: a follow can land on the next page, and a
    // manual navigation must cancel a pending one instead of racing it.
    document.addEventListener("astro:page-load", onPageLoad);
    document.addEventListener("astro:before-preparation", cancelFollow);
    document.addEventListener("click", onAskAndreiLink, true);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (alive) noSlide = false;
      });
    });
    hydrated = true;
    return () => {
      alive = false;
      phoneQuery.removeEventListener("change", updatePhone);
      cancelFollow();
      cancelOpening();
      clearExplore();
      void chat?.stop();
      document.removeEventListener("astro:page-load", onPageLoad);
      document.removeEventListener("astro:before-preparation", cancelFollow);
      document.removeEventListener("click", onAskAndreiLink, true);
    };
  });

  // Written when a turn settles, not on every streamed token.
  function persistThread(): void {
    if (!hydrated || sending) return;
    // SAFETY: a snapshot is a plain copy of the same messages; the type only
    // wraps them in a recursive Snapshot<> that the compiler cannot unwind.
    const plain = $state.snapshot(messages) as GuideUIMessage[];
    writeStoredThread(sessionStorage, storageKey, {
      open,
      messages: plain,
      moved,
      scroll: threadScroll.offset(),
    });
  }

  $effect(() => {
    persistThread();
  });

  // The page reserves room for the open drawer (global.css). SiteLayout mirrors
  // this attribute onto each incoming document before the swap paints.
  $effect(() => {
    if (!hydrated) return;
    const root = document.documentElement;
    root.dataset.guide = open ? "open" : "closed";
    if (noSlide) root.dataset.guideInstant = "";
    else delete root.dataset.guideInstant;
  });

  $effect(() => {
    if (!open) cancelFollow();
  });

  // Watch the latest turn's content and the thread's own size; re-arm when a
  // turn is added.
  $effect(() => {
    void turnCount;
    void threadRef;
    return threadScroll.observe();
  });

  $effect(() => {
    void threadRef;
    return threadScroll.listen();
  });

  $effect(() => {
    if (!open || !hydrated) return;
    // Warm the SDK while the visitor reads or types.
    void loadChat().catch(() => {});
    focusComposer();
  });

  // A reload puts the thread back where the reader left it. A thread saved
  // before scroll was stored shows the end of the latest reply, not the
  // question pinned to the top. Later opens keep the reader's place: the
  // thread is never unmounted, so its scroll survives a close.
  let anchoredOnce = false;
  $effect(() => {
    if (!open || !hydrated) return;
    if (anchoredOnce) return;
    // Formatting changes scroll geometry, but must not take focus back.
    if (!renderChatMarkdown && turns.some((turn) => turn.reply)) return;
    anchoredOnce = true;
    void threadScroll.placeAfterReload();
  });
</script>

<svelte:window onkeydown={onWindowKeydown} />

<div
  bind:this={rootRef}
  class="guide-dock"
  data-open={open ? "true" : "false"}
  data-minimized={minimized ? "true" : "false"}
  data-no-slide={noSlide ? "true" : "false"}
  style:--guide-bar-height="{headerHeight}px"
>
  <div
    id="guide-panel"
    role="dialog"
    aria-modal={isDrawerModal(drawer, phone) ? true : undefined}
    use:modalFocus={isDrawerModal(drawer, phone)}
    aria-label="Ask Andrei"
    tabindex="-1"
    bind:this={panelRef}
    class="guide-panel"
  >
    <header
      class="guide-header flex items-center justify-between gap-3 px-4 py-2.5"
      bind:clientHeight={headerHeight}
    >
      {#if minimized}
        <button
          type="button"
          class="guide-bar"
          aria-expanded="false"
          aria-controls="guide-body"
          bind:this={barRef}
          onclick={expand}
        >
          <Icon name="chevron-up" class="size-4 shrink-0" />
          <span class="guide-bar-text">
            <span class="guide-bar-title text-sm font-medium">Ask Andrei</span>
            <span class="guide-bar-status">{barStatus}</span>
          </span>
        </button>
      {:else}
        <span class="guide-heading text-sm font-medium">Ask Andrei</span>
      {/if}
      <div class="flex items-center gap-1">
        {#if messages.length > 0 || sending}
          <button
            type="button"
            class="guide-icon-button guide-restart"
            aria-label="New chat"
            title="New chat"
            onclick={newChat}
          >
            <Icon name="pen-square" class="size-4" />
          </button>
        {/if}
        <button
          type="button"
          class="guide-icon-button"
          aria-label="Close guide"
          onclick={closeGuide}
        >
          <Icon name="close" class="size-4" />
        </button>
      </div>
    </header>

    <!-- display: contents keeps the panel's flex layout; inert takes the
         thread and composer out of reach while the sheet is down. -->
    <div id="guide-body" class="contents" inert={minimized}>
    <div class="guide-thread-frame">
    <div
      bind:this={threadRef}
      class="guide-thread relative flex-1 overflow-y-auto px-4 py-3 space-y-6"
      style:--guide-peek="{PEEK}px"
      role="log"
      aria-busy={sending}
      onscroll={threadScroll.onScroll}
    >
      {#each turns as turn, index (turn.id)}
        {@const isLast = index === turns.length - 1}
        {@const live = isLast && sending}
        <div class="guide-turn" data-turn data-last={isLast}>
          <div class="space-y-4" data-turn-body>
          {#if turn.question}
            <div class="flex justify-end">
              <div class="guide-question px-3 py-2 text-sm break-words whitespace-pre-wrap">
                {turnText(turn.question)}
              </div>
            </div>
          {/if}
          {#if turn.reply || live}
            {@const view = turn.reply ? replyView(turn.reply, live, moved) : EMPTY_VIEW}
            {@const trace = view.trace.length > 0 ? view.trace : [THINKING]}
            {@const page = !live && view.page && !moved[view.page.toolCallId]
              ? pageCard(view.page.output, {
                  pending: isPageCallPending(pageFollow, view.page.toolCallId),
                  moved: moved[view.page.toolCallId],
                  pagePath,
                })
              : null}
            <div class="guide-reply space-y-3 text-sm break-words">
              {#if view.trace.length > 0 || live}
                <GuideTrace
                  steps={trace}
                  {live}
                  summary={traceSummary(turn.reply, trace, live)}
                />
              {/if}
              {#if view.text}
                {@const renderReply = (live ? renderStreamingChatMarkdown : null) ?? renderChatMarkdown}
                <div class="guide-md" class:whitespace-pre-wrap={!renderReply}>
                  {#if renderReply}
                    {@html renderReply(view.text)}
                  {:else}
                    {view.text}
                  {/if}
                </div>
              {/if}
              <!-- Controls and sources wait for the finished reply: shown while it
                   streams, the text would push them down as it grows. -->
              {#if view.scene && !live}
                <GuideScene onchange={showBanner} />
              {/if}
              {#if !live && (page || view.posts.length > 0 || view.changes.length > 0)}
                <ul class="guide-cards" aria-label="Sources">
                  {#if page && view.page}
                    {@const call = view.page}
                    <li><GuideCard card={page} onclick={(event) => openCard(event, call)} /></li>
                  {/if}
                  {#each view.changes as change (change.url)}
                    <li><GuideCard card={postCard(change)} /></li>
                  {/each}
                  {#each view.posts as post (post.url)}
                    <li><GuideCard card={postCard(post)} /></li>
                  {/each}
                </ul>
              {/if}
              {#each view.notices as notice, noticeIndex (noticeIndex)}
                <p class="guide-notice text-xs">{notice}</p>
              {/each}
            </div>
          {/if}
          {#if isLast && status === "error"}
            <p class="guide-notice text-xs">{failureNotice(chat?.error)}</p>
          {/if}
          {#if isLast && exploreTurn === turn.id && !sending && explore.length > 0}
            <GuidePrompts
              prompts={explore}
              title="Continue exploring"
              variant="follow-up"
              animate
              class="pt-1"
              onselect={sendPrompt}
            />
          {/if}
          </div>
        </div>
      {/each}
    </div>
    {#if threadScroll.latestHidden}
      <button
        type="button"
        class="guide-latest"
        data-streaming={sending}
        aria-label={sending ? "Still writing. Jump to the latest reply" : "Jump to the latest reply"}
        title="Jump to latest"
        onclick={threadScroll.jumpToLatest}
      >
        <Icon name="arrow-down" class="size-4" />
      </button>
    {/if}
    </div>

    {#if messages.length === 0}
      <GuidePrompts
        prompts={starterPrompts}
        label="Suggested questions"
        class="px-1"
        onselect={sendPrompt}
      />
    {/if}

    <form onsubmit={onSubmit} class="guide-composer m-3">
      <label class="sr-only" for="guide-input">Message</label>
      <input
        aria-describedby={viewing ? "guide-context" : undefined}
        id="guide-input"
        bind:this={inputRef}
        bind:value={input}
        type="text"
        autocomplete="off"
        placeholder="Ask anything…"
        class="guide-input pt-2 pb-0.5 bg-transparent rounded-none"
      />
      <div class="flex items-end justify-between gap-2 pl-3 pr-1.5 pb-1.5">
        {#if viewing}
          <p id="guide-context" class="guide-context pb-1">
            <Icon name="eye" class="size-3.5 shrink-0" />
            <span class="truncate">Viewing <span class="guide-context-label">{viewing.label}</span></span>
          </p>
        {:else}
          <span></span>
        {/if}
        <!-- aria-disabled, not disabled: a focused control that becomes disabled
             drops focus to <body>. send() ignores empty and in-flight submits. -->
        <button
          type="submit"
          aria-label="Send"
          aria-disabled={sending || input.trim().length === 0}
          class="guide-send"
        >
          <Icon name="arrow-up" class="size-4" />
        </button>
      </div>
    </form>
    {#if loadFailed}
      <p role="alert" class="guide-notice px-4 pb-3 text-xs">
        The guide couldn't load. Reload the page and try again.
      </p>
    {/if}
    </div>
  </div>

  <button
    type="button"
    class="guide-launch"
    bind:this={launchRef}
    aria-expanded={open}
    aria-controls="guide-panel"
    inert={open}
    aria-label={open ? "Close guide" : "Ask Andrei"}
    onclick={(event) => {
      event.stopPropagation();
      drawer = toggleDrawer(drawer);
    }}
    oncontextmenu={(event) => {
      if (!import.meta.env.DEV) return;
      event.preventDefault();
      window.dispatchEvent(new CustomEvent("weather-lab:toggle"));
    }}
  >
    <Icon name={open ? "close" : "message"} class="size-4" />
  </button>
</div>

<style>
  .guide-dock {
    position: fixed;
    z-index: 70;
    right: max(var(--guide-launch-inset), env(safe-area-inset-right, 0px));
    bottom: max(var(--guide-launch-inset), env(safe-area-inset-bottom, 0px));
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 0.5rem;
    pointer-events: none;
  }

  .guide-panel,
  .guide-launch {
    pointer-events: auto;
  }

  /* One surface, two geometries: a bottom sheet on phones and a right drawer
     on desktop. Both slide in from --guide-hide on the same ease-in-out and
     duration in both directions, matching the page shift (global.css), and
     hide with visibility once the slide ends. */
  .guide-panel {
    --guide-text-size: var(--text-sm);
    --guide-text-leading: 1.6;
    position: fixed;
    right: 0;
    bottom: 0;
    display: flex;
    flex-direction: column;
    padding-bottom: env(safe-area-inset-bottom, 0px);
    border: none;
    transform: var(--guide-hide);
    visibility: hidden;
    transition:
      transform var(--duration-drawer) var(--ease-in-out),
      visibility 0s linear var(--duration-drawer);
  }

  .guide-dock[data-open="true"] .guide-panel {
    transform: none;
    visibility: visible;
    transition:
      transform var(--duration-drawer) var(--ease-in-out),
      visibility 0s;
  }

  .guide-dock[data-no-slide="true"] .guide-panel {
    transition: none;
  }

  .guide-dock[data-open="true"] .guide-launch {
    visibility: hidden;
  }

  .guide-thread {
    overscroll-behavior: contain;
  }

  /* Holds the scrolling thread and the pill that floats over its foot. */
  .guide-thread-frame {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  /* "Jump to latest": a 32px arrow in the thread's bottom-right corner, with
     a 44px tap area. Outside the scroller so it stays put, outside the log so
     screen readers do not hear it as part of the conversation. A dot marks a
     reply still streaming below. */
  .guide-latest {
    position: absolute;
    right: 0.75rem;
    bottom: 0.5rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    background: var(--color-bg-primary);
    box-shadow: var(--elevation-sheet);
    color: var(--color-text-secondary);
    touch-action: manipulation;
    animation: guide-latest-in 150ms var(--ease-out) both;
  }

  .guide-latest::before {
    content: "";
    position: absolute;
    inset: -0.375rem;
  }

  .guide-latest[data-streaming="true"]::after {
    content: "";
    position: absolute;
    top: 0.3125rem;
    right: 0.3125rem;
    width: 0.3125rem;
    height: 0.3125rem;
    background: var(--color-primary);
  }

  @keyframes guide-latest-in {
    from {
      opacity: 0;
      transform: scale(0.95);
    }
  }

  @media (hover: hover) and (pointer: fine) {
    .guide-latest:hover {
      color: var(--color-text-primary);
    }
  }

  .guide-cards {
    display: grid;
    gap: 0.375rem;
    padding-block-start: 0.25rem;
  }

  /* The last turn is at least one thread tall, less the peek above it, so
     even a short reply can sit with its question at the top. 100% is the
     thread's content box, so the 0.75rem top padding comes back. Pure CSS,
     so the room exists on the first frame of a restore. */
  .guide-turn[data-last="true"] {
    min-height: calc(100% + 0.75rem - var(--guide-peek));
  }

  /* On touch the field stays 16px, the size below which iOS Safari zooms the
     page on focus, and is drawn at 87.5% so its text matches the 14px
     messages. The width is widened by the same factor so the scaled field
     still spans the composer. */
  .guide-input {
    font-size: 1rem;
    width: calc(100% / 0.875);
    padding-inline: calc(0.75rem / 0.875);
    transform: scale(0.875);
    transform-origin: left center;
  }

  .guide-panel button,
  .guide-panel :global(a),
  .guide-panel input {
    touch-action: manipulation;
  }

  .guide-launch,
  .guide-icon-button {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
  }

  .guide-launch {
    width: var(--guide-launch-size);
    height: var(--guide-launch-size);
    background: var(--color-primary);
    color: var(--color-text-on-primary);
    border: 1px solid var(--color-primary);
    box-shadow: var(--elevation-guide-launcher);
    transition:
      background-color var(--duration-ui) var(--ease-out);
  }

  .guide-launch::before,
  .guide-icon-button::before {
    content: "";
    position: absolute;
    inset: -0.25rem;
  }

  /* Close is secondary: a quiet 32px glyph, with ::before keeping a 44px
     tap area (inset -0.375rem on each side). */
  /* The negative margin pulls the 16px glyph flush with the header's right
     padding, mirroring the title on the left. */
  .guide-icon-button {
    width: 2rem;
    height: 2rem;
    margin-inline-end: -0.5rem;
    background: transparent;
    color: var(--color-text-secondary);
    transition:
      background-color var(--duration-ui) var(--ease-out),
      color var(--duration-ui) var(--ease-out);
  }

  .guide-icon-button::before {
    inset: -0.375rem;
  }

  /* Only the last header button is pulled flush with the padding. */
  .guide-restart {
    margin-inline-end: 0;
  }

  /* One card holds the input and a footer row with the page context and
     the send button, so the context reads as part of the message. */
  /* overflow: hidden clips the touch input's widened layout box (it is drawn
     scaled down to fit). */
  .guide-composer {
    overflow: hidden;
    border: 1px solid var(--color-divider);
    background: var(--color-bg-primary);
  }

  .guide-bar-title,
  .guide-heading,
  .guide-reply,
  .guide-context-label {
    color: var(--color-text-primary);
  }

  .guide-question {
    max-width: 85%;
    line-height: 1.6;
    background: var(--color-bg-primary);
    color: var(--color-text-primary);
  }

  .guide-notice {
    color: var(--color-text-secondary);
  }

  .guide-input {
    color: var(--color-text-primary);
  }

  .guide-context {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    min-width: 0;
    color: var(--color-text-secondary);
    font-size: 0.75rem;
    line-height: 1rem;
  }

  /* Tailwind resets the list and heading styles that chat Markdown needs. */
  .guide-md {
    font-size: var(--guide-text-size);
    line-height: var(--guide-text-leading);
  }

  .guide-md :global(:where(p, ul, ol, h1, h2, h3, h4, pre, blockquote) + *) {
    margin-top: 0.75rem;
  }

  .guide-md :global(:is(p, li)[data-markdown]) {
    white-space: pre-line;
  }

  .guide-md :global(ul) {
    list-style: disc;
  }

  .guide-md :global(ol) {
    list-style: decimal;
  }

  .guide-md :global(li + li) {
    margin-top: 0.25rem;
  }

  .guide-md :global(strong) {
    font-weight: 600;
  }

  /* Headings stay at the body size, as the visitor's own message is: weight,
     not size, marks them. */
  .guide-md :global(:where(h1, h2, h3, h4)) {
    font-size: inherit;
    font-weight: 600;
    line-height: inherit;
  }

  .guide-md :global(em) {
    font-style: italic;
  }

  .guide-md :global(code) {
    font-family: var(--font-mono);
    font-size: 0.9em;
  }

  /* 36px on touch, with a 44px tap area. */
  .guide-send {
    position: relative;
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 2.25rem;
    height: 2.25rem;
    background: var(--color-primary);
    color: var(--color-text-on-primary);
  }

  .guide-send::before {
    content: "";
    position: absolute;
    inset: -0.25rem;
  }

  .guide-send[aria-disabled="true"] {
    opacity: 0.5;
  }

  /* A text field always matches :focus-visible, so a full ring would sit on
     the composer for as long as the panel is open. The caret and a darker
     card edge mark focus instead. */
  .guide-input:focus-visible {
    outline: none;
  }

  .guide-composer:has(.guide-input:focus-visible) {
    border-color: var(--color-text-secondary);
  }

  @media (hover: hover) and (pointer: fine) {
    .guide-launch:hover {
      background: var(--color-primary-hover);
    }

    .guide-icon-button:hover {
      background: var(--color-bg-secondary);
      color: var(--color-text-primary);
    }

    .guide-input {
      width: 100%;
      padding-inline: 0.75rem;
      font-size: 0.875rem;
      transform: none;
    }

    .guide-send {
      width: 2rem;
      height: 2rem;
    }
  }

  /* Phones: a full-height sheet. svh, not dvh: the small viewport is the one
     with the browser's bars showing, so the composer is never pushed under
     them. The page shows again when the guide moves it: the sheet minimizes
     to its header (below). The sheet takes the drawer's sunken surface, so
     the white question bubbles and source cards read as objects on it. The
     sheet's own close button replaces the launcher while open. */
  @media (width < 48rem) {
    .guide-panel {
      --guide-hide: translateY(100%);
      left: 0;
      height: 100svh;
      background: var(--color-bg-sunken);
      box-shadow: var(--elevation-sheet);
    }

    /* A white header over the sunken thread marks the sheet as a drawer,
       and it is the bar that shows when the sheet minimizes. It clears the
       notch or status bar at the top of the full-height sheet. */
    .guide-header {
      padding-block-start: max(0.625rem, env(safe-area-inset-top, 0px));
      background: var(--color-bg-primary);
      border-block-end: 1px solid var(--color-divider);
    }

    .guide-heading {
      display: flex;
      align-items: center;
      min-height: var(--guide-bar-row-height);
    }

    /* Minimized: the same slide as open and close, stopped where only the
       header shows above the home indicator. */
    .guide-dock[data-open="true"][data-minimized="true"] .guide-panel {
      transform: translateY(
        calc(100% - var(--guide-bar-height) - env(safe-area-inset-bottom, 0px))
      );
    }
  }

  .guide-header {
    --guide-bar-row-height: 2.75rem;
  }

  .guide-bar {
    position: relative;
    display: flex;
    flex: 1;
    align-items: center;
    gap: 0.625rem;
    min-width: 0;
    min-height: var(--guide-bar-row-height);
    text-align: start;
    color: var(--color-text-secondary);
    touch-action: manipulation;
  }

  .guide-bar-text {
    display: grid;
    min-width: 0;
  }

  .guide-bar-status {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.75rem;
    line-height: 1.125rem;
  }

  /* Desktop: a full-height drawer as wide as the page's two gutters
     (--guide-width). The page makes room for it (global.css), so no content
     sits under it. The sunken surface and inward shadow read as a recess. */
  @media (width >= 48rem) {
    .guide-panel {
      --guide-hide: translateX(100%);
      top: 0;
      z-index: 2;
      width: var(--guide-width);
      background: var(--color-bg-sunken);
      box-shadow: var(--elevation-drawer);
    }

    /* Eased stops, not a plain two-color ramp, so the shade does not band. It
       sits under the content (z-index -1 inside the panel's stacking context). */
    .guide-panel::before {
      content: "";
      position: absolute;
      inset-block: 0;
      inset-inline-start: 0;
      z-index: -1;
      width: 2rem;
      pointer-events: none;
      background: linear-gradient(
        to right,
        var(--drawer-shade),
        color-mix(in srgb, var(--drawer-shade) 75%, transparent) 12%,
        color-mix(in srgb, var(--drawer-shade) 45%, transparent) 30%,
        color-mix(in srgb, var(--drawer-shade) 20%, transparent) 55%,
        color-mix(in srgb, var(--drawer-shade) 6%, transparent) 80%,
        transparent
      );
    }

    /* The drawer header takes the launcher's inset and size, so where the
       launcher sits in the top corner (below) the close button lands exactly
       on it: open and close stay in one spot. */
    .guide-header {
      padding-block-start: max(
        var(--guide-launch-inset),
        env(safe-area-inset-top, 0px)
      );
      padding-block-end: var(--guide-launch-inset);
      padding-inline-end: max(
        var(--guide-launch-inset),
        env(safe-area-inset-right, 0px)
      );
    }

    .guide-icon-button {
      width: var(--guide-launch-size);
      height: var(--guide-launch-size);
      margin-inline-end: 0;
    }

    .guide-icon-button::before {
      inset: -0.25rem;
    }

    /* The launcher sits under the drawer's footprint; hide it only once
       the drawer has arrived so no bare corner shows mid-slide. */
    .guide-dock[data-open="true"] .guide-launch {
      transition:
        visibility 0s linear var(--duration-drawer),
        background-color var(--duration-ui) var(--ease-out);
    }
  }

  /* Top corner only once each gutter beside the 64rem column holds the
     launcher (inset + size + clearance, 4rem); narrower, it would cover the
     banner's top corner, so it stays in the bottom corner. */
  @media (width >= 72rem) {
    .guide-dock {
      top: max(var(--guide-launch-inset), env(safe-area-inset-top, 0px));
      bottom: auto;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .guide-panel,
    .guide-dock[data-open="true"] .guide-panel {
      transition: none;
    }

    .guide-launch,
    .guide-dock[data-open="true"] .guide-launch {
      transition: none;
    }

    .guide-latest {
      animation: none;
    }
  }
</style>
