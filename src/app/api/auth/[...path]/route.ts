import { getAuth } from "@/lib/auth/server";

type Handlers = ReturnType<ReturnType<typeof getAuth>["handler"]>;
const handlers = (): Handlers => getAuth().handler();

export const GET: Handlers["GET"] = (req, ctx) => handlers().GET(req, ctx);
export const POST: Handlers["POST"] = (req, ctx) => handlers().POST(req, ctx);
