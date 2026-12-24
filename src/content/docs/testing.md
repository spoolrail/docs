---
title: Testing
---

## Testing a Publisher

Call `Spoolrail::fake()` before exercising code that publishes messages. The fake records the connection, topic, message type, payload, headers, and ordering key without publishing to a transport, running subscribers, or writing outbox records:

```php
use Spoolrail\Spoolrail\Facades\Spoolrail;
use Spoolrail\Spoolrail\Message;

Spoolrail::fake();

Spoolrail::publish(
    'orders',
    Message::make('order.created', ['order_id' => 42]),
    ['trace-id' => 'trace-42'],
    orderingKey: 'order:42',
);
Spoolrail::connection('partner')->publish(
    'returns',
    Message::make('order.returned', ['order_id' => 44]),
);

Spoolrail::assertPublished(
    'orders',
    'order.created',
    fn (array $payload, array $headers, ?string $orderingKey): bool =>
        $payload['order_id'] === 42
        && $headers['trace-id'] === 'trace-42'
        && $orderingKey === 'order:42',
);
Spoolrail::assertPublished('orders', 'order.created', 1);
Spoolrail::assertPublishedOn('partner', 'returns', 'order.returned', 1);
Spoolrail::assertNotPublished('orders', 'order.cancelled');
Spoolrail::assertNotPublishedOn('partner', 'orders', 'order.created');
```

The closure receives the payload, headers, ordering key, and connection name, and trailing parameters can be omitted. Pass an integer instead of a closure to assert the exact publication count. Use `Spoolrail::assertPublishedOn()`, `Spoolrail::assertNotPublishedOn()`, and `Spoolrail::assertNothingPublishedOn()` to scope assertions to one connection, or `Spoolrail::assertNothingPublished()` when no messages should be published on any connection.

Use the fake for producer-side assertions. It does not run transport-portability validation or exercise publication mode, outbox transactions, or delivery guarantees. Use an unfaked `array` connection when a test depends on portability validation, routing, queue handoff, or handler behavior.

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

## Testing Queued Handling

When a subscription uses an asynchronous queue connection:

1. publish through the array Spoolrail connection;
2. run `spoolrail` with the subscription name;
3. run a Laravel queue worker for the selected connection and queue; and
4. assert the handler's domain effect.

## Integration Testing with Real Transports

Use transport-backed integration tests when behavior depends on native acceptance, delivery, settlement, or topology. For AWS SNS/SQS tests, point a test connection at a local AWS-compatible endpoint such as MiniStack.

For Google Pub/Sub tests, start the Pub/Sub emulator and expose its standard environment variable to the PHP process:

```dotenv
GOOGLE_CLOUD_PROJECT=spoolrail-test
PUBSUB_EMULATOR_HOST=127.0.0.1:8085
```

Leave the Pub/Sub connection's `endpoint` and `credentials` settings `null`. Spoolrail uses `PUBSUB_EMULATOR_HOST` to connect to the emulator. Use the emulator to test publication, pull delivery, acknowledgment, fanout, and topology. It cannot verify production ordering or exactly-once guarantees.
