import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api } from "./api";

const Ctx = createContext(null);

export function StoreProvider({ children }) {
  const [channels, setChannels] = useState([]);
  const [activeChannelId, setActiveChannelId] = useState(null);
  const [now, setNow] = useState(new Date());

  const refreshChannels = useCallback(async () => {
    const list = await api.listChannels();
    setChannels(list);
    if (!activeChannelId && list.length) setActiveChannelId(list[0].id);
    return list;
  }, [activeChannelId]);

  useEffect(() => { refreshChannels(); }, [refreshChannels]);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const activeChannel = channels.find(c => c.id === activeChannelId) || null;

  return (
    <Ctx.Provider value={{
      channels, activeChannel, activeChannelId, setActiveChannelId,
      refreshChannels, now,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export const useStore = () => useContext(Ctx);
