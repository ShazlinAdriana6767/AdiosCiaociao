export type Kind =
  | "album"
  | "photo"
  | "event"
  | "wish"
  | "bucket"
  | "letter"
  | "journal"
  | "fridge"
  | "song"
  | "mood"
  | "setting";
export type Visibility = "shared" | "private" | "letter";
export type Item = {
  id: string;
  kind: Kind;
  couple_id: string;
  owner_id: string;
  visibility: Visibility;
  recipient_id: string | null;
  unlock_at: string | null;
  data: Record<string, any>;
  created_at: string;
  updated_at: string;
};
export type Person = { avatar?: string | null; id: string; name: string; email?: string };
export type Page =
  | "home"
  | "archive"
  | "photobooth"
  | "calendar"
  | "letters"
  | "wishlist"
  | "fridge"
  | "notebooks"
  | "partner"
  | "soundtrack"
  | "settings";
export const localPeople: Person[] = [
  { id: "local-you", name: "You" },
  { id: "local-love", name: "Your person" },
];
export const dateKey = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
export const today = () => dateKey(new Date());
export const dateLabel = (key: string | undefined) =>
  key
    ? new Date(key + "T12:00:00+08:00").toLocaleDateString("en-MY", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "Asia/Kuala_Lumpur",
      })
    : "No date";
export const shortDate = (d: string | undefined) =>
  d
    ? new Date(d.length === 10 ? d + "T12:00:00+08:00" : d).toLocaleDateString("en-MY", {
        month: "short",
        day: "numeric",
        timeZone: "Asia/Kuala_Lumpur",
      })
    : "Anytime";
export const uuid = () =>
  globalThis.crypto?.randomUUID?.() ??
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 3) | 8).toString(16);
  });
export const within = (n: number, a: number, b: number) =>
  Math.min(b, Math.max(a, n));
export const safeLink = (s: string) => {
  try {
    const u = new URL(s);
    return ["https:", "http:"].includes(u.protocol) ? u.href : "";
  } catch {
    return "";
  }
};
export function datePlus(days: number) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return dateKey(d);
}
export function sampleItems(): Item[] {
  const created = new Date().toISOString();
  const item = (
    kind: Kind,
    data: Item["data"],
    id: string,
    opts: Partial<Item> = {},
  ): Item => ({
    id,
    kind,
    couple_id: "local",
    owner_id: "local-you",
    visibility: "shared",
    recipient_id: null,
    unlock_at: null,
    data,
    created_at: created,
    updated_at: created,
    ...opts,
  });
  return [
    item(
      "album",
      {
        title: "Little dates",
        date: datePlus(-2),
        location: "",
        caption: "A folder for the days we want to remember.",
        color: "rose",
      },
      "demo-album-one",
    ),
    item(
      "album",
      {
        title: "Photo strips",
        date: today(),
        caption: "Our photobooth creations.",
        color: "ivory",
      },
      "demo-album-two",
    ),
    item(
      "album",
      {
        title: "Everyday us",
        date: today(),
        caption: "The small in-between moments.",
        color: "olive",
      },
      "demo-album-three",
    ),
    item(
      "event",
      {
        title: "A little café date",
        date: datePlus(3),
        time: "16:00",
        place: "Somewhere cosy",
        status: "proposed",
        notes: "Pick a favourite café together.",
        budget: "",
      },
      "demo-event",
    ),
    item(
      "letter",
      {
        title: "A little hello",
        body: "Dear you,\n\nHere is a tiny sample of how our little letters will look. Replace it with a message of your own.\n\nWith love,\nYour person",
        stationery: "rose",
        status: "sent",
        read: false,
      },
      "demo-letter",
      {
        owner_id: "local-love",
        recipient_id: "local-you",
        visibility: "letter",
      },
    ),
    item(
      "wish",
      {
        title: "Find a little bookshop together",
        note: "A day for browsing.",
        url: "",
        done: false,
        priority: "Soon",
      },
      "demo-wish",
    ),
    item(
      "bucket",
      {
        title: "Make a scrapbook of our favourite dates",
        note: "",
        done: false,
      },
      "demo-bucket",
    ),
    item(
      "journal",
      {
        title: "Our first page",
        body: "A blank little notebook to fill with our own stories.",
        date: today(),
        notebook: "Our Story",
      },
      "demo-journal",
    ),
    item(
      "fridge",
      {
        title: "Save a day for us",
        body: "A tiny note for the fridge ♡",
        type: "note",
        x: 15,
        y: 12,
        rotation: -5,
        scale: 1,
        color: "rose",
      },
      "demo-note",
    ),
    item(
      "fridge",
      {
        title: "Make more memories",
        body: "Today, tomorrow, always.",
        type: "note",
        x: 53,
        y: 43,
        rotation: 6,
        scale: 1,
        color: "ivory",
      },
      "demo-note2",
    ),
  ];
}
export function canSee(item: Item, user: string) {
  if (item.visibility === "shared") return true;
  if (item.owner_id === user) return true;
  return (
    item.visibility === "letter" &&
    item.recipient_id === user &&
    (!item.unlock_at || Date.parse(item.unlock_at) <= Date.now())
  );
}
