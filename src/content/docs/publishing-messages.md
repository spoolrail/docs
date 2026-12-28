---
title: Publishing Messages
---

## Creating a Message

Create a message by giving it a type that says what happened and a payload with the related data:

```php
use Spoolrail\Spoolrail\Message;

$message = Message::make('order.created', [
    'order_id' => 42,
    'customer_id' => 17,
]);
```

Each message has five public values:

```php
$message->id;          // UUID v7
$message->type;        // "order.created"
$message->payload;     // The supplied array
$message->publishedAt; // null until published
$message->transport;   // null until received from a transport
```

## Publishing

Publish through the default connection:

```php
use Spoolrail\Spoolrail\Facades\Spoolrail;

$published = Spoolrail::publish('orders', $message);
```

Or select another connection:

```php
$published = Spoolrail::connection('partner')->publish(
    'orders',
    $message,
);
```

Messages are immutable, so `publish` returns a new copy with `publishedAt` set.

Create a new message for each event. If you publish the same message twice, Spoolrail treats the second one as a [duplicate](/running-consumers/#delivery-guarantees) and skips it.

By default, Spoolrail publishes immediately, including inside a database transaction. Enable the [Transactional Outbox](/transactional-outbox/) when a database change and publication must be atomic. With the outbox enabled, the publishing call stores a pending publication without contacting the broker. The transaction commits both the database change and publication, or rolls back both. A separate dispatcher publishes pending publications to the broker.

## Retries and Failures

By default, Spoolrail retries broker publication failures up to two times, waiting one second between attempts, unless the broker rejects the publication for a permanent reason. If publishing still fails, `publish` throws a `PublicationException`.

Each attempt waits up to 10 seconds for the broker to respond. Change this with `publish_timeout` on the connection, and configure retries under `spoolrail.publisher_retries`.

When the transactional outbox is enabled, the same retry behavior applies when the outbox dispatcher publishes the message. If those retries are exhausted, the publication remains pending for a later scheduled run.

## Publication Headers

Pass portable string headers when a publication needs tracing or application metadata outside the logical message:

```php
$published = Spoolrail::publish(
    'orders',
    $message,
    headers: [
        'traceparent' => $traceparent,
    ],
);
```

Use lowercase kebab-case keys and string values. Publications accept up to 10 headers to conform with the AWS SNS-to-SQS delivery limit.

### Global Headers

Register a single application-wide callback when every publication needs common headers, such as correlation identifiers, tenant context, or distributed tracing context (for example, OpenTelemetry). Add it to a service provider's `boot` method:

```php
<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;
use Spoolrail\Spoolrail\Facades\Spoolrail;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Spoolrail::transformHeadersUsing(function (array $headers): array {
            $headers['application'] = config('app.name');

            return $headers;
        });
    }
}
```

The callback receives the headers passed to `publish` and returns the complete header map, so preserve any existing headers that should remain.

## Ordering Keys

By default, all messages in a topic are delivered in order, which limits throughput on AWS SNS/SQS and Google Pub/Sub. If only related messages need to stay in order, such as updates to the same customer order, give them the same ordering key. Messages with different keys can then be delivered in parallel:

```php
$published = Spoolrail::publish(
    'orders',
    $message,
    orderingKey: "order:{$order->id}",
);
```

Drivers use the key as follows:

- RabbitMQ and the `array` driver accept and ignore the key.
- AWS SNS/SQS delivers messages with the same key in order. If you set `'fifo' => false` on the connection, the key only enables [fair-queue grouping](/aws-sns-sqs/#standard-mode) and does not preserve order.
- Google Pub/Sub delivers messages with the same key in order, unless message ordering is disabled.

Spoolrail delivers messages with the same key to Laravel queue in the order they were published. If your handlers also need to process them in that order, [review your Laravel queue settings](/running-consumers/#what-the-guarantee-covers), because multiple workers and retries can change the processing order.

See [AWS FIFO Mode and Ordering](/aws-sns-sqs/#fifo-mode-and-ordering) and [Pub/Sub Message Ordering](/google-pub-sub/#message-ordering) for throughput limits.

## Topic Names

Topic names start with a letter and can contain letters, digits, hyphens, and underscores. They must be at least 3 characters long.

Valid names include `orders`, `order_events`, and `orders-v2`. Dotted values such as `order.created` are suitable message types but are not valid topic names.

## Message Size

To keep messages portable across drivers, Spoolrail limits them to 256 KiB, including headers. Put large documents and binary data in durable storage and publish a reference instead.
