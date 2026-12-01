// API-Einstieg 9pintour.at
import { Hono } from "hono";
import { HttpError, type AppEnv } from "./env";
import { sessionMiddleware, sameOriginWrites } from "./auth/session";
import auth from "./routes/auth";
import pub from "./routes/public";
import organizer from "./routes/organizer";
import entities from "./routes/entities";
import entityWrites from "./routes/entityWrites";
import functions from "./routes/functions";
import files from "./routes/files";
import dataCheck from "./routes/dataCheck";
import setup from "./routes/setup";
import media from "./routes/media";
import social from "./routes/social";
import { runSocialStep } from "./services/social";
import { ogPage } from "./og";
import type { Env } from "./env";

export type { Env } from "./env";

const app = new Hono<AppEnv>().basePath("/api");

app.use("*", sameOriginWrites);
app.use("*", sessionMiddleware);
app.use("*", async (c, next) => {
  await next();
  if (!c.req.path.startsWith("/api/media/")) c.header("Cache-Control", "no-store");
});

app.route("/", setup);
app.route("/", auth);
app.route("/", pub);
app.route("/", organizer);
app.route("/", entityWrites);
app.route("/", functions);
app.route("/", files);
app.route("/", dataCheck);
app.route("/", media);
app.route("/", social);
app.route("/", entities);

app.get("/health", (c) => c.json({ ok: true }));

app.notFound((c) => c.json({ error: "Nicht gefunden" }, 404));
app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
  console.error(err);
  return c.json({ error: "Da ist etwas schiefgelaufen. Bitte versuch es nochmal." }, 500);
});

/** Zeitplan (wrangler.jsonc → triggers.crons): Social-Media-Agent, eine Aktion je Lauf */
const scheduled: ExportedHandlerScheduledHandler<Env> = async (_event, env, ctx) => {
  ctx.waitUntil(runSocialStep(env).then((r) => { if (r.action !== "nothing" && r.action !== "disabled") console.log("social", r); }).catch((e) => console.error("social", e)));
};

/** Seiten (nicht /api): index.html mit Link-Vorschau (Open Graph) – siehe og.ts und run_worker_first in wrangler.jsonc */
const honoFetch = app.fetch.bind(app);
const fetch = async (req: Request, env: Env, ctx: ExecutionContext) => {
  if (!new URL(req.url).pathname.startsWith("/api/")) {
    const page = await ogPage(req, env).catch((e) => { console.error("og", e); return null; });
    if (page) return page;
  }
  return honoFetch(req, env, ctx);
};

export default Object.assign(app, { fetch, scheduled });
