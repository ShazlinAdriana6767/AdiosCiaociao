"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import {
  cloudConfigured,
  supabase,
  saveLocalMedia,
  removeLocalMedia,
  compressImage,
  request,
} from "./backend";
import {
  canSee,
  Item,
  Kind,
  Person,
  Visibility,
  localPeople,
  sampleItems,
  today,
  uuid,
} from "./model";
import { videoExtension, videoLimit } from "./media";
type Options = {
  visibility?: Visibility;
  recipient_id?: string | null;
  unlock_at?: string | null;
  id?: string;
};
const ITEMS_KEY = "adiosciaociao.items.v1";
const PEOPLE_KEY = "adiosciaociao.people.v1";
const PERSON_KEY = "adiosciaociao.user.v1";
export function useWorld() {
  const [all, setAll] = useState<Item[]>([]),
    [people, setPeople] = useState<Person[]>(localPeople),
    [me, setMe] = useState<Person | null>(null),
    [couple, setCouple] = useState("local"),
    [ready, setReady] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const active = useRef<string | null>(null);
  const cloud = cloudConfigured;
  const loadCloud = useCallback(async (userId: string) => {
    if (!supabase) return;
    active.current = userId;
    try {
      const { data: membership, error: merror } = await supabase
        .from("couple_members")
        .select("couple_id,user_id,display_name")
        .eq("user_id", userId)
        .maybeSingle();
      if (merror) throw Error(merror.message);
      if (!membership) {
        setMe(null);
        setAll([]);
        setError(
          "This account has no invitation to adiosciaociao. Ask the owner to add your account in Supabase.",
        );
        return;
      }
      const [pm, rs] = await Promise.all([
        supabase
          .from("couple_members")
          .select("user_id,display_name,avatar")
          .eq("couple_id", membership.couple_id),
        supabase
          .from("world_items")
          .select("*")
          .eq("couple_id", membership.couple_id)
          .order("created_at", { ascending: false }),
      ]);
      if (pm.error || rs.error)
        throw Error(pm.error?.message || rs.error?.message);
      if (active.current !== userId) return;
      const members: Person[] = (pm.data ?? []).map((x) => ({
        id: x.user_id,
        name: x.display_name,
        avatar: x.avatar,
      }));
      setPeople(members);
      setMe(
        members.find((p) => p.id === userId) ?? {
          id: userId,
          name: membership.display_name,
        },
      );
      setCouple(membership.couple_id);
      setAll((rs.data ?? []) as Item[]);
      setError("");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not load the shared space.",
      );
      setMe(null);
      setAll([]);
    } finally {
      setReady(true);
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!supabase) {
      try {
        const v = localStorage.getItem(ITEMS_KEY),
          pl = localStorage.getItem(PEOPLE_KEY);
        setAll(v ? JSON.parse(v) : sampleItems());
        const list: Person[] = pl ? JSON.parse(pl) : localPeople;
        setPeople(list);
        const id = localStorage.getItem(PERSON_KEY) || list[0].id;
        setMe(list.find((p) => p.id === id) || list[0]);
      } catch {
        setAll(sampleItems());
        setMe(localPeople[0]);
      }
      setReady(true);
      setLoading(false);
      return;
    }
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      if (data.session) void loadCloud(data.session.user.id);
      else {
        setReady(true);
        setLoading(false);
      }
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!alive) return;
      if (session) {
        setTimeout(() => {
          if (alive) void loadCloud(session.user.id);
        }, 0);
      } else {
        active.current = null;
        setMe(null);
        setAll([]);
        setReady(true);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, [loadCloud]);
  useEffect(() => {
    if (!cloud && ready) {
      try {
        localStorage.setItem(ITEMS_KEY, JSON.stringify(all));
        localStorage.setItem(PEOPLE_KEY, JSON.stringify(people));
        if (me) localStorage.setItem(PERSON_KEY, me.id);
      } catch {
        setError(
          "Your browser storage is full. Export or remove old preview data.",
        );
      }
    }
  }, [all, people, me, ready, cloud]);
  useEffect(() => {
    if (!supabase || !me) return;
    const c = supabase
      .channel("world-" + couple)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "world_items",
          filter: "couple_id=eq." + couple,
        },
        () => {
          void loadCloud(me.id);
        },
      )
      .subscribe();
    const refresh = () => void loadCloud(me.id);
    window.addEventListener("focus", refresh);
    const interval = window.setInterval(refresh, 30000);
    return () => {
      void supabase?.removeChannel(c);
      window.removeEventListener("focus", refresh);
      clearInterval(interval);
    };
  }, [me?.id, couple, loadCloud]);
  const partner = people.find((p) => p.id !== me?.id);
  const signIn = async (email: string, password: string) => {
    if (!supabase) throw Error("Cloud mode is not configured.");
    setLoading(true);
    const r = await supabase.auth.signInWithPassword({ email, password });
    if (r.error) {
      setLoading(false);
      throw Error(r.error.message);
    }
    if (r.data.user) await loadCloud(r.data.user.id);
  };
  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
      setAll([]);
      setMe(null);
    }
  };
  const save = async (
    kind: Kind,
    data: Item["data"],
    opts: Options = {},
  ): Promise<Item> => {
    if (!me) throw Error("Sign in first.");
    const time = new Date().toISOString();
    const item: Item = {
      id: opts.id ?? uuid(),
      kind,
      couple_id: couple,
      owner_id: me.id,
      visibility: opts.visibility ?? "shared",
      recipient_id: opts.recipient_id ?? null,
      unlock_at: opts.unlock_at ?? null,
      data,
      created_at: time,
      updated_at: time,
    };
    if (supabase && kind === "mood" && data.type === "miss-you") {
      // Use the database clock so both phones see the same time.
      const { data: saved, error } = await supabase.from("world_items")
        .insert({ id: item.id, owner_id: me.id, couple_id: couple, kind, data })
        .select("created_at,updated_at").single();
      if (error) throw Error(error.message);
      Object.assign(item, saved);
    } else if (supabase) {
      const { error } = await supabase.from("world_items").insert(item);
      if (error) throw Error(error.message);
    }
    setAll((prev) => [item, ...prev.filter((i) => i.id !== item.id)]);
    return item;
  };
  const update = async (
    item: Item,
    data: Item["data"],
    patch: Partial<
      Pick<Item, "visibility" | "recipient_id" | "unlock_at">
    > = {},
  ) => {
    const modified = {
      ...item,
      ...patch,
      data: { ...item.data, ...data },
      updated_at: new Date().toISOString(),
    };
    if (supabase) {
      const { error } = await supabase
        .from("world_items")
        .update({
          data: modified.data,
          visibility: modified.visibility,
          recipient_id: modified.recipient_id,
          unlock_at: modified.unlock_at,
          updated_at: modified.updated_at,
        })
        .eq("id", item.id)
        .select("id")
        .single();
      if (error) throw Error(error.message);
    }
    setAll((prev) => prev.map((x) => (x.id === item.id ? modified : x)));
    return modified;
  };
  const remove = async (item: Item) => {
    if (supabase) {
      const { error } = await supabase
        .from("world_items")
        .delete()
        .eq("id", item.id)
        .select("id")
        .single();
      if (error) throw Error(error.message);
      if (
        item.kind === "photo" &&
        item.data.storagePath &&
        item.owner_id === me?.id
      )
        await supabase.storage
          .from("couple-media")
          .remove([item.data.storagePath]);
    } else if (item.kind === "photo" && item.data.assetId)
      await removeLocalMedia(item.data.assetId);
    setAll((prev) => prev.filter((x) => x.id !== item.id));
  };
  const upload = async (file: Blob, details: Record<string, any>) => {
    if (!me) throw Error("Sign in first.");
    const id = uuid();
    const video = videoExtension(file.type);
    if (file.type.startsWith("video/") && !video) throw Error("Choose MP4, MOV or WebM.");
    if (video && (!file.size || file.size > videoLimit)) throw Error("Choose a video up to 50 MB.");
    if (video && supabase) {
      const prepare = async (extra = {}) => (await request("/api/videos", {
        method: "POST", body: JSON.stringify({ mime: file.type, size: file.size, ...extra }),
      })).json();
      const ticket = await prepare();
      const bucket = supabase.storage.from("couple-media");
      const { error } = await bucket.uploadToSignedUrl(ticket.path, ticket.token, file, {
        contentType: file.type,
      });
      if (error) throw Error(error.message);
      const { item } = await prepare({ id: ticket.id, details });
      setAll((prev) => [item, ...prev.filter((p) => p.id !== item.id)]);
      return item as Item;
    }
    const blob = video ? file : await compressImage(file);
    if (supabase) {
      const path = [couple, me.id, id + ".jpg"].join("/");
      const up = await supabase.storage
        .from("couple-media")
        .upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (up.error) throw Error(up.error.message);
      try {
        return await save(
          "photo",
          {
            ...details,
            storagePath: path,
            mime: "image/jpeg",
            size: blob.size,
          },
          { id },
        );
      } catch (e) {
        await supabase.storage.from("couple-media").remove([path]);
        throw e;
      }
    }
    await saveLocalMedia(id, blob);
    try {
      return await save(
        "photo",
        { ...details, assetId: id, mime: blob.type, size: blob.size },
        { id },
      );
    } catch (e) {
      await removeLocalMedia(id);
      throw e;
    }
  };
  const transfer = async (item: Item) => {
    if (!supabase)
      throw Error(
        "Google Drive is available after Supabase and the Drive credentials are configured. Local preview photos can be downloaded now.",
      );
    const r = await request("/api/drive/transfer", {
      method: "POST",
      body: JSON.stringify({ photoId: item.id }),
    });
    const { item: updated } = await r.json();
    setAll((prev) => prev.map((x) => (x.id === item.id ? updated : x)));
    return updated as Item;
  };
  const markRead = async (item: Item) => {
    if (item.recipient_id !== me?.id || item.data.read) return;
    if (supabase) {
      const { error } = await supabase.rpc("mark_letter_read", {
        letter_id: item.id,
      });
      if (error) throw Error(error.message);
    } else {
      setAll((prev) =>
        prev.map((x) =>
          x.id === item.id ? { ...x, data: { ...x.data, read: true } } : x,
        ),
      );
      return;
    }
    setAll((prev) =>
      prev.map((x) =>
        x.id === item.id ? { ...x, data: { ...x.data, read: true } } : x,
      ),
    );
  };
  const saveProfile = async (name: string, avatar: string | null) => {
    if (!me) return;
    if (supabase) {
      const { error } = await supabase
        .from("couple_members")
        .update({ display_name: name, avatar })
        .eq("user_id", me.id)
        .select("user_id")
        .single();
      if (error) throw Error(error.message);
    }
    setPeople((prev) => prev.map((x) => (x.id === me.id ? { ...x, name, avatar } : x)));
    setMe((current) => current?.id === me.id ? { ...current, name, avatar } : current);
  };
  const switchLocal = (id: string) => {
    if (!cloud) {
      const p = people.find((x) => x.id === id);
      if (p) setMe(p);
    }
  };
  const clearDemo = () => {
    if (!cloud) setAll((prev) => prev.filter((x) => !x.id.startsWith("demo-")));
  };
  const visible = me ? (cloud ? all : all.filter((i) => canSee(i, me.id))) : [];
  return {
    cloud,
    ready,
    loading,
    error,
    me,
    partner,
    people,
    couple,
    items: visible,
    signIn,
    signOut,
    save,
    update,
    remove,
    upload,
    transfer,
    markRead,
    saveProfile,
    switchLocal,
    clearDemo,
    reload: () => me && loadCloud(me.id),
  };
}
export type World = ReturnType<typeof useWorld>;
