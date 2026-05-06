import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useStore } from "@/lib/store";
import { Panel } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Youtube, Radio as RadioIcon, Tv, Satellite } from "lucide-react";
import { toast } from "sonner";

const TYPES = [
  { v: "youtube_live", l: "YouTube Live", rtmp: "rtmp://a.rtmp.youtube.com/live2", icon: Youtube },
  { v: "twitch", l: "Twitch", rtmp: "rtmp://live.twitch.tv/app", icon: RadioIcon },
  { v: "roku", l: "Roku", rtmp: "", icon: Tv },
  { v: "firetv", l: "Fire TV", rtmp: "", icon: Tv },
  { v: "custom", l: "Custom RTMP", rtmp: "", icon: Satellite },
];

export default function Destinations() {
  const { channels, activeChannel } = useStore();
  const [items, setItems] = useState([]);
  const [form, setForm] = useState({
    channel_id: "", label: "", type: "youtube_live",
    rtmp_url: "rtmp://a.rtmp.youtube.com/live2", stream_key: "", enabled: true
  });

  async function refresh() {
    const list = await api.listDestinations();
    setItems(list);
  }
  useEffect(() => { refresh(); }, []);
  useEffect(() => {
    if (activeChannel && !form.channel_id) setForm(f => ({ ...f, channel_id: activeChannel.id }));
  }, [activeChannel]);

  async function add() {
    if (!form.channel_id || !form.label || !form.rtmp_url) {
      toast.error("Channel, label and RTMP URL are required"); return;
    }
    await api.createDestination(form);
    setForm({ ...form, label: "", stream_key: "" });
    toast.success("Destination added");
    refresh();
  }
  async function toggle(d) { await api.updateDestination(d.id, { enabled: !d.enabled }); refresh(); }
  async function remove(id) { await api.deleteDestination(id); refresh(); }

  function pickType(v) {
    const t = TYPES.find(x => x.v === v);
    setForm({ ...form, type: v, rtmp_url: t?.rtmp || form.rtmp_url });
  }

  const grouped = channels.map(ch => ({
    channel: ch, dests: items.filter(i => i.channel_id === ch.id)
  }));

  return (
    <div className="p-3 grid grid-cols-12 gap-3" data-testid="destinations-page">
      <Panel title={`RTMP DESTINATIONS — ${items.length} TOTAL`}
             className="col-span-12 lg:col-span-8 min-h-[420px]">
        <div className="p-3 space-y-4">
          {grouped.map(({ channel, dests }) => (
            <div key={channel.id} className="border border-[#27272A] bg-[#0A0A0A]">
              <div className="px-3 h-9 bg-[#121214] border-b border-[#27272A] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] tracking-widest text-[#A1A1AA]">{channel.code}</span>
                  <span className="font-display text-sm">{channel.name}</span>
                </div>
                <span className="font-mono text-[10px] text-[#71717A] tracking-widest">
                  {dests.length} DEST{dests.length !== 1 ? "S" : ""}
                </span>
              </div>
              <div className="divide-y divide-[#18181B]">
                {dests.map(d => {
                  const t = TYPES.find(x => x.v === d.type) || TYPES[4];
                  const Icon = t.icon;
                  return (
                    <div key={d.id} data-testid={`dest-row-${d.id}`}
                         className="flex items-center gap-3 p-3">
                      <Icon className={`w-5 h-5 ${d.type === "youtube_live" ? "text-[#FF3B30]" : "text-[#A1A1AA]"}`} />
                      <div className="flex-1 min-w-0">
                        <div className="font-display text-sm">{d.label}</div>
                        <div className="font-mono text-[10px] text-[#71717A] tracking-wider truncate">
                          {d.rtmp_url}/{d.stream_key ? "•".repeat(Math.min(d.stream_key.length, 14)) : "(no key)"}
                        </div>
                      </div>
                      <Switch checked={d.enabled} onCheckedChange={() => toggle(d)}
                              data-testid={`dest-toggle-${d.id}`} />
                      <button onClick={() => remove(d.id)}><Trash2 className="w-4 h-4 text-[#FF3B30]" /></button>
                    </div>
                  );
                })}
                {dests.length === 0 && <div className="text-center font-mono text-[10px] tracking-widest text-[#71717A] py-4">NO DESTINATIONS FOR {channel.code}</div>}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="ADD DESTINATION" className="col-span-12 lg:col-span-4">
        <div className="p-3 space-y-3">
          <div>
            <Label className="font-mono text-[10px] tracking-widest">CHANNEL</Label>
            <Select value={form.channel_id} onValueChange={v => setForm({ ...form, channel_id: v })}>
              <SelectTrigger className="rounded-none h-8 bg-[#121214] border-[#27272A]"><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent className="rounded-none bg-[#121214] border-[#27272A]">
                {channels.map(c => <SelectItem key={c.id} value={c.id}>{c.code} — {c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">PLATFORM</Label>
            <Select value={form.type} onValueChange={pickType}>
              <SelectTrigger className="rounded-none h-8 bg-[#121214] border-[#27272A]"><SelectValue /></SelectTrigger>
              <SelectContent className="rounded-none bg-[#121214] border-[#27272A]">
                {TYPES.map(t => <SelectItem key={t.v} value={t.v}>{t.l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">LABEL</Label>
            <Input value={form.label} data-testid="dest-label"
                   placeholder="e.g. Indiana Travel YT Primary"
                   onChange={e => setForm({ ...form, label: e.target.value })}
                   className="rounded-none h-8 bg-[#121214] border-[#27272A]" />
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">RTMP URL</Label>
            <Input value={form.rtmp_url} data-testid="dest-url"
                   onChange={e => setForm({ ...form, rtmp_url: e.target.value })}
                   className="rounded-none h-8 bg-[#121214] border-[#27272A] font-mono text-xs" />
          </div>
          <div>
            <Label className="font-mono text-[10px] tracking-widest">STREAM KEY</Label>
            <Input value={form.stream_key} type="password" data-testid="dest-key"
                   placeholder="YouTube stream key"
                   onChange={e => setForm({ ...form, stream_key: e.target.value })}
                   className="rounded-none h-8 bg-[#121214] border-[#27272A] font-mono text-xs" />
          </div>
          <Button onClick={add} data-testid="dest-add-btn"
                  className="w-full rounded-none h-9 bg-[#FF3B30] hover:bg-[#dc2f26] font-mono tracking-widest">
            ADD DESTINATION
          </Button>
          <p className="text-[10px] text-[#71717A] font-mono tracking-wide leading-relaxed">
            YouTube Live: use stream key from YouTube Studio → Go Live.
            Same channel can have multiple destinations (simulcast YT + Roku + Fire TV).
          </p>
        </div>
      </Panel>
    </div>
  );
}
