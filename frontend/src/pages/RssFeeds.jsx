import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Panel } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Trash2, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";

export default function RssFeeds() {
  const [feeds, setFeeds] = useState([]);
  const [active, setActive] = useState(null);
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({ name: "", url: "", category: "general" });
  const [loading, setLoading] = useState(false);

  async function refresh() { setFeeds(await api.listFeeds()); }
  useEffect(() => { refresh(); }, []);

  async function add() {
    if (!form.name || !form.url) { toast.error("Name and URL required"); return; }
    await api.createFeed(form);
    setForm({ name: "", url: "", category: "general" });
    refresh();
  }
  async function fetchItems(f) {
    setActive(f); setLoading(true); setItems([]);
    try {
      const data = await api.feedItems(f.id);
      setItems(data.items || []);
      if (data.error) toast.error(`Feed error: ${data.error}`);
    } finally { setLoading(false); }
  }
  async function remove(id) { await api.deleteFeed(id); refresh(); if (active?.id === id) setActive(null); }
  async function pushTo(item, type) {
    const slide = {
      title: item.title.slice(0, 60),
      type,
      background: type === "breaking_news" ? "#7f1d1d" : "#0A0A0A",
      duration_seconds: 12,
      rss_feed_id: active.id,
      elements: [
        { id: "e1", type: "text", x: 60, y: 60, w: 1160, h: 90,
          content: type === "breaking_news" ? "BREAKING NEWS" : item.title.slice(0, 80),
          color: "#FFFFFF", bg: type === "breaking_news" ? "#000" : "transparent", font_size: type === "breaking_news" ? 56 : 40 },
        { id: "e2", type: "text", x: 60, y: 200, w: 1160, h: 360,
          content: item.title, color: "#FFFFFF", bg: "transparent", font_size: 32 },
      ],
    };
    if (type === "ticker") {
      slide.elements = [{ id: "e1", type: "text", x: 0, y: 480, w: 1280, h: 40,
        content: item.title, color: "#FFFFFF", bg: "#FF3B30", font_size: 22 }];
    } else if (type === "lower_third") {
      slide.elements = [
        { id: "e1", type: "text", x: 60, y: 380, w: 800, h: 60, content: item.title.slice(0, 60),
          color: "#FFFFFF", bg: "#FF3B30", font_size: 26 },
        { id: "e2", type: "text", x: 60, y: 440, w: 800, h: 36, content: "via RSS",
          color: "#FFFFFF", bg: "#0A0A0A", font_size: 16 },
      ];
    }
    await api.createSlide(slide);
    toast.success(`Sent to ${type.replace("_"," ")}`);
  }

  return (
    <div className="p-3 grid grid-cols-12 gap-3 h-[calc(100vh-3.5rem)]" data-testid="rss-page">
      <Panel title="RSS FEEDS" className="col-span-12 lg:col-span-4">
        <div className="p-3 space-y-3 border-b border-[#27272A]">
          <Input placeholder="Feed name (e.g., AP Top News)" value={form.name}
                 onChange={e => setForm({ ...form, name: e.target.value })}
                 className="rounded-none h-8 bg-[#121214] border-[#27272A]" data-testid="feed-name" />
          <Input placeholder="https://..." value={form.url}
                 onChange={e => setForm({ ...form, url: e.target.value })}
                 className="rounded-none h-8 bg-[#121214] border-[#27272A] font-mono text-xs" data-testid="feed-url" />
          <Button onClick={add} data-testid="feed-add"
                  className="w-full rounded-none h-8 bg-[#007AFF] hover:bg-[#0056b3] font-mono text-[11px] tracking-widest">
            ADD FEED
          </Button>
        </div>
        <div className="p-2 space-y-1">
          {feeds.map(f => (
            <div key={f.id}
                 className={`flex items-center gap-2 border p-2 ${active?.id === f.id ? "border-[#007AFF] bg-[#18181B]" : "border-[#27272A] bg-[#0A0A0A]"}`}>
              <button onClick={() => fetchItems(f)} className="flex-1 text-left">
                <div className="text-sm font-display">{f.name}</div>
                <div className="font-mono text-[10px] text-[#71717A] tracking-wider truncate">{f.url}</div>
              </button>
              <button onClick={() => fetchItems(f)} title="Refresh"><RefreshCw className="w-3.5 h-3.5 text-[#A1A1AA]" /></button>
              <button onClick={() => remove(f.id)}><Trash2 className="w-3.5 h-3.5 text-[#FF3B30]" /></button>
            </div>
          ))}
          {feeds.length === 0 && <div className="text-center font-mono text-[10px] tracking-widest text-[#71717A] py-6">NO FEEDS — TRY https://feeds.bbci.co.uk/news/rss.xml</div>}
        </div>
      </Panel>

      <Panel title={active ? `ITEMS — ${active.name}` : "FEED ITEMS"} className="col-span-12 lg:col-span-8">
        {loading && <div className="p-6 text-center font-mono text-[10px] tracking-widest text-[#71717A]">FETCHING…</div>}
        {!loading && items.length === 0 && (
          <div className="p-12 text-center font-mono text-[10px] tracking-widest text-[#71717A]">SELECT A FEED</div>
        )}
        <div className="p-2 space-y-2">
          {items.map((it, idx) => (
            <div key={idx} className="border border-[#27272A] bg-[#0A0A0A] p-3">
              <div className="font-display text-sm font-semibold">{it.title}</div>
              {it.published && <div className="font-mono text-[10px] text-[#71717A] tracking-wider mt-0.5">{it.published}</div>}
              {it.summary && <div className="text-xs text-[#A1A1AA] mt-1 line-clamp-2" dangerouslySetInnerHTML={{ __html: it.summary }} />}
              <div className="flex flex-wrap gap-1 mt-2">
                {["slide","ticker","lower_third","breaking_news","full_card"].map(t => (
                  <Button key={t} size="sm" onClick={() => pushTo(it, t)}
                          data-testid={`push-${t}-${idx}`}
                          className="h-6 rounded-none bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] font-mono text-[9px] tracking-widest">
                    <Send className="w-3 h-3 mr-1" />{t.replace("_"," ").toUpperCase()}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
