import { access } from "@/server/ai/access";
import { handleConfirm } from "@/server/ai/http";

export const POST = (request: Request) => handleConfirm(request, access);
