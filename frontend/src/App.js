import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { StoreProvider } from "@/lib/store";
import Layout from "@/components/Layout";
import Dashboard from "@/pages/Dashboard";
import Channels from "@/pages/Channels";
import StudioOne from "@/pages/StudioOne";
import Playout from "@/pages/Playout";
import Schedule from "@/pages/Schedule";
import MediaLibrary from "@/pages/MediaLibrary";
import RssFeeds from "@/pages/RssFeeds";
import Weather from "@/pages/Weather";
import EmergencyAlerts from "@/pages/EmergencyAlerts";
import Destinations from "@/pages/Destinations";
import MegaAccounts from "@/pages/MegaAccounts";

export default function App() {
  return (
    <div className="App dark">
      <StoreProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/channels" element={<Channels />} />
              <Route path="/studio" element={<StudioOne />} />
              <Route path="/playout" element={<Playout />} />
              <Route path="/schedule" element={<Schedule />} />
              <Route path="/media" element={<MediaLibrary />} />
              <Route path="/mega" element={<MegaAccounts />} />
              <Route path="/destinations" element={<Destinations />} />
              <Route path="/rss" element={<RssFeeds />} />
              <Route path="/weather" element={<Weather />} />
              <Route path="/alerts" element={<EmergencyAlerts />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </StoreProvider>
    </div>
  );
}
