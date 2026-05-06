import { useEffect, useState, useMemo } from "react";
import { api } from "@/lib/api";
import { useStore } from "@/lib/store";
import { Panel, StatusBadge } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChevronsRight, Power, Siren, Captions } from "lucide-react";
import { toast } from "sonner";
import StreamEnginePanel from "@/components/StreamEnginePanel";

function CanvasPreview({ slide, program, channel, lowerThird, alert: alrt, label }) {
  // Picks up active slide / lower third / alert and renders a 16:9 preview
  return (
    <div className="relative aspect-video w-full bg-black border border-[#27272A] overflow-hidden"
         data-testid={`canvas-${label.toLowerCase()}`}>
      {channel?.thumbnail && (
        <img src={channel.thumbnail} alt="" className="absolute inset-0 w-full h-full object-cover opacity-90" />
      )}
      <div className="absolute inset-0 scanlines pointer-events-none" />

      {/* Program label */}
      {program && (
        <div className="absolute top-2 left-2 right-2 flex justify-between">
          <div className="bg-black/70 px-2 py-1 border border-[#27272A] font-mono text-[10px] tracking-widest">
            NOW: {program.title}
          </div>
        </div>
      )}

      {/* Slide overlay */}
      {slide && slide.elements?.map(el => (
        <div key={el.id}
             style={{
               position: "absolute",
               left: `${(el.x/1280)*100}%`, top: `${(el.y/720)*100}%`,
               width: `${(el.w/1280)*100}%`, height: `${(el.h/720)*100}%`,
               background: el.bg, color: el.color,
               fontSize: `${(el.font_size||24)/720*100}cqh`,
               display: "flex", alignItems: "center", padding: "0 12px",
             }} className="font-display font-bold">
          {el.type === "image" && el.src
            ? <img src={el.src} alt="" className="w-full h-full object-cover" />
            : el.content}
        </div>
      ))}

      {/* Lower third */}
      {lowerThird && (
        <div className="absolute left-6 right-6 bottom-10" data-testid="active-lower-third">
          <div className="px-4 py-2 font-display font-bold text-white" style={{ background: lowerThird.accent_color }}>
            {lowerThird.line1}
          </div>
          {lowerThird.line2 && (
            <div className="px-4 py-1 bg-black/85 text-white text-sm font-mono tracking-wider">
              {lowerThird.line2}
            </div>
          )}
        </div>
      )}

      {/* Alert ticker */}
      {alrt && (
        <div className="absolute left-0 right-0 bottom-0 bg-[#FF3B30] text-white py-2 px-4 font-mono text-sm tracking-wider blink-red"
             data-testid="active-alert">
          <span className="font-bold mr-3">{alrt.severity}:</span>
          <span className="font-bold">{alrt.title}</span>
          <span className="ml-3 opacity-90">{alrt.message}</span>
        </div>
      )}

      {/* Bug / channel ID */}
      {channel && (
        <div className="absolute bottom-2 right-2 bg-black/70 px-2 py-1 border border-[#27272A] font-mono text-[10px] tracking-widest">
          {channel.code}
        </div>
      )}

      <div className="absolute top-2 right-2">
        <span className={`px-2 py-0.5 font-mono text-[10px] tracking-widest font-bold ${
          label === "PROGRAM" ? "bg-[#FF3B30] text-white" : "bg-[#22C55E] text-black"
        }`}>
          {label}
        </span>
      </div>
    </div>
  );
}

export default function Playout() {
  const { activeChannel } = useStore();
  const [programs, setPrograms] = useState([]);
  const [slides, setSlides] = useState([]);
  const [lts, setLts] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [state, setState] = useState({ preview_program_id: null, program_program_id: null,
                                       active_lower_third_id: null, active_alert_id: null });
  const [activeSlideId, setActiveSlideId] = useState(null);

  async function refresh() {
    if (!activeChannel) return;
    const [p, sl, lt, al, ps] = await Promise.all([
      api.listPrograms(activeChannel.id),
      api.listSlides(),
      api.listLT(activeChannel.id),
      api.listAlerts(true),
      api.getPlayout(activeChannel.id),
    ]);
    setPrograms(p); setSlides(sl); setLts(lt); setAlerts(al);
    setState(ps);
  }
  useEffect(() => { refresh(); }, [activeChannel]);

  const activeSlide = useMemo(() => slides.find(s => s.id === activeSlideId), [slides, activeSlideId]);
  const previewProgram = programs.find(p => p.id === state.preview_program_id);
  const programProgram = programs.find(p => p.id === state.program_program_id);
  const activeLT = lts.find(l => l.id === state.active_lower_third_id && l.active);
  const activeAlert = alerts.find(a => a.id === state.active_alert_id
                                  && (a.channel_ids.length === 0
                                      || a.channel_ids.includes(activeChannel?.id)
                                      || a.states.includes(activeChannel?.state)));

  async function setPreview(pid) {
    const next = await api.updatePlayout(activeChannel.id, { ...state, preview_program_id: pid });
    setState(next);
  }
  async function take() {
    const next = await api.takeToAir(activeChannel.id);
    setState(next);
    toast.success("PROGRAM ←→ PREVIEW");
  }
  async function toggleLT(lt) {
    const willActivate = !lt.active;
    if (willActivate) {
      // deactivate others
      await Promise.all(lts.filter(x => x.id !== lt.id && x.active).map(x => api.updateLT(x.id, { active: false })));
    }
    await api.updateLT(lt.id, { active: willActivate });
    const next = await api.updatePlayout(activeChannel.id, {
      ...state, active_lower_third_id: willActivate ? lt.id : null
    });
    setState(next);
    refresh();
  }
  async function pushAlert(a) {
    const next = await api.updatePlayout(activeChannel.id, {
      ...state, active_alert_id: state.active_alert_id === a.id ? null : a.id
    });
    setState(next);
    toast.success(state.active_alert_id === a.id ? "Alert cleared" : "Alert ON AIR");
  }

  if (!activeChannel) {
    return <div className="p-6 text-[#71717A] font-mono text-xs tracking-widest">SELECT A CHANNEL FROM TOP BAR</div>;
  }

  return (
    <div className="p-3 grid grid-cols-12 gap-3" data-testid="playout-page">
      {/* Channel header */}
      <div className="col-span-12 flex items-center justify-between bg-[#121214] border border-[#27272A] px-4 h-12">
        <div className="flex items-center gap-3">
          <StatusBadge status={activeChannel.status} />
          <span className="font-display font-bold text-base">{activeChannel.name}</span>
          <span className="font-mono text-[10px] text-[#71717A] tracking-widest">{activeChannel.code} • STATE {activeChannel.state}</span>
        </div>
        <Button onClick={take} data-testid="take-btn"
                className="rounded-none h-9 px-6 bg-[#FF3B30] hover:bg-[#dc2f26] font-mono tracking-[0.25em] font-bold">
          <ChevronsRight className="w-4 h-4 mr-1" />TAKE
        </Button>
      </div>

      {/* Stream Engine (FFmpeg + HLS) */}
      <div className="col-span-12">
        <StreamEnginePanel channel={activeChannel} programs={programs} />
      </div>

      {/* Preview / Program canvases */}
      <div className="col-span-12 lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-3">
        <Panel title="PREVIEW" testId="preview-panel">
          <div className="p-3">
            <CanvasPreview slide={activeSlide} program={previewProgram} channel={activeChannel} label="PREVIEW" />
          </div>
        </Panel>
        <Panel title="PROGRAM (ON AIR)" testId="program-panel">
          <div className="p-3">
            <CanvasPreview program={programProgram} channel={activeChannel}
                           lowerThird={activeLT} alert={activeAlert} label="PROGRAM" />
          </div>
        </Panel>

        {/* Programs to send to PREVIEW */}
        <Panel title="MEDIA SOURCES" className="md:col-span-2 min-h-[240px]" testId="media-sources-panel">
          <div className="p-2 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
            {programs.map(p => (
              <button key={p.id} onClick={() => setPreview(p.id)}
                      data-testid={`program-tile-${p.id}`}
                      className={`text-left border p-2 transition-colors ${
                        state.preview_program_id === p.id
                          ? "border-[#22C55E] bg-[#18181B]"
                          : "border-[#27272A] bg-[#0A0A0A] hover:bg-[#121214]"
                      }`}>
                <div className="font-mono text-[10px] text-[#71717A] tracking-widest truncate">
                  {p.mega_id ? `MEGA · ${p.mega_id.slice(0,10)}` : "LOCAL"}
                </div>
                <div className="text-sm truncate">{p.title}</div>
              </button>
            ))}
            {programs.length === 0 && (
              <div className="col-span-full text-center text-[#71717A] font-mono text-[10px] tracking-widest p-6">
                NO PROGRAMS — ADD VIA MEDIA LIBRARY
              </div>
            )}
          </div>
        </Panel>

        {/* Slide overlay picker */}
        <Panel title="OVERLAY SLIDE" className="md:col-span-2 min-h-[180px]" testId="overlay-slide-panel">
          <div className="p-2 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
            <button onClick={() => setActiveSlideId(null)}
                    className={`p-2 border ${!activeSlideId ? "border-[#FF3B30]" : "border-[#27272A]"} bg-[#0A0A0A]`}>
              <div className="font-mono text-[10px] tracking-widest text-[#A1A1AA]">CLEAR</div>
            </button>
            {slides.map(s => (
              <button key={s.id} onClick={() => setActiveSlideId(s.id)}
                      data-testid={`overlay-slide-${s.id}`}
                      className={`p-2 border text-left ${activeSlideId === s.id ? "border-[#FF3B30] bg-[#18181B]" : "border-[#27272A] bg-[#0A0A0A] hover:bg-[#121214]"}`}>
                <div className="font-mono text-[10px] tracking-widest text-[#71717A] uppercase">{s.type.replace("_"," ")}</div>
                <div className="text-xs truncate">{s.title}</div>
              </button>
            ))}
          </div>
        </Panel>
      </div>

      {/* Right column: Lower thirds + Alerts */}
      <div className="col-span-12 lg:col-span-4 grid grid-rows-2 gap-3">
        <Panel title="LOWER THIRDS" testId="lower-thirds-panel"
               right={<Button size="sm" onClick={async () => {
                 const text = prompt("Line 1?"); if (!text) return;
                 const sub = prompt("Line 2 (optional)?") || "";
                 await api.createLT({ channel_id: activeChannel.id, line1: text, line2: sub });
                 refresh();
               }} className="h-7 rounded-none bg-[#007AFF] hover:bg-[#0056b3] font-mono text-[10px] tracking-widest">
                 NEW
               </Button>}>
          <div className="p-2 space-y-1">
            {lts.map(lt => (
              <div key={lt.id} className="flex items-center gap-2 border border-[#27272A] p-2 bg-[#0A0A0A]">
                <Captions className="w-4 h-4 text-[#A1A1AA]" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm truncate font-display">{lt.line1}</div>
                  {lt.line2 && <div className="text-[10px] text-[#A1A1AA] truncate font-mono">{lt.line2}</div>}
                </div>
                <Button size="sm" onClick={() => toggleLT(lt)}
                        data-testid={`lt-toggle-${lt.id}`}
                        className={`rounded-none h-7 font-mono text-[10px] tracking-widest ${
                          lt.active && state.active_lower_third_id === lt.id
                            ? "bg-[#FF3B30] hover:bg-[#dc2f26] text-white"
                            : "bg-[#18181B] hover:bg-[#27272A] border border-[#27272A]"
                        }`}>
                  {lt.active && state.active_lower_third_id === lt.id ? "ON AIR" : "PUSH"}
                </Button>
              </div>
            ))}
            {lts.length === 0 && <div className="text-center font-mono text-[10px] tracking-widest text-[#71717A] py-6">NONE</div>}
          </div>
        </Panel>

        <Panel title="EMERGENCY ALERTS — STATE TARGETED" testId="alerts-panel">
          <div className="p-2 space-y-1">
            {alerts.filter(a => a.channel_ids.length === 0
                                 || a.channel_ids.includes(activeChannel.id)
                                 || a.states.includes(activeChannel.state)).map(a => (
              <div key={a.id} className="flex items-center gap-2 border border-[#27272A] p-2 bg-[#0A0A0A]">
                <Siren className={`w-4 h-4 ${a.severity === "SEVERE" ? "text-[#FF3B30]" : a.severity === "WARNING" ? "text-[#F59E0B]" : "text-[#A1A1AA]"}`} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm truncate font-display">{a.title}</div>
                  <div className="text-[10px] font-mono text-[#A1A1AA] truncate">{a.severity} • {a.states.join(", ") || "ALL"}</div>
                </div>
                <Button size="sm" onClick={() => pushAlert(a)}
                        data-testid={`alert-toggle-${a.id}`}
                        className={`rounded-none h-7 font-mono text-[10px] tracking-widest ${
                          state.active_alert_id === a.id
                            ? "bg-[#FF3B30] hover:bg-[#dc2f26] text-white blink-red"
                            : "bg-[#18181B] hover:bg-[#27272A] border border-[#27272A]"
                        }`}>
                  {state.active_alert_id === a.id ? "ON AIR" : "PUSH"}
                </Button>
              </div>
            ))}
            {alerts.length === 0 && <div className="text-center font-mono text-[10px] tracking-widest text-[#71717A] py-6">NO ACTIVE ALERTS</div>}
          </div>
        </Panel>
      </div>
    </div>
  );
}
