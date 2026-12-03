"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MENU_LIST, RESUME_PATH } from "@/lib/const";
import {
  PERSONAL_PRIMARY_NAV,
  PERSONAL_TOOLS_NAV,
  isPersonalPrimaryPath,
  isPersonalToolPath,
} from "@/lib/personal-nav";
import { TrackerIcon } from "@/components/trackers/icons";
import { ModeToggle } from "./common/ModeToggle";
import HeaderMenu from "./HeaderMenu";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import NovaMark from "@/components/brand/NovaMark";
import VamsiMark from "@/components/brand/VamsiMark";
import { isTrackerHost, isTrackerPath } from "@/lib/brand";
import {
  FileText,
  Plus,
  Keyboard,
  Search,
  Terminal,
  MoreHorizontal,
} from "lucide-react";
import Modal from "./trackers/Modal";
import CaptureWorkspace from "./daily/CaptureWorkspace";
import CommandPalette from "@/components/command/CommandPalette";
import QuickSheet, {
  type QuickSheetTab,
} from "@/components/command/QuickSheet";
import ShortcutsModal from "@/components/command/ShortcutsModal";
import useNovaCommands from "@/components/command/useNovaCommands";
import usePortfolioCommands from "@/components/command/usePortfolioCommands";
import DeveloperTerminalDrawer from "./DeveloperTerminalDrawer";
import ResumeModal from "./ResumeModal";
import { useTheme } from "next-themes";
import { useAuth } from "@/lib/auth-store";
import { isOwnerEmail } from "@/lib/personal-access";

const DeepStudyCockpitModal = dynamic(
  () => import("@/components/study/DeepStudyCockpitModal"),
  { ssr: false },
);
const FullPageRevisionGate = dynamic(
  () => import("@/components/study/FullPageRevisionGate"),
  { ssr: false },
);
const StudyBreakLoungeModal = dynamic(
  () => import("@/components/study/StudyBreakLoungeModal"),
  { ssr: false },
);

const subscribeHostname = (callback: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("popstate", callback);
  window.addEventListener("hashchange", callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener("hashchange", callback);
  };
};

const getHostname = () =>
  typeof window === "undefined" ? "" : window.location.hostname;

const PORTFOLIO_DESKTOP_LABELS = new Set([
  "Work",
  "Architecture",
  "Experience",
  "Capabilities",
  "Contact",
]);

function PortfolioNavbar({ pathname }: { pathname: string }) {
  const { setTheme, resolvedTheme } = useTheme();
  const [portfolioShortcutsOpen, setPortfolioShortcutsOpen] = useState(false);
  const [portfolioPaletteOpen, setPortfolioPaletteOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [resumeOpen, setResumeOpen] = useState(false);
  const [active, setActive] = useState(MENU_LIST[0]);
  const [progress, setProgress] = useState(0);
  const portfolioCommands = usePortfolioCommands();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        document.querySelector('[role="dialog"][aria-modal="true"]')
      )
        return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPortfolioPaletteOpen((prev) => !prev);
        return;
      }

      if (e.key === "~" || e.key === "`") {
        e.preventDefault();
        setTerminalOpen((prev) => !prev);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "?") {
        e.preventDefault();
        setPortfolioShortcutsOpen((prev) => !prev);
        return;
      }

      const k = e.key.toLowerCase();
      if (k === "w") {
        document.getElementById("Work")?.scrollIntoView({ behavior: "smooth" });
      } else if (k === "a") {
        document
          .getElementById("Architecture")
          ?.scrollIntoView({ behavior: "smooth" });
      } else if (k === "o") {
        document
          .getElementById("OpenSource")
          ?.scrollIntoView({ behavior: "smooth" });
      } else if (k === "e") {
        document
          .getElementById("Experience")
          ?.scrollIntoView({ behavior: "smooth" });
      } else if (k === "s") {
        document
          .getElementById("Capabilities")
          ?.scrollIntoView({ behavior: "smooth" });
      } else if (k === "i") {
        document
          .getElementById("Impact")
          ?.scrollIntoView({ behavior: "smooth" });
      } else if (k === "c") {
        document
          .getElementById("Contact")
          ?.scrollIntoView({ behavior: "smooth" });
      } else if (k === "t") {
        document.getElementById("Top")?.scrollIntoView({ behavior: "smooth" });
      } else if (k === "m") {
        setTheme(resolvedTheme === "dark" ? "light" : "dark");
      } else if (k === "r") {
        setResumeOpen(true);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resolvedTheme, setTheme]);

  useEffect(() => {
    const onOpenTerm = () => setTerminalOpen(true);
    const onOpenShortcuts = () => setPortfolioShortcutsOpen(true);
    window.addEventListener("portfolio-open-terminal", onOpenTerm);
    window.addEventListener("portfolio-open-shortcuts", onOpenShortcuts);
    return () => {
      window.removeEventListener("portfolio-open-terminal", onOpenTerm);
      window.removeEventListener("portfolio-open-shortcuts", onOpenShortcuts);
    };
  }, []);

  useEffect(() => {
    const sections = MENU_LIST.map((val) =>
      document.getElementById(val.replace(/\s+/g, "")),
    );
    const onScroll = () => {
      const scrollTop = window.scrollY;
      const height = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(height > 0 ? (scrollTop / height) * 100 : 0);

      let current = MENU_LIST[0].replace(/\s+/g, "");
      for (const section of sections) {
        if (section && scrollTop >= section.offsetTop - 120) {
          current = section.id;
        }
      }
      if (
        window.innerHeight + scrollTop >=
        document.documentElement.scrollHeight - 40
      ) {
        current = MENU_LIST[MENU_LIST.length - 1].replace(/\s+/g, "");
      }
      setActive(current);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const menuItems = MENU_LIST.map((m) => {
    const anchor = `#${m.replace(/\s+/g, "")}`;
    return {
      label: m,
      href: pathname === "/" ? anchor : `/?#${anchor}`,
    };
  });

  const desktopMenuItems = menuItems.filter((item) =>
    PORTFOLIO_DESKTOP_LABELS.has(item.label),
  );

  const isMenuActive = (href: string) => active === href.split("#")[1];

  return (
    <nav
      data-testid="command-rail"
      className="dossier-command-rail sticky top-0 z-50 w-full border-b border-border/40 bg-background/90 backdrop-blur-lg"
    >
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-[1.5px] bg-transparent"
      >
        <div
          className="h-full bg-[var(--portfolio-ink)] transition-[width] duration-150 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-10 lg:px-16">
        <a
          href="#Top"
          aria-label="Vamsi Krishna portfolio"
          className="shrink-0 transition-opacity hover:opacity-75"
        >
          <VamsiMark variant="wordmark" label="Vamsi Krishna portfolio" />
        </a>
        <div className="flex items-center gap-2">
          <div
            data-editorial-index
            className="hidden items-center gap-1 lg:flex"
          >
            {desktopMenuItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                aria-current={isMenuActive(item.href) ? "page" : undefined}
                className={cn(
                  "dossier-rail-link relative inline-flex h-16 items-center px-3 font-sans text-[13px] font-medium tracking-[-0.01em] transition-colors",
                  isMenuActive(item.href)
                    ? "is-active text-[var(--portfolio-ink)]"
                    : "text-[var(--portfolio-muted)] hover:text-[var(--portfolio-ink)]",
                )}
              >
                <span>{item.label}</span>
                {isMenuActive(item.href) ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 bottom-0 h-[1.5px] bg-[var(--portfolio-ink)]"
                  />
                ) : null}
              </a>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setResumeOpen(true)}
            title="View interactive résumé modal"
            className="hidden h-9 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--portfolio-ink)] bg-[var(--portfolio-ink)] px-4 font-sans text-xs font-medium text-[var(--portfolio-paper)] transition-opacity hover:opacity-85 sm:inline-flex"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Resume</span>
          </button>
          <button
            type="button"
            onClick={() => setPortfolioPaletteOpen(true)}
            aria-label="Command Palette (⌘K)"
            title="Command Palette (⌘K)"
            className="inline-flex h-9 min-w-9 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--portfolio-rule)] bg-transparent px-3 font-mono text-[11px] text-[var(--portfolio-muted)] transition-colors hover:border-[var(--portfolio-ink)] hover:text-[var(--portfolio-ink)]"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="hidden lg:inline text-[10px]">⌘K</span>
          </button>
          <button
            type="button"
            onClick={() => setTerminalOpen(true)}
            aria-label="Developer Terminal (~)"
            title="Developer Terminal (~)"
            className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-transparent bg-transparent text-[var(--portfolio-muted)] transition-colors hover:border-[var(--portfolio-rule)] hover:text-[var(--portfolio-ink)] xl:inline-flex"
          >
            <Terminal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPortfolioShortcutsOpen(true)}
            aria-label="Keyboard Shortcuts (?)"
            title="Keyboard Shortcuts (?)"
            className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-transparent bg-transparent text-[var(--portfolio-muted)] transition-colors hover:border-[var(--portfolio-rule)] hover:text-[var(--portfolio-ink)] xl:inline-flex"
          >
            <Keyboard className="h-3.5 w-3.5" />
          </button>
          <ModeToggle />
          <HeaderMenu
            items={[
              ...menuItems,
              { label: "Resume (PDF)", href: RESUME_PATH },
            ]}
            ariaLabel="Open portfolio menu"
          />
        </div>
      </div>
      <CommandPalette
        open={portfolioPaletteOpen}
        onClose={() => setPortfolioPaletteOpen(false)}
        items={portfolioCommands}
        variant="portfolio"
      />
      <ShortcutsModal
        open={portfolioShortcutsOpen}
        onClose={() => setPortfolioShortcutsOpen(false)}
        variant="portfolio"
      />
      <DeveloperTerminalDrawer
        open={terminalOpen}
        onClose={() => setTerminalOpen(false)}
      />
      <ResumeModal open={resumeOpen} onClose={() => setResumeOpen(false)} />
    </nav>
  );
}

function TrackerNavbar({ pathname }: { pathname: string }) {
  const router = useRouter();
  const { setTheme, resolvedTheme } = useTheme();
  const { user } = useAuth();
  const isOwner = isOwnerEmail(user?.email);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureContext, setCaptureContext] = useState({
    returnTo: "/hub",
    date: undefined as string | undefined,
  });
  const [captureDirty, setCaptureDirty] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [quickSheet, setQuickSheet] = useState<{
    open: boolean;
    tab: QuickSheetTab;
  }>({ open: false, tab: "search" });
  const [studyCockpitOpen, setStudyCockpitOpen] = useState(false);
  const [revisionGateOpen, setRevisionGateOpen] = useState(false);
  const [breakLoungeOpen, setBreakLoungeOpen] = useState(false);
  const gPressedRef = useRef(false);
  const gTimerRef = useRef<number | null>(null);
  const toolsTriggerRef = useRef<HTMLButtonElement>(null);
  const pendingToolsDialogRef = useRef<(() => void) | null>(null);
  const novaCommands = useNovaCommands();

  const usesCompactCommandSurface = () =>
    typeof window !== "undefined" &&
    !window.matchMedia("(min-width: 1024px)").matches;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        document.querySelector('[role="dialog"][aria-modal="true"]')
      )
        return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (
          typeof window !== "undefined" &&
          !window.matchMedia("(min-width: 1024px)").matches
        ) {
          setQuickSheet((prev) => ({ open: !prev.open, tab: "search" }));
        } else {
          setPaletteOpen((prev) => !prev);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      if (gPressedRef.current) {
        gPressedRef.current = false;
        if (gTimerRef.current) window.clearTimeout(gTimerRef.current);
        const k = e.key.toLowerCase();
        if (k === "h") {
          router.push("/hub");
          e.preventDefault();
        } else if (k === "p") {
          router.push("/plan");
          e.preventDefault();
        } else if (k === "e") {
          router.push("/health");
          e.preventDefault();
        } else if (k === "v") {
          router.push("/dashboard");
          e.preventDefault();
        } else if (k === "t") {
          router.push("/todo");
          e.preventDefault();
        } else if (k === "m") {
          router.push("/more");
          e.preventDefault();
        } else if (k === "f") {
          router.push("/motivation");
          e.preventDefault();
        } else if (k === "l") {
          router.push("/log");
          e.preventDefault();
        } else if (k === "c" && isOwner) {
          router.push("/roadmap?view=study");
          e.preventDefault();
        } else if (k === "g") {
          router.push("/goal");
          e.preventDefault();
        } else if (k === "a") {
          router.push("/archive");
          e.preventDefault();
        } else if (k === "r") {
          router.push("/roadmap");
          e.preventDefault();
        } else if (k === "s") {
          router.push("/settings");
          e.preventDefault();
        }
        return;
      }

      if (e.key.toLowerCase() === "b" && isOwner) {
        setStudyCockpitOpen(true);
        return;
      }

      if (e.key.toLowerCase() === "g") {
        gPressedRef.current = true;
        if (gTimerRef.current) window.clearTimeout(gTimerRef.current);
        gTimerRef.current = window.setTimeout(() => {
          gPressedRef.current = false;
        }, 1200);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (gTimerRef.current) window.clearTimeout(gTimerRef.current);
    };
  }, [isOwner, router]);

  useEffect(() => {
    const onOpenQuickSheet = (event: Event) => {
      const detail = (event as CustomEvent<{ tab?: QuickSheetTab }>).detail;
      setQuickSheet({
        open: true,
        tab: detail?.tab === "add" ? "add" : "search",
      });
    };
    const onOpenShortcuts = () => setShortcutsOpen(true);
    window.addEventListener("nova-open-quicksheet", onOpenQuickSheet);
    window.addEventListener("nova-open-shortcuts", onOpenShortcuts);
    return () => {
      window.removeEventListener("nova-open-quicksheet", onOpenQuickSheet);
      window.removeEventListener("nova-open-shortcuts", onOpenShortcuts);
    };
  }, []);

  useEffect(() => {
    if (!isOwner) return;
    const onOpenStudy = () => setStudyCockpitOpen(true);
    const onOpenRevision = () => setRevisionGateOpen(true);
    const onOpenBreak = () => setBreakLoungeOpen(true);
    window.addEventListener("portfolio-open-study-cockpit", onOpenStudy);
    window.addEventListener("portfolio-open-revision-deck", onOpenRevision);
    window.addEventListener("portfolio-open-break-lounge", onOpenBreak);
    return () => {
      window.removeEventListener("portfolio-open-study-cockpit", onOpenStudy);
      window.removeEventListener(
        "portfolio-open-revision-deck",
        onOpenRevision,
      );
      window.removeEventListener("portfolio-open-break-lounge", onOpenBreak);
    };
  }, [isOwner]);

  const openCapture = () => {
    setCaptureContext({
      returnTo: window.location.pathname + window.location.search,
      date:
        new URLSearchParams(window.location.search).get("date") ?? undefined,
    });
    setCaptureOpen(true);
  };

  return (
    <nav
      data-testid="command-rail"
      className={cn(
        "dossier-command-rail sticky top-0 z-50 w-full border-b border-border/40 bg-background/90 backdrop-blur-lg nova-personal-nav",
        pathname === "/login" && "nova-login-nav",
      )}
    >
      <div className="nova-navigation-layout">
        <a
          href="/hub"
          aria-label="NOVA home"
          className="shrink-0 transition-opacity hover:opacity-75"
        >
          <NovaMark variant="wordmark" simple label="NOVA" />
        </a>
        <div className="nova-navigation-body">
          <div
            data-editorial-index
            className="nova-primary-links"
            data-testid="tracker-primary-nav"
          >
            {PERSONAL_PRIMARY_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={
                  isPersonalPrimaryPath(pathname, item.href)
                    ? "page"
                    : undefined
                }
                className={cn(
                  "dossier-rail-link px-3 py-1.5 text-sm transition-colors",
                  isPersonalPrimaryPath(pathname, item.href)
                    ? "is-active"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent",
                )}
              >
                <TrackerIcon name={item.icon} className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
          <div className="nova-tools-links">
            <p>Tools</p>
            {PERSONAL_TOOLS_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={
                  isPersonalToolPath(pathname, item.href) ? "page" : undefined
                }
                className={cn(
                  "dossier-rail-link",
                  isPersonalToolPath(pathname, item.href) && "is-active",
                )}
              >
                <TrackerIcon name={item.icon} className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
          <div className="hidden lg:flex flex-col gap-1 mt-3">
            <button
              type="button"
              className="dossier-rail-link flex items-center gap-2 text-left min-h-11"
              onClick={openCapture}
            >
              <Plus className="h-5 w-5" aria-hidden />
              <span>Add a record</span>
            </button>
            <button
              type="button"
              className="dossier-rail-link flex items-center gap-2 text-left min-h-11"
              onClick={() => setPaletteOpen(true)}
            >
              <Search className="h-5 w-5" aria-hidden />
              <span>Search</span>
            </button>
          </div>
          <button
            type="button"
            data-testid="header-search"
            aria-label="Search records"
            onClick={() => setQuickSheet({ open: true, tab: "search" })}
            className="lg:hidden inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <Search className="h-4 w-4" aria-hidden />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                ref={toolsTriggerRef}
                type="button"
                aria-label="Tools menu"
                className="nova-tools-trigger lg:hidden inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <span>Tools</span>
                <MoreHorizontal className="h-4 w-4" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="z-[90] w-60 p-2"
              onCloseAutoFocus={(event) => {
                const openDialog = pendingToolsDialogRef.current;
                if (!openDialog) return;
                event.preventDefault();
                pendingToolsDialogRef.current = null;
                toolsTriggerRef.current?.focus();
                requestAnimationFrame(openDialog);
              }}
            >
              {PERSONAL_TOOLS_NAV.map((item) => (
                <DropdownMenuItem
                  key={item.href}
                  asChild
                  className="min-h-11 lg:hidden"
                >
                  <Link href={item.href}>{item.label}</Link>
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem
                className="min-h-11"
                onSelect={() => {
                  pendingToolsDialogRef.current = openCapture;
                }}
              >
                <Plus className="mr-2 h-4 w-4" aria-hidden /> Add a record
              </DropdownMenuItem>
              {isOwner && (
                <DropdownMenuItem asChild className="min-h-11">
                  <a
                    data-testid="personal-study-link"
                    href="https://study.buildora.work/"
                  >
                    Study Bible
                  </a>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="min-h-11"
                onSelect={() => {
                  pendingToolsDialogRef.current = () => {
                    if (usesCompactCommandSurface()) {
                      setQuickSheet({ open: true, tab: "search" });
                    } else {
                      setPaletteOpen(true);
                    }
                  };
                }}
              >
                Search or run command
              </DropdownMenuItem>
              <DropdownMenuItem
                className="min-h-11"
                onSelect={() => {
                  pendingToolsDialogRef.current = () => setShortcutsOpen(true);
                }}
              >
                Keyboard shortcuts
              </DropdownMenuItem>
              <DropdownMenuItem
                className="min-h-11"
                onSelect={() =>
                  setTheme(resolvedTheme === "dark" ? "light" : "dark")
                }
              >
                Switch to {resolvedTheme === "dark" ? "light" : "dark"} mode
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        items={novaCommands.items}
        variant="nova"
      />
      <QuickSheet
        open={quickSheet.open}
        tab={quickSheet.tab}
        onTabChange={(tab) => setQuickSheet((prev) => ({ ...prev, tab }))}
        onClose={() => setQuickSheet((prev) => ({ ...prev, open: false }))}
        items={novaCommands.items}
        captureItems={novaCommands.captureItems}
      />
      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        variant="nova"
        isOwner={isOwner}
      />
      {isOwner && (
        <>
          <DeepStudyCockpitModal
            open={studyCockpitOpen}
            onClose={() => setStudyCockpitOpen(false)}
          />
          <FullPageRevisionGate
            open={revisionGateOpen}
            onClose={() => setRevisionGateOpen(false)}
            onOpenStudyCockpit={() => setStudyCockpitOpen(true)}
          />
          <StudyBreakLoungeModal
            open={breakLoungeOpen}
            onClose={() => setBreakLoungeOpen(false)}
          />
        </>
      )}
      <Modal
        open={captureOpen}
        onClose={() => {
          if (captureDirty && !window.confirm("Discard the unsaved entry?"))
            return;
          setCaptureOpen(false);
          setCaptureDirty(false);
        }}
        title="Add a record"
      >
        <CaptureWorkspace
          returnTo={captureContext.returnTo}
          initialDate={captureContext.date}
          onDirty={setCaptureDirty}
        />
      </Modal>
    </nav>
  );
}

const Navbar = ({ initialIsTracker }: { initialIsTracker?: boolean }) => {
  const pathname = usePathname();
  const host = useSyncExternalStore(subscribeHostname, getHostname, () => "");
  const isTracker = Boolean(
    initialIsTracker || isTrackerHost(host) || isTrackerPath(pathname),
  );
  return isTracker ? (
    <TrackerNavbar pathname={pathname} />
  ) : (
    <PortfolioNavbar pathname={pathname} />
  );
};

export default Navbar;
