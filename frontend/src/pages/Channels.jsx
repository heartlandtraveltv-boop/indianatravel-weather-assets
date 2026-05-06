import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useStore } from "@/lib/store";
import { Panel, StatusBadge } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Plus, Trash2, Pencil } from "lucide-react";
import { toast } from "sonner";

export default function Channels() {
  const { channels, refreshChannels } = useStore();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ code: "", name: "", state: "", description: "", thumbnail: "" });

  function openNew() {
    const next = `AURO-TV-${String(channels.length + 1).padStart(2, "0")}`;
    setEditing(null);
    setForm({ code: next, name: "", state: "", description: "", thumbnail: "" });
    setOpen(true);
  }
  function openEdit(ch) {
    setEditing(ch);
    setForm({ code: ch.code, name: ch.name, state: ch.state, description: ch.description || "", thumbnail: ch.thumbnail || "" });
    setOpen(true);
  }
  async function save() {
    if (!form.code || !form.name || !form.state) { toast.error("Code, name and state are required"); return; }
    if (editing) {
      await api.updateChannel(editing.id, form);
      toast.success("Channel updated");
    } else {
      await api.createChannel(form);
      toast.success("Channel created");
    }
    setOpen(false);
    refreshChannels();
  }
  async function remove(ch) {
    if (!window.confirm(`Delete ${ch.code}?`)) return;
    await api.deleteChannel(ch.id);
    toast.success(`Deleted ${ch.code}`);
    refreshChannels();
  }
  async function toggleStatus(ch) {
    const next = ch.status === "ON_AIR" ? "OFFLINE" : "ON_AIR";
    await api.updateChannel(ch.id, { status: next });
    refreshChannels();
  }

  return (
    <div className="p-3" data-testid="channels-page">
      <Panel title={`CHANNELS  •  ${channels.length} TOTAL`}
             right={
               <Dialog open={open} onOpenChange={setOpen}>
                 <DialogTrigger asChild>
                   <Button size="sm" data-testid="new-channel-btn" onClick={openNew}
                           className="h-7 rounded-none bg-[#007AFF] hover:bg-[#0056b3] font-mono text-[11px] tracking-widest">
                     <Plus className="w-3.5 h-3.5 mr-1" />ADD CHANNEL
                   </Button>
                 </DialogTrigger>
                 <DialogContent className="bg-[#0A0A0A] border-[#27272A] rounded-none">
                   <DialogHeader>
                     <DialogTitle className="font-mono tracking-widest">{editing ? "EDIT CHANNEL" : "NEW CHANNEL"}</DialogTitle>
                   </DialogHeader>
                   <div className="grid gap-3">
                     <div>
                       <Label className="font-mono text-[10px] tracking-widest">CODE</Label>
                       <Input data-testid="channel-form-code" value={form.code} onChange={e => setForm({ ...form, code: e.target.value })}
                              className="rounded-none bg-[#121214] border-[#27272A] font-mono" />
                     </div>
                     <div>
                       <Label className="font-mono text-[10px] tracking-widest">NAME</Label>
                       <Input data-testid="channel-form-name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
                              className="rounded-none bg-[#121214] border-[#27272A]" />
                     </div>
                     <div>
                       <Label className="font-mono text-[10px] tracking-widest">STATE (2 LETTER)</Label>
                       <Input data-testid="channel-form-state" maxLength={2} value={form.state} onChange={e => setForm({ ...form, state: e.target.value.toUpperCase() })}
                              className="rounded-none bg-[#121214] border-[#27272A] font-mono uppercase" />
                     </div>
                     <div>
                       <Label className="font-mono text-[10px] tracking-widest">THUMBNAIL URL</Label>
                       <Input value={form.thumbnail} onChange={e => setForm({ ...form, thumbnail: e.target.value })}
                              className="rounded-none bg-[#121214] border-[#27272A]" />
                     </div>
                     <div>
                       <Label className="font-mono text-[10px] tracking-widest">DESCRIPTION</Label>
                       <Textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                                 className="rounded-none bg-[#121214] border-[#27272A]" />
                     </div>
                   </div>
                   <DialogFooter>
                     <Button data-testid="channel-form-save" onClick={save}
                             className="rounded-none bg-[#FF3B30] hover:bg-[#dc2f26] font-mono tracking-widest">
                       {editing ? "UPDATE" : "CREATE"}
                     </Button>
                   </DialogFooter>
                 </DialogContent>
               </Dialog>
             }>
        <div className="p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {channels.map(ch => (
            <div key={ch.id} data-testid={`channel-card-${ch.code}`}
                 className="border border-[#27272A] bg-[#0A0A0A]">
              <div className="aspect-video bg-black relative overflow-hidden">
                {ch.thumbnail && <img src={ch.thumbnail} alt={ch.name} className="w-full h-full object-cover opacity-80" />}
                <div className="absolute inset-0 scanlines" />
                <div className="absolute top-2 left-2"><StatusBadge status={ch.status} /></div>
                <div className="absolute top-2 right-2 font-mono text-[10px] bg-black/70 px-2 py-0.5 border border-[#27272A]">
                  {ch.code}
                </div>
              </div>
              <div className="p-3">
                <div className="font-display font-semibold text-base">{ch.name}</div>
                <div className="font-mono text-[10px] text-[#A1A1AA] tracking-wider">STATE: {ch.state}</div>
                {ch.description && <p className="text-xs text-[#A1A1AA] mt-2 line-clamp-2">{ch.description}</p>}
                <div className="flex gap-2 mt-3">
                  <Button size="sm" onClick={() => toggleStatus(ch)}
                          data-testid={`channel-toggle-${ch.code}`}
                          className={`flex-1 rounded-none font-mono text-[10px] tracking-widest h-7 ${
                            ch.status === "ON_AIR"
                              ? "bg-[#27272A] hover:bg-[#3f3f46] text-white"
                              : "bg-[#FF3B30] hover:bg-[#dc2f26] text-white"
                          }`}>
                    {ch.status === "ON_AIR" ? "TAKE OFFLINE" : "GO ON AIR"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openEdit(ch)}
                          className="rounded-none border-[#27272A] bg-transparent hover:bg-[#18181B] h-7">
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => remove(ch)}
                          data-testid={`channel-delete-${ch.code}`}
                          className="rounded-none border-[#27272A] bg-transparent hover:bg-[#18181B] h-7">
                    <Trash2 className="w-3.5 h-3.5 text-[#FF3B30]" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
