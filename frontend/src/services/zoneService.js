import api from "./api";

export const getZones = async () => {

  const response = await api.get("/api/zones/");

  const zones = Array.isArray(response.data)
    ? response.data
    : [];

  return zones.filter(
    (zone) =>
      zone.source === "india_command_center" ||
      zone.source === "nepal_flood_2026"
  );
};