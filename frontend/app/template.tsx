// A template re-mounts on every navigation (unlike layout, which persists),
// so the CSS mount animation on `.route-transition` replays on each route
// change — giving a page-enter transition. Kept opacity-only on purpose:
// a `transform` here would re-anchor the auth page's `background-attachment:fixed`
// grid and the landing's `position:sticky` nav, causing a flicker.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="route-transition">{children}</div>;
}
