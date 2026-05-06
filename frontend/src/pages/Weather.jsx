import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useStore } from "@/lib/store";
import { Panel } from "@/components/Panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CloudRain, Wind, Thermometer, Droplets, Send } from "lucide-react";
import { toast } from "sonner";

const STATE_COORDS = {
  IN: { lat: 39.768, lon: -86.158, name: "Indianapolis, IN" },
  IL: { lat: 41.878, lon: -87.629, name: "Chicago, IL" },
  KY: { lat: 38.252, lon: -85.758, name: "Louisville, KY" },
};

const NEXRAD_PRODUCTS = [
  { code: "n0q", name: "Base Reflectivity (N0Q)" },
  { code: "n0r", name: "Base Reflectivity (N0R)" },
  { code: "eet", name: "Echo Tops" },
  { code: "ntp", name: "Storm Total Precip" },
];

export default function Weather() {
  const { activeChannel, channels } = useStore();
  const [forecast, setForecast] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [product, setProduct] = useState("n0q");
  const [stateCode, setStateCode] = useState(activeChannel?.state || "IN");

  useEffect(() => {
    if (activeChannel?.state) setStateCode(activeChannel.state);
  }, [activeChannel]);

  useEffect(() => {
    const c = STATE_COORDS[stateCode] || STATE_COORDS.IN;
    api.weatherForecast(c.lat, c.lon).then(setForecast).catch(() => setForecast(null));
    api.weatherAlerts(stateCode).then(d => setAlerts(d.alerts || [])).catch(() => setAlerts([]));
  }, [stateCode]);

  const coords = STATE_COORDS[stateCode] || STATE_COORDS.IN;
  // Iowa State Mesonet single-image NEXRAD composite (covers CONUS).
  const radarUrl = `https://mesonet.agron.iastate.edu/GIS/radmap.php?layers[]=nexrad&layers[]=uscounties&width=900&height=600&bbox=${coords.lon-3},${coords.lat-2},${coords.lon+3},${coords.lat+2}&t=${Date.now()}`;

  async function pushAlertSlide(a) {
    await api.createSlide({
      title: a.event,
      type: "breaking_news",
      background: "#7f1d1d",
      duration_seconds: 15,
      elements: [
        { id: "e1", type: "text", x: 60, y: 60, w: 1160, h: 90,
          content: `WEATHER ALERT — ${a.severity}`, color: "#FFFFFF", bg: "#000", font_size: 48 },
        { id: "e2", type: "text", x: 60, y: 180, w: 1160, h: 90,
          content: a.event, color: "#FFFFFF", bg: "transparent", font_size: 40 },
        { id: "e3", type: "text", x: 60, y: 290, w: 1160, h: 360,
          content: a.headline || a.areaDesc, color: "#FFFFFF", bg: "transparent", font_size: 26 },
      ],
    });
    toast.success("Sent to Studio One as breaking news slide");
  }

  async function pushWeatherCard() {
    if (!forecast?.current) return;
    const c = forecast.current;
    await api.createSlide({
      title: `WX — ${coords.name}`,
      type: "full_card",
      background: "#0A0A0A",
      duration_seconds: 10,
      elements: [
        { id: "h", type: "text", x: 60, y: 60, w: 1160, h: 80, content: coords.name,
          color: "#FFFFFF", bg: "transparent", font_size: 44 },
        { id: "t", type: "text", x: 60, y: 180, w: 600, h: 200,
          content: `${Math.round(c.temperature_2m)}°F`, color: "#22C55E", bg: "transparent", font_size: 140 },
        { id: "w", type: "text", x: 700, y: 200, w: 520, h: 60,
          content: `WIND ${Math.round(c.wind_speed_10m)} MPH`, color: "#FFFFFF", bg: "transparent", font_size: 30 },
        { id: "rh", type: "text", x: 700, y: 280, w: 520, h: 60,
          content: `HUMIDITY ${c.relative_humidity_2m}%`, color: "#FFFFFF", bg: "transparent", font_size: 30 },
      ],
    });
    toast.success("Weather card created in Studio One");
  }

  return (
    <div className="p-3 grid grid-cols-12 gap-3" data-testid="weather-page">
      {/* Top controls */}
      <div className="col-span-12 flex items-center gap-3 bg-[#121214] border border-[#27272A] px-4 h-12">
        <span className="font-mono text-[10px] tracking-widest text-[#71717A]">STATE</span>
        <Select value={stateCode} onValueChange={setStateCode}>
          <SelectTrigger className="h-8 w-[120px] rounded-none bg-[#0A0A0A] border-[#27272A] font-mono"><SelectValue /></SelectTrigger>
          <SelectContent className="rounded-none bg-[#121214] border-[#27272A]">
            {Object.keys(STATE_COORDS).map(s => <SelectItem key={s} value={s}>{s} — {STATE_COORDS[s].name}</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="font-mono text-[10px] tracking-widest text-[#71717A] ml-4">RADAR</span>
        <Select value={product} onValueChange={setProduct}>
          <SelectTrigger className="h-8 w-[220px] rounded-none bg-[#0A0A0A] border-[#27272A] font-mono"><SelectValue /></SelectTrigger>
          <SelectContent className="rounded-none bg-[#121214] border-[#27272A]">
            {NEXRAD_PRODUCTS.map(p => <SelectItem key={p.code} value={p.code}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="flex-1" />
        <Button onClick={pushWeatherCard} data-testid="push-wx-card"
                className="h-8 rounded-none bg-[#22C55E] hover:bg-[#16a34a] text-black font-mono text-[11px] tracking-widest">
          <Send className="w-3.5 h-3.5 mr-1" />SEND WX CARD
        </Button>
      </div>

      {/* NEXRAD Radar */}
      <Panel title={`NEXRAD ${product.toUpperCase()} — ${coords.name}`}
             testId="radar-panel"
             className="col-span-12 lg:col-span-8 min-h-[420px]">
        <div className="p-3">
          <div className="relative aspect-[3/2] bg-black border border-[#27272A] overflow-hidden">
            <img src={radarUrl} alt="NEXRAD radar"
                 className="absolute inset-0 w-full h-full object-cover" />
            <div className="absolute top-2 left-2 bg-black/70 px-2 py-1 border border-[#27272A] font-mono text-[10px] tracking-widest">
              SOURCE: IOWA STATE MESONET / NWS
            </div>
            <div className="absolute bottom-2 right-2 bg-black/70 px-2 py-1 border border-[#27272A] font-mono text-[10px] tracking-widest text-[#22C55E] blink-red">
              LIVE
            </div>
          </div>
        </div>
      </Panel>

      {/* Current conditions */}
      <Panel title="CURRENT CONDITIONS" className="col-span-12 lg:col-span-4">
        <div className="p-4 space-y-4">
          {forecast?.current ? (
            <>
              <div>
                <div className="font-mono text-[10px] tracking-widest text-[#71717A]">TEMP</div>
                <div className="font-mono text-6xl font-bold text-[#22C55E] glow-green">
                  {Math.round(forecast.current.temperature_2m)}°
                </div>
                <div className="font-mono text-xs text-[#A1A1AA] tracking-wider">FAHRENHEIT</div>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-[#27272A] pt-3">
                <div>
                  <div className="font-mono text-[10px] text-[#71717A] tracking-widest flex items-center gap-1"><Wind className="w-3 h-3" /> WIND</div>
                  <div className="font-mono text-xl">{Math.round(forecast.current.wind_speed_10m)} <span className="text-xs text-[#A1A1AA]">MPH</span></div>
                </div>
                <div>
                  <div className="font-mono text-[10px] text-[#71717A] tracking-widest flex items-center gap-1"><Droplets className="w-3 h-3" /> RH</div>
                  <div className="font-mono text-xl">{forecast.current.relative_humidity_2m}<span className="text-xs text-[#A1A1AA]">%</span></div>
                </div>
              </div>
              {forecast.daily && (
                <div className="border-t border-[#27272A] pt-3">
                  <div className="font-mono text-[10px] tracking-widest text-[#71717A] mb-2">5-DAY</div>
                  <div className="grid grid-cols-5 gap-1 text-center">
                    {forecast.daily.time.slice(0,5).map((t, i) => (
                      <div key={t} className="border border-[#27272A] p-1">
                        <div className="font-mono text-[9px] text-[#A1A1AA]">{new Date(t).toLocaleDateString("en-US",{weekday:"short"}).toUpperCase()}</div>
                        <div className="font-mono text-sm">{Math.round(forecast.daily.temperature_2m_max[i])}°</div>
                        <div className="font-mono text-[10px] text-[#71717A]">{Math.round(forecast.daily.temperature_2m_min[i])}°</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-center text-[#71717A] font-mono text-[10px] tracking-widest py-12">LOADING…</div>
          )}
        </div>
      </Panel>

      {/* Alerts */}
      <Panel title={`NWS ALERTS — ${stateCode}  (${alerts.length})`}
             testId="nws-alerts-panel"
             className="col-span-12 min-h-[200px]">
        <div className="p-2 space-y-2">
          {alerts.map(a => (
            <div key={a.id} className="border border-[#27272A] bg-[#0A0A0A] p-3 flex items-start gap-3">
              <CloudRain className={`w-5 h-5 shrink-0 ${a.severity === "Severe" || a.severity === "Extreme" ? "text-[#FF3B30]" : "text-[#F59E0B]"}`} />
              <div className="flex-1 min-w-0">
                <div className="font-display font-semibold">{a.event}</div>
                <div className="font-mono text-[10px] text-[#A1A1AA] tracking-wider">
                  {a.severity} • {a.urgency} • {a.areaDesc}
                </div>
                {a.headline && <div className="text-sm mt-1 line-clamp-2">{a.headline}</div>}
              </div>
              <Button size="sm" onClick={() => pushAlertSlide(a)}
                      data-testid={`alert-push-${a.id.slice(-6)}`}
                      className="h-7 rounded-none bg-[#FF3B30] hover:bg-[#dc2f26] font-mono text-[10px] tracking-widest shrink-0">
                <Send className="w-3 h-3 mr-1" />MAKE SLIDE
              </Button>
            </div>
          ))}
          {alerts.length === 0 && <div className="text-center font-mono text-[10px] tracking-widest text-[#71717A] py-8">NO ACTIVE ALERTS FOR {stateCode}</div>}
        </div>
      </Panel>
    </div>
  );
}
