import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Panel } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Type, Image as ImageIcon, Rss as RssIcon, CloudSun } from "lucide-react";
import { toast } from "sonner";

const SLIDE_TYPES = [
  { v: "slide", l: "FULLSCREEN" },
  { v: "multiview", l: "MULTIVIEW" },
  { v: "ticker", l: "TICKER" },
  { v: "lower_third", l: "LOWER 3RD" },
  { v: "breaking_news", l: "BREAKING" },
  { v: "full_card", l: "FULL CARD" },
];

function defaultSlide(type) {
  const base = {
    title: "Untitled",
    type,
    background: type === "breaking_news" ? "#7f1d1d" : "#0A0A0A",
    elements: [],
    duration_seconds: 8,
    rss_feed_id: null,
  };
  if (type === "lower_third") {
    base.background = "rgba(0,0,0,0.0)";
    base.elements = [
      { id: "e1", type: "text", x: 60, y: 380, w: 600, h: 60, content: "ANCHOR NAME", color: "#FFFFFF", bg: "#FF3B30", font_size: 28 },
      { id: "e2", type: "text", x: 60, y: 440, w: 600, h: 36, content: "Title / Location", color: "#FFFFFF", bg: "#0A0A0A", font_size: 18 },
    ];
  } else if (type === "ticker") {
    base.elements = [{ id: "e1", type: "text", x: 0, y: 480, w: 1280, h: 40, content: "BREAKING — Ticker text scrolls here", color: "#FFFFFF", bg: "#FF3B30", font_size: 22 }];
  } else if (type === "breaking_news") {
    base.elements = [
      { id: "e1", type: "text", x: 60, y: 60, w: 1160, h: 90, content: "BREAKING NEWS", color: "#FFFFFF", bg: "#000000", font_size: 56 },
      { id: "e2", type: "text", x: 60, y: 200, w: 1160, h: 220, content: "Headline goes here…", color: "#FFFFFF", bg: "transparent", font_size: 36 },
    ];
  } else if (type === "full_card") {
    base.elements = [{ id: "e1", type: "text", x: 80, y: 80, w: 1120, h: 100, content: "FULL CARD TITLE", color: "#FFFFFF", bg: "transparent", font_size: 48 }];
  } else {
    base.elements = [{ id: "e1", type: "text", x: 80, y: 220, w: 1120, h: 100, content: "Slide Title", color: "#FFFFFF", bg: "transparent", font_size: 56 }];
  }
  return base;
}

export default function StudioOne() {
  const [slides, setSlides] = useState([]);
  const [feeds, setFeeds] = useState([]);
  const [active, setActive] = useState(null);
  const [filter, setFilter] = useState("all");

  async function refresh() {
    const all = await api.listSlides();
    setSlides(all);
    const f = await api.listFeeds();
    setFeeds(f);
  }
  useEffect(() => { refresh(); }, []);

  async function newSlide(type) {
    const s = await api.createSlide(defaultSlide(type));
    toast.success(`Created ${type.replace("_", " ")} slide`);
    await refresh();
    setActive(s);
  }
  async function saveSlide() {
    if (!active) return;
    const updated = await api.updateSlide(active.id, active);
    toast.success("Slide saved");
    setActive(updated);
    refresh();
  }
  async function deleteSlide(s) {
    if (!window.confirm(`Delete "${s.title}"?`)) return;
    await api.deleteSlide(s.id);
    if (active?.id === s.id) setActive(null);
    refresh();
  }
  function updateElement(eid, patch) {
    setActive(a => ({ ...a, elements: a.elements.map(e => e.id === eid ? { ...e, ...patch } : e) }));
  }
  function addElement(type) {
    const e = { id: `e${Date.now()}`, type, x: 100, y: 100, w: 400, h: 80,
                content: type === "text" ? "New text" : "", color: "#FFFFFF", bg: "transparent", font_size: 24 };
    setActive(a => ({ ...a, elements: [...a.elements, e] }));
  }
  function removeElement(eid) {
    setActive(a => ({ ...a, elements: a.elements.filter(e => e.id !== eid) }));
  }

  const filtered = filter === "all" ? slides : slides.filter(s => s.type === filter);

  return (
    <div className="p-3 grid grid-cols-12 gap-3 h-[calc(100vh-3.5rem)]" data-testid="studio-one-page">
      {/* Slide Library */}
      <Panel title="SLIDE LIBRARY" className="col-span-12 lg:col-span-3"
        right={
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="h-7 w-[120px] rounded-none bg-[#121214] border-[#27272A] font-mono text-[10px] tracking-widest">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-none bg-[#121214] border-[#27272A] font-mono text-[11px]">
              <SelectItem value="all">ALL</SelectItem>
              {SLIDE_TYPES.map(t => <SelectItem key={t.v} value={t.v}>{t.l}</SelectItem>)}
            </SelectContent>
          </Select>
        }>
        <div className="p-2 grid grid-cols-2 gap-2 border-b border-[#27272A]">
          {SLIDE_TYPES.map(t => (
            <Button key={t.v} data-testid={`new-${t.v}`} onClick={() => newSlide(t.v)} size="sm"
                    className="rounded-none h-7 bg-[#18181B] hover:bg-[#27272A] font-mono text-[9px] tracking-widest border border-[#27272A]">
              <Plus className="w-3 h-3 mr-1" />{t.l}
            </Button>
          ))}
        </div>
        <div className="p-2 space-y-1">
          {filtered.map(s => (
            <button key={s.id} onClick={() => setActive(s)}
                    data-testid={`slide-item-${s.id}`}
                    className={`w-full text-left p-2 border ${active?.id === s.id ? "border-[#007AFF] bg-[#18181B]" : "border-[#27272A] hover:bg-[#121214]"}`}>
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] text-[#A1A1AA] tracking-widest">{(SLIDE_TYPES.find(t => t.v === s.type)?.l) || s.type}</span>
                <Trash2 onClick={(e) => { e.stopPropagation(); deleteSlide(s); }}
                        className="w-3 h-3 text-[#71717A] hover:text-[#FF3B30] cursor-pointer" />
              </div>
              <div className="text-sm truncate">{s.title}</div>
            </button>
          ))}
          {filtered.length === 0 && <div className="text-center text-[#71717A] font-mono text-[10px] tracking-widest py-8">NO SLIDES</div>}
        </div>
      </Panel>

      {/* Canvas */}
      <Panel title={active ? `CANVAS — ${active.title}` : "CANVAS"} className="col-span-12 lg:col-span-6"
        right={active && <Button data-testid="save-slide" onClick={saveSlide} size="sm"
                                  className="h-7 rounded-none bg-[#22C55E] hover:bg-[#16a34a] text-black font-mono text-[10px] tracking-widest">SAVE</Button>}>
        {active ? (
          <div className="p-3">
            <div className="relative aspect-video w-full bg-black border border-[#27272A] overflow-hidden"
                 style={{ background: active.background }}
                 data-testid="canvas-area">
              <div className="absolute inset-0 grid-bg opacity-40 pointer-events-none" />
              {active.elements.map(el => (
                <div key={el.id}
                     style={{
                       position: "absolute",
                       left: `${(el.x/1280)*100}%`,
                       top: `${(el.y/720)*100}%`,
                       width: `${(el.w/1280)*100}%`,
                       height: `${(el.h/720)*100}%`,
                       background: el.bg,
                       color: el.color,
                       fontSize: `${(el.font_size/720)*100}cqh`,
                       display: "flex", alignItems: "center", padding: "0 12px",
                     }}
                     className="font-display font-bold border border-dashed border-white/20">
                  {el.type === "image" && el.src
                    ? <img src={el.src} alt="" className="w-full h-full object-cover" />
                    : el.content}
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button onClick={() => addElement("text")} size="sm" data-testid="add-text"
                      className="h-7 rounded-none bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] font-mono text-[10px] tracking-widest">
                <Type className="w-3 h-3 mr-1" />TEXT
              </Button>
              <Button onClick={() => addElement("image")} size="sm" data-testid="add-image"
                      className="h-7 rounded-none bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] font-mono text-[10px] tracking-widest">
                <ImageIcon className="w-3 h-3 mr-1" />IMAGE
              </Button>
              <Button onClick={() => addElement("rss")} size="sm" data-testid="add-rss"
                      className="h-7 rounded-none bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] font-mono text-[10px] tracking-widest">
                <RssIcon className="w-3 h-3 mr-1" />RSS
              </Button>
              <Button onClick={() => addElement("weather")} size="sm" data-testid="add-weather"
                      className="h-7 rounded-none bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] font-mono text-[10px] tracking-widest">
                <CloudSun className="w-3 h-3 mr-1" />WEATHER
              </Button>
            </div>
          </div>
        ) : (
          <div className="h-full flex items-center justify-center text-[#71717A] font-mono text-xs tracking-widest">
            SELECT OR CREATE A SLIDE
          </div>
        )}
      </Panel>

      {/* Inspector */}
      <Panel title="INSPECTOR" className="col-span-12 lg:col-span-3">
        {active ? (
          <div className="p-3 space-y-3">
            <div>
              <Label className="font-mono text-[10px] tracking-widest">TITLE</Label>
              <Input value={active.title}
                     data-testid="inspector-title"
                     onChange={e => setActive({ ...active, title: e.target.value })}
                     className="rounded-none h-8 bg-[#121214] border-[#27272A]" />
            </div>
            <div>
              <Label className="font-mono text-[10px] tracking-widest">BACKGROUND</Label>
              <Input value={active.background}
                     onChange={e => setActive({ ...active, background: e.target.value })}
                     className="rounded-none h-8 bg-[#121214] border-[#27272A] font-mono text-xs" />
            </div>
            <div>
              <Label className="font-mono text-[10px] tracking-widest">DURATION (s)</Label>
              <Input type="number" value={active.duration_seconds}
                     onChange={e => setActive({ ...active, duration_seconds: +e.target.value })}
                     className="rounded-none h-8 bg-[#121214] border-[#27272A] font-mono" />
            </div>
            <div>
              <Label className="font-mono text-[10px] tracking-widest">RSS FEED BIND</Label>
              <Select value={active.rss_feed_id || "none"} onValueChange={v => setActive({ ...active, rss_feed_id: v === "none" ? null : v })}>
                <SelectTrigger className="h-8 rounded-none bg-[#121214] border-[#27272A]"><SelectValue /></SelectTrigger>
                <SelectContent className="rounded-none bg-[#121214] border-[#27272A]">
                  <SelectItem value="none">— None —</SelectItem>
                  {feeds.map(f => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="border-t border-[#27272A] pt-3">
              <div className="font-mono text-[10px] tracking-widest text-[#A1A1AA] mb-2">ELEMENTS ({active.elements.length})</div>
              {active.elements.map(el => (
                <div key={el.id} className="border border-[#27272A] p-2 mb-2">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[10px] text-[#71717A] tracking-widest">{el.type.toUpperCase()}</span>
                    <Trash2 className="w-3 h-3 text-[#FF3B30] cursor-pointer" onClick={() => removeElement(el.id)} />
                  </div>
                  {el.type === "text" && (
                    <Textarea value={el.content} onChange={e => updateElement(el.id, { content: e.target.value })}
                              rows={2}
                              className="rounded-none bg-[#0A0A0A] border-[#27272A] text-xs" />
                  )}
                  {el.type === "image" && (
                    <Input value={el.src || ""} placeholder="image URL"
                           onChange={e => updateElement(el.id, { src: e.target.value })}
                           className="rounded-none h-7 bg-[#0A0A0A] border-[#27272A] text-xs" />
                  )}
                  <div className="grid grid-cols-2 gap-1 mt-1">
                    <Input type="number" value={el.x} onChange={e => updateElement(el.id, { x: +e.target.value })}
                           className="rounded-none h-7 bg-[#0A0A0A] border-[#27272A] font-mono text-[10px]" placeholder="x" />
                    <Input type="number" value={el.y} onChange={e => updateElement(el.id, { y: +e.target.value })}
                           className="rounded-none h-7 bg-[#0A0A0A] border-[#27272A] font-mono text-[10px]" placeholder="y" />
                    <Input type="number" value={el.w} onChange={e => updateElement(el.id, { w: +e.target.value })}
                           className="rounded-none h-7 bg-[#0A0A0A] border-[#27272A] font-mono text-[10px]" placeholder="w" />
                    <Input type="number" value={el.h} onChange={e => updateElement(el.id, { h: +e.target.value })}
                           className="rounded-none h-7 bg-[#0A0A0A] border-[#27272A] font-mono text-[10px]" placeholder="h" />
                    <Input value={el.color} onChange={e => updateElement(el.id, { color: e.target.value })}
                           className="rounded-none h-7 bg-[#0A0A0A] border-[#27272A] font-mono text-[10px]" placeholder="color" />
                    <Input value={el.bg} onChange={e => updateElement(el.id, { bg: e.target.value })}
                           className="rounded-none h-7 bg-[#0A0A0A] border-[#27272A] font-mono text-[10px]" placeholder="bg" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-6 text-center text-[#71717A] font-mono text-[10px] tracking-widest">NO SLIDE SELECTED</div>
        )}
      </Panel>
    </div>
  );
}
