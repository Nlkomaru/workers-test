// C worker: routing and query parsing by hand (libc has no URL parser), JSON via cJSON,
// RNG via wasi-libc arc4random_uniform (WASI random_get), time via clock_gettime + gmtime_r + strftime.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <time.h>
#include "cJSON.h"

#define REQ_CAP 8192
static char req[REQ_CAP + 1];
static char *body;
static size_t body_len;
static const char *ctype;

static const char JSON[] = "application/json";
static const char TEXT[] = "text/plain; charset=utf-8";

__attribute__((export_name("req_buf"))) char *req_buf(void) { return req; }
__attribute__((export_name("req_cap"))) unsigned req_cap(void) { return REQ_CAP; }
__attribute__((export_name("resp_ptr"))) const char *resp_ptr(void) { return body; }
__attribute__((export_name("resp_len"))) unsigned resp_len(void) { return (unsigned)body_len; }
__attribute__((export_name("ctype_ptr"))) const char *ctype_ptr(void) { return ctype; }
__attribute__((export_name("ctype_len"))) unsigned ctype_len(void) { return (unsigned)strlen(ctype); }

static void set_text(const char *s) {
  body_len = strlen(s);
  body = malloc(body_len + 1);
  memcpy(body, s, body_len + 1);
  ctype = TEXT;
}

static int send_json(int status, cJSON *obj) {
  body = cJSON_PrintUnformatted(obj);
  cJSON_Delete(obj);
  body_len = strlen(body);
  ctype = JSON;
  return status;
}

static int json_error(int status, const char *msg) {
  cJSON *o = cJSON_CreateObject();
  cJSON_AddStringToObject(o, "error", msg);
  return send_json(status, o);
}

// Find the raw value of `key` in a query string ("a=1&b=2"). Returns NULL if absent.
static const char *query_get(const char *q, const char *key, size_t *len) {
  size_t klen = strlen(key);
  while (q && *q) {
    const char *end = strchr(q, '&');
    size_t n = end ? (size_t)(end - q) : strlen(q);
    if (n >= klen && strncmp(q, key, klen) == 0 && (n == klen || q[klen] == '=')) {
      const char *v = n == klen ? q + n : q + klen + 1;
      *len = n - (size_t)(v - q);
      return v;
    }
    q = end ? end + 1 : NULL;
  }
  return NULL;
}

static int handle_dice(const char *query) {
  long sides = 6;
  size_t len;
  const char *v = query_get(query, "sides", &len);
  if (v) {
    char buf[16];
    int ok = len > 0 && len < sizeof buf;
    for (size_t i = 0; ok && i < len; i++) ok = v[i] >= '0' && v[i] <= '9';
    if (ok) {
      memcpy(buf, v, len);
      buf[len] = 0;
      sides = strtol(buf, NULL, 10);
    }
    if (!ok || sides < 1 || sides > 1000000)
      return json_error(400, "sides must be an integer in 1..=1000000");
  }
  cJSON *o = cJSON_CreateObject();
  cJSON_AddNumberToObject(o, "sides", (double)sides);
  cJSON_AddNumberToObject(o, "value", (double)(1 + arc4random_uniform((uint32_t)sides)));
  return send_json(200, o);
}

static int handle_time(void) {
  struct timespec ts;
  struct tm tm;
  char buf[40];
  clock_gettime(CLOCK_REALTIME, &ts);
  gmtime_r(&ts.tv_sec, &tm);
  size_t n = strftime(buf, sizeof buf, "%Y-%m-%dT%H:%M:%S", &tm);
  snprintf(buf + n, sizeof buf - n, ".%03ldZ", ts.tv_nsec / 1000000);
  set_text(buf);
  return 200;
}

// Handle one request. The JS glue has written the full URL (len bytes) into req_buf().
// Returns the HTTP status; the body and content type are read back via resp_* / ctype_*.
__attribute__((export_name("handle"))) int handle(unsigned len, int is_get) {
  free(body);
  body = NULL;
  if (len > REQ_CAP) { set_text("URI too long"); return 414; }
  req[len] = 0;
  // Skip "scheme://authority" to get the path.
  char *path = strstr(req, "://");
  path = path ? strchr(path + 3, '/') : req;
  if (!path) path = "/";
  char *frag = strchr(path, '#');
  if (frag) *frag = 0;
  char *query = strchr(path, '?');
  if (query) *query++ = 0;

  if (is_get && strcmp(path, "/hello") == 0) {
    cJSON *o = cJSON_CreateObject();
    cJSON_AddStringToObject(o, "message", "hello world");
    return send_json(200, o);
  }
  if (is_get && strcmp(path, "/dice") == 0) return handle_dice(query);
  if (is_get && strcmp(path, "/time") == 0) return handle_time();
  set_text("not found");
  return 404;
}
