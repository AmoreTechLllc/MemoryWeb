import { useEffect, useRef } from "react";
import { f7, f7ready } from "framework7-react";
import type { Router, View } from "framework7/types";

// Connects Android's back button (and the browser's) to the app.
//
// Framework7's own `browserHistory` setting isn't used, because it doesn't
// record tab switches: back could move a page in a tab you can't see. Instead,
// the browser gets one history entry for each step back the app can take:
//
//   1. each open sheet, menu or dialog (useBackLayer)
//   2. each page in the current tab's stack
//   3. the return to the Home tab, and the pages open there
//
// Entries are added as things open, never in reply to a back press if it can be
// helped. Chrome skips entries that were added without a tap, which would close
// the app too early.

type Layer = {
  levels: number;
  onBack: () => void | false;
  // The view and the page in its stack that the layer belongs to. A layer
  // without a view covers the whole app.
  view: View.View | null;
  page: number;
};

const STATE_KEY = "paperBack";
const layers: Layer[] = [];

let running = false;
let covered = false;
let animatePages = true;
let showHome = () => {};
let entries = 0; // history entries added that haven't been used
let owed = 0; // back presses that haven't been applied yet
let traversing = false; // waiting for our own history.go()
let traverseTimer = 0;
let timer = 0;

// Framework7 throws if this is read before it has started
export function currentView() {
  return f7?.initialized ? (f7.views.current as View.View) : undefined;
}
const stackSize = (view: View.View) => Math.max(1, view.router.history.length);

function readEntries() {
  const value: unknown = (window.history.state as Record<string, unknown> | null)?.[STATE_KEY];
  return typeof value === "number" ? value : 0;
}

function layersIn(view: View.View) {
  const size = stackSize(view);
  return layers.filter((layer) => layer.view === view && layer.page <= size);
}

function countLevels(list: Layer[]) {
  return list.reduce((total, layer) => total + layer.levels, 0);
}

function stepsIn(view: View.View) {
  return countLevels(layersIn(view)) + stackSize(view) - 1;
}

function stepsAvailable() {
  const steps = countLevels(layers.filter((layer) => !layer.view));
  const view = currentView();
  if (covered || !view) return steps;
  // Back from another tab returns to Home, then through any pages open there
  return steps + stepsIn(view) + (view === f7.views.main ? 0 : 1 + stepsIn(f7.views.main));
}

function stepBack(): void | false {
  const open = (layer: Layer) => layer.levels > 0;
  const overlay = layers.filter((layer) => !layer.view && open(layer)).at(-1);
  if (overlay) return overlay.onBack();

  const view = currentView();
  if (covered || !view) return;
  const size = stackSize(view);
  const layer = layersIn(view).filter((item) => item.page === size && open(item)).at(-1);
  if (layer) return layer.onBack();

  if (size > 1) (view.router as Router.Router).back(undefined, { animate: animatePages });
  else if (view !== f7.views.main) showHome();
}

// Makes the browser's entries match what the app can step back through.
function sync() {
  if (!running || traversing || owed) return;
  const wanted = stepsAvailable();
  while (entries < wanted) {
    entries += 1;
    window.history.pushState({ ...window.history.state, [STATE_KEY]: entries }, "");
  }
  if (entries > wanted) {
    traversing = true;
    window.history.go(wanted - entries);
    // In case the browser never reports the move
    traverseTimer = window.setTimeout(finishTraverse, 1000);
  }
}

function finishTraverse() {
  window.clearTimeout(traverseTimer);
  traversing = false;
  entries = readEntries();
  schedule();
}

function applyBack() {
  if (!owed) {
    sync();
    return;
  }
  const view = currentView();
  // A page is still moving. routeChanged calls this again when it stops.
  if (view && !view.router.allowPageChange) return;
  owed -= 1;
  if (stepBack() === false) owed = 0;
  schedule();
}

function schedule() {
  if (!running) return;
  window.clearTimeout(timer);
  timer = window.setTimeout(applyBack, 50);
}

function handlePopState() {
  if (traversing) {
    finishTraverse();
    return;
  }
  const next = readEntries();
  const used = entries - next;
  entries = next;
  if (used > 0) {
    owed += used;
    applyBack();
  } else {
    // Forward can't reopen what was closed, so return to where the app is
    schedule();
  }
}

export function startBackButton(onShowHome: () => void) {
  const nav = navigator as Navigator & { standalone?: boolean };
  // An installed iPhone app has no back button, and history entries would turn
  // on Safari's own edge swipe, which competes with Framework7's.
  if (nav.standalone) return () => {};

  const events = ["routeChange", "routeChanged", "tabShow", "pageAfterIn"] as const;
  let stopped = false;
  showHome = onShowHome;
  // Safari has already animated its own edge swipe
  animatePages = !("standalone" in nav);

  f7ready(() => {
    if (stopped) return;
    running = true;
    // After a reload the old entries are still there, but the app starts again
    entries = readEntries();
    events.forEach((name) => f7.on(name, schedule));
    window.addEventListener("popstate", handlePopState);
    schedule();
  });

  return () => {
    stopped = true;
    if (!running) return;
    running = false;
    window.clearTimeout(timer);
    events.forEach((name) => f7.off(name, schedule));
    window.removeEventListener("popstate", handlePopState);
  };
}

// While onboarding covers the app, back must not move the pages under it.
export function setAppCovered(value: boolean) {
  covered = value;
  schedule();
}

type BackLayerOptions = {
  // Covers the whole app instead of belonging to the current page
  global?: boolean;
  // Sits below the page's other layers, whenever it opens
  bottom?: boolean;
};

// Lets back close something that isn't a page. `levels` is how many back
// presses it can take: 0 or false while closed. Return false from `onBack` if
// it stayed open.
export function useBackLayer(
  levels: number | boolean,
  onBack: () => void | false,
  { global = false, bottom = false }: BackLayerOptions = {},
) {
  const count = Number(levels);
  const active = count > 0;
  const handler = useRef(onBack);
  const current = useRef<Layer | null>(null);

  useEffect(() => {
    handler.current = onBack;
  });

  useEffect(() => {
    if (!active) return;
    const view = global ? null : (currentView() ?? null);
    const layer: Layer = {
      levels: 1,
      onBack: () => handler.current(),
      view,
      page: view ? stackSize(view) : 0,
    };
    current.current = layer;
    if (bottom) layers.unshift(layer);
    else layers.push(layer);
    schedule();
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      current.current = null;
      schedule();
    };
  }, [active, global, bottom]);

  useEffect(() => {
    if (!current.current) return;
    current.current.levels = count;
    schedule();
  }, [count]);
}
