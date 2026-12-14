// Teacher handles are not mailboxes. Never accept an arbitrary email for auto-confirmation.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Cache-Control": "no-store",
};
const reply = (status: number) => Response.json({ok:status===200}, {headers,status});

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, {headers});
  if (req.method !== "POST") return reply(405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: {persistSession:false, autoRefreshToken:false} });
    const {login, password} = await req.json();
    if (typeof login !== "string" || !/^[a-z0-9][a-z0-9_-]{3,31}$/.test(login)
        || typeof password !== "string" || password.length < 10 ||
        new TextEncoder().encode(password).length > 72) return reply(400);
    const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown";
    const {data, error} = await db.rpc("teacher_signup_slot", {address:ip});
    if (error) return reply(503);
    if (!data) return reply(429);
    const result = await db.auth.admin.createUser({
      email:login+"@users.ustaz.invalid", password, email_confirm:true,
      app_metadata:{teacher:true}
    });
    if (result.error) return reply(result.error.code==="email_exists" || result.error.status===422 ? 409 : 503);
    return reply(200);
  } catch { return reply(400); }
});
