/**
 * App Router template: remounts on every navigation, so the enter animation
 * replays as a soft page transition on both surfaces. Pure CSS — no client
 * JS, no layout shift, and fully disabled under prefers-reduced-motion.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="nova-route-enter">{children}</div>;
}
