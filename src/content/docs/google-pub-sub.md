---
title: Google Pub/Sub
---

Spoolrail topics and subscriptions map directly to their Google Pub/Sub counterparts.

## Driver Prerequisites

Install `google/cloud-pubsub` 2.20.0 or later using Composer:

```bash
composer require google/cloud-pubsub:^2.20.0
```

Configure the project, service-account credentials, and one [locational endpoint](https://cloud.google.com/pubsub/docs/reference/service_apis_overview#list_locational_endpoints) in `.env`:

```dotenv
GOOGLE_CLOUD_PROJECT=warehouse-production
SPOOLRAIL_GOOGLE_CREDENTIALS=/run/secrets/service-account.json
SPOOLRAIL_GOOGLE_PUBSUB_ENDPOINT=europe-west1-pubsub.googleapis.com:443
```

## Configuration

Edit the Google Pub/Sub connection in `config/spoolrail.php`:

```php
'pubsub' => [
    'driver' => 'pubsub',
    'project_id' => env('GOOGLE_CLOUD_PROJECT'),
    'credentials' => env('SPOOLRAIL_GOOGLE_CREDENTIALS'),
    'endpoint' => env('SPOOLRAIL_GOOGLE_PUBSUB_ENDPOINT'),
    'message_ordering' => true,
    'exactly_once' => false,
    'receive_batch_size' => 25,
    'acknowledgment_deadline' => 30,
    'connection_timeout' => 3,
    'publish_timeout' => 10,
],
```

### Credentials

`credentials` accepts a path to a Google service-account JSON file, a base64-encoded string, or inline JSON.

Set a file path when the credential file is mounted on disk:

```dotenv
SPOOLRAIL_GOOGLE_CREDENTIALS=/run/secrets/service-account.json
```

On platforms without persistent secret files, such as Laravel Cloud, base64-encode the file and prefix the value with `base64:`:

```bash
printf 'base64:%s\n' "$(base64 < service-account.json | tr -d '\n')"
```

Set the output as `SPOOLRAIL_GOOGLE_CREDENTIALS` in `.env` or your secret manager:

```dotenv
SPOOLRAIL_GOOGLE_CREDENTIALS=base64:eyJ0eXBlIjoic2VydmljZV9hY2NvdW50Ii...
```

Inline JSON also works directly when your platform injects raw environment variables. In a `.env` file, minify it to one line and wrap it in single quotes so `\n` escapes in `private_key` stay intact:

```dotenv
SPOOLRAIL_GOOGLE_CREDENTIALS='{"type":"service_account",...}'
```

### Application Default Credentials

To use [Application Default Credentials](https://cloud.google.com/docs/authentication/application-default-credentials), leave `SPOOLRAIL_GOOGLE_CREDENTIALS` unset. Set `GOOGLE_APPLICATION_CREDENTIALS` when ADC should read a credential file:

```dotenv
GOOGLE_APPLICATION_CREDENTIALS=/run/secrets/google-credentials.json
```

### Receive Batch Size

`receive_batch_size` controls how many messages Spoolrail fetches from Pub/Sub at once. Larger batches can increase throughput on busy subscriptions, but consumers take longer to [stop during deployments](/running-consumers/#restarting-consumers) because they first add the fetched messages to Laravel queue.

## Global Endpoint

Applications running inside Google Cloud can leave `SPOOLRAIL_GOOGLE_PUBSUB_ENDPOINT` unset to use the [global Pub/Sub endpoint](https://cloud.google.com/pubsub/docs/reference/service_apis_overview#global-endpoint). Google routes those requests to Pub/Sub in the region where they originate.

Pub/Sub only preserves order for messages published in the same region. If you publish from several regions and need ordering, set the same locational endpoint everywhere.

## Message Ordering

Message ordering is enabled by default. Without ordering keys, Google limits each topic to [1 MB per second](https://cloud.google.com/pubsub/docs/ordering). The limit applies to each ordering key separately, so you can increase throughput by assigning different [ordering keys](/publishing-messages/#ordering-keys) to unrelated messages.

## Disabling Message Ordering

When the application does not require guaranteed ordering, set `'message_ordering' => false` to favor higher publish availability and lower end-to-end latency.

:::note
You do not need to remove ordering keys from existing publication calls. Pub/Sub accepts the keys, but does not guarantee their delivery order for subscriptions with message ordering disabled.
:::

To change `message_ordering` later, add a second connection with the new value and [move your subscriptions](/subscriptions/#moving-a-subscription) to it. Use a new topic name, such as `orders-v2`, to avoid processing messages twice. Applications that publish to it need the same `message_ordering` value.

## Exactly-Once Delivery

Spoolrail intentionally disables Pub/Sub's exactly-once delivery. Combined with message ordering, it slows consumers to one or two messages per second for each ordering key, or for the whole topic if you don't use keys. Spoolrail's own [idempotency check](/running-consumers/#delivery-guarantees) already skips duplicate deliveries without that cost.

If you have disabled message ordering and still want Pub/Sub's guarantee, set `'exactly_once' => true` and run `spoolrail:ensure-topology`.

## Managed Topology

When you [synchronize topology](/subscriptions/#synchronizing-topology), Spoolrail creates the following for each subscription, unless they already exist:

- A topic named `{topic}`.
- A pull subscription named `{ownership-prefix}--{subscription}`.

## IAM Permissions

The simplest option is the predefined [**Pub/Sub Editor**](https://cloud.google.com/pubsub/docs/access-control) role, which covers everything below. If you manage topology with separate credentials, **Pub/Sub Publisher** and **Pub/Sub Subscriber** are enough for the running application.

To publish messages:

```text
pubsub.topics.publish
```

To consume messages:

```text
pubsub.subscriptions.consume
```

To synchronize topology, prune subscriptions, and delete topics:

```text
pubsub.topics.get
pubsub.topics.create
pubsub.topics.delete
pubsub.topics.attachSubscription

pubsub.subscriptions.get
pubsub.subscriptions.list
pubsub.subscriptions.create
pubsub.subscriptions.update
pubsub.subscriptions.delete
```
