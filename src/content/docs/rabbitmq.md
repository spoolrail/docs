---
title: RabbitMQ
---

Spoolrail topics map to RabbitMQ fanout exchanges, and subscriptions map to queues.

## Driver Prerequisites

The driver requires RabbitMQ 4.3 or later and `php-amqplib/php-amqplib` 3.7.4 or later. Install the AMQP client using Composer:

```bash
composer require php-amqplib/php-amqplib:^3.7.4
```

Topology commands also require the RabbitMQ Management plugin and access to its HTTP API.

Configure the RabbitMQ connection in `.env`:

```dotenv
RABBITMQ_SCHEME=amqp
RABBITMQ_HOST=127.0.0.1
RABBITMQ_PORT=5672
RABBITMQ_USERNAME=application
RABBITMQ_PASSWORD=secret
RABBITMQ_VHOST=/

RABBITMQ_MANAGEMENT_URL=http://127.0.0.1:15672
```

By default, Spoolrail uses the RabbitMQ username and password for both AMQP and the Management API.

## Configuration

Edit the RabbitMQ connection in `config/spoolrail.php`:

```php
'rabbitmq' => [
    'driver' => 'rabbitmq',
    'scheme' => env('RABBITMQ_SCHEME', 'amqp'),
    'host' => env('RABBITMQ_HOST', '127.0.0.1'),
    'port' => env('RABBITMQ_PORT', 5672),
    'username' => env('RABBITMQ_USERNAME', 'guest'),
    'password' => env('RABBITMQ_PASSWORD', 'guest'),
    'vhost' => env('RABBITMQ_VHOST', '/'),
    'ca_file' => null,
    'connection_timeout' => 3,
    'publish_timeout' => 10,
    'heartbeat' => 60,
    'prefetch' => 10,
    'single_active_consumer' => true,
    'management' => [
        'url' => env('RABBITMQ_MANAGEMENT_URL', 'http://127.0.0.1:15672'),
        'username' => env(
            'RABBITMQ_MANAGEMENT_USERNAME',
            env('RABBITMQ_USERNAME', 'guest'),
        ),
        'password' => env(
            'RABBITMQ_MANAGEMENT_PASSWORD',
            env('RABBITMQ_PASSWORD', 'guest'),
        ),
        'ca_file' => null,
    ],
],
```

`prefetch` controls how many messages RabbitMQ sends ahead for each subscription. The default works well for most applications. Increase it if network latency to RabbitMQ limits throughput, or lower it if large messages use too much memory.

`single_active_consumer` protects message order by preventing RabbitMQ from splitting a subscription's messages between consumers.

To change `single_active_consumer` later, add a second connection with the new value and [move your subscriptions](/subscriptions/#moving-a-subscription) to it. Use a new topic name, such as `orders-v2`, to avoid processing messages twice.

## Multiple Hosts

Use `hosts` instead of `host` to try brokers in order while opening a connection:

```php
'hosts' => [
    'rabbit-a.internal',
    'rabbit-b.internal',
],
```

List only nodes from the same RabbitMQ cluster.

## TLS

Set the scheme and port in `.env`:

```dotenv
RABBITMQ_SCHEME=amqps
RABBITMQ_PORT=5671
```

When the broker certificate is not signed by the system trust store, replace the `ca_file` value in `config/spoolrail.php` with an environment lookup:

```php
'ca_file' => env('RABBITMQ_CA_FILE'),
```

Configure Management API trust separately by replacing its `ca_file` value:

```php
'ca_file' => env('RABBITMQ_MANAGEMENT_CA_FILE'),
```

## Managed Topology

When you [synchronize topology](/subscriptions/#synchronizing-topology), Spoolrail creates the following for each subscription, unless they already exist:

- A fanout exchange named `{topic}`.
- A queue named `{ownership-prefix}--{subscription}`.
- A binding between the exchange and the queue.

New queues use the virtual host's `default_queue_type`, which can be either classic or quorum.

:::note
Spoolrail requires unlimited delivery attempts on quorum queues. Otherwise, RabbitMQ could drop messages that repeatedly fail to reach your Laravel queue. Remove any policy that sets a `delivery-limit`.
:::

## Permissions

Your RabbitMQ user needs:

- `configure`, `write`, and `read` permissions on the virtual host.
- The `management` tag, which allows Spoolrail to manage topology.
