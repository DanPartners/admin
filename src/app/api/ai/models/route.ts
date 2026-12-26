import { access } from "@/server/ai/access";
import { handleModels } from "@/server/ai/http";

export const GET = (request: Request) => handleModels(request, access);
