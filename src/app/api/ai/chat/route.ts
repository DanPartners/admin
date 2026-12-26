import { access } from "@/server/ai/access";
import { handleChat } from "@/server/ai/http";

/** A model may think for minutes: as long as the host allows, in seconds. */
export const maxDuration = 300;

export const POST = (request: Request) => handleChat(request, access);
