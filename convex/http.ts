// Callbacks from other services. The app mounts these under /api.
import { httpRouter } from "convex/server";
import { webhook as assemblyai } from "./assemblyai";

const http = httpRouter();

http.route({ path: "/assemblyai", method: "POST", handler: assemblyai });

export default http;
