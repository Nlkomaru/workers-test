// Builds {"message":"hello world"} with cJSON and exposes it to the JS glue.
#include <string.h>
#include "cJSON.h"

static char *body;

// Returns a pointer to the NUL-terminated JSON body in linear memory.
__attribute__((export_name("body_ptr"))) const char *body_ptr(void) {
  if (body) cJSON_free(body);
  cJSON *root = cJSON_CreateObject();
  cJSON_AddStringToObject(root, "message", "hello world");
  body = cJSON_PrintUnformatted(root);
  cJSON_Delete(root);
  return body;
}

__attribute__((export_name("body_len"))) unsigned body_len(void) {
  return body ? (unsigned)strlen(body) : 0;
}
