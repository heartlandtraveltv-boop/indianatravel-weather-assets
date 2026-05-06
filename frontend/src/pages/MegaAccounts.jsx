import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useStore } from "@/lib/store";
import { Panel } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Folder, File as FileIcon, PlusCircle } from "lucide-react";
import { toast } from "sonner";

export default function MegaAccounts() {
  const { channels, activeChannel } = useStore();
  const [accounts, setAccounts] = useState([]);
  const [active, setActive] = useState(null);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ label: "", email: "", password: "" });

  async function refresh() { setAccounts(await api.listMegaAccounts()); }
  useEffect(() => { refresh(); }, []);

  async function add() {
    if (!form.label || !form.email || !form.password) { toast.error("Label, email, password required"); return; }
    try {
      await api.createMegaAccount(form);
      toast.success("Account added & login verified");
      setForm({ label: "", email: "", password: "" });
      refresh();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Login failed");
    }
  }
  async function remove(id) {
    if (!window.confirm("Remove account?")) return;
    await api.deleteMegaAccount(id);
    if (active?.id === id) { setActive(null); setFiles([]); }
    refresh();
  }
  async function browse(acct) {
    setActive(acct); setLoading(true); setFiles([]);
    try {
      const data = await api.listMegaFiles(acct.id);
      setFiles(data.items || []);
    } catch (e) {
      toast.error("Failed to list files");
    } finally { setLoading(false); }
  }
  async function addAsProgram(file) {
    if (!activeChannel) { toast.error("Select a channel in the top bar"); return; }
    await api.createProgram({
      title: file.name.replace(/\.[^.]+$/, ""),
      channel_id: activeChannel.id,
      mega_account_id: active.id,
      mega_node_id: file.node_id,
      duration_seconds: 0,
      description: `From Mega account: ${active.label}`,
    });
    toast.success(`Added "${file.name}" → ${activeChannel.code}`);
  }

  const folders = files.filter(f => f.type === "folder" || f.type === "root");
  const onlyFiles = files.filter(f => f.type === "file");

  return (
    <div className="p-3 grid grid-cols-12 gap-3 h-[calc(100vh-3.5rem)]" data-testid="mega-accounts-page">
      <Panel title={`MEGA ACCOUNTS — ${accounts.length}`} className="col-span-12 lg:col-span-4">
        <div className="p-3 space-y-3 border-b border-[#27272A]">
          <Input placeholder="Label (e.g., Indiana Shows)" value={form.label}
                 data-testid="mega-label"
                 onChange={e => setForm({ ...form, label: e.target.value })}
                 className="rounded-none h-8 bg-[#121214] border-[#27272A]" />
          <Input placeholder="email" value={form.email}
                 data-testid="mega-email"
                 onChange={e => setForm({ ...form, email: e.target.value })}
                 className="rounded-none h-8 bg-[#121214] border-[#27272A] font-mono text-xs" />
          <Input placeholder="password" type="password" value={form.password}
                 data-testid="mega-password"
                 onChange={e => setForm({ ...form, password: e.target.value })}
                 className="rounded-none h-8 bg-[#121214] border-[#27272A] font-mono text-xs" />
          <Button onClick={add} data-testid="mega-add-btn"
                  className="w-full rounded-none h-8 bg-[#007AFF] hover:bg-[#0056b3] font-mono text-[11px] tracking-widest">
            LOGIN &amp; ADD
          </Button>
        </div>
        <div className="p-2 space-y-1">
          {accounts.map(a => (
            <div key={a.id}
                 className={`flex items-center gap-2 border p-2 ${active?.id === a.id ? "border-[#007AFF] bg-[#18181B]" : "border-[#27272A] bg-[#0A0A0A]"}`}>
              <button onClick={() => browse(a)} className="flex-1 text-left min-w-0" data-testid={`mega-acct-${a.id}`}>
                <div className="text-sm font-display truncate">{a.label}</div>
                <div className="font-mono text-[10px] text-[#71717A] tracking-wider truncate">{a.email}</div>
              </button>
              <button onClick={() => remove(a.id)}><Trash2 className="w-3.5 h-3.5 text-[#FF3B30]" /></button>
            </div>
          ))}
          {accounts.length === 0 && (
            <div className="text-center font-mono text-[10px] tracking-widest text-[#71717A] py-6">
              NO ACCOUNTS — LOGIN TO BROWSE FILES
            </div>
          )}
        </div>
      </Panel>

      <Panel title={active ? `FILES — ${active.label}` : "FILES"}
             className="col-span-12 lg:col-span-8"
             right={activeChannel && <span className="font-mono text-[10px] tracking-widest text-[#A1A1AA]">TARGET: {activeChannel.code}</span>}>
        {loading && <div className="p-6 text-center font-mono text-[10px] tracking-widest text-[#71717A]">LOADING FILES…</div>}
        {!loading && !active && <div className="p-12 text-center font-mono text-[10px] tracking-widest text-[#71717A]">SELECT AN ACCOUNT</div>}
        {!loading && active && (
          <div className="p-3">
            {folders.length > 0 && (
              <>
                <div className="font-mono text-[10px] tracking-widest text-[#71717A] mb-1">FOLDERS ({folders.length})</div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-1 mb-3">
                  {folders.slice(0, 40).map(f => (
                    <div key={f.node_id} className="border border-[#27272A] bg-[#0A0A0A] px-2 py-1 flex items-center gap-1">
                      <Folder className="w-3 h-3 text-[#F59E0B]" />
                      <span className="text-xs truncate">{f.name}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
            <div className="font-mono text-[10px] tracking-widest text-[#71717A] mb-1">FILES ({onlyFiles.length})</div>
            <div className="space-y-1">
              {onlyFiles.map(f => (
                <div key={f.node_id} data-testid={`mega-file-${f.node_id}`}
                     className="flex items-center gap-2 border border-[#27272A] bg-[#0A0A0A] p-2">
                  <FileIcon className="w-4 h-4 text-[#A1A1AA]" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm truncate">{f.name}</div>
                    <div className="font-mono text-[10px] text-[#71717A] tracking-wider">
                      {(f.size / (1024*1024)).toFixed(1)} MB · {f.node_id}
                    </div>
                  </div>
                  <Button size="sm" onClick={() => addAsProgram(f)}
                          className="h-7 rounded-none bg-[#22C55E] hover:bg-[#16a34a] text-black font-mono text-[10px] tracking-widest">
                    <PlusCircle className="w-3 h-3 mr-1" />AS PROGRAM
                  </Button>
                </div>
              ))}
              {onlyFiles.length === 0 && <div className="text-center font-mono text-[10px] tracking-widest text-[#71717A] py-6">EMPTY ACCOUNT</div>}
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
