import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import HlsPlayer from "@/components/HlsPlayer";
import { Play, Square, Cpu, Zap } from "lucide-react";
import { toast } from "sonner";

export default function StreamEnginePanel({ channel, programs }) {
  const [status, setStatus] = useState(null);
  const [destinations, setDestinations] = useState([]);
  const [schedulerEnabled, setSchedulerEnabled] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);

  async function refresh() {
    if (!channel) return;
    const [st, dests] = await Promise.all([
      api.streamStatus(channel.id),
      api.listDestinations(channel.id),
    ]);
    setStatus(st);
    setDestinations(dests);
    setSchedulerEnabled(!!st.scheduler?.enabled);
  }
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, [channel?.id]);

  async function onStart() {
    const pid = channel?.on_air_program_id || programs[0]?.id;
    if (!pid) { toast.error("No program on-air. PUSH a program to PREVIEW first."); return; }
    try {
      const st = await api.streamStart(channel.id, { program_id: pid });
      setStatus(st);
      setShowPlayer(true);
      toast.success("Stream started. HLS will populate in ~6s.");
    } catch (e) {
      toast.error(e.response?.data?.detail || "Start failed");
    }
  }
  async function onStop() {
    await api.streamStop(channel.id);
    setShowPlayer(false);
    refresh();
    toast.success("Stream stopped");
  }
  async function onDestToggle(d) {
    await api.updateDestination(d.id, { enabled: !d.enabled });
    refresh();
  }
  async function onSchedulerToggle() {
    if (schedulerEnabled) { await api.schedulerDisable(channel.id); toast.success("Auto-driver OFF"); }
    else { await api.schedulerEnable(channel.id); toast.success("Auto-driver ON — schedule is live"); }
    refresh();
  }

  const running = status?.state === "RUNNING";

  return (
    <div className="border border-[#27272A] bg-[#121214]" data-testid="stream-engine-panel">
      <div className="h-9 px-3 border-b border-[#27272A] bg-[#0A0A0A] flex items-center justify-between">
        <span className="font-mono text-[11px] tracking-[0.18em] text-[#A1A1AA] uppercase">
          STREAM ENGINE — FFMPEG
        </span>
        <div className="flex items-center gap-2">
          <div className={`w-1.5 h-1.5 rounded-full ${running ? "led-on-air blink-red" : "led-off"}`} />
          <span className={`font-mono text-[10px] tracking-widest ${running ? "text-[#FF3B30]" : "text-[#71717A]"}`}>
            {status?.state || "IDLE"}
          </span>
        </div>
      </div>

      <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Left: controls + destinations */}
        <div className="space-y-3">
          <div className="flex gap-2">
            {!running ? (
              <Button onClick={onStart} data-testid="stream-start"
                      className="flex-1 rounded-none h-9 bg-[#FF3B30] hover:bg-[#dc2f26] font-mono tracking-widest">
                <Play className="w-4 h-4 mr-1" />START STREAM
              </Button>
            ) : (
              <Button onClick={onStop} data-testid="stream-stop"
                      className="flex-1 rounded-none h-9 bg-[#27272A] hover:bg-[#3f3f46] font-mono tracking-widest">
                <Square className="w-4 h-4 mr-1" />STOP
              </Button>
            )}
            <button onClick={onSchedulerToggle}
                    data-testid="scheduler-toggle"
                    className={`h-9 px-3 font-mono text-[10px] tracking-widest border flex items-center gap-1 ${
                      schedulerEnabled
                        ? "bg-[#22C55E] text-black border-[#22C55E]"
                        : "bg-[#0A0A0A] text-[#A1A1AA] border-[#27272A] hover:bg-[#18181B]"
                    }`}>
              <Cpu className="w-3.5 h-3.5" />
              AUTO {schedulerEnabled ? "ON" : "OFF"}
            </button>
          </div>

          {status?.current_program && (
            <div className="border border-[#27272A] bg-[#0A0A0A] p-2">
              <div className="font-mono text-[9px] tracking-widest text-[#71717A]">NOW ENCODING</div>
              <div className="text-sm font-display truncate">{status.current_program}</div>
              <div className="font-mono text-[9px] tracking-widest text-[#71717A] mt-0.5">
                PID: {status.pid || "—"}
              </div>
            </div>
          )}

          {status?.last_error && (
            <div className="border border-[#FF3B30]/40 bg-[#1f0a0a] p-2 font-mono text-[10px] text-[#FF6b63] tracking-wide break-all">
              ⚠ {status.last_error.slice(0, 250)}
            </div>
          )}

          <div>
            <div className="font-mono text-[10px] tracking-widest text-[#71717A] mb-1">
              DESTINATIONS ({destinations.filter(d => d.enabled).length}/{destinations.length} ACTIVE)
            </div>
            <div className="space-y-1">
              {destinations.map(d => (
                <div key={d.id} className="flex items-center gap-2 border border-[#27272A] bg-[#0A0A0A] p-2">
                  <Zap className={`w-3.5 h-3.5 ${d.enabled ? "text-[#22C55E]" : "text-[#71717A]"}`} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-display truncate">{d.label}</div>
                    <div className="font-mono text-[9px] text-[#71717A] tracking-wider truncate">
                      {d.type.toUpperCase()}
                    </div>
                  </div>
                  <Switch checked={d.enabled} onCheckedChange={() => onDestToggle(d)}
                          data-testid={`engine-dest-toggle-${d.id}`} />
                </div>
              ))}
              {destinations.length === 0 && (
                <div className="text-center font-mono text-[10px] tracking-widest text-[#71717A] py-2">
                  NO DESTINATIONS — ADD IN DESTINATIONS PAGE
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: HLS preview */}
        <div>
          <div className="font-mono text-[10px] tracking-widest text-[#71717A] mb-1">LOCAL HLS MONITOR</div>
          <div className="relative aspect-video bg-black border border-[#27272A] overflow-hidden">
            {running && showPlayer ? (
              <HlsPlayer src={api.hlsUrl(channel.id)} />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center flex-col gap-2 text-[#71717A]">
                <div className="font-mono text-[11px] tracking-widest">MONITOR IDLE</div>
                <div className="font-mono text-[9px] tracking-widest text-[#52525b]">START STREAM TO SEE ENCODED OUTPUT</div>
              </div>
            )}
            <div className="absolute top-2 left-2 bg-black/70 px-2 py-0.5 border border-[#27272A] font-mono text-[10px] tracking-widest">
              {running ? <span className="text-[#FF3B30] blink-red">● LIVE</span> : "IDLE"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
