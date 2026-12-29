---
title: Interoperability
---

Applications that don't use Spoolrail can still exchange messages with it through any RabbitMQ, AWS, or Google Pub/Sub client. They only need to follow the message format and broker settings below.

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
| `id`           | UUID string                      | Any UUID version, with hyphens. Use a new one for each message, and the same one when retrying. Spoolrail uses it to skip duplicates.                                                                                                                                                                                 |
| `type`         | String                           | Up to 255 bytes.                                                                                                                                                                                                                                                                                                      |
| `payload`      | JSON object                      |                                                                                                                                                                                                                                                                                                                       |
| `published_at` | ISO 8601 timestamp with timezone | Spoolrail emits:<br>`2026-07-15T14:23:08.417123Z`<br><br>Also supported:<br>`2026-07-15T14:23:08Z`<br>`2026-07-15T14:23:08.417Z`<br>`2026-07-15T14:23:08.417123456Z`<br>`2026-07-15T17:23:08+03:00`<br>`2026-07-15T17:23:08.417+03:00`<br>`2026-07-15T17:23:08.417123+03:00`<br>`2026-07-15T17:23:08.417123456+03:00` |

If a message is missing a field or has an invalid one, it stays on the broker and can hold up later messages. See [Invalid Messages](/running-consumers/#invalid-messages).

## Broker Mapping

Headers and ordering keys are optional. Send them as broker metadata, not in the JSON body.

### RabbitMQ

- Publish to the fanout exchange named `{topic}`.
- Publish messages as persistent (`delivery_mode: 2`) so they survive a broker restart.
- Send headers as `application_headers`.
- Ordering keys are not used.

### AWS SNS/SQS

- Publish to the SNS topic named `{topic}.fifo` in FIFO mode (Spoolrail's default) or `{topic}` in standard mode.
- Send headers as string `MessageAttributes`.
- In FIFO mode, set `MessageDeduplicationId` to the message `id`, because Spoolrail does not enable content-based deduplication. Set `MessageGroupId` to the ordering key, or to `spoolrail` when a message has none.
- In standard mode, `MessageGroupId` is optional. Spoolrail sets it only when a message has an ordering key.
- To consume messages, enable `RawMessageDelivery` on your SNS-to-SQS subscriptions. Otherwise, SQS wraps each message in an SNS notification.

### Google Pub/Sub

- Publish to the topic named `{topic}`.
- Send headers as `attributes`.
- Set `orderingKey` to the ordering key, or to `spoolrail` when a message has none. To keep messages in order, publish to the same regional Pub/Sub endpoint as Spoolrail.

## Sharing a Broker

Applications that don't use Spoolrail manage their own queues and subscriptions on shared topics.

:::caution
Do not start the names of these queues or subscriptions with a Laravel application's [ownership prefix](/installation/#ownership-prefix) followed by a double hyphen (`{prefix}--`). Spoolrail's [prune command](/subscriptions/#removing-resources) would delete them.
:::

Topic names must be 3 to 251 characters long, start with a letter, and contain only letters, digits, hyphens, and underscores. The AWS `.fifo` suffix does not count toward the limit.

If you create topics outside Spoolrail, use these settings so [topology synchronization](/subscriptions/#synchronizing-topology) accepts them:

- **RabbitMQ exchanges:** `type = fanout`, `durable = true`, `auto_delete = false`, and `internal = false`.
- **AWS FIFO topics:** `FifoThroughputScope = MessageGroup`. The AWS default is `Topic`.
