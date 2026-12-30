import Image from "next/image";
import { Heart } from "lucide-react";
import { useState } from "react";
import type { World } from "@/lib/use-world";
import type { Item } from "@/lib/model";

export function nickname(name?: string) {
  switch (name?.trim().toLowerCase()) {
    case "princess anne": return "Ciaociao";
    case "hasif": return "Adios";
    default: return name || "Your person";
  }
}

const timestamp = new Intl.DateTimeFormat("en-MY", {
  timeZone: "Asia/Kuala_Lumpur",
  day: "numeric", month: "short", year: "numeric",
  hour: "numeric", minute: "2-digit", hour12: true,
});

function SentAt({ heart }: { heart: Item }) {
  return <time dateTime={heart.created_at}>{timestamp.format(new Date(heart.created_at))} MYT</time>;
}

export function MissYou({ world }: { world: World }) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const partner = world.partner;
  if (!partner || !world.me) return null;
  const me = world.me;
  const from = nickname(me.name);
  const to = nickname(partner.name);
  const hearts = world.items.filter((i) => i.kind === "mood" && i.data.type === "miss-you" &&
    ((i.owner_id === me.id && i.data.to === partner.id) ||
     (i.owner_id === partner.id && i.data.to === me.id)));
  const latest = hearts[0];
  const received = latest?.owner_id === partner.id;
  async function send() {
    if (sending) return;
    setSending(true);
    setError("");
    try {
      await world.save("mood", { type: "miss-you", to: partner!.id });
    } catch {
      setError("Your heart couldn't be sent. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }
  const sticker = latest ? "heart" : "holding-hands";
  return (
    <section className="miss-you" aria-label="Our hearts">
      <div key={latest?.id || "first"} className="heart-sticker">
        <Image src={"/images/reference-images/adiosciaociao-transparent-stickers/stickers/adios-ciaociao-" + sticker + ".png"}
          width={116} height={84} alt="" />
      </div>
      <div aria-live="polite" className="heart-message">
        <h2>{!latest ? "Send " + to + " a heart" : received ? to + " misses you" : "Heart sent to " + to}</h2>
        {latest ? <SentAt heart={latest} /> : <small>Just between {from} and {to}.</small>}
        {error && <p role="alert">{error}</p>}
      </div>
      <button className="button primary" disabled={sending} onClick={send}>
        <Heart size={17} fill="currentColor" aria-hidden />
        {sending ? "Sending..." : received ? "I miss you too" : "I miss you"}
      </button>
      {hearts.length > 1 && (
        <details>
          <summary>Our hearts ({hearts.length})</summary>
          <ol>
            {hearts.map((h) => (
              <li key={h.id}>
                <span>{h.owner_id === me.id ? from : to} &rarr; {h.owner_id === me.id ? to : from}</span>
                <SentAt heart={h} />
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
