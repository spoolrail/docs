---
title: Interoperability
---

Any application can publish to or consume from Spoolrail topics using the broker's native client library by following the wire contract below. Official SDKs for Node.js, Go, and Rust may follow later.

## Message Envelope

Every message body is a JSON object with four required fields:

```json
{
  "id": "0196f8c0-9b7a-7d3e-8a2b-4c5d6e7f8a9b",
  "type": "order.created",
  "payload": {},
  "published_at": "2026-07-15T14:23:08.417123Z"
}
```

| Field          | Format                           | Notes                                                                                                                                                                                                                                                                                                                 |
| -------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`           | UUID string                      | Technically any valid UUID is accepted, but Spoolrail emits UUIDv7.                                                                                                                                                                                                                                                   |
| `type`         | String                           | Up to 255 bytes.                                                                                                                                                                                                                                                                                                      |
| `payload`      | JSON object                      |                                                                                                                                                                                                                                                                                                                       |
| `published_at` | ISO 8601 timestamp with timezone | Spoolrail emits:<br>`2026-07-15T14:23:08.417123Z`<br><br>Also supported:<br>`2026-07-15T14:23:08Z`<br>`2026-07-15T14:23:08.417Z`<br>`2026-07-15T14:23:08.417123456Z`<br>`2026-07-15T17:23:08+03:00`<br>`2026-07-15T17:23:08.417+03:00`<br>`2026-07-15T17:23:08.417123+03:00`<br>`2026-07-15T17:23:08.417123456+03:00` |

When Spoolrail consumes an envelope that fails field validation, the message stays in the broker for retry and can block ordered delivery until cleared. See [Invalid Messages](/running-consumers/#invalid-messages).

## Broker Mapping

Each driver maps a shared logical `{topic}` name, optional headers, and optional per-message ordering keys (carried as broker metadata, not inside the JSON envelope) as follows:

### RabbitMQ

- Maps `{topic}` to a durable `fanout` exchange named `{topic}`.
- Headers map to `application_headers`.
- Ordering keys are not mapped.

### AWS SNS/SQS

- Maps `{topic}` to an SNS topic named `{topic}.fifo` in FIFO mode (Spoolrail's default) or `{topic}` in standard mode.
- Headers map to string `MessageAttributes`.
- In FIFO mode, set `MessageDeduplicationId` to the envelope `id` (Spoolrail does not enable content-based deduplication) and `MessageGroupId` to the ordering key, or `spoolrail` when a message has none (matching Spoolrail's default).
- In standard mode, `MessageGroupId` is optional. Spoolrail sets it only when a message has an ordering key.
- Enable `RawMessageDelivery` on external SNS-to-SQS subscriptions so SQS delivers the envelope and `MessageAttributes` directly instead of an SNS notification wrapper.

### Google Pub/Sub

- Maps `{topic}` to `projects/{project}/topics/{topic}`.
- Headers map to `attributes`.
- Ordering keys map to `orderingKey`. By default, Spoolrail enables message ordering on its subscriptions and falls back to `orderingKey` = `spoolrail` when a message has no ordering key. Match that fallback and publish to the same regional Pub/Sub endpoint as Spoolrail to preserve shared ordering.

## Topology Coexistence

External services manage their own queues and subscriptions on shared topics.

- **Queue and subscription naming:** Do not prefix external queues or subscriptions with a Laravel application's configured `spoolrail.prefix` followed by a double hyphen (`{prefix}--`), or Spoolrail's [subscription pruning](/subscriptions/#removing-resources) command will delete them.
- **Topic names:** Logical `{topic}` names must be 3 to 251 characters, starting with a letter, containing only letters, digits, hyphens, and underscores (no dots, before any AWS `.fifo` suffix).
- **Pre-creating RabbitMQ exchanges:** Declare `{topic}` with `type = fanout`, `durable = true`, `auto_delete = false`, and `internal = false` so Spoolrail's [topology synchronization](/subscriptions/#synchronizing-topology) command accepts it.
- **Pre-creating AWS FIFO topics:** Set `FifoThroughputScope = MessageGroup` on `{topic}.fifo` (AWS defaults to `Topic`, and Spoolrail does not modify existing topics).
