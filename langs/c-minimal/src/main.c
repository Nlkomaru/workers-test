// Freestanding C worker: no libc. Routing, query parsing, JSON, RNG mapping and time
// formatting are hand-written. Entropy and the clock come from two tiny host imports.
typedef unsigned int u32;
typedef unsigned long long u64;

__attribute__((import_module("env"), import_name("random_u32"))) u32 random_u32(void);
__attribute__((import_module("env"), import_name("now_ms"))) double now_ms(void);

#define REQ_CAP 8192
static char req[REQ_CAP];
static char out[128];
static u32 out_len;
static const char *ctype;

static const char JSON[] = "application/json";
static const char TEXT[] = "text/plain; charset=utf-8";

__attribute__((export_name("req_buf"))) char *req_buf(void) { return req; }
__attribute__((export_name("req_cap"))) u32 req_cap(void) { return REQ_CAP; }
__attribute__((export_name("resp_ptr"))) const char *resp_ptr(void) { return out; }
__attribute__((export_name("resp_len"))) u32 resp_len(void) { return out_len; }
__attribute__((export_name("ctype_ptr"))) const char *ctype_ptr(void) { return ctype; }
__attribute__((export_name("ctype_len"))) u32 ctype_len(void) {
  return ctype == JSON ? sizeof JSON - 1 : sizeof TEXT - 1;
}

static void put(const char *s) { while (*s) out[out_len++] = *s++; }

static void put_uint(u32 v, int width) {
  char tmp[10];
  int n = 0;
  do { tmp[n++] = (char)('0' + v % 10); v /= 10; } while (v);
  while (n < width) tmp[n++] = '0';
  while (n) out[out_len++] = tmp[--n];
}

static int eq(const char *a, u32 alen, const char *b) {
  u32 i = 0;
  for (; i < alen && b[i]; i++) if (a[i] != b[i]) return 0;
  return i == alen && !b[i];
}

static int dice(const char *q, u32 qlen) {
  u32 sides = 6;
  // Find the first "sides" parameter.
  for (u32 i = 0; i < qlen;) {
    u32 j = i;
    while (j < qlen && q[j] != '&') j++;
    u32 k = i;
    while (k < j && q[k] != '=') k++;
    if (eq(q + i, k - i, "sides")) {
      u32 v = 0, n = 0, ok = k < j;
      for (u32 p = k + 1; ok && p < j; p++, n++) {
        ok = q[p] >= '0' && q[p] <= '9' && n < 7;
        v = v * 10 + (u32)(q[p] - '0');
      }
      if (!ok || n == 0 || v < 1 || v > 1000000) {
        ctype = JSON;
        put("{\"error\":\"sides must be an integer in 1..=1000000\"}");
        return 400;
      }
      sides = v;
      break;
    }
    i = j + 1;
  }
  // Unbiased value in 1..=sides via rejection sampling.
  u32 limit = 0xFFFFFFFFu - 0xFFFFFFFFu % sides, r;
  do r = random_u32(); while (r >= limit);
  ctype = JSON;
  put("{\"sides\":"); put_uint(sides, 0);
  put(",\"value\":"); put_uint(1 + r % sides, 0);
  put("}");
  return 200;
}

static int time_now(void) {
  u64 ms = (u64)now_ms();
  u64 secs = ms / 1000;
  long days = (long)(secs / 86400);
  u32 sod = (u32)(secs % 86400);
  // civil_from_days (Howard Hinnant), valid for dates after 1970.
  long z = days + 719468, era = z / 146097;
  u32 doe = (u32)(z - era * 146097);
  u32 yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
  u32 doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
  u32 mp = (5 * doy + 2) / 153;
  u32 d = doy - (153 * mp + 2) / 5 + 1;
  u32 m = mp < 10 ? mp + 3 : mp - 9;
  u32 y = (u32)(yoe + era * 400) + (m <= 2);
  ctype = TEXT;
  put_uint(y, 4); put("-"); put_uint(m, 2); put("-"); put_uint(d, 2);
  put("T"); put_uint(sod / 3600, 2); put(":"); put_uint(sod / 60 % 60, 2);
  put(":"); put_uint(sod % 60, 2); put("."); put_uint((u32)(ms % 1000), 3); put("Z");
  return 200;
}

// Handle one request; the JS glue wrote the full URL (len bytes) into req_buf().
__attribute__((export_name("handle"))) int handle(u32 len, int is_get) {
  out_len = 0;
  ctype = TEXT;
  if (len > REQ_CAP) { put("URI too long"); return 414; }
  // Skip "scheme://authority".
  u32 p = 0;
  for (u32 i = 0; i + 2 < len; i++)
    if (req[i] == ':' && req[i + 1] == '/' && req[i + 2] == '/') { p = i + 3; break; }
  while (p < len && req[p] != '/') p++;
  u32 qs = p;
  while (qs < len && req[qs] != '?' && req[qs] != '#') qs++;
  u32 qe = qs < len && req[qs] == '?' ? qs + 1 : qs;
  u32 q0 = qe;
  while (qe < len && req[qe] != '#') qe++;
  const char *path = req + p;
  u32 plen = qs - p;
  if (is_get && eq(path, plen, "/hello")) { ctype = JSON; put("{\"message\":\"hello world\"}"); return 200; }
  if (is_get && eq(path, plen, "/dice")) return dice(req + q0, qe - q0);
  if (is_get && eq(path, plen, "/time")) return time_now();
  put("not found");
  return 404;
}
