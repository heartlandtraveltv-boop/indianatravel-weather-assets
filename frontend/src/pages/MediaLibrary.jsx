import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useStore } from "@/lib/store";
import { Panel } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Cloud } from "lucide-react";
import { toast } from "sonner";

export default function MediaLibrary() {
  const { channels, activeChannel } = useStore();
  const [programs, setPrograms] = useState([]);
  const [form, setForm] = useState({ title: "", mega_link: "", duration_seconds: 0,
                                     thumbnail: "", description: "", channel_id: "" });

  async function refresh() {
    const list = await api.listPrograms();
    setPrograms(list);
  }
  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    if (activeChannel && !form.channel_id) setForm(f => ({ ...f, channel_id: activeChannel.id }));
  }, [activeChannel]);

  async function add() {
    if (!form.title || !form.mega_link) { toast.error("Title and Mega.nz link are required"); return; }
    await api.createProgram(form);
    setForm({ ...form, title: "", mega_link: "", thumbnail: "", description: "", duration_seconds: 0 });
    toast.success("Program added");
    refresh();
  }
  async function remove(id) {
    await api.deleteProgram(id);
    refresh();
  }

  return (
    <div className="p-3 grid grid-cols-12 gap-3" data-testid="media-library-page">
      <Panel title={`MEDIA LIBRARY — ${programs.length} PROGRAMS`}
             className="col-span-12 lg:col-span-8 min-h-[420px]">
        <div className="p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {programs.map(p => {
            const ch = channels.find(c => c.id === p.channel_id);
            return (
              <div key={p.id} data-testid={`program-card-${p.id}`}
                   className="border border-[#27272A] bg-[#0A0A0A]">
                <div className="aspect-video bg-black relative overflow-hidden">
                  {p.thumbnail
                    ? <img src={p.thumbnail} alt={p.title} className="w-full h-full object-cover opacity-90" />
                    : <div className="w-full h-full flex items-center justify-center"><Cloud className="w-10 h-10 text-[#27272A]" /></div>}
                  <div className="absolute inset-0 scanlines" />
                  <div className="absolute top-2 left-2 bg-black/70 px-2 py-0.5 border border-[#27272A] font-mono text-[10px] tracking-widest">
                    {ch?.code || "UNASSIGNED"}
                  </div>
                </div>
                <div className="p-3">
                  <div className="font-display font-semibold text-sm truncate">{p.title}</div>
                  <div className="font-mono text-[10px] text-[#71717A] tracking-wider truncate">
                    MEGA ID: {p.mega_id || "—"}
                  </div>
                  <div className="font-mono text-[10px] text-[#A1A1AA] tracking-wider mt-1">
                    {Math.floor((p.duration_seconds||0)/60)}:{String((p.duration_seconds||0)%60).padStart(2,"0")}
                  </div>
                  <div className="flex gap-2 mt-2">
                    <a href={p.mega_link} target="_blank" rel="noreferrer"
                       className="flex-1 text-center h-7 leading-7 bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] font-mono text-[10px] tracking-widest">
                      OPEN MEGA
                    </a>
                    <Button size="sm" onClick={() => remove(p.id)}
                            className="h-7 rounded-none bg-transparent border border-[#27272A] hover:bg-[#18181B]">
                      <Trash2 className="w-3 h-3 text-[#FF3B30]" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
          {programs.length === 0 && (
            <div className="col-span-full p-12 text-center text-[#71717A] font-mono text-xs tracking-widest">
              NO PROGRAMS — PASTE A MEGA.NZ LINK TO ADD ONE
            </div>
          )}
        </div>
      </Panel>

      <Panel title="ADD PROGRAM" className="col-span-12 lg:col-span-4">
        <div className="p-3 space-y-3">
          <div>
            <Label className="font-mono text-[10px] tracking-widest">CHANNEL</Label>
            <Select value={form.channel_id || ""} onValueChange={v => setForm({ ...form, channel_id: v })}>
              <SelectTrigger className="rounded-none h-8 bg-[#121214] border-[#27272A]"><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent className="rounded-none bg-[#121214] border-[#27272A]">
                {channels.map(c => <SelectItem key={c.id} value={c.id}>{c.code} — {c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">SHOW TITLE</Label>
            <Input value={form.title} data-testid="program-title"
                   onChange={e => setForm({ ...form, title: e.target.value })}
                   className="rounded-none h-8 bg-[#121214] border-[#27272A]" />
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">MEGA.NZ LINK</Label>
            <Input value={form.mega_link} data-testid="program-mega-link"
                   placeholder="https://mega.nz/file/..."
                   onChange={e => setForm({ ...form, mega_link: e.target.value })}
                   className="rounded-none h-8 bg-[#121214] border-[#27272A] font-mono text-xs" />
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">DURATION (seconds)</Label>
            <Input type="number" value={form.duration_seconds}
                   onChange={e => setForm({ ...form, duration_seconds: +e.target.value })}
                   className="rounded-none h-8 bg-[#121214] border-[#27272A] font-mono" />
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">THUMBNAIL URL</Label>
            <Input value={form.thumbnail} onChange={e => setForm({ ...form, thumbnail: e.target.value })}
                   className="rounded-none h-8 bg-[#121214] border-[#27272A] text-xs" />
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">DESCRIPTION</Label>
            <Textarea value={form.description}
                      onChange={e => setForm({ ...form, description: e.target.value })}
                      className="rounded-none bg-[#121214] border-[#27272A] text-sm" rows={2} />
          </div>
          <Button onClick={add} data-testid="program-add-btn"
                  className="w-full rounded-none h-9 bg-[#FF3B30] hover:bg-[#dc2f26] font-mono tracking-widest">
            ADD PROGRAM
          </Button>
          <div className="text-[10px] text-[#71717A] font-mono tracking-wide leading-relaxed">
            Paste any Mega.nz public file link. The Mega ID is auto-extracted and shown on the program card.
          </div>
        </div>
      </Panel>
    </div>
  );
}
