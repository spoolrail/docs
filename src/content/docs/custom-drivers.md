---
title: Custom Drivers
---

If Spoolrail doesn't support your broker, you can write your own driver.

## Registering a Driver

Define a custom connection in `config/spoolrail.php`:

```php
'connections' => [
    'events' => [
        'driver' => 'acme',
        'endpoint' => env('ACME_BROKER_ENDPOINT'),
    ],
],
```

Register its creator from an application service provider:

```php
<?php

namespace App\Providers;

use App\Spoolrail\AcmeClient;
use App\Spoolrail\AcmeDriver;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Support\ServiceProvider;
use Spoolrail\Spoolrail\Contracts\Driver;
use Spoolrail\Spoolrail\Facades\Spoolrail;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Spoolrail::extend(
            'acme',
            function (Application $app, array $config, string $connectionName): Driver {
                return new AcmeDriver(
                    client: $app->make(AcmeClient::class),
                    connectionName: $connectionName,
                    config: $config,
                );
            },
        );
    }
}
```

## Driver Contract

Your driver must implement the `Driver` interface:

```php
use Closure;
use Spoolrail\Spoolrail\Delivery;
use Throwable;

/**
 * @template TReceipt
 */
interface Driver
{
    /**
     * @param array<string, string> $headers
     */
    public function publish(
        string $topic,
        string $body,
        array $headers,
        ?string $orderingKey = null,
    ): void;

    /**
     * @param Closure(list<Delivery<TReceipt>>): void $received
     * @param Closure(Throwable): void $fail
     */
    public function receive(
        string $subscription,
        Closure $received,
        Closure $fail,
    ): void;

    /**
     * @param TReceipt $receipt
     * @param Closure(): void $acknowledged
     * @param Closure(Throwable): void $fail
     */
    public function acknowledge(
        mixed $receipt,
        Closure $acknowledged,
        Closure $fail,
    ): void;

    /**
     * @param TReceipt $receipt
     * @param Closure(): void $released
     * @param Closure(Throwable): void $fail
     */
    public function release(
        mixed $receipt,
        Closure $released,
        Closure $fail,
    ): void;
}
```

If you use PHPStan, declare your receipt type once on the class so it is known in `acknowledge` and `release`:

```php
/** @implements Driver<AcmeReceipt> */
class AcmeDriver implements Driver
{
    // ...
}
```

### Publishing

In `publish`, send `$body` unchanged and pass `$headers` as the broker's own message headers. Use `$orderingKey` with the broker's closest ordering or grouping feature, or ignore it if there is none.

Return only after the broker has accepted the message. Set connection and publish timeouts in your client so the call cannot hang, because Spoolrail does not add its own.

When publishing fails, throw the exception that matches the outcome and pass the original error as the previous exception:

- `PublicationException::notSent(...)` when the message was never sent.
- `PublicationException::rejected(...)` when the broker refused the message.
- `PublicationException::outcomeUnknown(...)` when you cannot tell whether the broker accepted it.

Make one attempt per call. Spoolrail handles [retries](/publishing-messages/#retries-and-failures) and skips them for rejected messages. With the transactional outbox enabled, a rejected message stays in the outbox and is published again on the next run.

### Receiving Messages

Spoolrail calls `receive` each time a subscription is ready for more messages. Pass `$received` a list of `Delivery` objects, or an empty list when there are no messages:

```php
public function receive(string $subscription, Closure $received, Closure $fail): void
{
    try {
        $native = $this->client->receive($subscription);
        $deliveries = $native === null ? [] : [new Delivery(
            body: $native->body,
            receipt: $native->receipt,
        )];
    } catch (AcmeRequestException $exception) {
        $fail($exception);

        return;
    }

    $received($deliveries);
}
```

The example catches only errors that affect a single request. Connection errors are thrown, as described in [Handling Failures](#handling-failures).

Return quickly when there are no messages, because a waiting call holds up other subscriptions in the same process. If your client can wait for messages without blocking, write an [asynchronous driver](#asynchronous-drivers).

`$subscription` is the name declared in `routes/subscriptions.php`. If your broker resources include the [ownership prefix](/installation/#ownership-prefix), add it before calling the broker.

Each `Delivery` has these properties:

- `body`: the message body, unchanged.
- `receipt`: whatever your driver needs to acknowledge or release the message later.
- `headers`: the broker's message headers, keyed by name.
- `transportMessageId`: the message ID assigned by the broker.
- `transportPublishedAt`: the publish time assigned by the broker.
- `redelivered`: whether the message was delivered before, or `null` if the broker doesn't say.
- `orderingKey`: the ordering key or group the message was published with.

Only `body` and `receipt` are required.

### Acknowledging and Releasing

Spoolrail passes the receipt back to one of two methods:

- `acknowledge` tells the broker that the message was handled, so it is not delivered again.
- `release` returns the message to the broker for redelivery. Make it available as soon as the broker allows, because Spoolrail already adds its own delay after failures.

### Handling Failures

`receive`, `acknowledge`, and `release` must each call exactly one of their closures, exactly once. When something goes wrong:

- Call `$fail($exception)` when only this operation failed and the driver still works. Other subscriptions keep running.
- Throw when the connection itself is broken. Spoolrail then restarts the consumer process.

### Asynchronous Drivers

If your client supports asynchronous requests, `receive`, `acknowledge`, and `release` can start a request and return immediately. Call the closures when the request finishes.

Implement `CanWaitForConsumerIo` so Spoolrail can give pending requests time to complete:

```php
use Spoolrail\Spoolrail\Contracts\CanWaitForConsumerIo;

class AcmeDriver implements CanWaitForConsumerIo, Driver
{
    // ...

    public function waitForConsumerIo(): void
    {
        $this->reactor->tick();
    }
}
```

`waitForConsumerIo` should wait briefly for progress on any pending request, then return. Wait no longer than `spoolrail.consumer.idle_wait_milliseconds`. This is not a timeout for the requests themselves, which can stay pending across several calls.

Spoolrail also calls this method when no requests are pending. Sleep for the idle wait in that case, or the consumer process will use a full CPU core. If the client itself fails, throw so Spoolrail can restart the process.

## Batching Acknowledgments

Implement `CanBatchSettlement` alongside `Driver` when the broker can acknowledge or release several messages in one request:

```php
<?php

namespace App\Spoolrail;

use Closure;
use Spoolrail\Spoolrail\Contracts\CanBatchSettlement;
use Spoolrail\Spoolrail\Contracts\Driver;

/**
 * @implements Driver<AcmeReceipt>
 * @implements CanBatchSettlement<AcmeReceipt>
 */
class AcmeDriver implements CanBatchSettlement, Driver
{
    // ...

    public function settlementBatchSize(): int
    {
        return 10;
    }

    public function acknowledgeBatch(array $receipts, Closure $settled): void
    {
        // ...
    }

    public function releaseBatch(array $receipts, Closure $released, Closure $fail): void
    {
        // ...
    }
}
```

- `settlementBatchSize` returns the most receipts Spoolrail should pass to `acknowledgeBatch` at once.
- `acknowledgeBatch` calls `$settled($acknowledged, $failure)` once. Pass the receipts the broker confirmed, then `null` if all of them succeeded or a `Throwable` if any failed.
- `releaseBatch` calls either `$released()` or `$fail($exception)` once. It can receive more receipts than `settlementBatchSize`, so split them if your broker limits batch size.

As with the other methods, throw only when the connection itself is broken.

## Closing Connections

Implement `CanClose` when your driver needs to close a client or connection:

```php
use Spoolrail\Spoolrail\Contracts\CanClose;

class AcmeDriver implements CanClose, Driver
{
    // ...

    public function close(): void
    {
        $this->client->disconnect();
    }
}
```

## Managing Topology

Implement `CanManageTopology` to support Spoolrail's topology commands. Without it, publishing and consuming still work, but you need to create and delete broker resources yourself:

```php
<?php

namespace App\Spoolrail;

use Spoolrail\Spoolrail\Contracts\CanManageTopology;
use Spoolrail\Spoolrail\Contracts\Driver;
use Spoolrail\Spoolrail\Contracts\TopologyPlan;

class AcmeDriver implements CanManageTopology, Driver
{
    // ...

    public function planSync(array $subscriptions, string $ownershipPrefix): TopologyPlan
    {
        // ...
    }

    public function undeclaredSubscriptionResourceNames(array $subscriptions, string $ownershipPrefix): array
    {
        // ...
    }

    public function deleteSubscription(string $physicalName): void
    {
        // ...
    }

    public function deleteTopic(string $topic): void
    {
        // ...
    }
}
```

`$subscriptions` is a list of `Subscription` objects. Use `$subscription->name()` and `$subscription->topic()` to build the broker names.

- `planSync` checks which resources are missing, without changing anything, and returns a `TopologyPlan`. Create the resources in the plan's `apply` method. Spoolrail applies plans only after every connection has been checked successfully.
- `undeclaredSubscriptionResourceNames` returns the broker names of subscriptions that have the given prefix but are not in `$subscriptions`. `spoolrail:prune-subscriptions` passes these names to `deleteSubscription`.
- `deleteSubscription` permanently deletes a subscription by its broker name.
- `deleteTopic` deletes a topic by its Spoolrail name. Refuse if you cannot confirm that the topic is safe to delete.

:::caution
Separate the ownership prefix from the subscription name with `--`. Otherwise, pruning the prefix `billing` could also delete subscriptions that belong to `billing-v2`.
:::

When a topology operation fails, throw a `TopologyException`. For temporary problems during synchronization, such as rate limiting, use `TopologyException::retryable($message, $previous)`. Spoolrail then checks every connection again and retries once. Pruning and topic deletion are not retried.
