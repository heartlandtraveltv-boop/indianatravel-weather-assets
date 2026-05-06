import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useStore } from "@/lib/store";
import { Panel } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

export default function Schedule() {
  const { channels, activeChannel } = useStore();
  const [items, setItems] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [form, setForm] = useState({ program_id: "", program_title: "", start_time: "", end_time: "" });

  async function refresh() {
    if (!activeChannel) return;
    const [s, p] = await Promise.all([
      api.listSchedule(activeChannel.id),
      api.listPrograms(activeChannel.id),
    ]);
    setItems(s);
    setPrograms(p);
  }
  useEffect(() => { refresh(); }, [activeChannel]);

  async function add() {
    if (!form.program_title || !form.start_time || !form.end_time) {
      toast.error("Title, start, end required");
      return;
    }
    await api.createSchedule({
      channel_id: activeChannel.id,
      program_id: form.program_id || null,
      program_title: form.program_title,
      start_time: new Date(form.start_time).toISOString(),
      end_time: new Date(form.end_time).toISOString(),
    });
    setForm({ program_id: "", program_title: "", start_time: "", end_time: "" });
    toast.success("Scheduled");
    refresh();
  }

  async function remove(id) {
    await api.deleteSchedule(id);
    refresh();
  }

  async function clearAll() {
    if (!window.confirm("Clear entire schedule for this channel?")) return;
    await api.clearSchedule(activeChannel.id);
    refresh();
    toast.success("Schedule cleared");
  }

  async function importCSV(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const txt = await file.text();
    const lines = txt.split(/\r?\n/).filter(Boolean);
    const headerIdx = lines[0].toLowerCase().includes("title") ? 1 : 0;
    const records = [];
    for (let i = headerIdx; i < lines.length; i++) {
      const parts = lines[i].split(",").map(s => s.trim());
      if (parts.length < 3) continue;
      const [title, start, end] = parts;
      try {
        records.push({
          channel_id: activeChannel.id,
          program_title: title,
          start_time: new Date(start).toISOString(),
          end_time: new Date(end).toISOString(),
        });
      } catch { /* skip */ }
    }
    if (records.length === 0) { toast.error("No valid rows. Format: title,start,end"); return; }
    await api.bulkSchedule(records);
    toast.success(`Imported ${records.length} rows`);
    refresh();
  }

  return (
    <div className="p-3 grid grid-cols-12 gap-3" data-testid="schedule-page">
      <Panel title={`SCHEDULE — ${activeChannel?.code || ""}`}
             className="col-span-12 lg:col-span-8 min-h-[400px]"
             right={
               <div className="flex gap-2">
                 <label className="cursor-pointer">
                   <input type="file" accept=".csv,text/csv" onChange={importCSV} className="hidden" data-testid="csv-input" />
                   <span className="inline-flex items-center gap-1 h-7 px-3 border border-[#27272A] bg-[#18181B] hover:bg-[#27272A] font-mono text-[10px] tracking-widest">
                     <Upload className="w-3 h-3" />CSV
                   </span>
                 </label>
                 <Button size="sm" onClick={clearAll}
                         className="h-7 rounded-none bg-[#27272A] hover:bg-[#3f3f46] font-mono text-[10px] tracking-widest">CLEAR</Button>
               </div>
             }>
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-[#0A0A0A] border-b border-[#27272A]">
            <tr className="font-mono text-[10px] tracking-widest text-[#71717A]">
              <th className="text-left px-3 py-2">START</th>
              <th className="text-left px-3 py-2">END</th>
              <th className="text-left px-3 py-2">TITLE</th>
              <th className="w-12"></th>
            </tr>
          </thead>
          <tbody>
            {items.map(it => (
              <tr key={it.id} className="border-b border-[#18181B] hover:bg-[#121214]">
                <td className="px-3 py-2 font-mono text-xs">{new Date(it.start_time).toLocaleString()}</td>
                <td className="px-3 py-2 font-mono text-xs">{new Date(it.end_time).toLocaleString()}</td>
                <td className="px-3 py-2">{it.program_title}</td>
                <td className="px-3 py-2 text-right">
                  <button onClick={() => remove(it.id)} data-testid={`schedule-del-${it.id}`}>
                    <Trash2 className="w-4 h-4 text-[#FF3B30]" />
                  </button>
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr><td colSpan={4} className="text-center font-mono text-[10px] tracking-widest text-[#71717A] py-12">EMPTY SCHEDULE</td></tr>
            )}
          </tbody>
        </table>
      </Panel>

      <Panel title="ADD SLOT" className="col-span-12 lg:col-span-4">
        <div className="p-3 space-y-3">
          <div>
            <Label className="font-mono text-[10px] tracking-widest">PROGRAM</Label>
            <Select value={form.program_id || "manual"} onValueChange={v => {
              if (v === "manual") setForm({ ...form, program_id: "" });
              else { const p = programs.find(x => x.id === v); setForm({ ...form, program_id: v, program_title: p?.title || "" }); }
            }}>
              <SelectTrigger className="rounded-none h-8 bg-[#121214] border-[#27272A]"><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent className="rounded-none bg-[#121214] border-[#27272A]">
                <SelectItem value="manual">— Manual title —</SelectItem>
                {programs.map(p => <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">TITLE</Label>
            <Input value={form.program_title} data-testid="schedule-title"
                   onChange={e => setForm({ ...form, program_title: e.target.value })}
                   className="rounded-none h-8 bg-[#121214] border-[#27272A]" />
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">START</Label>
            <Input type="datetime-local" value={form.start_time}
                   onChange={e => setForm({ ...form, start_time: e.target.value })}
                   className="rounded-none h-8 bg-[#121214] border-[#27272A] font-mono text-xs" />
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">END</Label>
            <Input type="datetime-local" value={form.end_time}
                   onChange={e => setForm({ ...form, end_time: e.target.value })}
                   className="rounded-none h-8 bg-[#121214] border-[#27272A] font-mono text-xs" />
          </div>
          <Button onClick={add} data-testid="schedule-add-btn"
                  className="w-full rounded-none h-9 bg-[#22C55E] hover:bg-[#16a34a] text-black font-mono tracking-widest">
            ADD SLOT
          </Button>
          <div className="text-[10px] text-[#71717A] font-mono tracking-wide leading-relaxed">
            CSV FORMAT: title,start,end<br/>
            E.g. Morning Show,2026-02-10 06:00,2026-02-10 09:00
          </div>
        </div>
      </Panel>
    </div>
  );
}
