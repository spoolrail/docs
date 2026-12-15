---
title: Subscriptions and Handlers
---

## Declaring Subscriptions

Declare subscriptions in `routes/subscriptions.php`:

```php
use App\Messages\ReserveInventoryHandler;
use Spoolrail\Spoolrail\Facades\Spoolrail;

Spoolrail::subscribe(
    topic: 'orders',
    name: 'warehouse-orders',
    handler: ReserveInventoryHandler::class,
);
```

Spoolrail loads this file when the application boots.

Each subscription receives its own copy of every message published to its topic:

```php
Spoolrail::subscribe('orders', 'warehouse-orders', ReserveInventoryHandler::class);
Spoolrail::subscribe('orders', 'analytics-orders', RecordOrderAnalyticsHandler::class);
```

Subscription names follow the same character rules as [topic names](/publishing-messages/#topic-names), contain at most 50 characters, and must be unique across the application, including subscriptions on different connections.

> The 50-character limit leaves enough room for the ownership prefix and `.fifo` suffix within AWS SQS's 80-character queue name limit.

## Synchronizing Topology

Subscription declarations are the source for managed broker topology. Publishing and consuming do not create broker resources.

Run the synchronization command during deployment, alongside database migrations and before the new release goes live:

```bash
php artisan spoolrail:ensure-topology
```

Spoolrail inspects every referenced managed connection before applying any changes, so an inspection failure changes nothing. A successful synchronization creates missing compatible resources and relationships, but does not convert, replace, or delete existing resources.

Resource creation is not transactional. Spoolrail retries short-lived service and rate-limit failures. After a partially applied attempt, both recovery and a later `spoolrail:ensure-topology` run read current broker state and apply only what remains.

A publisher-only application cannot establish a new topic by publishing. Synchronize at least one receiving application before enabling publication to that topic.

The [RabbitMQ](/rabbitmq/#managed-topology), [AWS SNS/SQS](/aws-sns-sqs/#managed-topology), and [Google Pub/Sub](/google-pub-sub/#managed-topology) guides describe how subscription declarations map to native resources and which management credentials they require.

## Removing Resources

Removing a subscription declaration leaves its broker subscription in place. It may continue collecting messages from the topic. After draining or deciding to discard those messages, delete the application-owned subscriptions that no longer have declarations:

```bash
php artisan spoolrail:prune-subscriptions
```

The command targets the default Spoolrail connection unless you pass a configured name such as `--connection=events`. It permanently deletes the matching subscriptions and removes their routing from topics. Any messages still waiting for delivery through them are discarded.

Before deleting anything, the command lists the resources it found and asks for confirmation. Use `--force` to skip the prompt in deliberate non-interactive runs; the command still prints the deletion plan.

After changing the application's ownership prefix, delete all subscriptions associated with the former prefix:

```bash
php artisan spoolrail:prune-subscriptions --retired-prefix=warehouse-legacy
```

You cannot pass the current ownership prefix to `--retired-prefix`.

Delete an unused topic:

```bash
php artisan spoolrail:delete-topic orders
```

The command deletes only a compatible unused topic. Spoolrail refuses the deletion while bindings or subscriptions remain, and the command never deletes subscription resources.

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
        $this->inventory->reserve(
            (int) $message->payload['order_id'],
        );
    }
}
```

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

The first five properties are always populated on received messages. `headers` is an empty array when the delivery has none and includes all native headers exposed by the broker, which may include broker-added entries or non-string values.

The last four properties come from the broker when present (otherwise `null`) and are separate from `$message->id` and `$message->publishedAt` in the message body:

- **RabbitMQ:** `transportMessageId` (AMQP `message_id`), `transportPublishedAt` (`timestamp`), `redelivered` (redelivered flag), and `orderingKey` (`null`).
- **AWS:** `transportMessageId` (SQS `MessageId`), `transportPublishedAt` (`SentTimestamp`), `redelivered` (`ApproximateReceiveCount > 1`), and `orderingKey` (`MessageGroupId`).
- **Google Pub/Sub:** `transportMessageId` (Pub/Sub `messageId`), `transportPublishedAt` (`publishTime`), `redelivered` (`deliveryAttempt > 1`), and `orderingKey` (`orderingKey`).

`TransportContext` is captured once when Spoolrail hands a delivery to Laravel queue and is preserved across Laravel queue retries. Only a new broker delivery creates a fresh context. Treat `redelivered` as broker-level diagnostics only. It reflects whether the broker flagged that delivery as repeated, not whether a Laravel worker is retrying the job or whether your handler already ran. Prefetched or batched messages returned to the broker when an earlier message fails handoff can also arrive with `redelivered` set to `true`.

## Choosing the transport and queue

A subscription can select its Spoolrail connection, Laravel queue connection, and Laravel queue independently:

```php
Spoolrail::subscribe('orders', 'priority-orders', ProcessPriorityOrderHandler::class)
    ->onConnection('rabbitmq-secondary')
    ->onQueueConnection('redis')
    ->onQueue('broker-priority');
```

- `onConnection` chooses the Spoolrail transport.
- `onQueueConnection` chooses the Laravel queue connection.
- `onQueue` chooses the queue within that Laravel connection.

Omitted values use the corresponding application defaults.

### Using the sync queue connection

With Laravel's `sync` queue connection, Spoolrail runs the handler before telling the broker that the delivery is complete. If the handler throws or consumption is interrupted first, Spoolrail does not acknowledge the delivery, so the broker may deliver the same message again.

Prefer an asynchronous queue connection in production. Spoolrail can acknowledge the broker delivery as soon as Laravel queue accepts the message, while Laravel queue takes responsibility for running the handler and managing retries, timeouts, concurrency, and terminal failures.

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
            new WithoutOverlapping($message->id),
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

## Moving a Subscription

A subscription remains on the Spoolrail connection and topic where it was created. To move it without losing messages, replace it in stages:

1. Add a replacement subscription with a new name and the desired topic and Spoolrail connection. Keep the original subscription declared.
2. Update publishers to use the replacement's topic and Spoolrail connection.
3. Keep the original subscription running until it has no buffered messages.
4. Remove the original declaration. If Laravel queue may still contain jobs for its name, add the mapping described in [Renaming a Subscription](#renaming-a-subscription) to the replacement at the same time.
5. [Remove the original subscription resource](#removing-resources) from its original connection.

## Renaming a Subscription

Laravel jobs already waiting for a subscription use its registered name when they run. Preserve those jobs by mapping the former name to the replacement:

```php
Spoolrail::subscribe(
    'orders',
    'warehouse-orders-v2',
    ReserveInventoryV2Handler::class,
)->drainMessagesQueuedFor('warehouse-orders');
```

The former name becomes reserved and cannot also be an active subscription.

This mapping applies only to work already handed to Laravel queue. It does not move messages still buffered in the old subscription. Drain that subscription with the old consumer, or decide to discard it, before running the subscription cleanup command.

Keep the mapping until every queued, delayed, retryable, in-flight, or failed Laravel job using the former name has completed or been discarded.
