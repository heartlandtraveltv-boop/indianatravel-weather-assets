import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useStore } from "@/lib/store";
import {
  LayoutGrid, Radio, Clapperboard, MonitorPlay, CalendarClock,
  FolderInput, Rss, CloudLightning, Siren, Activity,
  Satellite, Cloud
} from "lucide-react";

const nav = [
  { to: "/dashboard", label: "MULTIVIEW", icon: LayoutGrid, key: "dashboard" },
  { to: "/channels", label: "CHANNELS", icon: Radio, key: "channels" },
  { to: "/studio", label: "STUDIO ONE", icon: Clapperboard, key: "studio" },
  { to: "/playout", label: "PLAYOUT", icon: MonitorPlay, key: "playout" },
  { to: "/schedule", label: "SCHEDULE", icon: CalendarClock, key: "schedule" },
  { to: "/media", label: "MEDIA LIB", icon: FolderInput, key: "media" },
  { to: "/mega", label: "MEGA ACCTS", icon: Cloud, key: "mega" },
  { to: "/destinations", label: "RTMP OUT", icon: Satellite, key: "destinations" },
  { to: "/rss", label: "RSS FEEDS", icon: Rss, key: "rss" },
  { to: "/weather", label: "WEATHER", icon: CloudLightning, key: "weather" },
  { to: "/alerts", label: "EAS ALERTS", icon: Siren, key: "alerts" },
];

function pad(n) { return String(n).padStart(2, "0"); }
function utc(d) { return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; }
function local(d) { return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; }

export default function Layout() {
  const { channels, activeChannel, activeChannelId, setActiveChannelId, now } = useStore();
  const loc = useLocation();

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0A] text-white">
      {/* Top status bar */}
      <header className="h-14 border-b border-[#27272A] bg-[#0A0A0A] flex items-center px-4 gap-6 shrink-0"
              data-testid="top-status-bar">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-[#FF3B30] flex items-center justify-center">
            <Activity className="w-4 h-4 text-white" strokeWidth={3} />
          </div>
          <div className="flex flex-col leading-none">
            <span className="font-display font-bold text-sm tracking-widest">AURO BCR</span>
            <span className="font-mono text-[10px] text-[#71717A] tracking-widest">CONTROL ROOM v1.0</span>
          </div>
        </div>

        {/* Channel pills */}
        <div className="flex items-center gap-1 ml-4" data-testid="channel-switcher">
          {channels.map(ch => (
            <button
              key={ch.id}
              data-testid={`channel-pill-${ch.code}`}
              onClick={() => setActiveChannelId(ch.id)}
              className={`px-3 h-8 font-mono text-xs tracking-wider border transition-colors flex items-center gap-2 ${
                activeChannelId === ch.id
                  ? "bg-[#007AFF] border-[#007AFF] text-white"
                  : "bg-transparent border-[#27272A] text-[#A1A1AA] hover:border-[#52525b] hover:text-white"
              }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${ch.status === "ON_AIR" ? "led-on-air blink-red" : "led-off"}`} />
              {ch.code}
            </button>
          ))}
        </div>

        <div className="flex-1" />

        {/* Active channel name */}
        {activeChannel && (
          <div className="hidden md:flex items-center gap-2 px-3 h-8 border border-[#27272A]">
            <span className="font-mono text-[10px] text-[#71717A] tracking-widest">ACTIVE</span>
            <span className="font-mono text-xs tracking-wide" data-testid="active-channel-name">
              {activeChannel.name}
            </span>
          </div>
        )}

        {/* Clocks */}
        <div className="flex items-center gap-3" data-testid="master-clock">
          <div className="flex flex-col items-end leading-none">
            <span className="font-mono text-[10px] text-[#71717A] tracking-widest">UTC</span>
            <span className="font-mono text-base font-bold tracking-wider">{utc(now)}</span>
          </div>
          <div className="w-px h-7 bg-[#27272A]" />
          <div className="flex flex-col items-end leading-none">
            <span className="font-mono text-[10px] text-[#71717A] tracking-widest">LOCAL</span>
            <span className="font-mono text-base font-bold tracking-wider text-[#22C55E]">{local(now)}</span>
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <aside className="w-44 border-r border-[#27272A] bg-[#0A0A0A] flex flex-col py-2 shrink-0"
               data-testid="sidebar-nav">
          {nav.map(item => {
            const Icon = item.icon;
            const active = loc.pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                data-testid={`nav-${item.key}`}
                className={`flex items-center gap-3 px-4 h-11 border-l-2 transition-colors ${
                  active
                    ? "border-[#FF3B30] bg-[#18181B] text-white"
                    : "border-transparent text-[#A1A1AA] hover:bg-[#121214] hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4" strokeWidth={2} />
                <span className="font-mono text-[11px] tracking-widest">{item.label}</span>
              </NavLink>
            );
          })}
          <div className="mt-auto px-4 py-3 border-t border-[#27272A]">
            <div className="font-mono text-[9px] text-[#71717A] tracking-widest">SIGNAL OK</div>
            <div className="flex items-center gap-1 mt-1">
              <span className="w-1 h-3 bg-[#22C55E]" />
              <span className="w-1 h-3 bg-[#22C55E]" />
              <span className="w-1 h-3 bg-[#22C55E]" />
              <span className="w-1 h-3 bg-[#22C55E]" />
              <span className="w-1 h-3 bg-[#27272A]" />
            </div>
          </div>
        </aside>

        <main className="flex-1 min-w-0 overflow-auto bg-[#0A0A0A]" data-testid="main-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
