"use client";
import { nickname } from "./miss-you";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import {
  Home as HomeIcon,
  Images,
  Camera,
  CalendarHeart,
  Mail,
  Gift,
  Pin,
  NotebookPen,
  Music,
  Settings,
  Heart,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  MoreHorizontal,
  ChevronDown,
  ChevronRight,
  ArrowUpRight,
  LockKeyhole,
  LogIn,
  Wifi,
  WifiOff,
  Cloud,
  Check,
  Info,
} from "lucide-react";
import { today, type Page } from "@/lib/model";
import { useWorld } from "@/lib/use-world";
import { cloudMisconfigured } from "@/lib/backend";
import { Portrait, Button, Dialog, Field, FormError, IconButton } from "./ui";
import {
  Home,
  Archive,
  Calendar,
  Letters,
  Wishlist,
  Fridge,
  Notebooks,
  Soundtrack,
  SettingsPage,
} from "./screens";
import Photobooth from "./photobooth";

const primary = [
  { id: "home", label: "Home", icon: HomeIcon },
  { id: "archive", label: "Our archive", icon: Images },
  { id: "photobooth", label: "Photobooth", icon: Camera },
  { id: "calendar", label: "Rendezvous", icon: CalendarHeart },
  { id: "letters", label: "Love letters", icon: Mail },
] as const;
const sharedPages = [
  { id: "wishlist", label: "Little wishes", icon: Gift },
  { id: "fridge", label: "Our fridge", icon: Pin },
  { id: "notebooks", label: "Notebooks", icon: NotebookPen },
  { id: "soundtrack", label: "Our soundtrack", icon: Music },
] as const;
const pages: Page[] = [
  "home",
  "archive",
  "photobooth",
  "calendar",
  "letters",
  "wishlist",
  "fridge",
  "notebooks",
  "soundtrack",
  "partner",
  "settings",
];
function Logo() {
  return <Image className="brand-icon" src="/images/reference-images/adiosciaociao-transparent-stickers/stickers/adios-ciaociao-heart.png" width={54} height={36} alt="" />;
}
function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <button className="brand" onClick={onClick} aria-label="adiosciaociao home">
      <Logo />
      <span>
        adiosciaociao<small>for the two of us</small>
      </span>
    </button>
  );
}
export default function Studio() {
  const world = useWorld(),
    [page, setPage] = useState<Page>("home"),
    [target, setTarget] = useState<string | undefined>(),
    [theme, setThemeState] = useState("rose"),
    [closed, setClosed] = useState(false),
    [more, setMore] = useState(false),
    [notice, setNotice] = useState(""),
    [online, setOnline] = useState(true),
    [signinError, setSigninError] = useState(""),
    [signinBusy, setSigninBusy] = useState(false);
  const [, setDay] = useState(today);
  useEffect(() => {
    setClosed(localStorage.getItem("adiosciaociao.sidebar") === "closed");
    let timer: ReturnType<typeof setTimeout>;
    function refreshDate() {
      clearTimeout(timer);
      const day = today();
      setDay(day);
      const midnight = Date.parse(day + "T00:00:00+08:00") + 86400000;
      timer = setTimeout(refreshDate, Math.max(10, midnight - Date.now()));
    }
    refreshDate();
    document.addEventListener("visibilitychange", refreshDate);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refreshDate);
    };
  }, []);
  const toast = useCallback((s: string) => setNotice(s), []);
  const navigate = useCallback((p: Page, id?: string) => {
    setPage(p);
    setTarget(id);
    setMore(false);
    if (typeof window !== "undefined") {
      const hash = "#" + p + (id ? "/" + encodeURIComponent(id) : "");
      if (window.location.hash !== hash) window.location.hash = hash;
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, []);
  const parseHash = useCallback(() => {
    const [p, i] = window.location.hash.slice(1).split("/");
    if (pages.includes(p as Page)) {
      setPage(p as Page);
      try {
        setTarget(i ? decodeURIComponent(i) : undefined);
      } catch {
        setTarget(undefined);
      }
    } else {
      setPage("home");
      setTarget(undefined);
    }
  }, []);
  const clearTarget = () => {
    setTarget(undefined);
    window.history.replaceState(
      null,
      "",
      window.location.pathname + "#" + page,
    );
  };
  useEffect(() => {
    parseHash();
    window.addEventListener("hashchange", parseHash);
    const f = () => setOnline(navigator.onLine);
    f();
    window.addEventListener("online", f);
    window.addEventListener("offline", f);
    return () => {
      window.removeEventListener("hashchange", parseHash);
      window.removeEventListener("online", f);
      window.removeEventListener("offline", f);
    };
  }, [parseHash]);
  useEffect(() => {
    if (world.me) {
      try {
        setThemeState(
          localStorage.getItem("adiosciaociao.theme." + world.me.id) || "rose",
        );
      } catch {}
    }
  }, [world.me?.id]);
  const setTheme = (s: string) => {
    setThemeState(s);
    try {
      localStorage.setItem("adiosciaociao.theme." + world.me?.id, s);
    } catch {}
  };
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 5200);
    return () => clearTimeout(t);
  }, [notice]);
  const unread = world.items.filter(
    (i) =>
      i.kind === "letter" &&
      i.recipient_id === world.me?.id &&
      !i.data.read &&
      i.data.status === "sent",
  ).length;
  const collection = [...sharedPages, {
    id: "partner" as const, label: nickname(world.partner?.name), icon: Heart,
  }];
  const activeLabel =
    [...primary, ...collection, { id: "settings", label: "Settings" }].find(
      (x) => x.id === page,
    )?.label ?? "Home";
  if (cloudMisconfigured)
    return (
      <main className="loading-screen">
        <Logo />
        <h1>adiosciaociao</h1>
        <p>
          Supabase configuration is incomplete. Set both public variables, then
          restart or redeploy.
        </p>
      </main>
    );
  if (!world.ready || (world.loading && !world.me))
    return (
      <div className="loading-screen">
        <Logo />
        <h1>adiosciaociao</h1>
        <p>Opening our little world…</p>
      </div>
    );
  if (world.cloud && !world.me)
    return (
      <main className="login-screen" data-theme={theme}>
        <div className="login-image" />
        <div className="login-panel">
          <Brand />
          <div className="login-copy">
            <span className="eyebrow">
              <LockKeyhole size={13} /> PRIVATE SPACE
            </span>
            <h1>
              Welcome home,
              <br />
              <em>love.</em>
            </h1>
            <p>Only invited accounts can open our little world.</p>
          </div>
          <form
            className="editor-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              setSigninBusy(true);
              setSigninError("");
              try {
                await world.signIn(
                  String(d.get("email")),
                  String(d.get("password")),
                );
              } catch (e) {
                setSigninError(
                  e instanceof Error ? e.message : "Could not sign in",
                );
              } finally {
                setSigninBusy(false);
              }
            }}
          >
            <Field label="Email">
              <input
                type="email"
                name="email"
                required
                autoComplete="email"
                placeholder="Your email"
              />
            </Field>
            <Field label="Password">
              <input
                name="password"
                type="password"
                required
                autoComplete="current-password"
              />
            </Field>
            <FormError message={signinError || world.error} />
            <Button type="submit" disabled={signinBusy}>
              <LogIn size={17} /> {signinBusy ? "Opening…" : "Open our world"}
            </Button>
            <small className="muted">
              No public sign-up. Ask the site owner to invite you.
            </small>
          </form>
        </div>
      </main>
    );
  const props = { world, toast, navigate, target, clearTarget };
  return (
    <div className="app-shell" data-closed={closed} data-theme={theme}>
      <aside id="sidebar" className="sidebar">
        <Brand onClick={() => navigate("home")} />
        <button className="sidebar-couple" onClick={() => navigate("settings")} aria-label="Our profiles">
          <div className="couple-avatar">
            <span><Portrait {...world.me} /></span>
            <span><Portrait {...world.partner} /></span>
          </div>
          <div>
            <strong>just us</strong>
            <small>Our private space</small>
          </div>
          <ChevronRight size={14} />
        </button>
        <nav className="side-nav" aria-label="Main navigation">
          <div className="nav-label">OUR SPACE</div>
          {primary.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={"nav-item " + (page === id ? "active" : "")}
              onClick={() => navigate(id)}
              aria-current={page === id ? "page" : undefined}
            >
              <Icon size={18} strokeWidth={1.75} />
              <span>{label}</span>
              {id === "letters" && unread > 0 && (
                <b className="nav-count">{unread}</b>
              )}
            </button>
          ))}
          <div className="nav-label second">LITTLE THINGS</div>
          {collection.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={"nav-item " + (page === id ? "active" : "")}
              aria-current={page === id ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <Icon size={18} strokeWidth={1.75} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className={"nav-item " + (page === "settings" ? "active" : "")}
            onClick={() => navigate("settings")}
          >
            <Settings size={18} strokeWidth={1.75} />
            <span>Settings</span>
          </button>
          <div className="sidebar-foot">
            <div className="status-dot" />
            <div>
              <strong>
                {world.cloud ? "Private & connected" : "Local preview"}
              </strong>
              <small>
                {world.cloud ? "Our shared space" : "Only on this device"}
              </small>
            </div>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="desktop-path">
            <button
              className="sidebar-toggle"
              aria-controls="sidebar"
              aria-expanded={!closed}
              title={closed ? "Open sidebar" : "Close sidebar"}
              onClick={() => {
                setClosed(!closed);
                localStorage.setItem("adiosciaociao.sidebar", closed ? "open" : "closed");
              }}
            >
              {closed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
            </button>
            <span>adiosciaociao</span>
            <ChevronRight size={15} />
            <strong>{activeLabel}</strong>
          </div>
          <div className="mobile-brand">
            <Brand onClick={() => navigate("home")} />
          </div>
          <div className="top-actions">
            <span className={"connection-tag " + (!online ? "offline" : "")}>
              {!online ? (
                <WifiOff size={14} />
              ) : world.cloud ? (
                <LockKeyhole size={13} />
              ) : (
                <Info size={13} />
              )}{" "}
              {!online ? "Offline" : world.cloud ? "Private" : "Preview mode"}
            </span>
            <button
              className="top-letter"
              title="Love letters"
              aria-label="Open love letters"
              onClick={() => navigate("letters")}
            >
              <Mail size={19} />
              {unread > 0 && <i />}
            </button>
            <button
              className="top-profile"
              onClick={() => navigate("settings")}
              aria-label="Open settings"
            >
              <Portrait {...world.me} />
            </button>
          </div>
        </header>
        <main className="page-content" id="main-content" key={page}>
          {world.error && <div className="form-error">{world.error}</div>}
          {page === "home" && <Home {...props} />}
          {page === "archive" && <Archive {...props} />}
          {page === "photobooth" && (
            <Photobooth
              world={world}
              toast={toast}
              onArchive={() => navigate("archive")}
            />
          )}
          {page === "calendar" && <Calendar {...props} />}
          {page === "letters" && <Letters {...props} />}
          {page === "wishlist" && <Wishlist {...props} />}
          {page === "fridge" && <Fridge {...props} />}
          {page === "partner" && <Fridge key={world.me?.id} {...props} personal />}
          {page === "notebooks" && <Notebooks {...props} />}
          {page === "soundtrack" && <Soundtrack {...props} />}
          {page === "settings" && (
            <SettingsPage
              key={world.me?.id}
              world={world}
              toast={toast}
              theme={theme}
              setTheme={setTheme}
            />
          )}
        </main>
      </div>
      <nav className="mobile-dock" aria-label="Mobile navigation">
        {primary
          .filter((p) => p.id !== "photobooth")
          .map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              aria-current={page === id ? "page" : undefined}
              className={page === id ? "active" : ""}
              onClick={() => navigate(id)}
            >
              <Icon size={21} strokeWidth={1.7} />
              <span>
                {id === "archive"
                  ? "Memories"
                  : id === "calendar"
                    ? "Dates"
                    : id === "letters"
                      ? "Letters"
                      : label}
              </span>
              {id === "letters" && unread > 0 && <i />}
            </button>
          ))}
        <button
          className={
            more ||
            !primary
              .filter((p) => p.id !== "photobooth")
              .some((p) => p.id === page)
              ? "active"
              : ""
          }
          onClick={() => setMore(true)}
        >
          <MoreHorizontal size={21} />
          <span>More</span>
        </button>
      </nav>
      {more && (
        <Dialog title="Our little things" onClose={() => setMore(false)}>
          <div className="more-grid">
            {[
              primary[2],
              ...collection,
              { id: "settings", label: "Settings", icon: Settings },
            ].map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => navigate(id as Page)}>
                <span>
                  <Icon size={23} />
                </span>
                {label}
                <ChevronRight size={15} />
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {notice && (
        <div role="status" className="toast">
          <span>
            <Heart size={16} />
          </span>
          <p>{notice}</p>
          <IconButton label="Dismiss message" onClick={() => setNotice("")}>
            <X size={16} />
          </IconButton>
        </div>
      )}
    </div>
  );
}
