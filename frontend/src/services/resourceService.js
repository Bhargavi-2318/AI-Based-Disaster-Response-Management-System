import api from "./api";

export const getResources = async () => {
  const response = await api.get("/api/resources/");
  return response.data;
};

export const createResource = async (resourceData) => {
  const response = await api.post(
    "/api/resources/",
    resourceData
  );

  return response.data;
};