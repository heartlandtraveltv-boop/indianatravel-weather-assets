import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useStore } from "@/lib/store";
import { Panel } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Trash2, Siren } from "lucide-react";
import { toast } from "sonner";

const SEVS = ["INFO", "WARNING", "SEVERE"];

export default function EmergencyAlerts() {
  const { channels } = useStore();
  const [alerts, setAlerts] = useState([]);
  const [form, setForm] = useState({
    title: "", message: "", severity: "WARNING", states: [], channel_ids: [], active: true
  });
  const allStates = Array.from(new Set(channels.map(c => c.state))).filter(Boolean);

  async function refresh() { setAlerts(await api.listAlerts()); }
  useEffect(() => { refresh(); }, []);

  async function add() {
    if (!form.title || !form.message) { toast.error("Title and message required"); return; }
    await api.createAlert(form);
    setForm({ title: "", message: "", severity: "WARNING", states: [], channel_ids: [], active: true });
    toast.success("Alert created");
    refresh();
  }
  async function toggle(a) { await api.updateAlert(a.id, { active: !a.active }); refresh(); }
  async function remove(id) { await api.deleteAlert(id); refresh(); }

  function toggleState(s) {
    setForm(f => f.states.includes(s)
      ? { ...f, states: f.states.filter(x => x !== s) }
      : { ...f, states: [...f.states, s] });
  }
  function toggleChannel(id) {
    setForm(f => f.channel_ids.includes(id)
      ? { ...f, channel_ids: f.channel_ids.filter(x => x !== id) }
      : { ...f, channel_ids: [...f.channel_ids, id] });
  }

  return (
    <div className="p-3 grid grid-cols-12 gap-3" data-testid="alerts-page">
      <Panel title="EAS / EMERGENCY ALERTS"
             className="col-span-12 lg:col-span-8 min-h-[400px]">
        <div className="p-2 space-y-2">
          {alerts.map(a => (
            <div key={a.id} data-testid={`alert-row-${a.id}`}
                 className={`border p-3 flex items-start gap-3 ${a.active ? "border-[#FF3B30] bg-[#1f0a0a]" : "border-[#27272A] bg-[#0A0A0A]"}`}>
              <Siren className={`w-5 h-5 shrink-0 ${a.severity === "SEVERE" ? "text-[#FF3B30]" : a.severity === "WARNING" ? "text-[#F59E0B]" : "text-[#A1A1AA]"} ${a.active ? "blink-red" : ""}`} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display font-semibold">{a.title}</span>
                  <span className="font-mono text-[10px] tracking-widest text-[#A1A1AA]">{a.severity}</span>
                </div>
                <div className="text-sm text-[#A1A1AA] mt-1">{a.message}</div>
                <div className="font-mono text-[10px] text-[#71717A] tracking-wider mt-2">
                  STATES: {a.states.length ? a.states.join(", ") : "ALL"} • CHANNELS: {a.channel_ids.length || "ALL"}
                </div>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <Switch checked={a.active} onCheckedChange={() => toggle(a)}
                        data-testid={`alert-active-${a.id}`} />
                <button onClick={() => remove(a.id)}><Trash2 className="w-4 h-4 text-[#FF3B30]" /></button>
              </div>
            </div>
          ))}
          {alerts.length === 0 && <div className="text-center font-mono text-[10px] tracking-widest text-[#71717A] py-12">NO ALERTS</div>}
        </div>
      </Panel>

      <Panel title="NEW ALERT" className="col-span-12 lg:col-span-4">
        <div className="p-3 space-y-3">
          <div>
            <Label className="font-mono text-[10px] tracking-widest">TITLE</Label>
            <Input value={form.title} data-testid="alert-title"
                   onChange={e => setForm({ ...form, title: e.target.value })}
                   className="rounded-none h-8 bg-[#121214] border-[#27272A]" />
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">MESSAGE</Label>
            <Textarea value={form.message} data-testid="alert-message"
                      onChange={e => setForm({ ...form, message: e.target.value })}
                      className="rounded-none bg-[#121214] border-[#27272A] text-sm" rows={3} />
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">SEVERITY</Label>
            <Select value={form.severity} onValueChange={v => setForm({ ...form, severity: v })}>
              <SelectTrigger className="rounded-none h-8 bg-[#121214] border-[#27272A]"><SelectValue /></SelectTrigger>
              <SelectContent className="rounded-none bg-[#121214] border-[#27272A]">
                {SEVS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">TARGET STATES (empty = all)</Label>
            <div className="flex flex-wrap gap-1 mt-1">
              {allStates.map(s => (
                <button key={s} onClick={() => toggleState(s)}
                        data-testid={`state-${s}`}
                        className={`px-2 h-7 font-mono text-[10px] tracking-widest border ${form.states.includes(s) ? "bg-[#FF3B30] border-[#FF3B30]" : "bg-[#0A0A0A] border-[#27272A] hover:bg-[#18181B]"}`}>
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">TARGET CHANNELS (empty = all)</Label>
            <div className="flex flex-wrap gap-1 mt-1">
              {channels.map(c => (
                <button key={c.id} onClick={() => toggleChannel(c.id)}
                        className={`px-2 h-7 font-mono text-[10px] tracking-widest border ${form.channel_ids.includes(c.id) ? "bg-[#007AFF] border-[#007AFF]" : "bg-[#0A0A0A] border-[#27272A] hover:bg-[#18181B]"}`}>
                  {c.code}
                </button>
              ))}
            </div>
          </div>
          <Button onClick={add} data-testid="alert-create"
                  className="w-full rounded-none h-9 bg-[#FF3B30] hover:bg-[#dc2f26] font-mono tracking-widest">
            <Siren className="w-4 h-4 mr-1" />CREATE ALERT
          </Button>
        </div>
      </Panel>
    </div>
  );
}
