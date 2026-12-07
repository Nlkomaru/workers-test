import 'dart:convert';
import 'dart:js_interop';
import 'dart:math';

@JS('__dartHandle')
external set _dartHandle(JSFunction f);

final _digits = RegExp(r'^[0-9]{1,7}$');

// Created on first use (inside a request): Workers forbid entropy at global scope.
Random? _rng;

const _json = 'application/json';

/// Returns [status, contentType, body]; JS wraps it in a Response.
JSArray<JSAny> _handle(String method, String url) {
  (int, String, String) res;
  final uri = Uri.parse(url);
  if (method != 'GET') {
    res = (404, 'text/plain', 'Not Found');
  } else {
    res = switch (uri.path) {
      '/hello' => (200, _json, jsonEncode({'message': 'hello world'})),
      '/dice' => _dice(uri.queryParameters['sides']),
      '/time' => (
          200,
          'text/plain; charset=utf-8',
          DateTime.now().toUtc().toIso8601String(),
        ),
      _ => (404, 'text/plain', 'Not Found'),
    };
  }
  return [res.$1.toJS, res.$2.toJS, res.$3.toJS].toJS;
}

(int, String, String) _dice(String? raw) {
  var sides = 6;
  if (raw != null) {
    final n = _digits.hasMatch(raw) ? int.parse(raw) : 0;
    if (n < 1 || n > 1000000) {
      return (400, _json, jsonEncode({'error': 'sides must be an integer in 1..=1000000'}));
    }
    sides = n;
  }
  // Random.secure() is backed by crypto.getRandomValues on dart2wasm.
  final value = (_rng ??= Random.secure()).nextInt(sides) + 1;
  return (200, _json, jsonEncode({'sides': sides, 'value': value}));
}

void main() {
  _dartHandle = ((JSString m, JSString u) => _handle(m.toDart, u.toDart)).toJS;
}
