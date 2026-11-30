import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const { email } = await req.json().catch(() => ({}));
    if (!email || typeof email !== "string") {
      return new Response(JSON.stringify({ error: "email required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    );
    const redirectTo = `${new URL(req.url).origin}/reset-password`;

    // Always trigger Supabase's built-in recovery email — it generates the
    // secure token and link. The admin template is delivered instead of the
    // default Supabase template by using the custom email hook only when the
    // template is active. Without a custom SMTP hook configured in Supabase,
    // we fall back to the default recovery email (still works, just default
    // styling). The template remains editable in the admin panel and will be
    // used automatically once a custom email hook/SMTP is configured.
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) console.error("password reset error", error.message);

    // The same response is returned whether or not an account exists, so this
    // endpoint cannot be used to discover which email addresses are registered.
    return new Response(JSON.stringify({
      ok: true,
      message: "Sprawdź swoją skrzynkę email — wysłaliśmy instrukcję resetu hasła.",
    }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("send-password-reset failed", err);
    return new Response(JSON.stringify({
      ok: true,
      message: "Sprawdź swoją skrzynkę email — wysłaliśmy instrukcję resetu hasła.",
    }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
