import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { api } from "@/lib/api";
import { Panel, StatusBadge } from "@/components/Panel";
import { Activity, Tv, Signal, Database } from "lucide-react";

export default function Dashboard() {
  const { channels, now } = useStore();
  const [stats, setStats] = useState({});
  const [forecast, setForecast] = useState(null);

  useEffect(() => {
    api.stats().then(setStats);
    api.weatherForecast(39.768, -86.158).then(setForecast).catch(() => {});
    const t = setInterval(() => api.stats().then(setStats), 30000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="p-3 grid grid-cols-12 gap-3 h-full" data-testid="dashboard-page">
      {/* Stats strip */}
      <div className="col-span-12 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {[
          { label: "CHANNELS", val: stats.channels ?? "—", icon: Tv, color: "text-[#007AFF]" },
          { label: "PROGRAMS", val: stats.programs ?? "—", icon: Database, color: "text-white" },
          { label: "SLIDES", val: stats.slides ?? "—", icon: Activity, color: "text-white" },
          { label: "RSS FEEDS", val: stats.rss_feeds ?? "—", icon: Signal, color: "text-white" },
          { label: "SCHEDULED", val: stats.schedule_items ?? "—", icon: Activity, color: "text-white" },
          { label: "ALERTS LIVE", val: stats.active_alerts ?? "—", icon: Signal, color: "text-[#FF3B30]" },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} data-testid={`stat-${s.label.toLowerCase().replace(/\s/g,'-')}`}
              className="bg-[#121214] border border-[#27272A] p-3 flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] text-[#71717A] tracking-widest">{s.label}</div>
                <div className={`font-mono text-2xl font-bold ${s.color}`}>{s.val}</div>
              </div>
              <Icon className="w-5 h-5 text-[#52525b]" />
            </div>
          );
        })}
      </div>

      {/* Multiviewer */}
      <Panel title={`MULTIVIEWER  •  ${channels.length} CH`} testId="multiviewer-panel"
             className="col-span-12 lg:col-span-9 min-h-[420px]">
        <div className="p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {channels.map(ch => (
            <div key={ch.id} data-testid={`mv-tile-${ch.code}`}
                 className="border border-[#27272A] bg-black relative aspect-video overflow-hidden group">
              {ch.thumbnail && (
                <img src={ch.thumbnail} alt={ch.name}
                     className="absolute inset-0 w-full h-full object-cover opacity-70" />
              )}
              <div className="absolute inset-0 grid-bg scanlines" />
              <div className="absolute top-2 left-2"><StatusBadge status={ch.status} /></div>
              <div className="absolute top-2 right-2 font-mono text-[10px] bg-black/60 px-1.5 py-0.5 border border-[#27272A]">
                {ch.code}
              </div>
              <div className="absolute bottom-0 left-0 right-0 p-2 bg-gradient-to-t from-black via-black/80 to-transparent">
                <div className="font-display font-semibold text-sm">{ch.name}</div>
                <div className="font-mono text-[10px] text-[#A1A1AA] tracking-wider">STATE: {ch.state}</div>
              </div>
            </div>
          ))}
          {channels.length === 0 && (
            <div className="col-span-full p-12 text-center text-[#71717A] font-mono text-xs tracking-widest">
              NO CHANNELS — ADD ONE IN THE CHANNELS SECTION
            </div>
          )}
        </div>
      </Panel>

      <Panel title="SYSTEM CLOCK" className="col-span-12 lg:col-span-3 min-h-[200px]">
        <div className="p-4 flex flex-col gap-3">
          <div className="font-mono text-4xl font-bold tracking-widest text-center text-[#22C55E] glow-green">
            {now.toLocaleTimeString("en-US", { hour12: false })}
          </div>
          <div className="text-center font-mono text-xs text-[#A1A1AA] tracking-widest">
            {now.toUTCString()}
          </div>
          {forecast?.current && (
            <div className="border-t border-[#27272A] pt-3 mt-1">
              <div className="font-mono text-[10px] text-[#71717A] tracking-widest mb-1">INDIANAPOLIS WX</div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-3xl font-bold">{Math.round(forecast.current.temperature_2m)}°</span>
                <span className="font-mono text-xs text-[#A1A1AA]">F</span>
              </div>
              <div className="font-mono text-[10px] text-[#A1A1AA] tracking-wider">
                WIND {Math.round(forecast.current.wind_speed_10m)} MPH • RH {forecast.current.relative_humidity_2m}%
              </div>
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
