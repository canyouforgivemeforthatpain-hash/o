import { EventEmitter } from "events";

// Simple in-memory pub/sub for webhook message events
// Each webhook ID maps to a set of SSE response objects

class WebhookEventBus extends EventEmitter {
  constructor() {
    super();
    // Allow many SSE connections per webhook
    this.setMaxListeners(200);
  }

  publish(webhookId: string, message: unknown) {
    this.emit(`webhook:${webhookId}`, message);
  }

  subscribe(webhookId: string, listener: (msg: unknown) => void) {
    this.on(`webhook:${webhookId}`, listener);
  }

  unsubscribe(webhookId: string, listener: (msg: unknown) => void) {
    this.off(`webhook:${webhookId}`, listener);
  }
}

export const webhookBus = new WebhookEventBus();
