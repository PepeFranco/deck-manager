// The offline build is served from a sub-path on GitHub Pages and its images
// are plain .jpg files there; the regular app gets them from the local server.
export const OFFLINE = import.meta.env.MODE === "offline";

export const imageUrl = (id) =>
  OFFLINE ? `${import.meta.env.BASE_URL}images/${id}.jpg` : `/images/${id}`;
