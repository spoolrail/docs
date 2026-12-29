---
title: Testing
---

## Testing a Publisher

Call `Spoolrail::fake()` before running code that publishes messages. Nothing is sent to a broker or saved to the outbox, and you can assert what would have been published:

```php
use Spoolrail\Spoolrail\Facades\Spoolrail;
use Spoolrail\Spoolrail\Message;

Spoolrail::fake();

Spoolrail::publish(
    'orders',
    Message::make('order.created', ['order_id' => 42]),
    headers: ['trace-id' => 'trace-42'],
    orderingKey: 'order:42',
);

Spoolrail::assertPublished('orders', 'order.created');
Spoolrail::assertPublished('orders', 'order.created', 1); // Exactly once
Spoolrail::assertNotPublished('orders', 'order.cancelled');
```

Use `Spoolrail::assertNothingPublished()` when no messages should be published at all.

To check the contents of a message, pass a closure. It receives the payload, headers, ordering key, and connection name in that order. Leave out any trailing arguments you don't need:

```php
Spoolrail::assertPublished(
    'orders',
    'order.created',
    fn (array $payload, array $headers, ?string $orderingKey): bool =>
        $payload['order_id'] === 42
        && $headers['trace-id'] === 'trace-42'
        && $orderingKey === 'order:42',
);
```

Headers added with [`transformHeadersUsing`](/publishing-messages/#global-headers) are not recorded.

To check a specific connection, use the assertions ending in `On`:

```php
Spoolrail::assertPublishedOn('partner', 'returns', 'order.returned');
Spoolrail::assertNotPublishedOn('partner', 'orders', 'order.created');
Spoolrail::assertNothingPublishedOn('analytics');
```

The fake does not validate messages or run handlers. To test those, use the [array connection](#using-the-array-connection).

## Testing a Handler

Resolve the handler from the container and pass it a message:

```php
use App\Messages\ReserveInventoryHandler;
use App\Services\Inventory;
use Spoolrail\Spoolrail\Message;

test('reserves inventory for a created order', function (): void {
    $inventory = $this->mock(Inventory::class);
    $inventory->shouldReceive('reserve')->once()->with(42);

    app(ReserveInventoryHandler::class)->handle(
        Message::make('order.created', ['order_id' => 42]),
    );
});
```

## Using the Array Connection

Use the `array` connection to test the whole path from publishing to handling. It keeps messages in memory, so publish and consume in the same test process.

This Pest test uses the application's real `warehouse-orders` subscription:

```php
use App\Services\Inventory;
use Spoolrail\Spoolrail\Facades\Spoolrail;
use Spoolrail\Spoolrail\Message;

test('reserves inventory when an order is published', function (): void {
    config([
        'spoolrail.default' => 'array',
        'spoolrail.outbox.enabled' => false,
        'spoolrail.handoff_idempotency.cache_store' => 'array',
        'queue.default' => 'sync',
    ]);

    $inventory = $this->mock(Inventory::class);
    $inventory->shouldReceive('reserve')->once()->with(42);

    Spoolrail::publish(
        'orders',
        Message::make('order.created', ['order_id' => 42]),
    );

    $this->artisan('spoolrail', [
        'subscription' => 'warehouse-orders',
    ])->assertSuccessful();
});
```

With the `array` connection, always pass a subscription name to `spoolrail`. The command returns after it handles that subscription's messages.

The test configuration changes only the defaults. A subscription that sets its own connection with `onConnection` or `onQueueConnection` keeps using it.

## Testing with Real Brokers

To test against a real broker, run RabbitMQ locally, or use MiniStack for AWS and the Pub/Sub emulator for Google. For MiniStack, set `SPOOLRAIL_AWS_ENDPOINT` to its address.

For the Pub/Sub emulator, set these variables:

```dotenv
GOOGLE_CLOUD_PROJECT=spoolrail-test
PUBSUB_EMULATOR_HOST=127.0.0.1:8085
```

Leave the Pub/Sub connection's `endpoint` and `credentials` settings `null`. The emulator cannot confirm how ordering or exactly-once delivery will behave in production.
