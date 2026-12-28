---
title: Handlers
---

## Writing a Handler

To process messages, create a class that implements `MessageHandler`. You can inject any dependencies it needs through the constructor:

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

`headers` contains the headers set by the publisher and any added by the broker.

The last four properties describe the delivery as the broker sees it. A property is `null` when the broker does not provide it:

- **`transportMessageId`:** The broker's ID for the message. AWS SNS/SQS and Google Pub/Sub assign their own, so it differs from `$message->id`.
- **`transportPublishedAt`:** When the message was sent, according to the broker.
- **`redelivered`:** Whether the broker has delivered the message before. Google Pub/Sub does not report this by default, so expect `null` there.
- **`orderingKey`:** The message's [ordering key](/publishing-messages/#ordering-keys). Defaults to `spoolrail` when ordering is enabled and the publisher did not set a key. Always `null` on RabbitMQ.

## Configuring queue attempts, timeouts, middleware, and tags

Declare Laravel queue behavior on the handler:

```php
use DateTimeInterface;
use Illuminate\Queue\Middleware\WithoutOverlapping;
use Spoolrail\Spoolrail\Contracts\MessageHandler;
use Spoolrail\Spoolrail\Message;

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

Handlers support the following options:

- **Properties:** `$tries`, `$backoff`, `$maxExceptions`, `$timeout`, `$failOnTimeout`
- **Methods:** `tries()`, `backoff()`, `retryUntil()`, `middleware(Message $message)`, `tags(Message $message)`
- **Attributes (Laravel 13+):** `#[Tries]`, `#[Backoff]`, `#[MaxExceptions]`, `#[Timeout]`, `#[FailOnTimeout]`, `#[RetryFor]`

:::note
Do not use constructor-injected dependencies in the methods listed above. Spoolrail calls these methods before Laravel creates the handler, so its dependencies are not set yet.
:::

When you change attempts, backoff, or timeouts, only new jobs use the new values. Jobs already in Laravel queue keep the old ones. Middleware changes apply to both.

Queued jobs display the handler class name and include `spoolrail:subscription:{subscription}`, `spoolrail:topic:{topic}`, and `spoolrail:type:{type}` Horizon tags alongside any tags returned by `tags(Message $message)`.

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

:::note
The `failed` method runs on a new handler instance. Anything `handle` saved to `$this` is gone by then.
:::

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
