---
title: Installation
---

## Requirements

Spoolrail requires PHP 8.4 or later with the PCNTL extension, Laravel 12.10 or later, and a configured Laravel queue connection.

Only the two most recent major Laravel versions are actively supported, generally following [Laravel's support policy](https://laravel.com/php/docs/13.x/releases#support-policy). For example, support for Laravel 12 ends in February 2027, while support for Laravel 14 follows its release. PHP version increases will typically be driven by Laravel's requirements and are expected to be less frequent.

## Installation

Install Spoolrail using Composer:

```bash
composer require spoolrail/spoolrail
```

Laravel discovers the package's service provider automatically.

If your application uses [Laravel Boost](https://laravel.com/ai/boost), run `php artisan boost:update` and select `spoolrail/spoolrail` to install Spoolrail's bundled agent skills.

## Publish Spoolrail Files

```bash
php artisan spoolrail:install
```

The install command publishes `config/spoolrail.php` and creates `routes/subscriptions.php`. Existing files remain unchanged unless you pass `--force`, which replaces every requested file with the package version.

:::note
See [Transactional Outbox](/transactional-outbox/) when publications must commit atomically with database changes.
:::

## Ownership Prefix

Give your app a unique prefix so Spoolrail can tell its resources apart from other apps on the same broker:

```dotenv
SPOOLRAIL_PREFIX=warehouse
```

Set it before consuming messages or syncing subscriptions. Publisher-only apps do not need it.

Use a <strong class="text-highlight">short, stable identifier</strong> for the application. Keep it independent of `APP_NAME` because changing the prefix requires migrating subscriptions. The prefix size is limited to 23 characters.

Everything under this prefix is managed by Spoolrail, so do not reuse it for other tools.

The prefix does not separate environments, because topics are shared by every app on the broker. Give staging and production their own RabbitMQ virtual host, AWS account, or Google Cloud project.

Changing the prefix creates new subscriptions, leaving old ones active until you [remove the retired prefix](/subscriptions/#removing-resources).

## Choosing a Driver

Choose based on how each broker fits your infrastructure and workload:

- **Network proximity:** Keeping the broker close to your applications affects performance more than which driver you pick. On AWS or Google Cloud, SNS/SQS and Pub/Sub run in the same region. Elsewhere, RabbitMQ can be hosted on the same provider or private network, while SNS/SQS and Pub/Sub depend on distance to the nearest region.
- **Operations and billing:** RabbitMQ requires operating a broker or paying a host for fixed capacity even when idle. SNS/SQS and Pub/Sub are fully managed and usage-billed, per request on SNS/SQS and by data volume on Pub/Sub.
- **Throughput and ordering:** RabbitMQ throughput is limited only by your broker's hardware, while SNS/SQS and Pub/Sub cap a single ordered stream and rely on [ordering keys](/publishing-messages/#ordering-keys) to scale. Due to limitations in Google's PHP client, Pub/Sub reaches lower peak throughput than RabbitMQ or SNS/SQS while remaining well suited to most workloads.
- **Backlog control:** If a RabbitMQ backlog grows unchecked, a stalled consumer can fill the broker and block all publishing. SNS/SQS and Pub/Sub isolate each subscription and expire unread messages automatically.

## Driver Setup

Select the default broker connection from `config/spoolrail.php`:

```dotenv
SPOOLRAIL_CONNECTION=rabbitmq
```

Each broker driver has its own client dependency and environment prerequisites. Follow the guide for every driver the application uses:

- 🐇 [RabbitMQ](/rabbitmq/#driver-prerequisites) (`rabbitmq`)
- 📦 [AWS SNS/SQS](/aws-sns-sqs/#driver-prerequisites) (`snssqs`)
- ☁️ [Google Pub/Sub](/google-pub-sub/#driver-prerequisites) (`pubsub`)

## Multiple Connections

Define additional connections in `config/spoolrail.php`:

```php
'connections' => [
    'primary' => [
        'driver' => 'rabbitmq',
        // ...
    ],

    'partner' => [
        'driver' => 'rabbitmq',
        // ...
    ],
],
```

Select a connection when publishing:

```php
Spoolrail::connection('partner')->publish('orders', $message);
```

Select a connection when subscribing:

```php
Spoolrail::subscribe('orders', 'partner-orders', ProcessPartnerOrderHandler::class)
    ->onConnection('partner');
```

Both examples use the `partner` connection without changing the default.
