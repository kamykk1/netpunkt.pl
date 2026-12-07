// Router edge-runtime (self-host): /nazwa-funkcji → katalog supabase/functions/<nazwa>.
// Weryfikacja JWT jest w samych funkcjach (apikey / sesja); VERIFY_JWT w compose = false.

const MAX_WORKER_RETRIES = 3;

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  const { pathname } = url;
  const serviceName = pathname.split("/").filter(Boolean)[0];

  if (!serviceName || serviceName === "main" || serviceName.startsWith("_")) {
    return Response.json(
      { msg: "Requested function was not found" },
      { status: 404, headers: { "Content-Type": "application/json" } },
    );
  }

  const servicePath = `/home/deno/functions/${serviceName}`;
  try {
    const info = await Deno.stat(servicePath);
    if (!info.isDirectory) {
      return Response.json({ msg: "Requested function was not found" }, { status: 404 });
    }
  } catch (e) {
    if (e instanceof Deno.errors.NotFound) {
      return Response.json({ msg: "Requested function was not found" }, { status: 404 });
    }
    console.error("edge dispatch stat failed", e);
    return Response.json({ msg: "Function failed to start (please check logs)" }, { status: 503 });
  }

  const importMapPath = `/home/deno/functions/deno.jsonc`;
  const envVarsObj = { ...Deno.env.toObject(), SUPABASE_FUNCTION_SLUG: serviceName };
  const envVars = Object.keys(envVarsObj).map((k) => [k, envVarsObj[k]]);

  const callWorker = async (r: Request, retriesLeft = MAX_WORKER_RETRIES): Promise<Response> => {
    const retryReq = retriesLeft > 0 ? r.clone() : null;
    try {
      const worker = await EdgeRuntime.userWorkers.create({
        servicePath,
        memoryLimitMb: 512,
        workerTimeoutMs: 400_000,
        context: { supervisor: { requestAbsentTimeoutMs: 60_000 } },
        noModuleCache: false,
        importMapPath,
        envVars,
      });
      return await worker.fetch(r);
    } catch (e) {
      if (e instanceof Deno.errors.WorkerAlreadyRetired && retryReq) {
        return await callWorker(retryReq, retriesLeft - 1);
      }
      console.error(`edge dispatch ${serviceName}`, e);
      return Response.json({ msg: "Internal Server Error" }, { status: 500 });
    }
  };

  return await callWorker(req);
});