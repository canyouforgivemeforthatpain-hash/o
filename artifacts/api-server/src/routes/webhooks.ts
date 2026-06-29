import { Router, type IRouter } from "express";
import { eq, sql, and, gte, count } from "drizzle-orm";
import { randomBytes } from "crypto";
import { db, webhooksTable, messagesTable } from "@workspace/db";
import {
  CreateWebhookBody,
  GetWebhookParams,
  DeleteWebhookParams,
  ListMessagesParams,
  DeleteMessageParams,
  ClearMessagesParams,
  ReceiveWebhookParams,
  ListWebhooksResponse,
  GetWebhookResponse,
  CreateWebhookResponse,
  ListMessagesResponse,
  ReceiveWebhookResponse,
  GetStatsSummaryResponse,
} from "@workspace/api-zod";
import { webhookBus } from "../lib/webhookEvents";

const router: IRouter = Router();

function newId() {
  return randomBytes(12).toString("hex");
}

function newToken() {
  return randomBytes(20).toString("hex");
}

// GET /webhooks/stats/summary — must be before /webhooks/:id
router.get("/webhooks/stats/summary", async (_req, res): Promise<void> => {
  const [[totalWebhooksRow], [totalMessagesRow], [last24hRow]] =
    await Promise.all([
      db.select({ count: count() }).from(webhooksTable),
      db.select({ count: count() }).from(messagesTable),
      db
        .select({ count: count() })
        .from(messagesTable)
        .where(gte(messagesTable.receivedAt, new Date(Date.now() - 86400_000))),
    ]);

  res.json(
    GetStatsSummaryResponse.parse({
      totalWebhooks: totalWebhooksRow?.count ?? 0,
      totalMessages: totalMessagesRow?.count ?? 0,
      messagesLast24h: last24hRow?.count ?? 0,
    }),
  );
});

// GET /webhooks
router.get("/webhooks", async (_req, res): Promise<void> => {
  const rows = await db
    .select({
      id: webhooksTable.id,
      name: webhooksTable.name,
      description: webhooksTable.description,
      token: webhooksTable.token,
      createdAt: webhooksTable.createdAt,
    })
    .from(webhooksTable)
    .orderBy(sql`${webhooksTable.createdAt} DESC`);

  // Get message counts and last received per webhook
  const counts = await db
    .select({
      webhookId: messagesTable.webhookId,
      messageCount: count(),
      lastReceivedAt: sql<Date | null>`max(${messagesTable.receivedAt})`,
    })
    .from(messagesTable)
    .groupBy(messagesTable.webhookId);

  const countMap = new Map(
    counts.map((c) => [
      c.webhookId,
      { messageCount: Number(c.messageCount), lastReceivedAt: c.lastReceivedAt },
    ]),
  );

  const result = rows.map((w) => {
    const stats = countMap.get(w.id);
    return {
      ...w,
      messageCount: stats?.messageCount ?? 0,
      lastReceivedAt: stats?.lastReceivedAt ?? null,
    };
  });

  res.json(ListWebhooksResponse.parse(result));
});

// POST /webhooks
router.post("/webhooks", async (req, res): Promise<void> => {
  const parsed = CreateWebhookBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const id = newId();
  const token = newToken();

  const [webhook] = await db
    .insert(webhooksTable)
    .values({
      id,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      token,
    })
    .returning();

  res.status(201).json(
    CreateWebhookResponse.parse({
      ...webhook,
      messageCount: 0,
      lastReceivedAt: null,
    }),
  );
});

// GET /webhooks/:id
router.get("/webhooks/:id", async (req, res): Promise<void> => {
  const params = GetWebhookParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [webhook] = await db
    .select()
    .from(webhooksTable)
    .where(eq(webhooksTable.id, params.data.id));

  if (!webhook) {
    res.status(404).json({ error: "Webhook not found" });
    return;
  }

  const [[statsRow]] = await Promise.all([
    db
      .select({
        messageCount: count(),
        lastReceivedAt: sql<Date | null>`max(${messagesTable.receivedAt})`,
      })
      .from(messagesTable)
      .where(eq(messagesTable.webhookId, webhook.id)),
  ]);

  res.json(
    GetWebhookResponse.parse({
      ...webhook,
      messageCount: Number(statsRow?.messageCount ?? 0),
      lastReceivedAt: statsRow?.lastReceivedAt ?? null,
    }),
  );
});

// DELETE /webhooks/:id
router.delete("/webhooks/:id", async (req, res): Promise<void> => {
  const params = DeleteWebhookParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db
    .delete(webhooksTable)
    .where(eq(webhooksTable.id, params.data.id));

  res.sendStatus(204);
});

// GET /webhooks/:id/messages
router.get("/webhooks/:id/messages", async (req, res): Promise<void> => {
  const params = ListMessagesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const messages = await db
    .select()
    .from(messagesTable)
    .where(eq(messagesTable.webhookId, params.data.id))
    .orderBy(sql`${messagesTable.receivedAt} DESC`)
    .limit(100);

  const result = messages.map((m) => ({
    ...m,
    headers: JSON.parse(m.headers) as Record<string, string>,
  }));

  res.json(ListMessagesResponse.parse(result));
});

// DELETE /webhooks/:id/messages/:messageId
router.delete("/webhooks/:id/messages/:messageId", async (req, res): Promise<void> => {
  const params = DeleteMessageParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db
    .delete(messagesTable)
    .where(
      and(
        eq(messagesTable.id, params.data.messageId),
        eq(messagesTable.webhookId, params.data.id),
      ),
    );

  res.sendStatus(204);
});

// DELETE /webhooks/:id/clear
router.delete("/webhooks/:id/clear", async (req, res): Promise<void> => {
  const params = ClearMessagesParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db
    .delete(messagesTable)
    .where(eq(messagesTable.webhookId, params.data.id));

  res.sendStatus(204);
});

// POST /receive/:token  — the actual webhook ingestion endpoint
router.post("/receive/:token", async (req, res): Promise<void> => {
  const params = ReceiveWebhookParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [webhook] = await db
    .select()
    .from(webhooksTable)
    .where(eq(webhooksTable.token, params.data.token));

  if (!webhook) {
    res.status(404).json({ error: "Webhook not found" });
    return;
  }

  const contentType = req.headers["content-type"] ?? null;
  const sourceIp =
    (req.headers["x-forwarded-for"] as string | undefined)?.split(",")[0]?.trim() ??
    req.socket.remoteAddress ??
    null;

  let body: string | null = null;
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === "string") {
      body = req.body;
    } else {
      body = JSON.stringify(req.body);
    }
  }

  // Sanitize headers — strip sensitive ones, keep the rest
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (["authorization", "cookie"].includes(k.toLowerCase())) continue;
    if (typeof v === "string") headers[k] = v;
    else if (Array.isArray(v)) headers[k] = v.join(", ");
  }

  const msgId = newId();

  await db.insert(messagesTable).values({
    id: msgId,
    webhookId: webhook.id,
    method: req.method,
    headers: JSON.stringify(headers),
    body,
    contentType: contentType ? contentType.split(";")[0]?.trim() ?? contentType : null,
    sourceIp,
  });

  // Notify any SSE subscribers
  const newMsg = {
    id: msgId,
    webhookId: webhook.id,
    method: req.method,
    headers,
    body,
    contentType: contentType ? contentType.split(";")[0]?.trim() ?? contentType : null,
    sourceIp,
    receivedAt: new Date().toISOString(),
  };
  webhookBus.publish(webhook.id, newMsg);

  res.json(ReceiveWebhookResponse.parse({ ok: true, messageId: msgId }));
});

// GET /webhooks/:id/stream — SSE real-time message feed
router.get("/webhooks/:id/stream", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const id = raw as string;

  // Verify webhook exists
  const [webhook] = await db
    .select({ id: webhooksTable.id })
    .from(webhooksTable)
    .where(eq(webhooksTable.id, id));

  if (!webhook) {
    res.status(404).json({ error: "Webhook not found" });
    return;
  }

  // Set SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  // Send a heartbeat every 25s to keep the connection alive through proxies
  const heartbeat = setInterval(() => {
    res.write(": heartbeat\n\n");
  }, 25_000);

  const listener = (msg: unknown) => {
    res.write(`data: ${JSON.stringify(msg)}\n\n`);
  };

  webhookBus.subscribe(id, listener);

  req.on("close", () => {
    clearInterval(heartbeat);
    webhookBus.unsubscribe(id, listener);
  });
});

export default router;
