---
title: Handlers
---

## Writing a Handler

Handlers are concrete classes implementing `MessageHandler`. Laravel resolves them through the service container when a queue worker runs them:

```php
<?php

namespace App\Messages;

use App\Services\Inventory;
use Spoolrail\Spoolrail\Contracts\MessageHandler;
use Spoolrail\Spoolrail\Message;

class ReserveInventoryHandler implements MessageHandler
{
    public function __construct(
        private readonly Inventory $inventory,
    ) {}

    public function handle(Message $message): void
    {
        $orderId = (int) $message->payload['order_id'];

        match ($message->type) {
            'order.created' => $this->inventory->reserve($orderId),
            'order.cancelled' => $this->inventory->release($orderId),
            default => null,
        };
    }
}
```

A subscription receives every message type published to its topic, so check `$message->type` and ignore the types the handler does not need.

## Transport Context

Every message delivered to a handler includes an immutable `TransportContext` on `$message->transport` (typed nullable because `$message->transport` is `null` until received):

```php
$message->transport?->driver;
$message->transport?->connectionName;
$message->transport?->topic;
$message->transport?->subscription;
$message->transport?->headers;
$message->transport?->transportMessageId;
$message->transport?->transportPublishedAt;
$message->transport?->redelivered;
$message->transport?->orderingKey;
```

The first five properties are always populated on received messages. `headers` may also include entries added by the broker and non-string values.

The last four properties come from the broker when present (otherwise `null`) and are separate from `$message->id` and `$message->publishedAt` in the message body:

- **RabbitMQ:** `transportMessageId` (AMQP `message_id`), `transportPublishedAt` (`timestamp`), `redelivered` (redelivered flag), and `orderingKey` (`null`).
- **AWS:** `transportMessageId` (SQS `MessageId`), `transportPublishedAt` (`SentTimestamp`), `redelivered` (`ApproximateReceiveCount > 1`), and `orderingKey` (`MessageGroupId`).
- **Google Pub/Sub:** `transportMessageId` (Pub/Sub `messageId`), `transportPublishedAt` (`publishTime`), `redelivered` (`null`), and `orderingKey` (`orderingKey`).

## Configuring queue attempts, timeouts, middleware, and tags

Declare Laravel queue behavior on the handler:

```php
use DateTimeInterface;
use Illuminate\Queue\Middleware\WithoutOverlapping;

class ReserveInventoryHandler implements MessageHandler
{
    public int $tries = 5;

    public int $timeout = 120;

    public function backoff(): array
    {
        return [10, 30, 60];
    }

    public function retryUntil(): DateTimeInterface
    {
        return now()->addMinutes(15);
    }

    public function middleware(Message $message): array
    {
        return [
            (new WithoutOverlapping("order:{$message->payload['order_id']}"))
                ->expireAfter(180),
        ];
    }

    public function tags(Message $message): array
    {
        return [
            "order:{$message->payload['order_id']}",
        ];
    }

    public function handle(Message $message): void
    {
        // ...
    }
}
```

Spoolrail supports `tries`, `backoff`, `maxExceptions`, `timeout`, and `failOnTimeout` properties; `tries()`, `backoff()`, and `retryUntil()` methods; `middleware(Message $message)` and `tags(Message $message)` methods; and the Laravel 13 `#[Tries]`, `#[Backoff]`, `#[MaxExceptions]`, `#[Timeout]`, `#[FailOnTimeout]`, and `#[RetryFor]` attributes.

Prefer methods when attempts or backoff are dynamic. Spoolrail captures queue policy when it hands the message to Laravel queue, before the handler constructor runs. Changes apply only to messages handed off afterward; existing queued jobs keep their captured policy. Middleware is constructed for each worker attempt using the current handler code, so changes apply to pending jobs too.

Queued jobs display the handler class name and include `spoolrail:subscription:{subscription}`, `spoolrail:topic:{topic}`, and `spoolrail:type:{type}` Horizon tags alongside any tags returned by `tags(Message $message)`. Horizon reads tags at queue handoff without running the handler constructor, so changes apply only to messages handed off afterward.

## Handling Terminal Failures

A handler may define a `failed` method for message-specific cleanup or reporting. Spoolrail calls it once after the queue marks the handler's job as failed.

```php
use Spoolrail\Spoolrail\Message;
use Throwable;

public function failed(Message $message, ?Throwable $exception): void
{
    // ...
}
```

> Spoolrail creates a new handler instance before it calls `failed`. Changes that `handle` made to class properties are unavailable.

You can also register a `Queue::failing` callback in service provider for application-wide failure reporting:

```php
use Illuminate\Queue\Events\JobFailed;
use Illuminate\Support\Facades\Queue;
use Spoolrail\Spoolrail\Jobs\HandleMessageJob;

Queue::failing(function (JobFailed $event): void {
    if ($event->job->resolveQueuedJobClass() !== HandleMessageJob::class) {
        return;
    }

    // Handle event...
});
```
