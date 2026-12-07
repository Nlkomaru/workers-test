import 'dart:math';

import 'package:aim_workers/aim_workers.dart';

final _digits = RegExp(r'^[0-9]{1,7}$');

// Created on first use (inside a request): Workers forbid entropy at global scope.
Random? _rng;

void main() {
  final app = Aim();

  // c.json serializes with dart:convert jsonEncode inside the wasm module.
  app.get('/hello', (c) async => c.json({'message': 'hello world'}));

  app.get('/dice', (c) async {
    final raw = c.query['sides'];
    var sides = 6;
    if (raw != null) {
      final n = _digits.hasMatch(raw) ? int.parse(raw) : 0;
      if (n < 1 || n > 1000000) {
        return c.json({
          'error': 'sides must be an integer in 1..=1000000',
        }, statusCode: 400);
      }
      sides = n;
    }
    // Random.secure() is backed by crypto.getRandomValues on dart2wasm.
    final value = (_rng ??= Random.secure()).nextInt(sides) + 1;
    return c.json({'sides': sides, 'value': value});
  });

  // dart2wasm DateTime has millisecond precision (Date.now()), so
  // toIso8601String() yields YYYY-MM-DDTHH:MM:SS.sssZ.
  app.get('/time', (c) async => c.text(DateTime.now().toUtc().toIso8601String()));

  app.serveWorkers();
}
