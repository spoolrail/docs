---
title: Subscriptions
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
