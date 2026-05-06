import axios from "axios";

const BACKEND = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND}/api`;

export const http = axios.create({
  baseURL: API,
  headers: { "Content-Type": "application/json" },
});

export const api = {
  // channels
  listChannels: () => http.get("/channels").then(r => r.data),
  createChannel: (d) => http.post("/channels", d).then(r => r.data),
  updateChannel: (id, d) => http.put(`/channels/${id}`, d).then(r => r.data),
  deleteChannel: (id) => http.delete(`/channels/${id}`).then(r => r.data),
  // programs
  listPrograms: (channel_id) => http.get("/programs", { params: { channel_id } }).then(r => r.data),
  createProgram: (d) => http.post("/programs", d).then(r => r.data),
  deleteProgram: (id) => http.delete(`/programs/${id}`).then(r => r.data),
  updateProgram: (id, d) => http.put(`/programs/${id}`, d).then(r => r.data),
  // slides
  listSlides: (type) => http.get("/slides", { params: type ? { type } : {} }).then(r => r.data),
  createSlide: (d) => http.post("/slides", d).then(r => r.data),
  updateSlide: (id, d) => http.put(`/slides/${id}`, d).then(r => r.data),
  deleteSlide: (id) => http.delete(`/slides/${id}`).then(r => r.data),
  // slideshows
  listSlideshows: () => http.get("/slideshows").then(r => r.data),
  createSlideshow: (d) => http.post("/slideshows", d).then(r => r.data),
  // rss
  listFeeds: () => http.get("/rss/feeds").then(r => r.data),
  createFeed: (d) => http.post("/rss/feeds", d).then(r => r.data),
  deleteFeed: (id) => http.delete(`/rss/feeds/${id}`).then(r => r.data),
  feedItems: (id) => http.get(`/rss/feeds/${id}/items`).then(r => r.data),
  // schedule
  listSchedule: (channel_id) => http.get("/schedule", { params: { channel_id } }).then(r => r.data),
  createSchedule: (d) => http.post("/schedule", d).then(r => r.data),
  bulkSchedule: (items) => http.post("/schedule/bulk", items).then(r => r.data),
  deleteSchedule: (id) => http.delete(`/schedule/${id}`).then(r => r.data),
  clearSchedule: (channel_id) => http.delete("/schedule", { params: { channel_id } }).then(r => r.data),
  // alerts
  listAlerts: (active) => http.get("/alerts", { params: active !== undefined ? { active } : {} }).then(r => r.data),
  createAlert: (d) => http.post("/alerts", d).then(r => r.data),
  updateAlert: (id, d) => http.put(`/alerts/${id}`, d).then(r => r.data),
  deleteAlert: (id) => http.delete(`/alerts/${id}`).then(r => r.data),
  // lower thirds
  listLT: (channel_id) => http.get("/lowerthirds", { params: { channel_id } }).then(r => r.data),
  createLT: (d) => http.post("/lowerthirds", d).then(r => r.data),
  updateLT: (id, d) => http.put(`/lowerthirds/${id}`, d).then(r => r.data),
  deleteLT: (id) => http.delete(`/lowerthirds/${id}`).then(r => r.data),
  // playout
  getPlayout: (cid) => http.get(`/playout/${cid}`).then(r => r.data),
  updatePlayout: (cid, d) => http.put(`/playout/${cid}`, d).then(r => r.data),
  takeToAir: (cid) => http.post(`/playout/${cid}/take`).then(r => r.data),
  // weather
  weatherAlerts: (state) => http.get("/weather/alerts", { params: { state } }).then(r => r.data),
  weatherForecast: (lat, lon) => http.get("/weather/forecast", { params: { lat, lon } }).then(r => r.data),
  radarInfo: () => http.get("/weather/radar-tile").then(r => r.data),
  // stats
  stats: () => http.get("/stats").then(r => r.data),
};
